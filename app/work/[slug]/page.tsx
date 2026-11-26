// app/work/[slug]/page.tsx
// A flagship's case study: the long version of its chapter, on a page of its own that
// a search or a shared link can land on. The cover is the lake at that chapter's hour,
// its architecture lit on the water; the article rises over it on a sheet of fog.
// The copy is lib/caseStudies (verified facts only).
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor, caseStudyPath, diagramFor, nextCaseStudy, type CaseSection } from "@/lib/caseStudies";
import { KIND_LABEL, describe, nodesOf } from "@/lib/schematic";
import { splitAccent } from "@/lib/copy";
import { caseStudyJsonLd, serializeJsonLd } from "@/lib/seo";
import OceanStill from "@/components/ocean/OceanStill";
import { DEPTHS } from "@/components/ocean/depth";
import "./case-deep.css";
import Cased from "@/components/home/Cased";
import Words from "@/components/home/Words";
import CaseMotion from "@/components/case/CaseMotion";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";

type Props = { params: Promise<{ slug: string }> };

/** Real frames of the work, where there's a live thing to frame. */
const MEDIA: Partial<Record<string, { src: string; alt: string; caption: string }>> = {
    downbeat: {
        src: "/work/downbeat-live.jpg",
        alt: "Downbeat's landing page: the headline \u201cCut to the song.\u201d over a dark dotted field, with the song's sections laid out as a bar timeline along the bottom.",
        caption: "The live app, as it opens: the song's structure is the interface.",
    },
};

