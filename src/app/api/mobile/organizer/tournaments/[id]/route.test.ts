import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, updateTournament, softDeleteTournament, checkOrganizerWriteLimit, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  updateTournament: vi.fn(),
  softDeleteTournament: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/tournament/tournament-service", () => ({
  updateTournament,
  softDeleteTournament,
  TournamentServiceError: class TournamentServiceError extends Error {
    status = 403;
    code = "FORBIDDEN";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { DELETE, PATCH } from "./route";

describe("mobile organizer tournament item", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("rejects updates without a mobile bearer session", async () => {
    const response = await PATCH(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Updated cup" }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(updateTournament).not.toHaveBeenCalled();
  });

  it("updates the requested tournament for the authenticated owner", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    updateTournament.mockResolvedValueOnce({ id: "t-1", name: "Updated cup" });
    const payload = { publicRegistrationOpen: true };

    const response = await PATCH(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1", {
        method: "PATCH",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(updateTournament).toHaveBeenCalledWith("t-1", payload, "owner-1");
  });

  it("deletes only through the authenticated owner service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    softDeleteTournament.mockResolvedValueOnce({ success: true });

    const response = await DELETE(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1", {
        method: "DELETE",
        headers: { authorization: "Bearer access-token" },
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(softDeleteTournament).toHaveBeenCalledWith("t-1", "owner-1");
  });
});
