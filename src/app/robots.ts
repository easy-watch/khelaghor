import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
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
