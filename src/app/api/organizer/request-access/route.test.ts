import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, findUnique, updateMany, checkOrganizerWriteLimit } = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({
  db: { user: { findUnique, updateMany } },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({
  checkOrganizerWriteLimit,
}));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError: vi.fn() }));

import { POST } from "./route";

describe("organizer request-access endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ user: { id: "organizer-1", email: "organizer@example.com" } });
    checkOrganizerWriteLimit.mockResolvedValue(null);
    updateMany.mockResolvedValue({ count: 1 });
  });

  it("persists one pending request for a signed-in unapproved organizer", async () => {
    findUnique.mockResolvedValue({
      id: "organizer-1",
      email: "organizer@example.com",
      name: "Organizer",
      canCreateTournament: false,
      accessRequestedAt: null,
    });

    const response = await POST(
      new NextRequest("https://app.example/api/organizer/request-access", {
        method: "POST",
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      requested: true,
      alreadyApproved: false,
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: "organizer-1",
        canCreateTournament: false,
        accessRequestedAt: null,
      },
      data: { accessRequestedAt: expect.any(Date) },
    });
  });

  it("does not create an access request for an already-approved organizer", async () => {
    findUnique.mockResolvedValue({
      id: "organizer-1",
      email: "organizer@example.com",
      name: "Organizer",
      canCreateTournament: true,
      accessRequestedAt: null,
    });

    const response = await POST(
      new NextRequest("https://app.example/api/organizer/request-access", {
        method: "POST",
      })
    );

    expect(await response.json()).toEqual({
      requested: true,
      alreadyApproved: true,
    });
    expect(updateMany).not.toHaveBeenCalled();
  });
});
