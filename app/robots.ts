// app/robots.ts → /robots.txt. Everything is crawlable except the check-in endpoint.
import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
    return {
        rules: { userAgent: "*", allow: "/", disallow: "/api/" },
        sitemap: `${SITE_CONFIG.url}/sitemap.xml`,
    };
}
