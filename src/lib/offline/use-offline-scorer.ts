"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [syncAttemptCount, setSyncAttemptCount] = useState(0);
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
      setEvents(allEvents.filter((e) => !e.archivedStale));
      setQueueStatus(status);
      return status;
    },
    [isOnline, storagePersisted, store]
  );

  const isSyncingRef = useRef(false);
  const pendingResyncRef = useRef(false);
  const cachedLineupRef = useRef(cachedLineup);
  const syncNowRef = useRef<(() => Promise<SyncBatchOutcome | null>) | null>(null);

  useEffect(() => {
    cachedLineupRef.current = cachedLineup;
  }, [cachedLineup]);

  const syncNow = useCallback(async () => {
    if (isSyncingRef.current) {
      pendingResyncRef.current = true;
      return null;
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncAttemptCount((c) => c + 1);
    let shouldHaltResync = false;
    try {
      const outcome = await syncMatchEventsQueue(matchId, {
        store,
        // H2: Include full lineup so mid-match added players are resolved on the server
        lineup: cachedLineupRef.current.map((p) => ({
          playerId: p.playerId,
          teamId: p.teamId,
          playerName: p.playerName,
          battingOrder: p.battingOrder,
          isPlayingXI: p.isPlayingXI,
          isSubstitute: p.isSubstitute,
        })),
      });
      setLastSyncOutcome(outcome);

      // H1: Track sync errors for visible feedback
      if (outcome.status === "OFFLINE_OR_RETRYABLE") {
        setLastSyncError(outcome.message);
      } else if (outcome.status === "REJECTED") {
        setLastSyncError(outcome.message);
        shouldHaltResync = true;
      } else if (outcome.status === "STALE_EPOCH") {
        setLastSyncError(null);
        setSyncAttemptCount(0);
        shouldHaltResync = true;
      } else {
        setLastSyncError(null);
        setSyncAttemptCount(0);
      }

      await refreshFromStore();
      return outcome;
    } catch (err) {
      setLastSyncError(err instanceof Error ? err.message : "Unexpected sync error");
      return null;
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
      if (shouldHaltResync) {
        pendingResyncRef.current = false;
      } else if (
        pendingResyncRef.current &&
        (typeof navigator === "undefined" || navigator.onLine)
      ) {
        pendingResyncRef.current = false;
        void syncNowRef.current?.();
      }
    }
  }, [matchId, refreshFromStore, store]);

  useEffect(() => {
    syncNowRef.current = syncNow;
  }, [syncNow]);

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

      const session = await store.initSession({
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
          const outcome = await syncMatchEventsQueue(matchId, {
            store,
            lineup: session.lineup.map((p) => ({
              playerId: p.playerId,
              teamId: p.teamId,
              playerName: p.playerName,
              battingOrder: p.battingOrder,
              isPlayingXI: p.isPlayingXI,
              isSubstitute: p.isSubstitute,
            })),
          });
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

  // H1: Retry sync on visibilitychange (tab-switch / phone unlock)
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && isOnline) {
        refreshFromStore(true)
          .then((status) => {
            if (status.pendingCount > 0 && !status.isStaleEpoch) {
              return syncNow();
            }
            return null;
          })
          .catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isOnline, refreshFromStore, syncNow]);

  // H1: Periodic retry every 30s while online with pending events
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isOnline || queueStatus.isStaleEpoch || queueStatus.pendingCount === 0) return;

    const intervalId = setInterval(() => {
      refreshFromStore(true)
        .then((status) => {
          if (status.pendingCount > 0 && !status.isStaleEpoch) {
            return syncNow();
          }
          return null;
        })
        .catch(() => {});
    }, 30_000);

    return () => clearInterval(intervalId);
  }, [isOnline, queueStatus.isStaleEpoch, queueStatus.pendingCount, refreshFromStore, syncNow]);

  const enqueueEvent = useCallback(
    async (
      eventInput: Omit<ScoringEvent, "sequenceNo" | "clientUuid"> & {
        clientUuid?: string;
        sequenceNo?: number;
      }
    ) => {
      if (queueStatus.isStaleEpoch) {
        console.warn("Cannot enqueue event on stale epoch scorer device");
        return null;
      }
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
    [queueStatus.isStaleEpoch, refreshFromStore, store, syncNow]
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
    lastSyncError,
    syncAttemptCount,
    enqueueEvent,
    syncNow,
    copyBackup,
    downloadBackup,
    adoptEpochAndRefresh,
    addLineupPlayer,
  };
}
