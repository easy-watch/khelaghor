import type { TournamentRules } from "@/lib/cricket/rules-schema";
import type {
  LineupPlayer,
  MatchContext,
  ScoringEvent,
} from "@/lib/cricket/scoring-reducer";
import type {
  OfflineMatchSession,
  OfflineQueueStatus,
  QueuedScoringEvent,
  StoragePersistenceResult,
} from "./types";

const DB_NAME = "khelaghor-offline-v1";
const DB_VERSION = 1;
const STORE_SESSIONS = "match_sessions";
const STORE_EVENTS = "match_events";

function resolveIndexedDB(customFactory?: IDBFactory): IDBFactory | null {
  if (customFactory) return customFactory;
  if (typeof globalThis !== "undefined" && "indexedDB" in globalThis && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  return null;
}

function openOfflineDb(customFactory?: IDBFactory): Promise<IDBDatabase> {
  const idb = resolveIndexedDB(customFactory);
  if (!idb) {
    return Promise.reject(new Error("IndexedDB is not available in this environment."));
  }

  return new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: "matchId" });
      }
      if (!db.objectStoreNames.contains(STORE_EVENTS)) {
        const eventStore = db.createObjectStore(STORE_EVENTS, {
          keyPath: "clientUuid",
        });
        eventStore.createIndex("by_matchId", "matchId", { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open IndexedDB offline store."));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}

/**
 * Gracefully requests persistent storage so Android Chrome does not evict
 * offline match queues under low-disk pressure. Never throws on unsupported browsers.
 */
export async function requestPersistentStorage(
  customStorage?: Partial<StorageManager>
): Promise<StoragePersistenceResult> {
  try {
    const storage =
      customStorage ??
      (typeof navigator !== "undefined" ? navigator.storage : undefined);

    if (!storage) {
      return { supported: false, persisted: false };
    }

    if (typeof storage.persisted === "function") {
      const alreadyPersisted = await storage.persisted();
      if (alreadyPersisted) {
        return { supported: true, persisted: true };
      }
    }

    if (typeof storage.persist !== "function") {
      return { supported: false, persisted: false };
    }

    const granted = await storage.persist();
    return { supported: true, persisted: Boolean(granted) };
  } catch {
    return { supported: false, persisted: false };
  }
}

export function generateClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `kg-${ts}-${rand}`;
}

export interface InitMatchSessionInput {
  matchId: string;
  tournamentId: string;
  scorerEpoch: number;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  context?: MatchContext;
  teamAName?: string;
  teamBName?: string;
  serverEvents?: ScoringEvent[];
}

export class OfflineMatchStore {
  readonly matchId: string;
  private readonly idbFactory?: IDBFactory;

  constructor(matchId: string, idbFactory?: IDBFactory) {
    this.matchId = matchId;
    this.idbFactory = idbFactory;
  }

  private async withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
    const db = await openOfflineDb(this.idbFactory);
    try {
      return await fn(db);
    } finally {
      db.close();
    }
  }

  async getSession(): Promise<OfflineMatchSession | null> {
    return this.withDb(async (db) => {
      const tx = db.transaction(STORE_SESSIONS, "readonly");
      const store = tx.objectStore(STORE_SESSIONS);
      const result = await requestToPromise(
        store.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );
      await txDone(tx);
      return result ?? null;
    });
  }

  async initSession(input: InitMatchSessionInput): Promise<OfflineMatchSession> {
    return this.withDb(async (db) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_EVENTS], "readwrite");
      const sessionStore = tx.objectStore(STORE_SESSIONS);
      const eventStore = tx.objectStore(STORE_EVENTS);

      const existing = await requestToPromise(
        sessionStore.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );

      // Determine epoch state: if server moved ahead of local cached epoch, update cleanly
      // unless local has unsynced events from an older epoch (keep stale flag until resolved)
      const eventIndex = eventStore.index("by_matchId");
      const existingEvents = await requestToPromise(
        eventIndex.getAll(this.matchId) as IDBRequest<QueuedScoringEvent[]>
      );
      const hasUnsyncedOlder = existingEvents.some(
        (e) => !e.synced && !e.archivedStale && e.scorerEpoch < input.scorerEpoch
      );

      const isStaleEpoch = hasUnsyncedOlder;
      const inputLineupIds = new Set(input.lineup.map((p) => p.playerId));
      const mergedLineup = [
        ...input.lineup,
        ...(existing?.lineup ?? []).filter((p) => !inputLineupIds.has(p.playerId)),
      ];
      const nextSession: OfflineMatchSession = {
        matchId: this.matchId,
        tournamentId: input.tournamentId,
        scorerEpoch: existing?.isStaleEpoch
          ? existing.scorerEpoch
          : input.scorerEpoch,
        isStaleEpoch: existing?.isStaleEpoch || isStaleEpoch,
        currentServerEpoch: input.scorerEpoch,
        lastSyncedSeq: existing?.lastSyncedSeq ?? 0,
        rules: input.rules,
        lineup: mergedLineup,
        context: input.context ?? existing?.context ?? {},
        teamAName: input.teamAName ?? existing?.teamAName,
        teamBName: input.teamBName ?? existing?.teamBName,
        updatedAt: Date.now(),
      };

      // Merge any server events not already present locally
      if (input.serverEvents && input.serverEvents.length > 0) {
        const existingMap = new Map(
          existingEvents.map((e) => [e.clientUuid, e])
        );
        let maxServerSeq = nextSession.lastSyncedSeq;

        for (const ev of input.serverEvents) {
          maxServerSeq = Math.max(maxServerSeq, ev.sequenceNo);
          const local = existingMap.get(ev.clientUuid);
          if (!local) {
            const record: QueuedScoringEvent = {
              clientUuid: ev.clientUuid,
              matchId: this.matchId,
              seq: ev.sequenceNo,
              scorerEpoch: ev.scorerEpoch ?? input.scorerEpoch,
              synced: true,
              syncedAt: Date.now(),
              createdAt: Date.now(),
              event: ev,
            };
            eventStore.put(record);
          } else if (!local.synced) {
            eventStore.put({
              ...local,
              synced: true,
              syncedAt: Date.now(),
            });
          }
        }
        nextSession.lastSyncedSeq = maxServerSeq;
      }

      sessionStore.put(nextSession);
      await txDone(tx);
      return nextSession;
    });
  }

  async cacheLineupAndRules(
    lineup: LineupPlayer[],
    rules: TournamentRules
  ): Promise<OfflineMatchSession | null> {
    return this.withDb(async (db) => {
      const tx = db.transaction(STORE_SESSIONS, "readwrite");
      const store = tx.objectStore(STORE_SESSIONS);
      const existing = await requestToPromise(
        store.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );
      if (!existing) {
        await txDone(tx);
        return null;
      }
      const updated: OfflineMatchSession = {
        ...existing,
        lineup,
        rules,
        updatedAt: Date.now(),
      };
      store.put(updated);
      await txDone(tx);
      return updated;
    });
  }

  async enqueueEvent(
    eventInput: Omit<ScoringEvent, "sequenceNo" | "clientUuid"> & {
      clientUuid?: string;
      sequenceNo?: number;
    }
  ): Promise<QueuedScoringEvent> {
    return this.withDb(async (db) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_EVENTS], "readwrite");
      const sessionStore = tx.objectStore(STORE_SESSIONS);
      const eventStore = tx.objectStore(STORE_EVENTS);

      const session = await requestToPromise(
        sessionStore.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );

      // H3: Lock stale devices to read-only
      if (session?.isStaleEpoch) {
        await txDone(tx);
        throw new Error("STALE_EPOCH_READ_ONLY: Match is in stale epoch; scoring is locked to read-only.");
      }

      const clientUuid = eventInput.clientUuid || generateClientUuid();

      const existingRecord = await requestToPromise(
        eventStore.get(clientUuid) as IDBRequest<QueuedScoringEvent | undefined>
      );
      if (existingRecord) {
        await txDone(tx);
        return existingRecord;
      }

      const eventIndex = eventStore.index("by_matchId");
      const existingEvents = await requestToPromise(
        eventIndex.getAll(this.matchId) as IDBRequest<QueuedScoringEvent[]>
      );

      const activeExistingEvents = existingEvents.filter((e) => !e.archivedStale);
      const maxSeq = activeExistingEvents.reduce(
        (acc, item) => Math.max(acc, item.seq),
        0
      );
      const seq = eventInput.sequenceNo ?? maxSeq + 1;
      const scorerEpoch = eventInput.scorerEpoch ?? session?.scorerEpoch ?? 1;

      const fullEvent: ScoringEvent = {
        ...eventInput,
        clientUuid,
        sequenceNo: seq,
        scorerEpoch,
      };

      const queued: QueuedScoringEvent = {
        clientUuid,
        matchId: this.matchId,
        seq,
        scorerEpoch,
        synced: false,
        syncedAt: null,
        createdAt: Date.now(),
        event: fullEvent,
      };

      eventStore.put(queued);
      if (session) {
        sessionStore.put({
          ...session,
          updatedAt: Date.now(),
        });
      }

      await txDone(tx);
      return queued;
    });
  }

  async getAllEvents(): Promise<QueuedScoringEvent[]> {
    return this.withDb(async (db) => {
      const tx = db.transaction(STORE_EVENTS, "readonly");
      const index = tx.objectStore(STORE_EVENTS).index("by_matchId");
      const items = await requestToPromise(
        index.getAll(this.matchId) as IDBRequest<QueuedScoringEvent[]>
      );
      await txDone(tx);
      return items.sort((a, b) => a.seq - b.seq || a.createdAt - b.createdAt);
    });
  }

  async getActiveEvents(): Promise<QueuedScoringEvent[]> {
    const all = await this.getAllEvents();
    return all.filter((item) => !item.archivedStale);
  }

  async getUnsyncedEvents(targetEpoch?: number): Promise<QueuedScoringEvent[]> {
    const all = await this.getAllEvents();
    return all.filter(
      (item) =>
        !item.synced &&
        !item.archivedStale &&
        (targetEpoch === undefined || item.scorerEpoch === targetEpoch)
    );
  }

  async markEventsSynced(
    clientUuids: readonly string[],
    lastSyncedSeq?: number
  ): Promise<void> {
    if (clientUuids.length === 0 && lastSyncedSeq === undefined) return;

    await this.withDb(async (db) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_EVENTS], "readwrite");
      const sessionStore = tx.objectStore(STORE_SESSIONS);
      const eventStore = tx.objectStore(STORE_EVENTS);

      let maxMarkedSeq = lastSyncedSeq ?? 0;
      const now = Date.now();

      for (const uuid of clientUuids) {
        const rec = await requestToPromise(
          eventStore.get(uuid) as IDBRequest<QueuedScoringEvent | undefined>
        );
        if (rec && rec.matchId === this.matchId) {
          maxMarkedSeq = Math.max(maxMarkedSeq, rec.seq);
          eventStore.put({
            ...rec,
            synced: true,
            syncedAt: now,
          });
        }
      }

      const session = await requestToPromise(
        sessionStore.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );
      if (session) {
        sessionStore.put({
          ...session,
          lastSyncedSeq: Math.max(session.lastSyncedSeq, maxMarkedSeq),
          isStaleEpoch: false,
          updatedAt: now,
        });
      }

      await txDone(tx);
    });
  }

  async markStaleEpoch(serverEpoch: number): Promise<void> {
    await this.withDb(async (db) => {
      const tx = db.transaction(STORE_SESSIONS, "readwrite");
      const sessionStore = tx.objectStore(STORE_SESSIONS);
      const session = await requestToPromise(
        sessionStore.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );
      if (session) {
        sessionStore.put({
          ...session,
          isStaleEpoch: true,
          currentServerEpoch: serverEpoch,
          updatedAt: Date.now(),
        });
      }
      await txDone(tx);
    });
  }

  async adoptServerEpoch(
    newEpoch: number,
    serverEvents?: ScoringEvent[]
  ): Promise<void> {
    await this.withDb(async (db) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_EVENTS], "readwrite");
      const sessionStore = tx.objectStore(STORE_SESSIONS);
      const eventStore = tx.objectStore(STORE_EVENTS);

      const session = await requestToPromise(
        sessionStore.get(this.matchId) as IDBRequest<OfflineMatchSession | undefined>
      );

      const index = eventStore.index("by_matchId");
      const items = await requestToPromise(
        index.getAll(this.matchId) as IDBRequest<QueuedScoringEvent[]>
      );
      const existingByUuid = new Map(items.map((i) => [i.clientUuid, i]));

      let maxSyncedSeq = session?.lastSyncedSeq ?? 0;

      if (serverEvents && serverEvents.length > 0) {
        const now = Date.now();
        for (const ev of serverEvents) {
          maxSyncedSeq = Math.max(maxSyncedSeq, ev.sequenceNo);
          const local = existingByUuid.get(ev.clientUuid);
          if (!local) {
            const record: QueuedScoringEvent = {
              clientUuid: ev.clientUuid,
              matchId: this.matchId,
              seq: ev.sequenceNo,
              scorerEpoch: ev.scorerEpoch ?? newEpoch,
              synced: true,
              syncedAt: now,
              createdAt: now,
              event: ev,
            };
            eventStore.put(record);
          } else if (!local.synced) {
            eventStore.put({
              ...local,
              synced: true,
              syncedAt: now,
            });
          }
        }
      }

      const syncedFromServer = new Set(
        (serverEvents ?? []).map((ev) => ev.clientUuid)
      );

      // Archive old-epoch unsynced events separately instead of keeping them in the active replay queue
      for (const local of items) {
        if (
          !local.synced &&
          !local.archivedStale &&
          local.scorerEpoch < newEpoch &&
          !syncedFromServer.has(local.clientUuid)
        ) {
          eventStore.put({
            ...local,
            archivedStale: true,
          });
        }
      }

      if (session) {
        sessionStore.put({
          ...session,
          scorerEpoch: newEpoch,
          currentServerEpoch: newEpoch,
          isStaleEpoch: false,
          lastSyncedSeq: maxSyncedSeq,
          updatedAt: Date.now(),
        });
      }

      await txDone(tx);
    });
  }

  async getQueueStatus(
    options: { isOnline?: boolean; storagePersisted?: boolean | null } = {}
  ): Promise<OfflineQueueStatus> {
    const [session, events] = await Promise.all([
      this.getSession(),
      this.getAllEvents(),
    ]);

    const activeEvents = events.filter((e) => !e.archivedStale);
    const pendingCount = activeEvents.filter((e) => !e.synced).length;
    const syncedCount = activeEvents.length - pendingCount;
    const maxSeq = activeEvents.reduce((acc, e) => Math.max(acc, e.seq), 0);
    const maxSyncedSeq = activeEvents.reduce(
      (acc, e) => (e.synced ? Math.max(acc, e.seq) : acc),
      session?.lastSyncedSeq ?? 0
    );

    const isOnline =
      options.isOnline ??
      (typeof navigator !== "undefined" ? navigator.onLine : true);

    return {
      matchId: this.matchId,
      pendingCount,
      syncedCount,
      totalCount: activeEvents.length,
      lastSyncedSeq: maxSyncedSeq,
      nextSeq: maxSeq + 1,
      scorerEpoch: session?.scorerEpoch ?? 1,
      isOnline,
      isStaleEpoch: session?.isStaleEpoch ?? false,
      currentServerEpoch: session?.currentServerEpoch ?? null,
      storagePersisted: options.storagePersisted ?? null,
    };
  }

  async clearMatchData(): Promise<void> {
    await this.withDb(async (db) => {
      const tx = db.transaction([STORE_SESSIONS, STORE_EVENTS], "readwrite");
      tx.objectStore(STORE_SESSIONS).delete(this.matchId);
      const eventStore = tx.objectStore(STORE_EVENTS);
      const index = eventStore.index("by_matchId");
      const items = await requestToPromise(
        index.getAll(this.matchId) as IDBRequest<QueuedScoringEvent[]>
      );
      for (const item of items) {
        eventStore.delete(item.clientUuid);
      }
      await txDone(tx);
    });
  }
}

export function createOfflineMatchStore(
  matchId: string,
  idbFactory?: IDBFactory
): OfflineMatchStore {
  return new OfflineMatchStore(matchId, idbFactory);
}
