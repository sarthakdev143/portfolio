// app/work/[slug]/page.tsx
// The long version of each flagship, in the dive's own language: the same water, type and
// chrome as the home page. The cover is the project's frame from the dive (where it has one)
// with its statement rising in as on the dive; below it, the detail as a quiet document.
// Links between pages are full loads, so the browser's view transition carries the frame
// and the name across (components/v2/ui/crossing.ts).
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor, caseStudyPath, diagramFor, nextCaseStudy, type CaseSection } from "@/lib/caseStudies";
import { KIND_LABEL, describe, nodesOf } from "@/lib/schematic";
import { caseStudyJsonLd, serializeJsonLd } from "@/lib/seo";
import { Statement } from "@/components/v2/Statement";
import { Label } from "@/components/v2/ui/Label";
import { Arrow } from "@/components/v2/ui/Arrow";
import CaseEnter from "@/components/v2/CaseEnter";
import Passage from "@/components/v2/ui/Passage";
import { PageLink } from "@/components/v2/ui/PageLink";
import { ServerStatus } from "@/components/v2/ui/ServerStatus";
import { Prefetch } from "@/components/v2/ui/Prefetch";
import { COVERS, COVER_SIZES } from "@/components/v2/ui/covers";
import { ARRIVE_BOOT } from "@/components/v2/ui/crossing";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";
import "../../home.css";
import "./case.css";

const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--v2-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--v2-mono" });

type Props = { params: Promise<{ slug: string }> };

/** Real frames of the work, where there's a live thing to frame. */
const MEDIA: Partial<Record<string, { src: string; alt: string; caption: string }>> = {
    downbeat: {
        src: "/work/downbeat-live.jpg",
        alt: "Downbeat's landing page: the headline “Cut to the song.” over a dark dotted field, with the song's sections laid out as a bar timeline along the bottom.",
        caption: "The live app, as it opens: the song's structure is the interface.",
    },
};

// Only the four flagships have pages; anything else under /work is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
    return CASE_STUDIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const c = caseStudyFor((await params).slug);
    if (!c) return {};
    const path = caseStudyPath(c.slug);
    return {
        title: c.seoTitle,
        description: c.description,
        alternates: { canonical: path },
        openGraph: {
            title: c.seoTitle,
            description: c.description,
            url: path,
            siteName: SITE_CONFIG.name,
            locale: "en_US",
            type: "article",
            authors: [SITE_CONFIG.url],
            // The image is this segment's opengraph-image.tsx.
        },
        twitter: { card: "summary_large_image", title: c.seoTitle, description: c.description },
    };
}

/** "OSS-Scout: an AI agent that *fixes open-source bugs.*" → "An AI agent that fixes open-source bugs." */
function lineOf(headline: string, name: string): string {
    const plain = headline.replace(/\*/g, "").trim();
    const rest = plain.startsWith(name + ":") ? plain.slice(name.length + 1).trim() : plain;
    return rest.charAt(0).toUpperCase() + rest.slice(1);
}

