// app/page.tsx
// The home page: one dive. The opening film, then eight beats in one world: the canvas and
// every line of text are fixed to the screen, and scrolling drives a timeline
// (components/v2). The words are all here in the HTML, in reading order, for search
// engines and screen readers; the detail lives on /about and /work/[slug]. Links to those
// pages are full loads, so the browser's view transition carries the frame across
// (components/v2/ui/crossing.ts).
import Image from "next/image";
import { DOOMSCROLLER, DOOMSCROLLER_CTA } from "@/lib/dive";
import { MERGED_COUNT } from "@/lib/merged";
import { SITE_CONFIG } from "@/lib/config";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";
import Stage from "@/components/v2/Stage";
import { Statement } from "@/components/v2/Statement";
import Contact from "@/components/v2/Contact";
import Intro from "@/components/v2/Intro";
import { Label } from "@/components/v2/ui/Label";
import { Arrow } from "@/components/v2/ui/Arrow";
import DiveLine from "@/components/v2/ui/DiveLine";
import Jobs from "@/components/v2/ui/Jobs";
import Passage from "@/components/v2/ui/Passage";
import { ServerStatus } from "@/components/v2/ui/ServerStatus";
import { PageLink } from "@/components/v2/ui/PageLink";
import { Prefetch } from "@/components/v2/ui/Prefetch";
import { COVERS, COVER_SIZES } from "@/components/v2/ui/covers";
import { PLATE_BOOT } from "@/components/v2/ui/crossing";
import SoundToggle from "@/components/v2/SoundToggle";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";
import { profilePageJsonLd, serializeJsonLd } from "@/lib/seo";
import "./home.css";

const sans = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--v2-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--v2-mono" });

/** The chapter line's names for the eight beats, in order (each id is its section's). */
const CHAPTERS = [
    { id: "top", name: "Intro" },
    { id: "projects", name: "Selected work" },
    { id: "oss-scout", name: "OSS-Scout" },
    { id: "doomscroller", name: "Doomscroller" },
    { id: "unkneel", name: "Unkneel" },
    { id: "experience", name: "Experience" },
    { id: "proof", name: "Open source" },
    { id: "contact", name: "Contact" },
];

