import { createOfflineMatchStore, OfflineMatchStore } from "./indexeddb-store";

export type SyncBatchOutcome =
  | {
      status: "SYNCED" | "IDLE";
      appliedCount: number;
      duplicateCount: number;
      lastSyncedSeq: number;
      scorerEpoch: number;
    }
  | {
      status: "STALE_EPOCH";
      currentServerEpoch: number;
      message: string;
    }
  | {
      status: "OFFLINE_OR_RETRYABLE";
      message: string;
    }
  | {
      status: "REJECTED";
      code: string;
      message: string;
    };

export const SYNC_FETCH_TIMEOUT_MS = 12_000;

export interface SyncMatchQueueOptions {
  store?: OfflineMatchStore;
  fetchFn?: typeof fetch;
  batchSize?: number;
  /** Fetch timeout in ms. Defaults to SYNC_FETCH_TIMEOUT_MS (12s). */
  fetchTimeoutMs?: number;
  /** Optional lineup payload to include in the batch sync request (H2: mid-match player resolution). */
  lineup?: Array<{ playerId: string; teamId: string; playerName?: string | null; battingOrder?: number | null; isPlayingXI?: boolean; isSubstitute?: boolean }>;
}

/**
 * Flushes unsynced queued events from IndexedDB to `POST /api/matches/[id]/events/batch`.
 * - Stops immediately and marks `isStaleEpoch = true` on `409 STALE_SCORER_EPOCH`.
 * - Leaves events queued safely on network failures.
 */
export async function syncMatchEventsQueue(
  matchId: string,
  options: SyncMatchQueueOptions = {}
): Promise<SyncBatchOutcome> {
  const store = options.store ?? createOfflineMatchStore(matchId);
  const fetchFn = options.fetchFn ?? fetch;
  const batchSize = options.batchSize ?? 100;
  const fetchTimeoutMs = options.fetchTimeoutMs ?? SYNC_FETCH_TIMEOUT_MS;

  const session = await store.getSession();
  if (!session) {
    return {
      status: "IDLE",
      appliedCount: 0,
      duplicateCount: 0,
      lastSyncedSeq: 0,
      scorerEpoch: 1,
    };
  }

  if (session.isStaleEpoch) {
    return {
      status: "STALE_EPOCH",
      currentServerEpoch: session.currentServerEpoch ?? session.scorerEpoch + 1,
      message: "Scorer epoch is stale; auto-sync halted.",
    };
  }

  // H3: Only sync events belonging to the current session epoch
  const unsynced = await store.getUnsyncedEvents(session.scorerEpoch);
  if (unsynced.length === 0) {
    return {
      status: "IDLE",
      appliedCount: 0,
      duplicateCount: 0,
      lastSyncedSeq: session.lastSyncedSeq,
      scorerEpoch: session.scorerEpoch,
    };
  }

  const chunk = unsynced.slice(0, batchSize);
  const clientUuids = chunk.map((item) => item.clientUuid);

  let response: Response;
  const abortController = new AbortController();
  const timeoutId = setTimeout(() => abortController.abort(), fetchTimeoutMs);
  try {
    response = await fetchFn(`/api/matches/${encodeURIComponent(matchId)}/events/batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        scorerEpoch: session.scorerEpoch,
        events: chunk.map((item) => item.event),
        ...(options.lineup ? { lineup: options.lineup } : {}),
      }),
      signal: abortController.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout =
      err instanceof DOMException && err.name === "AbortError";
    return {
      status: "OFFLINE_OR_RETRYABLE",
      message: isTimeout
        ? "Fetch timeout after " + fetchTimeoutMs + "ms"
        : err instanceof Error
          ? err.message
          : "Network error",
    };
  }
  clearTimeout(timeoutId);

  if (response.status === 409) {
    let body: { code?: string; currentScorerEpoch?: number; scorerEpoch?: number; error?: string } =
      {};
    try {
      body = (await response.json()) as typeof body;
    } catch {
      // ignore json parse error
    }

    if (body.code === "STALE_SCORER_EPOCH") {
      const serverEpoch =
        body.currentScorerEpoch ?? body.scorerEpoch ?? session.scorerEpoch + 1;
      await store.markStaleEpoch(serverEpoch);
      return {
        status: "STALE_EPOCH",
        currentServerEpoch: serverEpoch,
        message: body.error || "STALE_SCORER_EPOCH",
      };
    }
  }

  if (!response.ok) {
    let body: { code?: string; error?: string } = {};
    try {
      body = (await response.json()) as typeof body;
    } catch {
      // ignore
    }

    if (response.status >= 500) {
      return {
        status: "OFFLINE_OR_RETRYABLE",
        message: body.error || `Server error (${response.status})`,
      };
    }

    return {
      status: "REJECTED",
      code: body.code || `HTTP_${response.status}`,
      message: body.error || `Request rejected (${response.status})`,
    };
  }

  const data = (await response.json()) as {
    appliedCount?: number;
    duplicateCount?: number;
    lastSyncedSeq?: number;
    scorerEpoch?: number;
  };

  await store.markEventsSynced(clientUuids, data.lastSyncedSeq);

  return {
    status: "SYNCED",
    appliedCount: data.appliedCount ?? chunk.length,
    duplicateCount: data.duplicateCount ?? 0,
    lastSyncedSeq: data.lastSyncedSeq ?? chunk[chunk.length - 1].seq,
    scorerEpoch: data.scorerEpoch ?? session.scorerEpoch,
  };
}
