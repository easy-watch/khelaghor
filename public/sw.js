// Khelaghor Production-Safe Service Worker (v1)
// Precaches /offline fallback & static PWA assets, and runtime-caches /scorer/[matchId]
// HTML shells + /_next/static/ JS/CSS/font bundles for Airplane Mode scoring.

const SHELL_CACHE = "khelaghor-shell-v1";
const STATIC_CACHE = "khelaghor-static-v1";
const ALLOWED_CACHES = new Set([SHELL_CACHE, STATIC_CACHE]);

const PRECACHE_URLS = ["/offline", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            fetch(url, { cache: "reload" })
              .then((res) => {
                if (res && res.ok) {
                  return cache.put(url, res);
                }
                return undefined;
              })
              .catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("khelaghor-") && !ALLOWED_CACHES.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "CACHE_SCORER_SHELL") return;

  const targetUrl = typeof data.url === "string" ? data.url : null;
  const assets = Array.isArray(data.assets) ? data.assets : [];

  event.waitUntil(
    (async () => {
      if (targetUrl) {
        try {
          const parsed = new URL(targetUrl, self.location.origin);
          if (parsed.origin === self.location.origin && parsed.pathname.startsWith("/scorer/")) {
            const res = await fetch(parsed.pathname, {
              credentials: "same-origin",
              headers: { Accept: "text/html" },
            });
            const ct = res.headers.get("content-type") || "";
            if (res.ok && ct.includes("text/html")) {
              const shellCache = await caches.open(SHELL_CACHE);
              await shellCache.put(parsed.pathname, res.clone());
            }
          }
        } catch {
          // Ignore network errors while warming cache
        }
      }

      if (assets.length > 0) {
        const staticCache = await caches.open(STATIC_CACHE);
        await Promise.all(
          assets.map(async (assetUrl) => {
            if (typeof assetUrl !== "string") return;
            try {
              const existing = await staticCache.match(assetUrl);
              if (!existing) {
                const res = await fetch(assetUrl, { credentials: "same-origin" });
                if (res && res.ok) {
                  await staticCache.put(assetUrl, res);
                }
              }
            } catch {
              // Ignore individual asset fetch failures
            }
          })
        );
      }
    })()
  );
});

function isStaticAsset(url) {
  if (url.origin === self.location.origin) {
    return (
      url.pathname.startsWith("/_next/static/") ||
      url.pathname === "/manifest.json" ||
      url.pathname === "/icon.svg"
    );
  }
  return (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never intercept Next.js dev HMR, internal APIs, or batch sync requests
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/webpack-hmr") ||
    url.pathname.startsWith("/__nextjs")
  ) {
    return;
  }

  // Never cache RSC flight payloads over HTML documents
  const isRscRequest =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRscRequest) {
    return;
  }

  // 1. Static JS/CSS chunks & self-hosted / Google Fonts: Cache-First
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request, { ignoreVary: true });
        if (cached) return cached;

        try {
          const networkRes = await fetch(request);
          if (networkRes && (networkRes.ok || networkRes.type === "opaque")) {
            cache.put(request, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch (err) {
          const fallback = await caches.match(request, { ignoreVary: true });
          if (fallback) return fallback;
          throw err;
        }
      })
    );
    return;
  }

  // 2. Navigation requests to /scorer/[matchId]: Network-First + Cached HTML Fallback
  if (request.mode === "navigate" && url.pathname.startsWith("/scorer/")) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        try {
          const networkRes = await fetch(request);
          const ct = networkRes.headers.get("content-type") || "";
          if (networkRes && networkRes.ok && ct.includes("text/html")) {
            shellCache.put(url.pathname, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const cachedDoc = await shellCache.match(url.pathname, {
            ignoreVary: true,
          });
          if (cachedDoc) return cachedDoc;

          const offlinePage = await shellCache.match("/offline", {
            ignoreVary: true,
          });
          if (offlinePage) return offlinePage;

          return new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  // 3. Other navigations: Network-First with /offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        const offlinePage = await shellCache.match("/offline", {
          ignoreVary: true,
        });
        return (
          offlinePage ||
          new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      })
    );
  }
});
