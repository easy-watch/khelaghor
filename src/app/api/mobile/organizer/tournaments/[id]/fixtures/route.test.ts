import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, getTournamentFixtures, getEligibleTeamsForRound, generateFixtures, checkOrganizerWriteLimit, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  getTournamentFixtures: vi.fn(),
  getEligibleTeamsForRound: vi.fn(),
  generateFixtures: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/fixture/fixture-service", () => ({
  getTournamentFixtures,
  getEligibleTeamsForRound,
  generateFixtures,
  FixtureServiceError: class FixtureServiceError extends Error {
    status = 400;
    code = "INVALID_FIXTURES";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET, POST } from "./route";

describe("mobile organizer fixtures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("returns staff fixture data privately", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    getTournamentFixtures.mockResolvedValueOnce({
      tournament: { id: "t-1", name: "Local Cup", slug: "local-cup" },
      maxRoundNumber: 1,
      rounds: [],
    });
    getEligibleTeamsForRound.mockResolvedValueOnce({
      eligibleTeams: [{ id: "team-1", name: "Tigers" }, { id: "team-2", name: "Lions" }],
    });
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/fixtures", {
        headers: { authorization: "Bearer access-token" },
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(getTournamentFixtures).toHaveBeenCalledWith({ tournamentId: "t-1", userId: "owner-1" });
    expect(getEligibleTeamsForRound).toHaveBeenCalledWith("t-1", 2);
    await expect(response.json()).resolves.toMatchObject({
      eligibleTeams: [{ id: "team-1", name: "Tigers" }, { id: "team-2", name: "Lions" }],
    });
  });

  it("generates a round through the validated fixture service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    generateFixtures.mockResolvedValueOnce({ roundNumber: 1, matchCount: 2 });
    const input = { roundNumber: 1, mode: "REGISTRATION_ORDER" };
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/fixtures", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(generateFixtures).toHaveBeenCalledWith({
      tournamentId: "t-1",
      userId: "owner-1",
      input: {
        ...input,
        byeTeamIds: [],
        luckyLoserTeamIds: [],
        recreate: false,
      },
    });
    await expect(response.json()).resolves.toMatchObject({ matchCount: 2 });
  });

  it("accepts manual pairs with an explicitly assigned bye", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    generateFixtures.mockResolvedValueOnce({ roundNumber: 1, matchCount: 1, byeCount: 1 });
    const input = {
      roundNumber: 1,
      mode: "MANUAL",
      manualPairs: [{ teamAId: "team-1", teamBId: "team-2" }],
      byeTeamIds: ["team-3"],
    };
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/fixtures", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(200);
    expect(generateFixtures).toHaveBeenCalledWith({
      tournamentId: "t-1",
      userId: "owner-1",
      input: { ...input, luckyLoserTeamIds: [], recreate: false },
    });
  });

  it("rejects manual self-pairing before fixture generation", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/fixtures", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({
          roundNumber: 1,
          mode: "MANUAL",
          manualPairs: [{ teamAId: "team-1", teamBId: "team-1" }],
        }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("VALIDATION_ERROR");
    expect(generateFixtures).not.toHaveBeenCalled();
  });

  it("rejects malformed generation settings before calling the fixture service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/fixtures", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ mode: "NOT_A_MODE" }),
      }),
      { params: Promise.resolve({ id: "t-1" }) },
    );

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("VALIDATION_ERROR");
    expect(generateFixtures).not.toHaveBeenCalled();
  });
});
