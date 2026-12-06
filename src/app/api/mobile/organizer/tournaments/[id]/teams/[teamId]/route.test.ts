import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, approveOrRejectTeam, toggleSquadLock, checkOrganizerWriteLimit, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  approveOrRejectTeam: vi.fn(),
  toggleSquadLock: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/team/team-service", () => ({
  approveOrRejectTeam,
  toggleSquadLock,
  TeamServiceError: class TeamServiceError extends Error {
    status = 403;
    code = "FORBIDDEN";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { PATCH } from "./route";

describe("mobile organizer team item", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("approves a pending team via the existing authorization service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    approveOrRejectTeam.mockResolvedValueOnce({ id: "team-1", approvalStatus: "APPROVED" });
    const response = await PATCH(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams/team-1", {
        method: "PATCH",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      }),
      { params: Promise.resolve({ id: "t-1", teamId: "team-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(approveOrRejectTeam).toHaveBeenCalledWith("t-1", "team-1", "APPROVE", "owner-1");
  });

  it("locks a team squad through the existing authorization service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    toggleSquadLock.mockResolvedValueOnce({ id: "team-1", squadLocked: true });
    const response = await PATCH(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams/team-1", {
        method: "PATCH",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ squadLocked: true }),
      }),
      { params: Promise.resolve({ id: "t-1", teamId: "team-1" }) },
    );

    expect(response.status).toBe(200);
    expect(toggleSquadLock).toHaveBeenCalledWith("t-1", "team-1", true, "owner-1");
  });

  it("rejects an invalid team action without mutating team state", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    const response = await PATCH(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/teams/team-1", {
        method: "PATCH",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ action: "DELETE" }),
      }),
      { params: Promise.resolve({ id: "t-1", teamId: "team-1" }) },
    );

    expect(response.status).toBe(400);
    expect(approveOrRejectTeam).not.toHaveBeenCalled();
    expect(toggleSquadLock).not.toHaveBeenCalled();
  });
});
