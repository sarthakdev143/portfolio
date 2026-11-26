// components/home/Chapters.tsx
// The page's words, chapter by chapter, over the lake. Each <section data-chapter> is
// one stretch of the day (components/world/chapters.ts); the tall ones hold their copy
// in place (sticky) while the lake does the moving.
import { EXPERIENCE_DATA, PROJECTS, SITE_CONFIG, type Project } from "@/lib/config";
import { CASE_STUDIES, caseStudyPath } from "@/lib/caseStudies";
import { OPENING_COPY, splitAccent } from "@/lib/copy";
import { CHAPTERS, type ChapterId } from "@/components/world/chapters";
import RainCounter from "./RainCounter";
import Cased from "./Cased";

const pad = (n: number) => String(n).padStart(2, "0");
const no = (id: ChapterId) => pad(CHAPTERS.findIndex((c) => c.id === id) + 1);
const TOTAL = pad(CHAPTERS.length);
const tone = (id: ChapterId) => CHAPTERS.find((c) => c.id === id)?.tone ?? "light";

/** A case-study headline with its *accent* set apart. */
function Accent({ text }: { text: string }) {
    const [a, b, c] = splitAccent(text);
    return (
        <>
            {a}
            {b && <em>{b}</em>}
            {c}
        </>
    );
}

export function Hero() {
    const h = OPENING_COPY.headline;
    return (
        <section id="top" data-chapter="hero" data-tone={tone("hero")} className="ch ch-hero">
            <div className="ch-stick">
                <div className="hero-copy">
                    <h1 className="kicker">
                        {SITE_CONFIG.name} <span className="dim">— Full-stack &amp; AI engineer, Indore</span>
                    </h1>
                    <p className="hero-line">
                        {h.lines.join(" ")} <em>{h.accent}</em>
                        {h.end}
                    </p>
                    <p className="kicker dim">{OPENING_COPY.proof[1]}</p>
                </div>
                <p className="hero-cue kicker" aria-hidden="true">
                    <span className="cue-line" /> Scroll · the drop falls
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
    const langs = job.metrics?.find((m) => m.label === "Creator languages")?.value;
    const days = job.metrics?.find((m) => m.label === "Days")?.value;
    return (
        <section id="work" data-chapter="8x" data-tone={tone("8x")} className="ch ch-tall">
            <div className="ch-stick">
                <div className="panel">
                    <p className="kicker">
                        {no("8x")}{" "}
                        <span className="dim">
                            <Cased text={"/ " + TOTAL + " — Experience · " + job.company + " · Oct–Nov 2026"} />
                        </span>
                    </p>
                    <h2 className="title">
                        <Accent text={cs.headline.replace(/^8x: /, "")} />
                    </h2>
                    <p className="body">{cs.lede}</p>
                    <p className="body dim">
                        From an email inbox to Intercom-style support: a chat SDK, a multilingual help center, and Gemini drafts grounded in the
                        thread, with the evidence beside every draft.
                    </p>
                    <ul className="facts">
                        <li>
                            <span className="dim">Role</span> {job.role}, {job.location.toLowerCase()}
                        </li>
                        <li>
                            <span className="dim">Shipped in</span> {days} days
                        </li>
                        <li>
                            <span className="dim">Creator languages</span> {langs}
                        </li>
                    </ul>
                    <a className="cta" href={caseStudyPath("8x")}>
                        Read the case study <span aria-hidden="true">→</span>
                    </a>
                </div>
                <RainCounter days={Number(days)} />
                <p className="fallback-word" aria-hidden="true">
                    273
                </p>
            </div>
        </section>
    );
}

const FLAGSHIP_NOTE: Partial<Record<string, string>> = {
    downbeat: "With sound on, the lanterns keep time with Beyond the Hours, my own track at 128 BPM: the demo song Downbeat cuts to.",
};

export function Flagship({ slug }: { slug: "downbeat" | "doomscroller" | "oss-scout" }) {
    const p = PROJECTS.find((x) => x.slug === slug) as Project;
    const cs = CASE_STUDIES.find((c) => c.slug === slug)!;
    const live = p.link.includes("vercel.app");
    const note = FLAGSHIP_NOTE[slug];
    return (
        <section id={slug} data-chapter={slug} data-tone={tone(slug)} className="ch ch-tall">
            <div className="ch-stick">
                <div className="panel">
                    <p className="kicker">
                        {no(slug)} <span className="dim">/ {TOTAL} — Flagship · {p.tagline.toLowerCase()}</span>
                    </p>
                    {/* Sized to the panel by its length, so a long name never runs into the lake's word. */}
                    <h2 className="title title-xl title-fit" style={{ "--chars": cs.name.length } as React.CSSProperties}>
                        {cs.name}
                    </h2>
                    <p className="body">{p.hook}</p>
                    <p className="caption">
                        <span className="cross" aria-hidden="true" />
                        {p.diagram.caption}
                    </p>
                    <ul className="stack" aria-label="Built with">
                        {p.tech.map((t) => (
                            <li key={t}>
                                <Cased text={t} />
                            </li>
                        ))}
                    </ul>
                    {note && <p className="body dim small">{note}</p>}
                    <div className="links">
                        <a className="cta" href={caseStudyPath(slug)}>
                            Case study <span aria-hidden="true">→</span>
                        </a>
                        <a className="cta cta-quiet" href={p.link} target="_blank" rel="noopener noreferrer">
                            {live ? "Open the live app" : "Read the source"} <span aria-hidden="true">↗</span>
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
