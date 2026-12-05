import { isIP } from "node:net";

export const DEFAULT_CAPACITOR_SERVER_URL =
  "https://khelaghor-zeta.vercel.app";

const HEALTH_CHECK_TIMEOUT_MS = 10_000;

export function resolveCapacitorServerUrl(
  configuredUrl = process.env.CAPACITOR_SERVER_URL
): string {
  const value = configuredUrl?.trim() || DEFAULT_CAPACITOR_SERVER_URL;
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("CAPACITOR_SERVER_URL must be a valid absolute URL.");
  }

  const hostname = url.hostname.toLowerCase();
  const normalizedHostname = hostname.replace(/^\[|\]$/g, "");
  if (
    url.protocol !== "https:" ||
    !hostname ||
    !hostname.includes(".") ||
    isIP(normalizedHostname) !== 0 ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== "/" && url.pathname !== "") ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".invalid")
  ) {
    throw new Error(
      "CAPACITOR_SERVER_URL must be a public HTTPS origin without credentials, path, query, or fragment."
    );
  }

  return url.origin;
}

export async function checkCapacitorServerHealth(
  serverUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const healthUrl = new URL("/api/health", serverUrl);
  let response: Response;

  try {
    response = await fetchImpl(healthUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown network error";
    throw new Error(`Could not reach ${healthUrl.origin}/api/health: ${reason}`);
  }

  if (!response.ok) {
    throw new Error(
      `Health check at ${healthUrl.origin}/api/health returned HTTP ${response.status}.`
    );
  }

  let health: unknown;
  try {
    health = await response.json();
  } catch {
    throw new Error(
      `Health check at ${healthUrl.origin}/api/health returned invalid JSON.`
    );
  }

  if (
    typeof health !== "object" ||
    health === null ||
    !("status" in health) ||
    health.status !== "ok" ||
    !("database" in health) ||
    health.database !== "connected"
  ) {
    throw new Error(
      `Health check at ${healthUrl.origin}/api/health did not confirm an available app and database.`
    );
  }
}
