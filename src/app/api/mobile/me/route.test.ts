import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, userFindUnique, tournamentFindMany, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  userFindUnique: vi.fn(),
  tournamentFindMany: vi.fn(),
  reportApiError: vi.fn(),
}));
vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: userFindUnique }, tournament: { findMany: tournamentFindMany } } }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET } from "./route";

describe("mobile organizer account endpoint", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects missing/invalid bearer credentials privately", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce(null);
    const response = await GET(new NextRequest("https://app.example/api/mobile/me", { headers: { authorization: "Bearer invalid-token" } }));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(tournamentFindMany).not.toHaveBeenCalled();
  });

  it("only returns active OWNER tournaments and never caches private account data", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("user-owner");
    userFindUnique.mockResolvedValueOnce({ id: "user-owner", name: "Owner", email: "owner@example.test", avatarUrl: null });
    tournamentFindMany.mockResolvedValueOnce([]);
    const response = await GET(new NextRequest("https://app.example/api/mobile/me", { headers: { authorization: "Bearer valid-token" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(tournamentFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deletedAt: null, staff: { some: { userId: "user-owner", role: "OWNER", isActive: true } } },
    }));
    expect(await response.json()).toEqual({ user: { id: "user-owner", name: "Owner", email: "owner@example.test", avatarUrl: null }, tournaments: [] });
  });

  it("does not disclose a tournament list if the verified account is missing", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("deleted-user");
    userFindUnique.mockResolvedValueOnce(null);
    const response = await GET(new NextRequest("https://app.example/api/mobile/me", { headers: { authorization: "Bearer valid-token" } }));
    expect(response.status).toBe(401);
    expect(tournamentFindMany).not.toHaveBeenCalled();
  });
});
