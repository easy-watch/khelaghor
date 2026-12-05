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

import { checkOrganizerWriteLimit } from "./organizer-write-limit";

const allowed = {
  success: true,
  limit: 240,
  remaining: 239,
  resetMs: 3_600_000,
  headers: {},
};

describe("checkOrganizerWriteLimit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkAsync.mockResolvedValue(allowed);
  });

  it("checks both user and trusted client IP buckets", async () => {
    const request = new NextRequest("https://app.example/api/tournaments", {
      headers: { "x-vercel-forwarded-for": "192.0.2.20" },
    });
    await expect(checkOrganizerWriteLimit(request, "user-1")).resolves.toBeNull();
    expect(checkAsync).toHaveBeenNthCalledWith(1, "organizer-write:user:user-1", expect.any(Object));
    expect(checkAsync).toHaveBeenNthCalledWith(2, "organizer-write:ip:192.0.2.20", expect.any(Object));
  });

  it("returns a 429 response with retry headers when either bucket is exhausted", async () => {
    checkAsync.mockResolvedValueOnce({ ...allowed, success: false, headers: { "Retry-After": "30" } });
    const response = await checkOrganizerWriteLimit(
      new NextRequest("https://app.example/api/tournaments"),
      "user-1"
    );
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("30");
    expect(await response?.json()).toMatchObject({ code: "RATE_LIMITED" });
  });
});