/** Where on the dive each case study sits. */
const CASE_DEPTH: Partial<Record<string, number>> = {
    "oss-scout": DEPTHS.pair1,
    doomscroller: DEPTHS.pair1,
    downbeat: DEPTHS.more,
    "8x": DEPTHS.experience,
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

export default async function CaseStudyPage({ params }: Props) {
    const c = caseStudyFor((await params).slug);
    if (!c) notFound();
    const no = String(CASE_STUDIES.indexOf(c) + 1).padStart(2, "0");
    const next = nextCaseStudy(c.slug);
    const diagram = diagramFor(c.slug);
    const [lead, accent, tail] = splitAccent(c.headline);
    const leadN = lead.trim().split(/\s+/).filter(Boolean).length;
    const accentN = accent ? accent.trim().split(/\s+/).filter(Boolean).length : 0;
    // "Case study" is what the page is; the kicker keeps only what this one was.
    const kicker = c.kicker.replace(/^Case study · /, "");

    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(caseStudyJsonLd(c)) }} />
            <OceanStill depth={CASE_DEPTH[c.slug] ?? DEPTHS.pair1} />
            <header className="hud case-hud">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load into the home page's own lake */}
                <a href="/" className="hud-mark">
                    {SITE_CONFIG.name}
                </a>
                <span />
                <nav className="hud-nav" aria-label="Site">
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load into the home page's own lake */}
                    <a href="/#index">Index</a>
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load into the home page's own lake */}
                    <a href="/#contact">Contact</a>
                </nav>
            </header>
            <main className="case">
                <section className="case-cover">
                    <div className="case-cover-copy">
                        <p className="kicker rise">
                            {no}
                            <span className="dim">
                                {" / " + String(CASE_STUDIES.length).padStart(2, "0") + " · "}
                                <Cased text={kicker} />
                            </span>
                        </p>
                        <h1 className="title title-xl">
                            <Words text={lead} />
                            {accent && (
                                <>
                                    {/^\s/.test(accent) || /\s$/.test(lead) ? " " : ""}
                                    <em>
                                        <Words text={accent} from={leadN} />
                                    </em>
                                </>
                            )}
                            {tail.trim() && (
                                <>
                                    {/^\s/.test(tail) ? " " : ""}
                                    <Words text={tail} from={leadN + accentN} />
                                </>
                            )}
                        </h1>
                    </div>
                    <p className="cue rise" aria-hidden="true">
                        <span className="cue-line" /> Read
                    </p>
                </section>

                <article className="case-sheet">
                    <div className="case-grid">
                        <div className="case-main">
                            <p className="case-lede case-reveal">{c.lede}</p>
                            {c.links.length > 0 && (
                                <div className="links case-reveal">
                                    {c.links.map((l) => (
                                        <a key={l.href} className="cta" href={l.href} target="_blank" rel="noopener noreferrer" data-scramble-hover="">
                                            {l.label} <span className="arr" aria-hidden="true">↗</span>
                                        </a>
                                    ))}
                                </div>
                            )}
                            <dl className="case-facts case-reveal">
                                {c.facts.map((f) => (
                                    <div key={f.label}>
                                        <dt className="kicker dim">{f.label}</dt>
                                        <dd className="body small">{f.value}</dd>
                                    </div>
                                ))}
                            </dl>
                            {MEDIA[c.slug] && (
                                <figure className="case-shot case-reveal">
                                    <Image
                                        src={MEDIA[c.slug]!.src}
                                        alt={MEDIA[c.slug]!.alt}
                                        width={1440}
                                        height={900}
                                        sizes="(max-width: 860px) 100vw, 60vw"
                                    />
                                    <figcaption className="kicker dim">{MEDIA[c.slug]!.caption}</figcaption>
                                </figure>
                            )}
                            {c.sections.map((s, i) => (
                                <Section key={s.heading} section={s} no={String(i + 1).padStart(2, "0")} />
                            ))}
                        </div>
                        <aside className="case-side case-reveal">
                            <figure className="case-arch">
                                <figcaption className="kicker dim">Architecture · {KIND_LABEL[diagram.kind]}</figcaption>
                                <ol className="case-nodes" aria-label={describe(diagram)}>
                                    {nodesOf(diagram).map((n, i) => (
                                        <li key={`${n.label}-${i}`}>
                                            <span className="kicker dim">{String(i + 1).padStart(2, "0")}</span>
                                            <span className="kicker">{n.label}</span>
                                            {n.sub && <span className="body small dim">{n.sub}</span>}
                                        </li>
                                    ))}
                                </ol>
                                <p className="caption">{diagram.caption}</p>
                            </figure>
                            <div className="case-stack">
                                <p className="kicker dim">Stack</p>
                                <ul className="stack" aria-label="Stack">
                                    {c.stack.map((s) => (
                                        <li key={s}>
                                            <Cased text={s} />
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </aside>
                    </div>

                    <nav aria-label="More work" className="case-next case-reveal">
                        <a href={caseStudyPath(next.slug)} className="case-next-link">
                            <span className="kicker dim">Next case study</span>
                            <span className="title">
                                <Cased text={next.name} /> <span className="arr" aria-hidden="true">→</span>
                            </span>
                        </a>
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load into the home page's own lake */}
                        <a href="/" className="case-home cta" data-scramble-hover="">
                            <span className="arr" aria-hidden="true">←</span> Back to the lake
                        </a>
                    </nav>
                    <SiteFooter />
                </article>
            </main>
            <TerminalHost />
            <CaseMotion />
        </>
    );
}

function Section({ section, no }: { section: CaseSection; no: string }) {
    const List = section.list?.ordered ? "ol" : "ul";
    return (
        <section className="case-section case-reveal">
            <p className="kicker dim">{no}</p>
            <h2 className="case-h2">{section.heading}</h2>
            {section.paragraphs?.map((p) => (
                <p key={p} className="body">
                    {p}
                </p>
            ))}
            {section.list && (
                <List className="case-list">
                    {section.list.items.map((item, i) => (
                        <li key={item}>
                            <span className="kicker dim" aria-hidden="true">
                                {section.list?.ordered ? String(i + 1).padStart(2, "0") : "+"}
                            </span>
                            <span className="body">{item}</span>
                        </li>
                    ))}
                </List>
            )}
        </section>
    );
}
