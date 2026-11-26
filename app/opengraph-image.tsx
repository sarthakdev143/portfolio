// app/opengraph-image.tsx
// The home page's preview card (lib/og draws it): the lake at dawn, the name on the horizon.
import { SITE_CONFIG } from "@/lib/config";
import { OPENING_COPY } from "@/lib/copy";
import { OG_CONTENT_TYPE, OG_SIZE, lakeCard } from "@/lib/og";

const h = OPENING_COPY.headline;
const LINE = `${h.lines.join(" ")} ${h.accent}${h.end}`;

export const alt = `${SITE_CONFIG.name}: ${LINE}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
    return lakeCard({ word: "SARTHAK", line: LINE, proof: OPENING_COPY.proof[1] });
}
