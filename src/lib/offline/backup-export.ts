import { createOfflineMatchStore, OfflineMatchStore } from "./indexeddb-store";
import type { MatchEventsBackupPayload } from "./types";
import { saveBlobToAndroid } from "@/lib/android-bridge";

export interface ExportMatchEventsResult {
  json: string;
  filename: string;
  payload: MatchEventsBackupPayload;
}

/**
 * Builds a deterministic JSON backup payload from the match's offline IndexedDB store.
 * Designed so scorers in rural areas with zero signal can copy/send via WhatsApp or save to file.
 */
export async function exportMatchEventsJson(
  matchId: string,
  store?: OfflineMatchStore
): Promise<ExportMatchEventsResult> {
  const targetStore = store ?? createOfflineMatchStore(matchId);
  const [session, events] = await Promise.all([
    targetStore.getSession(),
    targetStore.getAllEvents(),
  ]);

  const pendingCount = events.filter((e) => !e.synced && !e.archivedStale).length;
  const lastSyncedSeq = events.reduce(
    (acc, e) => (e.synced ? Math.max(acc, e.seq) : acc),
    session?.lastSyncedSeq ?? 0
  );

  const payload: MatchEventsBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    matchId,
    tournamentId: session?.tournamentId ?? null,
    scorerEpoch: session?.scorerEpoch ?? 1,
    isStaleEpoch: session?.isStaleEpoch ?? false,
    lastSyncedSeq,
    pendingCount,
    totalEvents: events.length,
    rules: session?.rules ?? null,
    lineup: session?.lineup ?? [],
    context: session?.context ?? null,
    events,
  };

  const json = JSON.stringify(payload, null, 2);
  const safeMatchId = matchId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `khelaghor-match-${safeMatchId}-backup.json`;

  return { json, filename, payload };
}

/**
 * Copies the raw JSON event backup to the clipboard with a fallback for Android/WhatsApp WebViews.
 */
export async function copyMatchEventsJson(
  matchId: string,
  store?: OfflineMatchStore
): Promise<{ copied: boolean; result: ExportMatchEventsResult }> {
  const result = await exportMatchEventsJson(matchId, store);

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(result.json);
      return { copied: true, result };
    } catch {
      // Fall through to textarea fallback
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = result.json;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return { copied: ok, result };
    } catch {
      return { copied: false, result };
    }
  }

  return { copied: false, result };
}

/**
 * Triggers a browser JSON file download for offline backup archival.
 */
export async function downloadMatchEventsBackup(
  matchId: string,
  store?: OfflineMatchStore
): Promise<ExportMatchEventsResult> {
  const result = await exportMatchEventsJson(matchId, store);

  if (typeof document !== "undefined" && typeof URL !== "undefined") {
    const blob = new Blob([result.json], { type: "application/json;charset=utf-8" });
    if (window.KhelaghorAndroid) {
      void saveBlobToAndroid(blob, result.filename).then((saved) => {
        if (!saved) downloadBackupInBrowser(blob, result.filename);
      }).catch(() => downloadBackupInBrowser(blob, result.filename));
    } else {
      downloadBackupInBrowser(blob, result.filename);
    }
  }

  return result;
}

function downloadBackupInBrowser(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
