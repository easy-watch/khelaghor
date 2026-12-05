import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkAsync } = vi.hoisted(() => ({ checkAsync: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimiter: { checkAsync },
  RATE_LIMIT_PRESETS: {
    ORGANIZER_WRITE_USER: { limit: 240, windowMs: 3_600_000 },
    ORGANIZER_WRITE_IP: { limit: 1200, windowMs: 3_600_000 },
  },
}));

import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { POST as createTournament } from "@/app/api/tournaments/route";
import { PATCH as updateTournament } from "@/app/api/tournaments/[id]/route";
import { PATCH as scheduleMatch } from "@/app/api/tournaments/[id]/matches/[matchId]/route";
import { POST as createScorerLink } from "@/app/api/tournaments/[id]/scorer-links/route";
import { POST as presignUpload } from "@/app/api/upload/presign/route";

vi.mock("@/auth", () => ({
  auth: vi.fn().mockResolvedValue({ user: { id: "organizer-1" } }),
}));
vi.mock("@/lib/tournament/tournament-service", () => ({
  createTournament: vi.fn(),
  updateTournament: vi.fn(),
  softDeleteTournament: vi.fn(),
  TournamentServiceError: class TournamentServiceError extends Error {},
}));
vi.mock("@/lib/fixture/fixture-service", () => ({
  updateMatchSchedule: vi.fn(),
  recordWalkover: vi.fn(),
  FixtureServiceError: class FixtureServiceError extends Error {},
}));
vi.mock("@/lib/auth/scorer-pin-service", () => ({
  createScorerPinLink: vi.fn(),
  listScorerPinLinks: vi.fn(),
  ScorerPinError: class ScorerPinError extends Error {},
}));
vi.mock("@/lib/storage/og-presign", () => ({
  handleMatchOgPresign: vi.fn(),
}));

const allowed = {
  success: true,
  limit: 240,
  remaining: 239,
  resetMs: 3_600_000,
  headers: {},
};

beforeEach(() => {
  vi.clearAllMocks();
  checkAsync.mockResolvedValue(allowed);
});

describe("organizer write limits", () => {
  it("checks user and trusted IP buckets for signed-in organizer accounts", async () => {
    const response = await checkOrganizerWriteLimit(
      new NextRequest("https://app.example/api/tournaments", {
        headers: { "x-vercel-forwarded-for": "192.0.2.20" },
      }),
      "user-1"
    );
    expect(response).toBeNull();
    expect(checkAsync).toHaveBeenNthCalledWith(1, "organizer-write:user:user-1", expect.any(Object));
    expect(checkAsync).toHaveBeenNthCalledWith(2, "organizer-write:ip:192.0.2.20", expect.any(Object));
  });

  it("still checks the IP bucket for scorer-cookie-only writes", async () => {
    await expect(
      checkOrganizerWriteLimit(
        new NextRequest("https://app.example/api/upload/presign"),
        null
      )
    ).resolves.toBeNull();
    expect(checkAsync).toHaveBeenCalledTimes(1);
    expect(checkAsync).toHaveBeenCalledWith(
      expect.stringMatching(/^organizer-write:ip:/),
      expect.any(Object)
    );
  });

  it("returns a 429 with retry headers when a bucket is exhausted", async () => {
    checkAsync.mockResolvedValueOnce({ ...allowed, success: false, headers: { "Retry-After": "30" } });
    const response = await checkOrganizerWriteLimit(
      new NextRequest("https://app.example/api/tournaments"),
      "user-1"
    );
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("30");
    expect(await response?.json()).toMatchObject({ code: "RATE_LIMITED" });
  });

  it.each([
    ["tournament create", () => createTournament(new NextRequest("https://app.example/api/tournaments", { method: "POST", body: JSON.stringify({ name: "Cup" }) }))],
    ["tournament update", () => updateTournament(new NextRequest("https://app.example/api/tournaments/t1", { method: "PATCH", body: JSON.stringify({ name: "Cup" }) }), { params: Promise.resolve({ id: "t1" }) })],
    ["match schedule", () => scheduleMatch(new NextRequest("https://app.example/api/tournaments/t1/matches/m1", { method: "PATCH", body: JSON.stringify({ scheduledAt: "2026-12-06T12:00:00.000Z" }) }), { params: Promise.resolve({ id: "t1", matchId: "m1" }) })],
    ["scorer link create", () => createScorerLink(new NextRequest("https://app.example/api/tournaments/t1/scorer-links", { method: "POST", body: JSON.stringify({ label: "Scorer" }) }), { params: Promise.resolve({ id: "t1" }) })],
    ["upload presign", () => presignUpload(new NextRequest("https://app.example/api/upload/presign", { method: "POST", body: JSON.stringify({ tournamentId: "t1", matchId: "m1" }) }))],
  ])("checks the shared write limit before %s reaches service work", async (_name, invoke) => {
    checkAsync.mockResolvedValueOnce({ ...allowed, success: false, headers: { "Retry-After": "30" } });
    const response = await invoke();
    expect(response.status).toBe(429);
    expect(checkAsync).toHaveBeenCalledTimes(2);
  });
});
