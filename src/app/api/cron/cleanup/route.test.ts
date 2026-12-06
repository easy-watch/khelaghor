import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { deleteMany, updateMany } = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  updateMany: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  db: {
    rateLimitBucket: { deleteMany },
    analyticsEvent: { deleteMany },
    tournamentStaff: { updateMany },
    mobileAuthNonce: { deleteMany },
    mobileSession: { deleteMany },
  },
}));
vi.mock("@prisma/client", () => ({ StaffRole: { SCORER: "SCORER" } }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError: vi.fn() }));

import { GET } from "./route";

describe("/api/cron/cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "a-long-test-cron-secret");
    deleteMany.mockResolvedValue({ count: 0 });
    updateMany.mockResolvedValue({ count: 0 });
  });

  it("requires a valid bearer secret", async () => {
    const response = await GET(new NextRequest("https://app.example/api/cron/cleanup"));
    expect(response.status).toBe(401);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("does not delete OG assets or production rows without a configured secret", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CRON_SECRET", "");
    const response = await GET(
      new NextRequest("https://app.example/api/cron/cleanup", {
        headers: { authorization: "Bearer " },
      })
    );
    expect(response.status).toBe(401);
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("prunes only expired buckets and analytics older than retention window", async () => {
    const response = await GET(
      new NextRequest("https://app.example/api/cron/cleanup", {
        headers: { authorization: "Bearer a-long-test-cron-secret" },
      })
    );

    expect(response.status).toBe(200);
    expect(deleteMany).toHaveBeenCalledTimes(4);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        role: "SCORER",
        userId: null,
        isActive: true,
        pinExpiresAt: { lte: expect.any(Date) },
      },
      data: { isActive: false, scorerPinHash: null, pinTokenHash: null },
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: expect.any(Date) } },
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: expect.any(Date) } },
    });
    const payload = await response.json();
    expect(payload.success).toBe(true);
    expect(payload.deleted.expiredScorerLinks).toBe(0);
    expect(payload.deleted.expiredNonces).toBe(0);
    expect(payload.deleted.staleMobileSessions).toBe(0);
  });
});
