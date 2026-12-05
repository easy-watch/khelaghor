import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, findFirst, checkStaffAuthority } = vi.hoisted(() => ({
  auth: vi.fn(),
  findFirst: vi.fn(),
  checkStaffAuthority: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({ db: { match: { findFirst } } }));
vi.mock("@/lib/auth/staff", () => ({ checkStaffAuthority }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError: vi.fn() }));

import { GET } from "@/app/api/public/matches/[id]/staff-access/route";

describe("public match staff-access endpoint", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns a private no-store false result to anonymous spectators", async () => {
    auth.mockResolvedValueOnce(null);
    const response = await GET(
      new NextRequest("https://app.example/api/public/matches/m1/staff-access"),
      { params: Promise.resolve({ id: "m1" }) }
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ isStaff: false });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("checks active staff authority without changing public scorecard rendering", async () => {
    auth.mockResolvedValueOnce({ user: { id: "user-1" } });
    findFirst.mockResolvedValueOnce({ tournamentId: "t1" });
    checkStaffAuthority.mockResolvedValueOnce({ authorized: true });
    const response = await GET(
      new NextRequest("https://app.example/api/public/matches/m1/staff-access"),
      { params: Promise.resolve({ id: "m1" }) }
    );
    expect(response.headers.get("cache-control")).toContain("private");
    expect(await response.json()).toEqual({ isStaff: true });
    expect(checkStaffAuthority).toHaveBeenCalledWith({
      tournamentId: "t1",
      userId: "user-1",
      requiredRole: "SCORER",
    });
  });
});
