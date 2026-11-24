import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/t/", "/m/", "/privacy", "/terms"],
        disallow: ["/squad/", "/organizer/", "/api/", "/spike/"],
      },
    ],
  };
}
