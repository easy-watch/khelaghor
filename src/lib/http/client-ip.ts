import crypto from "crypto";

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") return null;
  return trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
}

/**
 * Extracts client IP from headers, preferring trusted platform headers
 * (`x-vercel-forwarded-for`, `x-real-ip`, fallback first `x-forwarded-for`).
 * Falls back to a deterministic non-colliding request fingerprint when headers
 * lack IP info, or "unknown" if no identifying headers exist.
 */
export function getClientIpFromHeaders(headers: Headers): string {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = normalizeIp(vercelForwarded.split(",")[0]);
    if (first) return first;
  }

  const realIp = normalizeIp(headers.get("x-real-ip"));
  if (realIp) {
    return realIp;
  }

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = normalizeIp(forwarded.split(",")[0]);
    if (first) return first;
  }

  const ua = headers.get("user-agent")?.trim() ?? "";
  const lang = headers.get("accept-language")?.trim() ?? "";
  if (ua || lang) {
    const digest = crypto
      .createHash("sha256")
      .update(`${ua}|${lang}`)
      .digest("hex")
      .slice(0, 12);
    return `anon:${digest}`;
  }

  return "unknown";
}

export function getClientIp(req: Request): string {
  return getClientIpFromHeaders(req.headers);
}
