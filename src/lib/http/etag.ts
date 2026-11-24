import crypto from "crypto";

export interface CacheOptions {
  /** Shared cache max age in seconds (CDN edge) */
  sMaxAge?: number;
  /** Browser cache max age in seconds */
  maxAge?: number;
  /** Stale-while-revalidate window in seconds */
  staleWhileRevalidate?: number;
  /** Custom ETag override */
  etag?: string;
}

/**
 * Computes a strong ETag from string, Buffer, or JSON-serializable object.
 */
export function generateETag(content: unknown): string {
  const serialized =
    typeof content === "string"
      ? content
      : Buffer.isBuffer(content)
      ? content
      : JSON.stringify(content);

  const hash = crypto.createHash("sha1").update(serialized).digest("hex");
  return `"${hash}"`;
}

/**
 * Verifies if an incoming If-None-Match header matches the current resource ETag.
 * Supports weak ETags (W/...) and comma-delimited lists.
 */
export function checkETagMatches(
  ifNoneMatchHeader: string | null | undefined,
  currentETag: string
): boolean {
  if (!ifNoneMatchHeader) {
    return false;
  }

  const cleanCurrent = currentETag.replace(/^W\//, "").replace(/"/g, "").trim();

  // Handle wildcard
  if (ifNoneMatchHeader.trim() === "*") {
    return true;
  }

  // Handle comma-separated list of ETags
  const candidates = ifNoneMatchHeader.split(",").map((item) =>
    item.trim().replace(/^W\//, "").replace(/"/g, "")
  );

  return candidates.includes(cleanCurrent);
}

/**
 * Creates an HTTP response with standard CDN caching headers.
 * Returns `304 Not Modified` if `If-None-Match` matches the computed ETag,
 * otherwise returns `200 OK` with JSON payload and ETag header.
 */
export function createCachedResponse<T>(
  data: T,
  request?: Request,
  options: CacheOptions = {}
): Response {
  const {
    sMaxAge = 5,
    maxAge = 0,
    staleWhileRevalidate = 30,
    etag = generateETag(data),
  } = options;

  const cacheControl = `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`;

  const headers = new Headers();
  headers.set("ETag", etag);
  headers.set("Cache-Control", cacheControl);

  if (request) {
    const ifNoneMatch = request.headers.get("if-none-match");
    if (checkETagMatches(ifNoneMatch, etag)) {
      return new Response(null, {
        status: 304,
        statusText: "Not Modified",
        headers,
      });
    }
  }

  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      ...Object.fromEntries(headers.entries()),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
