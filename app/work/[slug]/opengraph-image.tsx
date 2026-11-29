// app/work/[slug]/opengraph-image.tsx
// A case study's preview card: the frame of its own beat in the dive (8x, the tunnel of
// where I've worked; Downbeat, the surface), its name and headline, its proof.
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor } from "@/lib/caseStudies";
import { splitAccent } from "@/lib/copy";
import { OG_CONTENT_TYPE, OG_SIZE, seaCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = `A case study by ${SITE_CONFIG.name}`;

/** Each case study's beat in the dive. */
const BEAT: Record<string, number> = { "oss-scout": 2, doomscroller: 3, unkneel: 4, "8x": 5, downbeat: 0 };

export function generateStaticParams() {
    return CASE_STUDIES.map((c) => ({ slug: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
    const c = caseStudyFor((await params).slug) ?? CASE_STUDIES[0];
    // "Unkneel: a 12-player shooter you *join from a link.*" → "A 12-player shooter you join from a link."
    const full = splitAccent(c.headline).join("");
    const headline = full.startsWith(`${c.name}: `) ? full.slice(c.name.length + 2) : full;
    const line = headline.charAt(0).toUpperCase() + headline.slice(1);
    return seaCard({ beat: BEAT[c.slug] ?? 1, lead: `${c.name}.`, line, proof: c.card.proof });
}
