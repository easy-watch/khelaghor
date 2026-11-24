export interface ServiceWorkerRegistrationResult {
  registered: boolean;
  reason?: string;
}

/**
 * Registers the production Service Worker (`/sw.js`) and proactively warms
 * the Cache Storage with the current `/scorer/[matchId]` document and its
 * loaded `/_next/static/` JS/CSS/font assets.
 *
 * Skips registration during `next dev` to prevent stale HMR chunk caching.
 */
export async function registerScorerServiceWorker(
  pageUrl?: string
): Promise<ServiceWorkerRegistrationResult> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return { registered: false, reason: "unsupported" };
  }

  if (process.env.NODE_ENV !== "production") {
    return { registered: false, reason: "development-mode" };
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });

    const targetUrl = pageUrl ?? window.location.href;
    const staticAssets = collectLoadedStaticAssets();

    const sendWarmMessage = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.postMessage({
        type: "CACHE_SCORER_SHELL",
        url: targetUrl,
        assets: staticAssets,
      });
    };

    if (navigator.serviceWorker.controller) {
      sendWarmMessage(navigator.serviceWorker.controller);
    } else if (registration.active) {
      sendWarmMessage(registration.active);
    } else {
      navigator.serviceWorker.ready
        .then((readyReg) => {
          sendWarmMessage(readyReg.active ?? navigator.serviceWorker.controller);
        })
        .catch(() => {
          // ignore
        });
    }

    return { registered: true };
  } catch (err) {
    return {
      registered: false,
      reason: err instanceof Error ? err.message : "registration-failed",
    };
  }
}

function collectLoadedStaticAssets(): string[] {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return [];
  }

  const urls = new Set<string>();
  const entries = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  for (const entry of entries) {
    try {
      const parsed = new URL(entry.name);
      if (
        parsed.origin === window.location.origin &&
        (parsed.pathname.startsWith("/_next/static/") ||
          parsed.pathname === "/manifest.json" ||
          parsed.pathname === "/icon.svg")
      ) {
        urls.add(parsed.pathname + parsed.search);
      }
    } catch {
      // ignore invalid URLs
    }
  }
  return Array.from(urls);
}
