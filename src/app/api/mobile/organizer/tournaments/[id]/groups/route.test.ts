import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, checkOrganizerWriteLimit, getTournamentGroupsAndPointsTable, autoDrawGroups, generateGroupFixtures, seedCrossKnockoutMatches, assignTournamentGroups, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  getTournamentGroupsAndPointsTable: vi.fn(),
  autoDrawGroups: vi.fn(),
  generateGroupFixtures: vi.fn(),
  seedCrossKnockoutMatches: vi.fn(),
  assignTournamentGroups: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/group/group-service", () => ({
  getTournamentGroupsAndPointsTable,
  autoDrawGroups,
  generateGroupFixtures,
  seedCrossKnockoutMatches,
  assignTournamentGroups,
  GroupServiceError: class GroupServiceError extends Error { status = 400; code = "GROUP_ERROR"; },
}));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET, POST } from "./route";

describe("mobile organizer tournament groups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authenticateMobileAccessToken.mockResolvedValue("user-1");
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("returns points table and group context for authenticated staff", async () => {
    getTournamentGroupsAndPointsTable.mockResolvedValueOnce({
      rules: {},
      groups: [{ groupName: "A", formattedGroupName: "গ্রুপ A", standings: [{ teamName: "Tigers", rank: 1 }] }],
      totalApprovedTeams: 4,
      totalGroupMatches: 2,
      completedGroupMatches: 1,
      hasKnockoutStarted: false,
      canAdvanceKnockout: true,
    });
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/groups", { headers: { authorization: "Bearer access-token" } }),
      { params: Promise.resolve({ id: "t-1" }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await expect(response.json()).resolves.toMatchObject({ success: true, totalApprovedTeams: 4 });
  });

  it("auto-draws groups through the existing group service", async () => {
    autoDrawGroups.mockResolvedValueOnce({ success: true, groups: [] });
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/groups", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ action: "AUTO_DRAW", groupCount: 2, mode: "BALANCED" }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );
    expect(response.status).toBe(200);
    expect(autoDrawGroups).toHaveBeenCalledWith({ tournamentId: "t-1", userId: "user-1", groupCount: 2, mode: "BALANCED" });
  });

  it("rejects unauthorized writes and does not call group services", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce(null);
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/groups", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ action: "GENERATE_FIXTURES" }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );
    expect(response.status).toBe(401);
    expect(generateGroupFixtures).not.toHaveBeenCalled();
  });

  it("seeds cross-knockout matches through the existing service", async () => {
    seedCrossKnockoutMatches.mockResolvedValueOnce({ success: true, matchesCount: 2 });
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/groups", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ action: "SEED_KNOCKOUT" }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );
    expect(response.status).toBe(200);
    expect(seedCrossKnockoutMatches).toHaveBeenCalledWith({ tournamentId: "t-1", userId: "user-1" });
  });
});
