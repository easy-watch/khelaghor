import {
  checkCapacitorServerHealth,
  resolveCapacitorServerUrl,
} from "../src/lib/config/capacitor-server";

async function main() {
  const serverUrl = resolveCapacitorServerUrl();
  await checkCapacitorServerHealth(serverUrl);
  console.log(`Capacitor remote server is healthy: ${serverUrl}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`[CAPACITOR_PREFLIGHT] ${message}`);
  process.exitCode = 1;
});
