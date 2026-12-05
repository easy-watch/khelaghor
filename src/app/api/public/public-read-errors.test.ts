import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { reportApiError } = vi.hoisted(() => ({ reportApiError: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: {
    tournament: { findUnique: vi.fn() },
    match: { findUnique: vi.fn(), findFirst: vi.fn() },
  },
}));
vi.mock("@/lib/public/public-hub-service", () => ({
  getPublicLiveMatchState: vi.fn(),
}));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET as getTournament } from "./tournaments/[slug]/route";
import { GET as getMatch } from "./matches/[id]/route";
import { GET as getLiveMatch } from "./matches/[id]/live/route";

async function expectInternalError(response: Response, route: string) {
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: "Internal server error",
    code: "INTERNAL_ERROR",
  });
  expect(reportApiError).toHaveBeenCalledWith(
    expect.any(Error),
    { route }
  );
}

describe("public read API error reporting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports unexpected tournament lookup failures", async () => {
    await expectInternalError(
      await getTournament(
        new NextRequest("https://app.example/api/public/tournaments/example"),
        { params: Promise.reject(new Error("parameter resolution failed")) }
      ),
      "/api/public/tournaments/[slug]"
    );
  });

  it("reports unexpected match lookup failures", async () => {
    await expectInternalError(
      await getMatch(new NextRequest("https://app.example/api/public/matches/id"), {
        params: Promise.reject(new Error("parameter resolution failed")),
      }),
      "/api/public/matches/[id]"
    );
  });

  it("reports unexpected live-match failures", async () => {
    await expectInternalError(
      await getLiveMatch(
        new NextRequest("https://app.example/api/public/matches/id/live"),
        { params: Promise.reject(new Error("parameter resolution failed")) }
      ),
      "/api/public/matches/[id]/live"
    );
  });
});
