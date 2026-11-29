// app/opengraph-image.tsx
// The home page's preview card (lib/og draws it): the gold-lit trident from the dive, the
// name, the one line, and what's behind it.
import { SITE_CONFIG } from "@/lib/config";
import { MERGED_COUNT } from "@/lib/merged";
import { HERO } from "@/lib/dive";
import { OG_CONTENT_TYPE, OG_SIZE, seaCard } from "@/lib/og";

export const alt = `${SITE_CONFIG.name}: ${HERO.line}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
    return seaCard({
        beat: 1,
        lead: `${SITE_CONFIG.name}.`,
        line: HERO.line,
        proof: `${MERGED_COUNT} PRs merged upstream · an AI video SaaS · a browser game`,
    });
}
