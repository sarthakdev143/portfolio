// app/sitemap.ts → /sitemap.xml: the home page, /about, the case studies and the published resume.
import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyPath } from "@/lib/caseStudies";

export default function sitemap(): MetadataRoute.Sitemap {
    const lastModified = new Date();
    return [
        { url: SITE_CONFIG.url, lastModified, changeFrequency: "monthly", priority: 1 },
        { url: `${SITE_CONFIG.url}/about`, lastModified, changeFrequency: "monthly", priority: 0.7 },
        ...CASE_STUDIES.map((c) => ({
            url: `${SITE_CONFIG.url}${caseStudyPath(c.slug)}`,
            lastModified,
            changeFrequency: "monthly" as const,
            priority: 0.8,
        })),
        { url: `${SITE_CONFIG.url}${SITE_CONFIG.resumePath}`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    ];
}
