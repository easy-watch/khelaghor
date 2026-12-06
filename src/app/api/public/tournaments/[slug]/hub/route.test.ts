import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublicTournamentHub, createCachedResponse, reportApiError } = vi.hoisted(() => ({
  getPublicTournamentHub: vi.fn(),
  createCachedResponse: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/public/public-hub-service", () => ({ getPublicTournamentHub }));
vi.mock("@/lib/http/etag", () => ({ createCachedResponse }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET } from "./route";

describe("public native tournament hub API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createCachedResponse.mockImplementation((body: unknown) =>
      Response.json(body, { headers: { "Cache-Control": "public, max-age=0, s-maxage=5" } }),
    );
  });

  it("returns standings and leaderboard stats without player identifiers or private team data", async () => {
    getPublicTournamentHub.mockResolvedValueOnce({
      tournament: { id: "t-1", slug: "cup", name: "Local Cup", format: "SINGLE_LEAGUE" },
      pointsTable: [{
        groupName: "ALL",
        formattedGroupName: "সামগ্রিক",
        standings: [{
          rank: 1, teamName: "Tigers", shortName: "TIG", played: 2, won: 2, lost: 0,
          tied: 0, noResult: 0, points: 4, formattedNrr: "+১.২৫০", teamId: "team-1",
        }],
      }],
      leaderboards: {
        topRuns: [{
          rank: 1, playerName: "Rahim", teamName: "Tigers", runs: 54, innings: 2,
          formattedHighScore: "৩২", formattedStrikeRate: "১২৫.০০", hasPartialStats: false,
          playerId: "must-not-leak", khelaghorId: "KG-1001",
        }],
        topWickets: [],
        mostSixes: [],
        mostMom: [],
      },
      teams: [{ joinCode: "must-not-leak" }],
    });

    const response = await GET(
      new NextRequest("https://app.example/api/public/tournaments/cup/hub"),
      { params: Promise.resolve({ slug: "cup" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=5");
    const body = await response.json();
    expect(body.pointsTable[0].standings[0]).toMatchObject({ teamName: "Tigers", points: 4 });
    expect(body.leaderboards.topRuns[0]).toMatchObject({ playerName: "Rahim", runs: 54 });
    expect(JSON.stringify(body)).not.toContain("must-not-leak");
    expect(JSON.stringify(body)).not.toContain("KG-1001");
  });

  it("returns not found for tournaments unavailable in the public hub", async () => {
    getPublicTournamentHub.mockResolvedValueOnce(null);

    const response = await GET(
      new NextRequest("https://app.example/api/public/tournaments/private/hub"),
      { params: Promise.resolve({ slug: "private" }) },
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({ code: "NOT_FOUND" });
  });
});
