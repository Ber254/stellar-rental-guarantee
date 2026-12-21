import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/contracts", "/notifications", "/profile", "/api/"],
      },
    ],
    sitemap: "https://rental-guarantee-stellar.vercel.app/sitemap.xml",
  };
}
