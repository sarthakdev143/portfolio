// app/opengraph-image.tsx
// The home page's preview card (lib/og prints it).
import { SITE_CONFIG } from "@/lib/config";
import { OG_CONTENT_TYPE, OG_SIZE, printedCard } from "@/lib/og";

export const alt = `${SITE_CONFIG.name}: I build things that run themselves.`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
    return printedCard({
        line1: "I BUILD THINGS THAT",
        line2: "run themselves.",
        proof: "Four startups in, still shipping.",
    });
}
