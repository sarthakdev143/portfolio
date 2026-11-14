// app/work/[slug]/page.tsx
// A flagship's case study: the long version of its chapter, on a page of its own that
// a search or a shared link can land on. Static, server-rendered, no scenes and no
// check-in: the printed still stands in for the 3D plate, and the copy is
// lib/caseStudies (verified facts only).
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { SITE_CONFIG } from "@/lib/config";
import { CASE_STUDIES, caseStudyFor, caseStudyPath, nextCaseStudy, type CaseSection } from "@/lib/caseStudies";
import { caseStudyJsonLd, serializeJsonLd } from "@/lib/seo";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import { Caps, Headline, Kicker } from "@/components/chapters/Framing";
import RegistrationMark from "@/components/print/RegistrationMark";
import CaseHeader from "@/components/case/CaseHeader";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";

type Props = { params: Promise<{ slug: string }> };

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
    const wide = c.image.width > c.image.height;

    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(caseStudyJsonLd(c)) }} />
            <CaseHeader />
            <main>
                <article className="wrap py-[clamp(56px,8vw,120px)]">
                    <ChapterLabel no={no} name={c.name} meta="Case study" />

                    <div className="mt-10 grid grid-cols-1 gap-y-12 lg:mt-14 lg:grid-cols-12 lg:gap-x-12">
                        <header className={wide ? "lg:col-span-6" : "lg:col-span-7"}>
                            <Kicker text={c.kicker} />
                            <h1 className="t-chapter mt-4">
                                <Headline text={c.headline} />
                            </h1>
                            <p className="t-lede mt-8">{c.lede}</p>
                            {c.links.length > 0 && (
                                <div className="mt-9 flex flex-wrap gap-3">
                                    {c.links.map((l) => (
                                        <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="btn-ink">
                                            {l.label}
                                            <span aria-hidden="true">↗</span>
                                        </a>
                                    ))}
                                </div>
                            )}
                        </header>

                        <figure className={wide ? "lg:col-span-6" : "lg:col-span-5"}>
                            <div className="relative overflow-hidden border-2 border-ink bg-sheet shadow-[8px_8px_0_var(--color-orange)]">
                                <Image
                                    src={c.image.src}
                                    width={c.image.width}
                                    height={c.image.height}
                                    alt={c.image.alt}
                                    priority
                                    sizes="(min-width: 1024px) 45vw, 100vw"
                                    className="h-auto w-full"
                                />
                                <RegistrationMark size={22} className="absolute bottom-4 right-4 text-ink/60" />
                            </div>
                            <figcaption className="t-label mt-4">
                                <Caps text={`Plate ${no} · ${c.name}, printed`} />
                            </figcaption>
                        </figure>
                    </div>

                    <dl className="mt-16 grid grid-cols-1 border-t-2 border-ink sm:grid-cols-2 lg:mt-24 lg:grid-cols-4">
                        {c.facts.map((f) => (
                            <div key={f.label} className="border-b border-rule py-5 sm:pr-6 lg:border-b-0 lg:py-7">
                                <dt className="t-label">{f.label}</dt>
                                <dd className="mt-2 text-[17px] font-semibold leading-snug [text-wrap:pretty]">{f.value}</dd>
                            </div>
                        ))}
                    </dl>

                    <div className="mt-16 grid grid-cols-1 gap-y-14 lg:mt-24 lg:grid-cols-12 lg:gap-x-12">
                        <div className="flex flex-col gap-14 lg:col-span-7 lg:col-start-2">
                            {c.sections.map((s, i) => (
                                <Section key={s.heading} section={s} no={String(i + 1).padStart(2, "0")} />
                            ))}
                        </div>

                        <aside className="lg:col-span-3 lg:col-start-10">
                            <p className="t-label">Stack</p>
                            <ul aria-label="Stack" className="mt-3 flex flex-wrap gap-1.5">
                                {c.stack.map((s) => (
                                    <li key={s} className="chip">
                                        {s}
                                    </li>
                                ))}
                            </ul>
                        </aside>
                    </div>

                    <nav aria-label="More work" className="mt-20 grid gap-6 border-t-2 border-ink pt-10 sm:grid-cols-2 lg:mt-28">
                        <a href={caseStudyPath(next.slug)} className="group block">
                            <span className="t-label">Next case study</span>
                            <span className="t-title mt-3 block group-hover:text-blue">
                                <Caps text={next.name} /> <span aria-hidden="true">→</span>
                            </span>
                        </a>
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load into the home page's own timeline */}
                        <a href="/" className="group block sm:text-right">
                            <span className="t-label">The whole story</span>
                            <span className="t-title mt-3 block group-hover:text-blue">
                                <span aria-hidden="true">←</span> {SITE_CONFIG.name}
                            </span>
                        </a>
                    </nav>
                </article>
            </main>
            <SiteFooter />
            <TerminalHost />
        </>
    );
}

function Section({ section, no }: { section: CaseSection; no: string }) {
    const List = section.list?.ordered ? "ol" : "ul";
    return (
        <section>
            <p className="t-label tabular-nums">{no}</p>
            <h2 className="t-title mt-3">
                <Caps text={section.heading} />
            </h2>
            {section.paragraphs?.map((p) => (
                <p key={p} className="t-body mt-5 max-w-[62ch]">
                    {p}
                </p>
            ))}
            {section.list && (
                <List className="mt-6 flex max-w-[62ch] flex-col gap-3.5">
                    {section.list.items.map((item, i) => (
                        <li key={item} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                            {section.list?.ordered ? (
                                <span className="t-label pt-1 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                            ) : (
                                <span aria-hidden="true" className="mt-[0.55em] h-2.5 w-2.5 bg-orange" />
                            )}
                            <span className="t-body">{item}</span>
                        </li>
                    ))}
                </List>
            )}
        </section>
    );
}
