// A case study's preview card: the lake at dawn with the project's name on the horizon.
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor } from "@/lib/caseStudies";
import { splitAccent } from "@/lib/copy";
import { OG_CONTENT_TYPE, OG_SIZE, lakeCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = `A case study by ${SITE_CONFIG.name}`;

export function generateStaticParams() {
    return CASE_STUDIES.map((c) => ({ slug: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
    const c = caseStudyFor((await params).slug) ?? CASE_STUDIES[0];
    // Brand casing: "8x" stands as written; the others in capitals.
    const word = c.slug === "8x" ? c.name : c.name.toUpperCase();
    return lakeCard({ word, line: splitAccent(c.headline).join(""), proof: c.card.proof });
}
