// app/sitemap.ts → /sitemap.xml: the page and the published resume.
import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
    const lastModified = new Date();
    return [
        { url: SITE_CONFIG.url, lastModified, changeFrequency: "monthly", priority: 1 },
        { url: `${SITE_CONFIG.url}${SITE_CONFIG.resumePath}`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    ];
}
