// app/about/page.tsx
// Everything the dive leaves out, on one quiet page: who Sarthak is, where he's worked,
// what he works with, the other things he's built, and the code merged upstream. Plain
// HTML, set in the dive's type, for people who want the detail and for search engines.
import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import { ABOUT, FEATURED, JOBS, MERGED, MORE_WORK, SKILLS } from "@/lib/dive";
import { SITE_CONFIG } from "@/lib/config";
import { PageLink } from "@/components/v2/ui/PageLink";
import { Prefetch } from "@/components/v2/ui/Prefetch";
import { ServerStatus } from "@/components/v2/ui/ServerStatus";
import "../home.css";
import "./about.css";

const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--v2-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--v2-mono" });

export const metadata: Metadata = {
    title: "About · Sarthak Parulekar",
    description: "Sarthak Parulekar: experience, top projects, skills, other work, and code merged into Apache, OWASP and Kornia.",
    alternates: { canonical: "/about" },
};

export default function About() {
    return (
        <div className={`v2 v2-about ${sans.variable} ${mono.variable}`}>
            <header className="v2-about-head">
                <PageLink className="v2-mono v2-link" href="/">
                    ← Sarthak Parulekar
                </PageLink>
                <a className="v2-mono v2-link" href={SITE_CONFIG.resumePath} target="_blank" rel="noopener noreferrer">
                    Résumé ↗
                </a>
            </header>
            <main className="v2-about-main">
                <section aria-labelledby="about-title">
                    <p className="v2-mono v2-about-kicker">About</p>
                    <h1 id="about-title" className="v2-about-title">
                        {ABOUT.title}
                    </h1>
                    {ABOUT.lines.map((l) => (
                        <p key={l} className="v2-about-lede">
                            {l}
                        </p>
                    ))}
                </section>

                <section aria-labelledby="exp-title">
                    <h2 id="exp-title" className="v2-mono v2-about-kicker">
                        Experience
                    </h2>
                    <ol className="v2-about-list">
                        {JOBS.map((j) => (
                            <li key={j.company + j.period}>
                                <p className="v2-about-row">
                                    <b>{j.role}</b> <span>{j.company}</span>
                                    <time className="v2-mono">{j.period}</time>
                                </p>
                                <p className="v2-about-body">{j.line}</p>
                            </li>
                        ))}
                    </ol>
                </section>

                <section aria-labelledby="top-title">
                    <h2 id="top-title" className="v2-mono v2-about-kicker">
                        Top projects
                    </h2>
                    <ul className="v2-about-list">
                        {FEATURED.map((f) => (
                            <li key={f.id}>
                                <p className="v2-about-row">
                                    <b>{f.name}</b> <span>{f.kind}</span>
                                </p>
                                <p className="v2-about-body">{f.what}</p>
                                <p className="v2-mono v2-about-proof">{f.proof.join(" · ")}</p>
                                <p className="v2-about-links">
                                    {f.links.map((l) => {
                                        const out = l.href.startsWith("http");
                                        return (
                                            <a key={l.href} href={l.href} {...(out ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                                                {l.label} {out ? "↗" : "→"}
                                            </a>
                                        );
                                    })}
                                    {f.id === "unkneel" && <ServerStatus />}
                                </p>
                                <p className="v2-mono v2-about-tech">{f.tech.join(" · ")}</p>
                            </li>
                        ))}
                    </ul>
                </section>

                <section aria-labelledby="work-title">
                    <h2 id="work-title" className="v2-mono v2-about-kicker">
                        More work
                    </h2>
                    <ul className="v2-about-list">
                        {MORE_WORK.map((w) => (
                            <li key={w.name}>
                                <p className="v2-about-row">
                                    <a href={w.href} {...(w.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                                        <b>{w.name}</b> {w.href.startsWith("http") ? "↗" : "→"}
                                    </a>
                                </p>
                                <p className="v2-about-body">{w.what}</p>
                            </li>
                        ))}
                    </ul>
                </section>

                <section aria-labelledby="merged-title">
                    <h2 id="merged-title" className="v2-mono v2-about-kicker">
                        Code merged upstream
                    </h2>
                    <ul className="v2-about-list">
                        {MERGED.map((m) => (
                            <li key={m.href}>
                                <p className="v2-about-row">
                                    <b>{m.org}</b> <span>{m.repo}</span>
                                    <span className="v2-mono">{m.stars}★</span>
                                </p>
                                <p className="v2-about-body">
                                    <a href={m.href} target="_blank" rel="noopener noreferrer">
                                        {m.title} ↗
                                    </a>{" "}
                                    · merged by {m.mergedBy}, {m.merged}
                                </p>
                            </li>
                        ))}
                    </ul>
                </section>

                <section aria-labelledby="skills-title">
                    <h2 id="skills-title" className="v2-mono v2-about-kicker">
                        Works with
                    </h2>
                    <dl className="v2-about-skills">
                        {SKILLS.map((s) => (
                            <div key={s.group}>
                                <dt className="v2-mono">{s.group}</dt>
                                <dd>{s.items.join(" · ")}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <p className="v2-about-end">
                    <a href={`mailto:${SITE_CONFIG.email}`}>{SITE_CONFIG.email}</a>
                </p>
            </main>
            <Prefetch />
        </div>
    );
}
