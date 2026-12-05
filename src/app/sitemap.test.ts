import { afterEach, describe, expect, it, vi } from "vitest";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { tournament: { findMany } } }));
vi.mock("next/server", () => ({ connection: vi.fn() }));

import sitemap from "./sitemap";
import robots from "./robots";

describe("public SEO metadata routes", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lists only public tournament statuses and uses the canonical app URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.test/");
    findMany.mockResolvedValueOnce([
      { slug: "public-cup", updatedAt: new Date("2026-12-01T00:00:00Z") },
    ]);

    const entries = await sitemap();
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        deletedAt: null,
        status: { in: ["REGISTRATION_OPEN", "ONGOING", "COMPLETED"] },
      },
    }));
    expect(entries.map((entry) => entry.url)).toEqual([
      "https://example.test",
      "https://example.test/t/public-cup",
    ]);
  });

  it("publishes sitemap URL in robots metadata", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.test/");
    expect(robots().sitemap).toBe("https://example.test/sitemap.xml");
  });
});