export default async function CaseStudyPage({ params }: Props) {
    const c = caseStudyFor((await params).slug);
    if (!c) notFound();
    const no = String(CASE_STUDIES.indexOf(c) + 1).padStart(2, "0");
    const next = nextCaseStudy(c.slug);
    const diagram = diagramFor(c.slug);
    // "Case study" is what the page is; the label keeps only what this one was.
    const kicker = c.kicker.replace(/^Case study · /, "");
    // The project's frame from the dive, where it has a beat (the others open on open water).
    const cover = COVERS[c.slug];
    // Back to the dive lands on this project's beat, where it has one.
    const back = cover ? `/#${c.slug}` : "/";

    return (
        <div className={`v2 v2-case ${sans.variable} ${mono.variable}`}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(caseStudyJsonLd(c)) }} />
            <header className="v2-case-head">
                <PageLink className="v2-mono v2-link" href="/">
                    ← Sarthak Parulekar
                </PageLink>
                <nav className="v2-case-nav" aria-label="Site">
                    <PageLink className="v2-mono v2-link" href="/about">
                        About
                    </PageLink>
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load: the dive starts from its own beat */}
                    <a className="v2-mono v2-link" href="/#contact">
                        Contact
                    </a>
                    <a className="v2-mono v2-link" href={SITE_CONFIG.resumePath} target="_blank" rel="noopener noreferrer">
                        Résumé ↗
                    </a>
                </nav>
            </header>
            <main>
                <section className={`v2-case-cover${cover ? " has-art" : ""}`} aria-labelledby="case-title">
                    {cover && <Image className="v2-case-art" src={cover} alt="" fill priority sizes={COVER_SIZES} />}
                    {/* The arrival script below starts the entrance before hydration. */}
                    <div className="v2-layer v2-case-layer" data-state="out" data-dir="down" data-fresh="" suppressHydrationWarning>
                        <Label n={no}>— {kicker}</Label>
                        <Statement id="case-title" as="h1" lead={`${c.name}.`} line={lineOf(c.headline, c.name)} />
                    </div>
                    <p className="v2-mono v2-case-cue" aria-hidden="true">
                        <i /> Read
                    </p>
                </section>
                <script dangerouslySetInnerHTML={{ __html: ARRIVE_BOOT }} />

                <article className="v2-case-sheet">
                    <div className="v2-case-grid">
                        <div className="v2-case-main">
                            <p className="v2-case-lede v2-case-reveal">{c.lede}</p>
                            {c.links.length > 0 && (
                                <p className="v2-case-links v2-case-reveal">
                                    {c.links.map((l) => (
                                        <a key={l.href} className="v2-mono v2-link" href={l.href} target="_blank" rel="noopener noreferrer">
                                            {l.label} ↗
                                        </a>
                                    ))}
                                    {c.slug === "unkneel" && <ServerStatus />}
                                </p>
                            )}
                            <dl className="v2-case-facts v2-case-reveal">
                                {c.facts.map((f) => (
                                    <div key={f.label}>
                                        <dt className="v2-mono">{f.label}</dt>
                                        <dd>{f.value}</dd>
                                    </div>
                                ))}
                            </dl>
                            {MEDIA[c.slug] && (
                                <figure className="v2-case-shot v2-case-reveal">
                                    <Image
                                        src={MEDIA[c.slug]!.src}
                                        alt={MEDIA[c.slug]!.alt}
                                        width={1440}
                                        height={900}
                                        sizes="(max-width: 860px) 100vw, 60vw"
                                    />
                                    <figcaption className="v2-mono">{MEDIA[c.slug]!.caption}</figcaption>
                                </figure>
                            )}
                            {c.sections.map((s, i) => (
                                <Section key={s.heading} section={s} no={String(i + 1).padStart(2, "0")} />
                            ))}
                        </div>
                        <aside className="v2-case-side v2-case-reveal">
                            <figure className="v2-case-arch">
                                <figcaption className="v2-mono">Architecture · {KIND_LABEL[diagram.kind]}</figcaption>
                                <ol aria-label={describe(diagram)}>
                                    {nodesOf(diagram).map((n, i) => (
                                        <li key={`${n.label}-${i}`}>
                                            <span className="v2-mono v2-case-n">{String(i + 1).padStart(2, "0")}</span>
                                            <b>{n.label}</b>
                                            {n.sub && <span>{n.sub}</span>}
                                        </li>
                                    ))}
                                </ol>
                                <p className="v2-case-caption">{diagram.caption}</p>
                            </figure>
                            <div className="v2-case-stack">
                                <p className="v2-mono">Stack</p>
                                <ul aria-label="Stack">
                                    {c.stack.map((s) => (
                                        <li key={s}>{s}</li>
                                    ))}
                                </ul>
                            </div>
                        </aside>
                    </div>

                    <nav aria-label="More work" className="v2-case-next v2-case-reveal">
                        <PageLink href={caseStudyPath(next.slug)} className="v2-case-next-link">
                            <span className="v2-mono">Next case study</span>
                            <span className="v2-case-next-name">
                                {next.name} <span aria-hidden="true">→</span>
                            </span>
                        </PageLink>
                        <PageLink href={back} className="v2-mono v2-link v2-go">
                            <Arrow d="w" /> <span className="v2-u">Back to the dive</span>
                        </PageLink>
                    </nav>
                    <div className="v2-foot v2-case-foot">
                        <SiteFooter />
                    </div>
                </article>
            </main>
            <TerminalHost />
            <CaseEnter />
            <Passage at="case" />
            <Prefetch />
        </div>
    );
}

function Section({ section, no }: { section: CaseSection; no: string }) {
    const List = section.list?.ordered ? "ol" : "ul";
    return (
        <section className="v2-case-section v2-case-reveal">
            <p className="v2-mono v2-case-n">{no}</p>
            <h2>{section.heading}</h2>
            {section.paragraphs?.map((p) => (
                <p key={p} className="v2-case-body">
                    {p}
                </p>
            ))}
            {section.list && (
                <List className="v2-case-list">
                    {section.list.items.map((item, i) => (
                        <li key={item}>
                            <span className="v2-mono v2-case-n" aria-hidden="true">
                                {section.list?.ordered ? String(i + 1).padStart(2, "0") : "+"}
                            </span>
                            <span className="v2-case-body">{item}</span>
                        </li>
                    ))}
                </List>
            )}
        </section>
    );
}
