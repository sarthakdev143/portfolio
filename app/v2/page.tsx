// app/v2/page.tsx
// The new home, beats 1–2, at a private preview address until it's approved. One world:
// the canvas and every line of text are fixed to the screen, and scrolling drives a
// timeline (components/v2). The words are all here in the HTML, in reading order, for
// search engines and screen readers.
import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/config";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import Stage from "@/components/v2/Stage";
import { Statement } from "@/components/v2/Statement";
import "./v2.css";

const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--v2-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--v2-mono" });

export const metadata: Metadata = {
    title: "Preview",
    robots: { index: false, follow: false },
};

export default function V2() {
    return (
        <div className={`v2 ${sans.variable} ${mono.variable}`}>
            <Stage />
            <header className="v2-chrome">
                <a className="v2-mono v2-link" href="#top">
                    Sarthak Parulekar
                </a>
                <nav className="v2-chrome-right" aria-label="Contact">
                    <Link className="v2-mono v2-link" href="/#contact">
                        Contact
                    </Link>
                    <a className="v2-mono v2-link" href={SITE_CONFIG.resumePath} target="_blank" rel="noopener noreferrer">
                        Résumé ↗
                    </a>
                </nav>
            </header>
            <main className="v2-track">
                <section id="top" className="v2-beat" data-beat="0" data-hold="0.3" aria-labelledby="b1">
                    <div className="v2-layer v2-layer-1" data-state="out" data-dir="down">
                        <p className="v2-mono v2-label" data-decode>
                            <b>01</b> — Full-stack &amp; AI engineer
                        </p>
                        <Statement id="b1" as="h1" lead="Sarthak Parulekar." line="I build AI that works on its own." />
                    </div>
                </section>
                <section id="projects" className="v2-beat" data-beat="1" data-hold="0.5" aria-labelledby="b2">
                    <div className="v2-layer v2-layer-2" data-state="out" data-dir="down">
                        <p className="v2-mono v2-label" data-decode>
                            <b>02</b> — Selected work
                        </p>
                        <Statement id="b2" as="h2" lead="Four things I built." line="Each does a job by itself." />
                    </div>
                </section>
                <section id="oss-scout" className="v2-beat" data-beat="2" data-hold="0.55" data-href="/work/oss-scout" data-hit="Open the OSS-Scout case study" aria-labelledby="b3">
                    <div className="v2-layer v2-layer-3" data-state="out" data-dir="down">
                        <p className="v2-mono v2-label" data-decode>
                            <b>03</b> — AI agent · 6 PRs merged
                        </p>
                        <Statement id="b3" as="h2" lead="OSS-Scout." line="Finds a bug in open source, fixes it, sends the PR." />
                        <p className="v2-links">
                            <Link className="v2-mono v2-link" href="/work/oss-scout">
                                Case study →
                            </Link>
                            <a className="v2-mono v2-link" href="https://github.com/sarthakdev143-lite/oss-scout" target="_blank" rel="noopener noreferrer">
                                Source ↗
                            </a>
                        </p>
                    </div>
                </section>
                <section className="v2-tail" aria-hidden="true" />
            </main>
            <p className="v2-cue v2-mono" aria-hidden="true">
                <span>Scroll</span>
                <i />
            </p>
        </div>
    );
}
