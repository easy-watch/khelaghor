import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, claimShadowPlayer, checkAsync, getClientIp, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  claimShadowPlayer: vi.fn(),
  checkAsync: vi.fn(),
  getClientIp: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/player/player-passport-service", () => ({
  claimShadowPlayer,
  claimPlayerRateLimiter: { checkAsync },
  PlayerPassportError: class PlayerPassportError extends Error {
    status = 403;
    code = "VERIFICATION_REQUIRED";
  },
}));
vi.mock("@/lib/http/client-ip", () => ({ getClientIp }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { POST } from "./route";

const routeParams = { params: Promise.resolve({ id: "KG-1001" }) };

function request(body: unknown, authorization = "Bearer access-token") {
  return new NextRequest("https://app.example/api/mobile/players/KG-1001/claim", {
    method: "POST",
    headers: { authorization, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("mobile player passport claim", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authenticateMobileAccessToken.mockResolvedValue("user-1");
    checkAsync.mockResolvedValue({ success: true, headers: {} });
    getClientIp.mockReturnValue("192.0.2.1");
    claimShadowPlayer.mockResolvedValue({
      success: true,
      player: { id: "player-1", khelaghorId: "KG-1001", name: "Rahim", isClaimed: true },
    });
  });

  it("claims a passport with the authenticated mobile user and supplied verification", async () => {
    const response = await POST(request({ phone: "+8801712345678" }), routeParams);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(claimShadowPlayer).toHaveBeenCalledWith({
      khelaghorId: "KG-1001",
      userId: "user-1",
      phone: "+8801712345678",
      teamJoinCode: undefined,
      claimCode: undefined,
    });
    await expect(response.json()).resolves.toMatchObject({ success: true });
  });

  it("rejects requests without a mobile session", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce(null);

    const response = await POST(request({ phone: "01712345678" }), routeParams);

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(claimShadowPlayer).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON without calling the claim service", async () => {
    const req = new NextRequest("https://app.example/api/mobile/players/KG-1001/claim", {
      method: "POST",
      headers: { authorization: "Bearer access-token", "content-type": "application/json" },
      body: "{",
    });

    const response = await POST(req, routeParams);

    expect(response.status).toBe(400);
    expect(claimShadowPlayer).not.toHaveBeenCalled();
  });

  it("blocks claims when the per-target rate limit is exceeded", async () => {
    checkAsync.mockResolvedValueOnce({ success: false, headers: { "Retry-After": "60" } });

    const response = await POST(request({ phone: "01712345678" }), routeParams);

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(claimShadowPlayer).not.toHaveBeenCalled();
  });
});
