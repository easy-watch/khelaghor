import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://khelaghor-zeta.vercel.app").replace(/\/+$/, "");
  return {
    sitemap: `${appUrl}/sitemap.xml`,
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/tournaments",
          "/t/",
          "/m/",
          "/privacy",
          "/terms",
          "/googleca28fa3f12ab6abe.html",
        ],
        disallow: ["/squad/", "/organizer/", "/api/", "/spike/", "/p/", "/join/"],
      },
    ],
  };
}
