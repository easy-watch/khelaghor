import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authenticateMobileAccessToken,
  checkOrganizerWriteLimit,
  getPlayerMergePreview,
  mergeDuplicatePlayers,
  reportApiError,
  searchPlayersForMerge,
} = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  getPlayerMergePreview: vi.fn(),
  mergeDuplicatePlayers: vi.fn(),
  reportApiError: vi.fn(),
  searchPlayersForMerge: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));
vi.mock("@/lib/player/player-merge-service", () => ({
  getPlayerMergePreview,
  mergeDuplicatePlayers,
  searchPlayersForMerge,
  PlayerMergeServiceError: class PlayerMergeServiceError extends Error {
    status = 400;
    code = "PLAYER_MERGE_ERROR";
  },
}));

import { GET, POST } from "./route";

const context = { params: Promise.resolve({ id: "t-1" }) };

describe("mobile organizer player merge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authenticateMobileAccessToken.mockResolvedValue("user-1");
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("searches only through the existing privacy-filtered merge service", async () => {
    searchPlayersForMerge.mockResolvedValueOnce([{ id: "p-1", name: "Player" }]);
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/players/merge?q=player", {
        headers: { authorization: "Bearer token" },
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await expect(response.json()).resolves.toMatchObject({ players: [{ id: "p-1" }] });
    expect(searchPlayersForMerge).toHaveBeenCalledWith({ tournamentId: "t-1", query: "player", userId: "user-1" });
  });

  it("loads a player preview for comparison", async () => {
    getPlayerMergePreview.mockResolvedValueOnce({ id: "p-1", name: "Player" });
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/players/merge?playerId=p-1", {
        headers: { authorization: "Bearer token" },
      }),
      context,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ player: { id: "p-1" } });
  });

  it("rejects malformed or identical player IDs without calling the merge service", async () => {
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/players/merge", {
        method: "POST",
        headers: { authorization: "Bearer token", "content-type": "application/json" },
        body: JSON.stringify({ primaryPlayerId: "same", duplicatePlayerId: "same" }),
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(mergeDuplicatePlayers).not.toHaveBeenCalled();
  });

  it("merges through the owner-guarded service and limits write requests", async () => {
    mergeDuplicatePlayers.mockResolvedValueOnce({ success: true, statsPreserved: { reassignedStats: 2 } });
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/players/merge", {
        method: "POST",
        headers: { authorization: "Bearer token", "content-type": "application/json" },
        body: JSON.stringify({ primaryPlayerId: "p-1", duplicatePlayerId: "p-2" }),
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(checkOrganizerWriteLimit).toHaveBeenCalledOnce();
    expect(mergeDuplicatePlayers).toHaveBeenCalledWith({
      tournamentId: "t-1",
      userId: "user-1",
      primaryPlayerId: "p-1",
      duplicatePlayerId: "p-2",
    });
  });

  it("rejects unauthenticated requests", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce(null);
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/players/merge?q=player"),
      context,
    );

    expect(response.status).toBe(401);
    expect(searchPlayersForMerge).not.toHaveBeenCalled();
  });
});
