import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, getTournamentTeams, bulkAddTeams, checkOrganizerWriteLimit, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  getTournamentTeams: vi.fn(),
  bulkAddTeams: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/team/team-service", () => ({
  getTournamentTeams,
  bulkAddTeams,
  TeamServiceError: class TeamServiceError extends Error {
    status = 403;
    code = "FORBIDDEN";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET, POST } from "./route";

describe("mobile organizer teams collection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("rejects team reads without a mobile session", async () => {
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams"),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(getTournamentTeams).not.toHaveBeenCalled();
  });

  it("returns private team data for the authenticated staff member", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    getTournamentTeams.mockResolvedValueOnce([{
      id: "team-1",
      name: "Tigers",
      approvalStatus: "APPROVED",
      squadLocked: false,
      registrationOrder: 1,
      _count: { squad: 10 },
      captainPhoneHmac: "must-not-leak",
    }]);
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams", {
        headers: { authorization: "Bearer access-token" },
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(getTournamentTeams).toHaveBeenCalledWith("t-1", "owner-1");
    const body = await response.json();
    expect(body).toMatchObject({ teams: [{ id: "team-1", _count: { squad: 10 } }] });
    expect(JSON.stringify(body)).not.toContain("must-not-leak");
  });

  it("bulk-adds team names only through the authorized team service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    bulkAddTeams.mockResolvedValueOnce([{ id: "team-1" }, { id: "team-2" }]);
    const teamNamesText = "Tigers\nLions";
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ teamNamesText }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(bulkAddTeams).toHaveBeenCalledWith("t-1", teamNamesText, "owner-1");
    await expect(response.json()).resolves.toMatchObject({ count: 2 });
  });
});
