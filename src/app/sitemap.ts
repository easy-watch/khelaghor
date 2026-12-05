import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://khelaghor-zeta.vercel.app").replace(/\/+$/, "");

  try {
    const tournaments = await db.tournament.findMany({
      where: {
        deletedAt: null,
        status: { in: ["REGISTRATION_OPEN", "ONGOING", "COMPLETED"] },
      },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 10_000,
    });

    return [
      {
        url: appUrl,
        changeFrequency: "weekly",
        priority: 1,
      },
      ...tournaments.map(({ slug, updatedAt }) => ({
        url: `${appUrl}/t/${encodeURIComponent(slug)}`,
        lastModified: updatedAt,
        changeFrequency: "daily" as const,
        priority: 0.7,
      })),
    ];
  } catch (error) {
    reportApiError(error, { route: "/sitemap.xml" });
    return [{ url: appUrl, changeFrequency: "weekly", priority: 1 }];
  }
}
