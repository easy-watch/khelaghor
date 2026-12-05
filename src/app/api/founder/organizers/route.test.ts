import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, findMany, findUnique, update, checkOrganizerWriteLimit } = vi.hoisted(() => ({
  auth: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({
  db: { user: { findMany, findUnique, update } },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({
  checkOrganizerWriteLimit,
}));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError: vi.fn() }));

import { GET, POST } from "./route";

describe("founder organizer permissions endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("FOUNDER_EMAILS", "founder@example.com");
    auth.mockResolvedValue({
      user: { id: "founder-1", email: "founder@example.com" },
    });
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("returns pending access requests separately from unrequested candidates", async () => {
    const approved = [{ id: "approved-1", email: "approved@example.com" }];
    const requests = [{ id: "request-1", email: "request@example.com" }];
    const candidates = [{ id: "candidate-1", email: "candidate@example.com" }];
    findMany
      .mockResolvedValueOnce(approved)
      .mockResolvedValueOnce(requests)
      .mockResolvedValueOnce(candidates);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      users: approved,
      requests,
      candidates,
    });
    expect(findMany).toHaveBeenNthCalledWith(2, {
      where: {
        canCreateTournament: false,
        accessRequestedAt: { not: null },
        email: { not: null },
      },
      select: {
        id: true,
        email: true,
        name: true,
        canCreateTournament: true,
        accessRequestedAt: true,
      },
      orderBy: { accessRequestedAt: "asc" },
    });
    expect(findMany).toHaveBeenNthCalledWith(3, {
      where: {
        canCreateTournament: false,
        accessRequestedAt: null,
        email: { not: null },
      },
      select: {
        id: true,
        email: true,
        name: true,
        canCreateTournament: true,
        accessRequestedAt: true,
      },
      orderBy: { email: "asc" },
      take: 100,
    });
  });

  it("clears the pending request when founder grants access", async () => {
    findUnique.mockResolvedValue({
      id: "request-1",
      email: "request@example.com",
      name: "Requester",
    });
    update.mockResolvedValue({
      id: "request-1",
      email: "request@example.com",
      name: "Requester",
      canCreateTournament: true,
      accessRequestedAt: null,
    });

    const response = await POST(
      new NextRequest("https://app.example/api/founder/organizers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "request@example.com",
          canCreateTournament: true,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(update).toHaveBeenCalledWith({
      where: { id: "request-1" },
      data: { canCreateTournament: true, accessRequestedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        canCreateTournament: true,
        accessRequestedAt: true,
      },
    });
  });
});
