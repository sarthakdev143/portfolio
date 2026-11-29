// app/opengraph-image.tsx
// The home page's preview card (lib/og draws it): the name at the surface, the one line.
import { SITE_CONFIG } from "@/lib/config";
import { MERGED_COUNT } from "@/lib/merged";
import { HERO } from "@/lib/dive";
import { OG_CONTENT_TYPE, OG_SIZE, lakeCard } from "@/lib/og";

const LINE = HERO.line;

export const alt = `${SITE_CONFIG.name}: ${LINE}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
    return lakeCard({ word: "SARTHAK", line: LINE, proof: `${MERGED_COUNT} PRs merged · 2 YouTube channels · a browser game` });
}
