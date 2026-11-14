// A case study's preview card: the site's printed card with the project's own lines.
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor } from "@/lib/caseStudies";
import { OG_CONTENT_TYPE, OG_SIZE, printedCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = `A case study by ${SITE_CONFIG.name}`;

export function generateStaticParams() {
    return CASE_STUDIES.map((c) => ({ slug: c.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
    const c = caseStudyFor((await params).slug) ?? CASE_STUDIES[0];
    return printedCard(c.card);
}
