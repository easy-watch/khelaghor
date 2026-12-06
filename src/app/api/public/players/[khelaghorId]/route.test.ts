import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getClientIp, checkAsync, getPublicPlayerPassport, reportApiError } = vi.hoisted(() => ({
  getClientIp: vi.fn(),
  checkAsync: vi.fn(),
  getPublicPlayerPassport: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/http/client-ip", () => ({ getClientIp }));
vi.mock("@/lib/player/player-passport-service", () => ({
  getPublicPlayerPassport,
  passportLookupRateLimiter: { checkAsync },
  PlayerPassportError: class PlayerPassportError extends Error {
    status = 400;
    code = "PASSPORT_ERROR";
  },
}));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET } from "./route";

describe("public native player passport API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getClientIp.mockReturnValue("192.0.2.1");
    checkAsync.mockResolvedValue({ success: true, headers: {} });
  });

  it("returns the already-sanitized public passport without cache", async () => {
    const passport = {
      id: "player-1",
      name: "Rahim",
      khelaghorId: "KG-1001",
      photoUrl: null,
      careerStats: { matchesPlayed: 3, runs: 40 },
      recentMatches: [],
      teams: [],
    };
    getPublicPlayerPassport.mockResolvedValueOnce({ status: "FOUND", passport });

    const response = await GET(
      new NextRequest("https://app.example/api/public/players/KG-1001"),
      { params: Promise.resolve({ khelaghorId: "KG-1001" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await expect(response.json()).resolves.toEqual({ status: "FOUND", passport });
    expect(getPublicPlayerPassport).toHaveBeenCalledWith("KG-1001");
  });

  it("returns canonical ID when the requested player was merged", async () => {
    getPublicPlayerPassport.mockResolvedValueOnce({
      status: "MERGED",
      canonicalKhelaghorId: "KG-2002",
    });

    const response = await GET(
      new NextRequest("https://app.example/api/public/players/KG-1001"),
      { params: Promise.resolve({ khelaghorId: "KG-1001" }) },
    );

    await expect(response.json()).resolves.toEqual({
      status: "MERGED",
      canonicalKhelaghorId: "KG-2002",
    });
  });

  it("does not call the passport service after rate limiting", async () => {
    checkAsync.mockResolvedValueOnce({ success: false, headers: { "Retry-After": "30" } });

    const response = await GET(
      new NextRequest("https://app.example/api/public/players/KG-1001"),
      { params: Promise.resolve({ khelaghorId: "KG-1001" }) },
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("retry-after")).toBe("30");
    expect(getPublicPlayerPassport).not.toHaveBeenCalled();
  });

  it("returns not-found for private or missing passports", async () => {
    getPublicPlayerPassport.mockResolvedValueOnce({ status: "NOT_FOUND" });

    const response = await GET(
      new NextRequest("https://app.example/api/public/players/KG-9999"),
      { params: Promise.resolve({ khelaghorId: "KG-9999" }) },
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({ code: "PLAYER_NOT_FOUND" });
  });
});
