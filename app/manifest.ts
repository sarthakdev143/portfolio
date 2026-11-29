// app/manifest.ts
// The web app manifest: the site's name, colours and icons when it's saved to a phone's
// home screen or shown by the browser.
import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/config";
import { HERO } from "@/lib/dive";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: `${SITE_CONFIG.name} · ${HERO.role}`,
        short_name: SITE_CONFIG.name.split(" ")[0],
        description: HERO.line,
        start_url: "/",
        display: "browser",
        background_color: "#031019",
        theme_color: "#031019",
        icons: [
            { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
            { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
        ],
    };
}