export default function Home() {
    return (
        <div className={`v2 ${sans.variable} ${mono.variable}`}>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(profilePageJsonLd()) }} />
            <Intro />
            <Stage />
            {/* Back from a case study, its beat's frame holds here until the world is live
                under it (ui/crossing.ts); hidden, and not even fetched, on any other visit. */}
            {Object.entries(COVERS).map(([slug, src]) => (
                <div key={slug} className="v2-plate" data-for={slug} aria-hidden="true" suppressHydrationWarning>
                    <Image src={src!} alt="" fill sizes={COVER_SIZES} />
                </div>
            ))}
            <script dangerouslySetInnerHTML={{ __html: PLATE_BOOT }} />
            <header className="v2-chrome">
                <a className="v2-mono v2-link" href="#top">
                    Sarthak Parulekar
                </a>
                <nav className="v2-chrome-right" aria-label="Site">
                    <PageLink className="v2-mono v2-link" href="/about">
                        About
                    </PageLink>
                    <a className="v2-mono v2-link" href="#contact">
                        Contact
                    </a>
                    <a className="v2-mono v2-link" href={SITE_CONFIG.resumePath} target="_blank" rel="noopener noreferrer">
                        Résumé ↗
                    </a>
                </nav>
            </header>
            <DiveLine chapters={CHAPTERS} />
            <main className="v2-track">
                <section id="top" className="v2-beat" data-beat="0" data-hold="0.04" aria-labelledby="b1">
                    <div className="v2-layer v2-layer-1" data-state="out" data-dir="down">
                        <Label n="01">— Full-stack &amp; AI engineer</Label>
                        <Statement
                            id="b1"
                            as="h1"
                            lead="Sarthak Parulekar."
                            line="I build autonomous systems that work 24/7."
                            cycle={["work 24/7.", "never sleep.", "run while I sleep.", "ship on their own."]}
                        />
                    </div>
                </section>
                <section id="projects" className="v2-beat" data-beat="1" data-hold="0.04" aria-labelledby="b2">
                    <div className="v2-layer v2-layer-2" data-state="out" data-dir="down">
                        <Label n="02">— Selected work</Label>
                        <Statement id="b2" as="h2" lead="What I've built." line="Each one runs without me." />
                    </div>
                </section>
                <section id="oss-scout" className="v2-beat" data-beat="2" data-hold="0.04" data-href="/work/oss-scout" data-hit="Open the OSS-Scout case study" aria-labelledby="b3">
                    <div className="v2-layer v2-layer-3" data-state="out" data-dir="down">
                        <Label n="03">— AI agent · {MERGED_COUNT} PRs merged</Label>
                        <Statement id="b3" as="h2" lead="OSS-Scout." line="Finds a bug in open source, fixes it, sends the PR." />
                        <p className="v2-links">
                            <PageLink className="v2-mono v2-link v2-go" href="/work/oss-scout">
                                <span className="v2-u">Case study</span> <Arrow d="e" />
                            </PageLink>
                            <a className="v2-mono v2-link v2-go" href="https://github.com/sarthakdev143-lite/oss-scout" target="_blank" rel="noopener noreferrer">
                                <span className="v2-u">Source</span> <Arrow d="ne" />
                            </a>
                        </p>
                    </div>
                </section>
                <section id="doomscroller" className="v2-beat" data-beat="3" data-hold="0.04" data-href="/work/doomscroller" data-hit="Open the Doomscroller case study" aria-labelledby="b4">
                    <div className="v2-layer" data-state="out" data-dir="down">
                        <Label n="04">— AI video SaaS · Shorts, Reels, TikTok</Label>
                        <Statement id="b4" as="h2" lead="Doomscroller." line="Long videos in, Shorts ready to post out." />
                        <p className="v2-links">
                            <a className="v2-mono v2-link v2-go" href={DOOMSCROLLER.site} target="_blank" rel="noopener noreferrer">
                                <span className="v2-u">{DOOMSCROLLER_CTA}</span> <Arrow d="ne" />
                            </a>
                            <PageLink className="v2-mono v2-link v2-go" href="/work/doomscroller">
                                <span className="v2-u">Case study</span> <Arrow d="e" />
                            </PageLink>
                            <a className="v2-mono v2-link v2-go" href="https://github.com/sarthakdev143-lite/doomscroller" target="_blank" rel="noopener noreferrer">
                                <span className="v2-u">Source</span> <Arrow d="ne" />
                            </a>
                        </p>
                    </div>
                </section>
                <section id="unkneel" className="v2-beat" data-beat="4" data-hold="0.04" data-href="/work/unkneel" data-hit="Open the Unkneel case study" aria-labelledby="b5">
                    <div className="v2-layer" data-state="out" data-dir="down">
                        <Label n="05">— Browser game · up to 12 players</Label>
                        <Statement id="b5" as="h2" lead="Unkneel." line="A 12-player shooter you join from a link." />
                        <p className="v2-links">
                            <a className="v2-mono v2-link v2-go" href="https://unkneel.pages.dev" target="_blank" rel="noopener noreferrer">
                                <span className="v2-u">Play it</span> <Arrow d="ne" />
                            </a>
                            <PageLink className="v2-mono v2-link v2-go" href="/work/unkneel">
                                <span className="v2-u">Case study</span> <Arrow d="e" />
                            </PageLink>
                            <ServerStatus />
                        </p>
                    </div>
                </section>
                <section id="experience" className="v2-beat" data-beat="5" data-hold="0.04" data-play="" aria-labelledby="b7x">
                    <div className="v2-layer v2-layer-7x" data-state="out" data-dir="down">
                        <Label n="06">— Experience</Label>
                        <Statement id="b7x" as="h2" lead="Where I've worked." line="Four startups and iMerit." />
                        <Jobs />
                    </div>
                </section>
                <section id="proof" className="v2-beat" data-beat="6" data-hold="0.04" aria-labelledby="b7">
                    <div className="v2-layer" data-state="out" data-dir="down">
                        <Label n="07">— Open source</Label>
                        <Statement id="b7" as="h2" lead="Merged upstream." line="My code is in Apache, OWASP and Kornia." />
                    </div>
                </section>
                <section id="contact" className="v2-beat" data-beat="7" data-hold="0.04" aria-labelledby="b8">
                    <div className="v2-layer" data-state="out" data-dir="down">
                        <Label n="08">— Contact</Label>
                        <Statement id="b8" as="h2" lead="Let’s build something" line="that runs itself." />
                        <Contact />
                        {/* The colophon: who, the privacy notes, the terminal. */}
                        <div className="v2-foot" data-lenis-prevent>
                            <SiteFooter />
                        </div>
                    </div>
                </section>
            </main>
            <SoundToggle />
            <TerminalHost />
            <Passage at="dive" />
            <Prefetch />
            <p className="v2-cue v2-mono" aria-hidden="true">
                <span>Scroll</span>
                <i />
            </p>
        </div>
    );
}
