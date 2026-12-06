import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublicOngoingTournaments, reportApiError } = vi.hoisted(() => ({
  getPublicOngoingTournaments: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/public/public-hub-service", () => ({ getPublicOngoingTournaments }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET } from "./route";

describe("public tournament directory API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns public ongoing tournaments with bounded native-app query options", async () => {
    getPublicOngoingTournaments.mockResolvedValueOnce([{ id: "t1", slug: "cup" }]);
    const request = new NextRequest(
      "https://app.example/api/public/tournaments?q=%20Dhaka%20&limit=500"
    );

    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tournaments: [{ id: "t1", slug: "cup" }],
    });
    expect(getPublicOngoingTournaments).toHaveBeenCalledWith({
      status: "ONGOING",
      query: "Dhaka",
      limit: 60,
    });
    expect(response.headers.get("cache-control")).toContain("s-maxage=15");
  });

  it("supports completed tournaments and caps search length", async () => {
    getPublicOngoingTournaments.mockResolvedValueOnce([]);
    await GET(
      new NextRequest(
        `https://app.example/api/public/tournaments?status=COMPLETED&q=${"x".repeat(100)}&limit=10`
      )
    );

    expect(getPublicOngoingTournaments).toHaveBeenCalledWith({
      status: "COMPLETED",
      query: "x".repeat(80),
      limit: 10,
    });
  });

  it("reports unexpected service failures", async () => {
    const error = new Error("database unavailable");
    getPublicOngoingTournaments.mockRejectedValueOnce(error);

    const response = await GET(
      new NextRequest("https://app.example/api/public/tournaments")
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    });
    expect(reportApiError).toHaveBeenCalledWith(error, {
      route: "/api/public/tournaments",
    });
  });
});
