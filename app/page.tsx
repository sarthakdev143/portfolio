import Ocean from "@/components/ocean/Ocean";
import Intro from "@/components/dive/Intro";
import Header from "@/components/dive/Header";
import HoldToDive from "@/components/dive/HoldToDive";
import Carvings from "@/components/dive/Carvings";
import ContactPanel from "@/components/dive/ContactPanel";
import { Bottles, JobList, MoreList } from "@/components/dive/Linked";
import { FlyoverToy, ReelToy, ScoutToy, WardenToy } from "@/components/dive/Toys";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";
import { DEPTHS } from "@/components/ocean/depth";
import { ABOUT, CONTACT, EXPERIENCE_INTRO, FEATURED, HERO, JOBS, MERGED, MORE_WORK, PROJECTS_INTRO, PROOF_INTRO, SKILLS, type Featured } from "@/lib/dive";
import { profilePageJsonLd, serializeJsonLd } from "@/lib/seo";
import "./dive.css";

// One page, one dive. The ocean (components/ocean) is behind everything; each section
// carries data-depth, the depth the camera holds while it's read. After the contact
// section the camera rises back to the surface, where a copy of the opening waits, and
// the page starts again from the top. Every word is in the HTML: crawlers, screen
// readers and a visit without WebGL get the whole page.

const TOYS: Record<Featured["id"], () => React.ReactNode> = {
    "oss-scout": () => <ScoutToy />,
    doomscroller: () => <ReelToy />,
    unkneel: () => <FlyoverToy />,
    toolwarden: () => <WardenToy />,
};

function HeroBody({ clone = false }: { clone?: boolean }) {
    const Name = clone ? "p" : "h1";
    return (
        <div className="dv-hero-body">
            <p className="dv-eyebrow">{HERO.role}</p>
            <Name className="dv-name">{HERO.name}</Name>
            <p className="dv-lede">{HERO.line}</p>
            {!clone && (
                <div className="dv-actions">
                    <HoldToDive to="about" />
                    <a href="#contact" className="dv-btn">
                        Get in touch
                    </a>
                </div>
            )}
            {!clone && (
                <p className="dv-hint dv-hero-hint" aria-hidden="true">
                    Drag across the water
                </p>
            )}
        </div>
    );
}

/** A featured project: the name, what it does in one plain sentence, why it matters, the
 *  results, something to play with, and where to go next. No card: the ocean shows
 *  around it, behind a soft shadow that keeps the words legible. */
function Feature({ p, n }: { p: Featured; n: number }) {
    return (
        <article className="dv-feat" aria-labelledby={`p-${p.id}`}>
            <p className="dv-feat-index">
                <span>{String(n).padStart(2, "0")}</span> {p.kind}
            </p>
            <h3 id={`p-${p.id}`} className="dv-feat-name">
                {p.name}
            </h3>
            <p className="dv-feat-what">{p.what}</p>
            <p className="dv-feat-why">
                <b>Why it matters</b> {p.problem}
            </p>
            <ul className="dv-feat-proof" aria-label="Results">
                {p.proof.map((x) => (
                    <li key={x}>{x}</li>
                ))}
            </ul>
            {TOYS[p.id]()}
            <p className="dv-feat-links">
                {p.links.map((l) => (
                    <a key={l.href} className="dv-link" href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {l.label} {l.href.startsWith("http") ? "↗" : "→"}
                    </a>
                ))}
            </p>
            <p className="dv-feat-tech">{p.tech.join(" · ")}</p>
        </article>
    );
}

/** The opening film (rendered by scripts/blender/intro.py on GitHub Actions; see .github/workflows). */
const FILM = { webm: "/intro/intro.webm", mp4: "/intro/intro.mp4", poster: "/intro/intro-poster.jpg" };

