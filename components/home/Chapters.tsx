// components/home/Chapters.tsx
// The page's words, chapter by chapter, set into the bottom of each frame the way a
// title card sits in a film: a line of context, a title, one action. Everything longer
// lives on the case studies. The tall sections hold their words (sticky) while the
// lake moves; the lake marks a section [data-in] when it arrives, and the words rise.
import { EXPERIENCE_DATA, PROJECTS, type Project } from "@/lib/config";
import { CASE_STUDIES, caseStudyPath } from "@/lib/caseStudies";
import { OPENING_COPY, splitAccent } from "@/lib/copy";
import RainCounter from "./RainCounter";
import Words from "./Words";
import Cased from "./Cased";

export function Hero() {
    const h = OPENING_COPY.headline;
    const lead = h.lines.join(" ");
    return (
        <section id="top" data-chapter="hero" className="ch ch-hero">
            <div className="ch-stick">
                <h1 className="sr-only">Sarthak Parulekar, full-stack &amp; AI engineer</h1>
                <div className="frame">
                    <p className="kicker rise" data-scramble="">
                        Full-stack &amp; AI engineer — Indore
                    </p>
                    <p className="hero-line">
                        <Words text={lead} />{" "}
                        <em>
                            <Words text={`${h.accent}${h.end}`} from={lead.split(" ").length} />
                        </em>
                    </p>
                </div>
                <p className="cue rise" aria-hidden="true">
                    <span className="cue-line" />
                    Scroll
                </p>
                <p className="fallback-word" aria-hidden="true">
                    Sarthak
                </p>
            </div>
        </section>
    );
}

export function EightX() {
    const job = EXPERIENCE_DATA[0];
    const cs = CASE_STUDIES.find((c) => c.slug === "8x")!;
    const [a, b] = splitAccent(cs.headline.replace(/^8x: /, ""));
    const days = Number(job.metrics?.find((m) => m.label === "Days")?.value);
    return (
        <section id="work" data-chapter="8x" className="ch ch-tall">
            <div className="ch-stick">
                <div className="frame">
                    <p className="kicker rise" data-scramble="">
                        <Cased text={`8x — ${job.role}, 2026`} />
                    </p>
                    <h2 className="title title-xl">
                        <Words text={a.trim()} /> <em>{b && <Words text={b} from={a.trim().split(" ").length} />}</em>
                    </h2>
                    <div className="links rise">
                        <a className="cta" href={caseStudyPath("8x")} data-scramble-hover="">
                            Case study <span className="arr" aria-hidden="true">→</span>
                        </a>
                    </div>
                </div>
                <RainCounter days={days} />
                <p className="fallback-word" aria-hidden="true">
                    273
                </p>
            </div>
        </section>
    );
}

export function Flagship({ slug }: { slug: "downbeat" | "doomscroller" | "oss-scout" }) {
    const p = PROJECTS.find((x) => x.slug === slug) as Project;
    const cs = CASE_STUDIES.find((c) => c.slug === slug)!;
    const live = p.link.includes("vercel.app");
    const tagline = p.tagline.charAt(0) + p.tagline.slice(1).toLowerCase();
    return (
        <section id={slug} data-chapter={slug} className="ch ch-tall">
            <div className="ch-stick">
                <div className="frame">
                    <p className="kicker rise" data-scramble="">
                        {tagline}
                    </p>
                    {/* Sized to the frame by its length, so a long name never runs into the lake's word. */}
                    <h2 className="title title-xl title-fit" style={{ "--chars": cs.name.length } as React.CSSProperties}>
                        <Words text={cs.name} />
                    </h2>
                    <div className="links rise">
                        <a className="cta" href={caseStudyPath(slug)} data-scramble-hover="">
                            Case study <span className="arr" aria-hidden="true">→</span>
                        </a>
                        <a className="cta cta-quiet" href={p.link} target="_blank" rel="noopener noreferrer" data-scramble-hover="">
                            {live ? "Live app" : "Source"} <span className="arr" aria-hidden="true">↗</span>
                        </a>
                    </div>
                </div>
                <p className="fallback-word" aria-hidden="true">
                    {cs.name}
                </p>
            </div>
        </section>
    );
}
