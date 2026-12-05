import { describe, expect, it, vi } from "vitest";
import {
  checkCapacitorServerHealth,
  DEFAULT_CAPACITOR_SERVER_URL,
  resolveCapacitorServerUrl,
} from "@/lib/config/capacitor-server";

describe("Capacitor remote server preflight", () => {
  it("uses the production origin by default", () => {
    expect(resolveCapacitorServerUrl(undefined)).toBe(
      DEFAULT_CAPACITOR_SERVER_URL
    );
  });

  it("accepts a valid HTTPS origin and normalizes a trailing slash", () => {
    expect(resolveCapacitorServerUrl("https://staging.example.com/")).toBe(
      "https://staging.example.com"
    );
  });

  it.each([
    "http://example.com",
    "https://localhost:3000",
    "https://192.168.1.20",
    "https://preview.local",
    "https://user:pass@example.com",
    "https://example.com/app",
    "https://example.com?preview=true",
  ])("rejects unsafe remote server URL %s", (url) => {
    expect(() => resolveCapacitorServerUrl(url)).toThrow(
      /CAPACITOR_SERVER_URL/
    );
  });

  it("accepts a healthy app and database response", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ status: "ok", database: "connected" })
    );

    await expect(
      checkCapacitorServerHealth("https://example.com", fetchImpl)
    ).resolves.toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledWith(
      new URL("https://example.com/api/health"),
      expect.objectContaining({ cache: "no-store" })
    );
  });

  it("rejects a response that does not confirm database connectivity", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ status: "ok", database: "disconnected" }));

    await expect(
      checkCapacitorServerHealth("https://example.com", fetchImpl)
    ).rejects.toThrow(/did not confirm an available app and database/);
  });

  it("reports HTTP failure from the remote health endpoint", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 503 }));

    await expect(
      checkCapacitorServerHealth("https://example.com", fetchImpl)
    ).rejects.toThrow(/returned HTTP 503/);
  });
});