export default function Home() {
    return (
        <>
            <Intro film={FILM} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(profilePageJsonLd()) }} />
            <Ocean />
            <div className="dv-scrim" aria-hidden="true" />
            <Header />
            <main tabIndex={-1} className="dv">
                <section id="top" className="dv-sec dv-hero" data-depth={DEPTHS.surface}>
                    <HeroBody />
                </section>

                <section id="about" className="dv-sec dv-about" data-depth={DEPTHS.about} aria-labelledby="about-title">
                    <div className="dv-col dv-shade dv-ruled">
                        <h2 id="about-title" className="dv-title">
                            {ABOUT.title}
                        </h2>
                        {ABOUT.lines.map((l, i) => (
                            <p key={l} className={i === 0 ? "dv-about-lede" : "dv-body"}>
                                {l}
                            </p>
                        ))}
                    </div>
                    <Carvings lines={ABOUT.inscriptions} />
                </section>

                <section id="projects" className="dv-sec dv-projects-intro" data-depth={DEPTHS.projects} aria-labelledby="projects-title">
                    <div className="dv-col">
                        <p className="dv-eyebrow">Selected work · 4 featured, 7 more</p>
                        <h2 id="projects-title" className="dv-title dv-title-xl">
                            {PROJECTS_INTRO.title}
                        </h2>
                        <p className="dv-body">{PROJECTS_INTRO.line}</p>
                        <p className="dv-hint" aria-hidden="true">
                            Move through the school of fish
                        </p>
                    </div>
                </section>

                <section className="dv-sec dv-pair" data-depth={DEPTHS.pair1} aria-label="OSS-Scout and Doomscroller">
                    <Feature p={FEATURED[0]} n={1} />
                    <Feature p={FEATURED[1]} n={2} />
                </section>

                <section className="dv-sec dv-pair" data-depth={DEPTHS.pair2} aria-label="Unkneel and Toolwarden">
                    <Feature p={FEATURED[2]} n={3} />
                    <Feature p={FEATURED[3]} n={4} />
                </section>

                <section id="more" className="dv-sec dv-more-sec" data-depth={DEPTHS.more} aria-labelledby="more-title">
                    <div className="dv-col dv-col-mid dv-shade">
                        <div className="dv-head">
                            <h2 id="more-title" className="dv-title">
                                More work
                            </h2>
                            <span className="dv-count" aria-hidden="true">
                                {String(MORE_WORK.length).padStart(2, "0")}
                            </span>
                        </div>
                        <MoreList items={MORE_WORK} />
                    </div>
                </section>

                <section id="experience" className="dv-sec dv-exp" data-depth={DEPTHS.experience} aria-labelledby="exp-title">
                    <div className="dv-col dv-col-mid dv-shade">
                        <div className="dv-head">
                            <h2 id="exp-title" className="dv-title">
                                {EXPERIENCE_INTRO.title}
                            </h2>
                            <span className="dv-count" aria-hidden="true">
                                {String(JOBS.length).padStart(2, "0")}
                            </span>
                        </div>
                        <p className="dv-body">{EXPERIENCE_INTRO.line}</p>
                        <JobList jobs={JOBS} />
                        <h3 className="dv-subtitle">Skills</h3>
                        <dl className="dv-skills">
                            {SKILLS.map((s) => (
                                <div key={s.group}>
                                    <dt>{s.group}</dt>
                                    <dd>{s.items.join(" · ")}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </section>

                <section id="proof" className="dv-sec dv-proof-sec" data-depth={DEPTHS.proof} aria-labelledby="proof-title">
                    <div className="dv-col dv-col-mid dv-shade">
                        <h2 id="proof-title" className="dv-title">
                            {PROOF_INTRO.title}
                        </h2>
                        <p className="dv-body">{PROOF_INTRO.line}</p>
                        <ul className="dv-orgs" aria-label="Organisations">
                            {[...new Map(MERGED.map((m) => [m.org, m])).values()].map((m) => (
                                <li key={m.org}>
                                    {/* eslint-disable-next-line @next/next/no-img-element -- a small org avatar */}
                                    <img src={m.logo} alt="" width={56} height={56} loading="lazy" />
                                    <span>{m.org}</span>
                                </li>
                            ))}
                        </ul>
                        <Bottles prs={MERGED} />
                    </div>
                </section>

                <section id="contact" className="dv-sec dv-contact-sec" data-depth={DEPTHS.contact} aria-labelledby="contact-title">
                    <div className="dv-col dv-col-contact dv-shade">
                        <h2 id="contact-title" className="dv-title dv-title-xl">
                            {CONTACT.title}
                        </h2>
                        <p className="dv-body">{CONTACT.line}</p>
                        <ContactPanel />
                    </div>
                    <SiteFooter />
                </section>

                {/* The rise back up, and the surface again: the page loops to the top here. */}
                <div id="ascent" className="dv-ascent" aria-hidden="true" />
                <div className="dv-sec dv-hero dv-hero-clone" data-depth={DEPTHS.surface} aria-hidden="true" inert>
                    <HeroBody clone />
                </div>
            </main>
            <TerminalHost />
        </>
    );
}
