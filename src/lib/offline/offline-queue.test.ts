import { describe, it, expect, vi } from "vitest";
import {
  OfflineMatchStore,
  requestPersistentStorage,
} from "./indexeddb-store";
import { exportMatchEventsJson } from "./backup-export";
import { syncMatchEventsQueue } from "./sync-client";
import { computeMatchState } from "@/lib/cricket/scoring-reducer";
import { TournamentRulesSchema } from "@/lib/cricket/rules-schema";

/**
 * Lightweight in-memory IDBFactory shim for deterministic Vitest testing
 * in Node without adding external packages to package.json.
 */
function createMemoryIdbFactory(): IDBFactory {
  const databases = new Map<
    string,
    {
      version: number;
      stores: Map<
        string,
        {
          keyPath: string;
          records: Map<string, unknown>;
          indexes: Map<string, string>;
        }
      >;
    }
  >();

  const makeRequest = <T>(executor: () => T): IDBRequest<T> => {
    const req: Record<string, unknown> = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        req.result = executor();
        if (typeof req.onsuccess === "function") {
          (req.onsuccess as (ev: Event) => void)(new Event("success"));
        }
      } catch (err) {
        req.error = err;
        if (typeof req.onerror === "function") {
          (req.onerror as (ev: Event) => void)(new Event("error"));
        }
      }
    });
    return req as unknown as IDBRequest<T>;
  };

  return {
    open(name: string, version = 1) {
      const openReq: Record<string, unknown> = {
        result: undefined,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };

      queueMicrotask(() => {
        let dbEntry = databases.get(name);
        const needsUpgrade = !dbEntry || dbEntry.version < version;
        if (!dbEntry) {
          dbEntry = { version, stores: new Map() };
          databases.set(name, dbEntry);
        } else {
          dbEntry.version = Math.max(dbEntry.version, version);
        }

        const createObjectStoreWrapper = (storeMeta: {
          keyPath: string;
          records: Map<string, unknown>;
          indexes: Map<string, string>;
        }) => ({
          createIndex(indexName: string, keyPath: string) {
            storeMeta.indexes.set(indexName, keyPath);
            return {};
          },
          get(key: string) {
            return makeRequest(() => {
              const rec = storeMeta.records.get(key);
              return rec ? structuredClone(rec) : undefined;
            });
          },
          put(val: Record<string, unknown>) {
            return makeRequest(() => {
              const key = String(val[storeMeta.keyPath]);
              storeMeta.records.set(key, structuredClone(val));
              return key;
            });
          },
          delete(key: string) {
            return makeRequest(() => {
              storeMeta.records.delete(key);
              return undefined;
            });
          },
          index(indexName: string) {
            const idxField = storeMeta.indexes.get(indexName);
            return {
              getAll(queryKey?: unknown) {
                return makeRequest(() => {
                  const all = Array.from(storeMeta.records.values());
                  if (queryKey === undefined || !idxField) {
                    return structuredClone(all);
                  }
                  return structuredClone(
                    all.filter(
                      (item) =>
                        (item as Record<string, unknown>)[idxField] === queryKey
                    )
                  );
                });
              },
            };
          },
        });

        const dbWrapper = {
          objectStoreNames: {
            contains: (storeName: string) => dbEntry!.stores.has(storeName),
          },
          createObjectStore(
            storeName: string,
            opts: { keyPath: string }
          ) {
            const meta = {
              keyPath: opts.keyPath,
              records: new Map<string, unknown>(),
              indexes: new Map<string, string>(),
            };
            dbEntry!.stores.set(storeName, meta);
            return createObjectStoreWrapper(meta);
          },
          transaction(storeNames: string | string[]) {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore(storeName: string) {
                if (!names.includes(storeName)) {
                  throw new Error(`Store ${storeName} not in transaction`);
                }
                const meta = dbEntry!.stores.get(storeName);
                if (!meta) throw new Error(`Store ${storeName} not found`);
                return createObjectStoreWrapper(meta);
              },
            };
            setTimeout(() => {
              if (typeof tx.oncomplete === "function") {
                (tx.oncomplete as (ev: Event) => void)(new Event("complete"));
              }
            }, 0);
            return tx;
          },
          close() {
            // no-op
          },
        };

        openReq.result = dbWrapper;
        if (needsUpgrade && typeof openReq.onupgradeneeded === "function") {
          (openReq.onupgradeneeded as (ev: Event) => void)(
            new Event("upgradeneeded")
          );
        }
        if (typeof openReq.onsuccess === "function") {
          (openReq.onsuccess as (ev: Event) => void)(new Event("success"));
        }
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

describe("Task 4.2: IndexedDB Offline Queue, Persistent Storage, Epoch Sync & JSON Backup", () => {
  const defaultRules = TournamentRulesSchema.parse({});
  const lineup = [
    { playerId: "p1", teamId: "tA", playerName: "তামিম" },
    { playerId: "p2", teamId: "tA", playerName: "লিটন" },
    { playerId: "p3", teamId: "tB", playerName: "তাসকিন" },
  ];

  it("requests navigator.storage.persist() gracefully across supported & unsupported browsers", async () => {
    const granted = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => true,
    });
    expect(granted).toEqual({ supported: true, persisted: true });

    const denied = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => false,
    });
    expect(denied).toEqual({ supported: true, persisted: false });

    const already = await requestPersistentStorage({
      persisted: async () => true,
      persist: async () => false,
    });
    expect(already).toEqual({ supported: true, persisted: true });

    const unsupported = await requestPersistentStorage({});
    expect(unsupported).toEqual({ supported: false, persisted: false });

    const throwing = await requestPersistentStorage({
      persisted: async () => {
        throw new Error("SecurityError");
      },
    });
    expect(throwing).toEqual({ supported: false, persisted: false });
  });

  it("queues 6 balls + UNDO offline per matchId, preserves state across reload, and exports JSON backup", async () => {
    const idb = createMemoryIdbFactory();
    const matchId = "match-offline-1";
    const store = new OfflineMatchStore(matchId, idb);

    await store.initSession({
      matchId,
      tournamentId: "tourney-1",
      scorerEpoch: 1,
      rules: defaultRules,
      lineup,
      context: {
        teamAId: "tA",
        teamBId: "tB",
        tossWonByTeamId: "tA",
        tossDecision: "BAT",
      },
      teamAName: "টাইগার্স",
      teamBName: "ঈগলস",
    });

    await store.enqueueEvent({
      clientUuid: "ev-ms",
      eventKind: "MATCH_START",
      teamAId: "tA",
      teamBId: "tB",
      tossWonByTeamId: "tA",
      tossDecision: "BAT",
    });
    await store.enqueueEvent({
      clientUuid: "ev-i1",
      eventKind: "INNINGS_START",
      inningsNo: 1,
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "p3",
    });

    // Score 6 balls offline (Airplane Mode)
    const runs = [1, 4, 0, 2, 6, 1];
    for (let i = 0; i < runs.length; i++) {
      await store.enqueueEvent({
        clientUuid: `ev-ball-${i + 1}`,
        eventKind: "BALL",
        inningsNo: 1,
        runsOffBat: runs[i],
        runsRan: runs[i] === 1 ? 1 : runs[i] === 2 ? 2 : 0,
      });
    }

    // Undo the 6th ball offline
    await store.enqueueEvent({
      clientUuid: "ev-undo-6",
      eventKind: "UNDO",
      inningsNo: 1,
      targetClientUuid: "ev-ball-6",
    });

    // Simulate offline page reload with a brand-new OfflineMatchStore instance
    const reloadedStore = new OfflineMatchStore(matchId, idb);
    const reloadedSession = await reloadedStore.getSession();
    const reloadedEvents = await reloadedStore.getAllEvents();
    const status = await reloadedStore.getQueueStatus({
      isOnline: false,
      storagePersisted: true,
    });

    expect(reloadedSession?.rules.oversPerInnings).toBe(8);
    expect(reloadedSession?.lineup).toHaveLength(3);
    expect(status.pendingCount).toBe(9);
    expect(status.lastSyncedSeq).toBe(0);
    expect(status.isOnline).toBe(false);
    expect(status.isStaleEpoch).toBe(false);

    // Replay reloaded events through pure scoring-reducer
    const state = computeMatchState(
      reloadedEvents.map((item) => item.event),
      reloadedSession!.rules,
      reloadedSession!.lineup,
      reloadedSession!.context
    );
    expect(state.innings[1].runs).toBe(13); // 1+4+0+2+6 (6th ball undone)
    expect(state.innings[1].legalBalls).toBe(5);
    expect(state.innings[1].oversFormatted).toBe("0.5");

    // Export raw JSON backup offline
    const backup = await exportMatchEventsJson(matchId, reloadedStore);
    const parsedBackup = JSON.parse(backup.json);
    expect(parsedBackup.matchId).toBe(matchId);
    expect(parsedBackup.pendingCount).toBe(9);
    expect(parsedBackup.lineup).toHaveLength(3);
    expect(parsedBackup.rules.playersPerTeam).toBe(9);
    expect(parsedBackup.events).toHaveLength(9);
    expect(backup.filename).toBe(`khelaghor-match-${matchId}-backup.json`);
  });

  it("syncs queued events cleanly on reconnect and halts auto-sync on 409 STALE_SCORER_EPOCH", async () => {
    const idb = createMemoryIdbFactory();
    const matchId = "match-sync-2";
    const store = new OfflineMatchStore(matchId, idb);

    await store.initSession({
      matchId,
      tournamentId: "tourney-1",
      scorerEpoch: 1,
      rules: defaultRules,
      lineup,
    });

    await store.enqueueEvent({
      clientUuid: "sync-ev-1",
      eventKind: "INNINGS_START",
      inningsNo: 1,
      strikerId: "p1",
      nonStrikerId: "p2",
      bowlerId: "p3",
    });
    await store.enqueueEvent({
      clientUuid: "sync-ev-2",
      eventKind: "BALL",
      inningsNo: 1,
      runsOffBat: 4,
      runsRan: 0,
    });

    // 1. Successful sync
    const okFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          success: true,
          appliedCount: 2,
          duplicateCount: 0,
          lastSyncedSeq: 2,
          scorerEpoch: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const okOutcome = await syncMatchEventsQueue(matchId, {
      store,
      fetchFn: okFetch,
    });
    expect(okOutcome.status).toBe("SYNCED");

    const statusAfterOk = await store.getQueueStatus({ isOnline: true });
    expect(statusAfterOk.pendingCount).toBe(0);
    expect(statusAfterOk.lastSyncedSeq).toBe(2);

    // 2. Enqueue 1 more ball offline, then encounter 409 STALE_SCORER_EPOCH on sync
    await store.enqueueEvent({
      clientUuid: "sync-ev-3",
      eventKind: "BALL",
      inningsNo: 1,
      runsOffBat: 6,
      runsRan: 0,
    });

    const staleFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          code: "STALE_SCORER_EPOCH",
          currentScorerEpoch: 2,
          scorerEpoch: 2,
          error: "Takeover occurred",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const staleOutcome = await syncMatchEventsQueue(matchId, {
      store,
      fetchFn: staleFetch,
    });
    expect(staleOutcome).toEqual({
      status: "STALE_EPOCH",
      currentServerEpoch: 2,
      message: "Takeover occurred",
    });

    const statusAfterStale = await store.getQueueStatus({ isOnline: true });
    expect(statusAfterStale.isStaleEpoch).toBe(true);
    expect(statusAfterStale.currentServerEpoch).toBe(2);
    expect(statusAfterStale.pendingCount).toBe(1);

    // Subsequent auto-sync attempts MUST halt without hitting fetch!
    const followUpFetch = vi.fn() as unknown as typeof fetch;
    const haltedOutcome = await syncMatchEventsQueue(matchId, {
      store,
      fetchFn: followUpFetch,
    });
    expect(haltedOutcome.status).toBe("STALE_EPOCH");
    expect(followUpFetch).not.toHaveBeenCalled();

    // Adopting server epoch clears stale flag and updates pending events
    await store.adoptServerEpoch(2);
    const statusAfterAdopt = await store.getQueueStatus({ isOnline: true });
    expect(statusAfterAdopt.isStaleEpoch).toBe(false);
    expect(statusAfterAdopt.scorerEpoch).toBe(2);
  });
});
