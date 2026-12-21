import type { MetadataRoute } from "next";

const BASE = "https://rental-guarantee-stellar.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/faq`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/how-to-fund`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/treasury`, lastModified: now, changeFrequency: "daily", priority: 0.6 },
    { url: `${BASE}/login`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${BASE}/register`, lastModified: now, changeFrequency: "yearly", priority: 0.5 },
  ];
}
