"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computeMatchState,
  LineupPlayer,
  MatchContext,
  MatchState,
  ScoringEvent,
} from "@/lib/cricket/scoring-reducer";
import type { TournamentRules } from "@/lib/cricket/rules-schema";
import {
  createOfflineMatchStore,
  requestPersistentStorage,
} from "./indexeddb-store";
import {
  copyMatchEventsJson,
  downloadMatchEventsBackup,
} from "./backup-export";
import { syncMatchEventsQueue, SyncBatchOutcome } from "./sync-client";
import { registerScorerServiceWorker } from "./register-sw";
import type { OfflineQueueStatus, QueuedScoringEvent } from "./types";

export interface UseOfflineScorerOptions {
  matchId: string;
  tournamentId: string;
  scorerEpoch: number;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  context: MatchContext;
  teamAName?: string;
  teamBName?: string;
  initialServerEvents?: ScoringEvent[];
}

export function useOfflineScorer(options: UseOfflineScorerOptions) {
  const {
    matchId,
    tournamentId,
    scorerEpoch,
    rules,
    lineup,
    context,
    teamAName,
    teamBName,
    initialServerEvents,
  } = options;

  const store = useMemo(() => createOfflineMatchStore(matchId), [matchId]);

  const [isReady, setIsReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [events, setEvents] = useState<QueuedScoringEvent[]>([]);
  const [cachedRules, setCachedRules] = useState<TournamentRules>(rules);
  const [cachedLineup, setCachedLineup] = useState<LineupPlayer[]>(lineup);
  const [cachedContext, setCachedContext] = useState<MatchContext>(context);
  const [lastSyncOutcome, setLastSyncOutcome] = useState<SyncBatchOutcome | null>(
    null
  );
  const [queueStatus, setQueueStatus] = useState<OfflineQueueStatus>({
    matchId,
    pendingCount: 0,
    syncedCount: 0,
    totalCount: 0,
    lastSyncedSeq: 0,
    nextSeq: 1,
    scorerEpoch,
    isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
    isStaleEpoch: false,
    currentServerEpoch: scorerEpoch,
    storagePersisted: null,
  });

  const refreshFromStore = useCallback(
    async (onlineOverride?: boolean, persistedOverride?: boolean | null) => {
      const [session, allEvents, status] = await Promise.all([
        store.getSession(),
        store.getAllEvents(),
        store.getQueueStatus({
          isOnline: onlineOverride ?? isOnline,
          storagePersisted: persistedOverride ?? storagePersisted,
        }),
      ]);
      if (session) {
        setCachedRules(session.rules);
        setCachedLineup(session.lineup);
        setCachedContext(session.context);
      }
      setEvents(allEvents);
      setQueueStatus(status);
      return status;
    },
    [isOnline, storagePersisted, store]
  );

  const syncNow = useCallback(async () => {
    if (isSyncing) return null;
    setIsSyncing(true);
    try {
      const outcome = await syncMatchEventsQueue(matchId, { store });
      setLastSyncOutcome(outcome);
      await refreshFromStore();
      return outcome;
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, matchId, refreshFromStore, store]);

  // Initialize IndexedDB session, persistent storage, and Service Worker on mount
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [persistRes] = await Promise.all([
        requestPersistentStorage(),
        registerScorerServiceWorker(),
      ]);

      if (cancelled) return;
      setStoragePersisted(persistRes.persisted);

      await store.initSession({
        matchId,
        tournamentId,
        scorerEpoch,
        rules,
        lineup,
        context,
        teamAName,
        teamBName,
        serverEvents: initialServerEvents,
      });

      if (cancelled) return;
      const online = typeof navigator !== "undefined" ? navigator.onLine : true;
      setIsOnline(online);
      await refreshFromStore(online, persistRes.persisted);
      setIsReady(true);

      if (online) {
        const status = await store.getQueueStatus({
          isOnline: online,
          storagePersisted: persistRes.persisted,
        });
        if (status.pendingCount > 0 && !status.isStaleEpoch) {
          const outcome = await syncMatchEventsQueue(matchId, { store });
          if (!cancelled) {
            setLastSyncOutcome(outcome);
            await refreshFromStore(online, persistRes.persisted);
          }
        }
      }
    }

    bootstrap().catch((err) => {
      console.error("Failed to bootstrap offline scorer session:", err);
      if (!cancelled) setIsReady(true);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, store]);

  // Listen to browser online / offline events and auto-sync on reconnect
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => {
      setIsOnline(true);
      refreshFromStore(true)
        .then((status) => {
          if (status.pendingCount > 0 && !status.isStaleEpoch) {
            return syncNow();
          }
          return null;
        })
        .catch(() => {});
    };

    const handleOffline = () => {
      setIsOnline(false);
      refreshFromStore(false).catch(() => {});
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshFromStore, syncNow]);

  const enqueueEvent = useCallback(
    async (
      eventInput: Omit<ScoringEvent, "sequenceNo" | "clientUuid"> & {
        clientUuid?: string;
        sequenceNo?: number;
      }
    ) => {
      const queued = await store.enqueueEvent(eventInput);
      const status = await refreshFromStore();

      if (
        (typeof navigator === "undefined" || navigator.onLine) &&
        !status.isStaleEpoch
      ) {
        void syncNow();
      }
      return queued;
    },
    [refreshFromStore, store, syncNow]
  );

  const copyBackup = useCallback(async () => {
    return copyMatchEventsJson(matchId, store);
  }, [matchId, store]);

  const downloadBackup = useCallback(async () => {
    return downloadMatchEventsBackup(matchId, store);
  }, [matchId, store]);

  const adoptEpochAndRefresh = useCallback(
    async (newEpoch: number, serverEvents?: ScoringEvent[]) => {
      await store.adoptServerEpoch(newEpoch, serverEvents);
      await refreshFromStore();
    },
    [refreshFromStore, store]
  );

  const addLineupPlayer = useCallback(
    async (player: LineupPlayer) => {
      const nextLineup = cachedLineup.some((p) => p.playerId === player.playerId)
        ? cachedLineup
        : [...cachedLineup, player];
      setCachedLineup(nextLineup);
      await store.cacheLineupAndRules(nextLineup, cachedRules);
    },
    [cachedLineup, cachedRules, store]
  );

  const matchState: MatchState = useMemo(() => {
    return computeMatchState(
      events.map((item) => item.event),
      cachedRules,
      cachedLineup,
      cachedContext
    );
  }, [events, cachedRules, cachedLineup, cachedContext]);

  return {
    isReady,
    isSyncing,
    isOnline,
    storagePersisted,
    queueStatus,
    events,
    rules: cachedRules,
    lineup: cachedLineup,
    matchState,
    lastSyncOutcome,
    enqueueEvent,
    syncNow,
    copyBackup,
    downloadBackup,
    adoptEpochAndRefresh,
    addLineupPlayer,
  };
}
