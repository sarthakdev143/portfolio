import type { ReactNode } from "react";
import { EXPERIENCE_DATA, PROJECTS } from "@/lib/config";
import type { FlagshipId } from "@/lib/roles";
import { cn } from "@/lib/utils";
import RegistrationMark from "@/components/print/RegistrationMark";
import MagneticButton from "@/components/print/MagneticButton";
import ChapterLabel, { CHAPTER_NAMES } from "./ChapterLabel";
import ChapterTitle from "./ChapterTitle";
import ChapterFooter from "./ChapterFooter";
import { framingFor } from "./framingFor";
import type { ChapterCopy } from "@/lib/chapterCopy";
import HowItWorks, { Steps } from "./HowItWorks";
import { ChapterNo, RoleHeadline, RoleKicker, RoleProof, RoleText } from "./RoleCopy";
import type { Diagram } from "@/lib/schematic";
import { caseStudyPath } from "@/lib/caseStudies";

// A flagship spread, server-rendered once for every role. What changes with the reader
// is left to small islands (RoleCopy): the framing's words, the chapter's number, the
// running foot, and whether "How it works" opens (engineers). Which side the plate sits
// on follows the chapter's place in the path: PathOrder marks the section `data-flip`,
// and the `.flagship-*` placement rules in globals.css read it.

type StepNode = { label: string; sub?: string };
type Metric = { value: string; label: string };

/** Everything a flagship spread prints: the role's framing (lib/copy, every role's) over
 *  the record (lib/config), which prints the same for every role. */
type FlagshipView = {
    /** The explorer's framing (the server's); the islands switch it per role. */
    framing: ChapterCopy;
    name: string;
    meta: string;
    /** A mono line under the headline: role, company, dates. */
    byline?: ReactNode;
    metrics?: Metric[];
    body: string[];
    stack: string[];
    link?: { href: string; label: string };
    how: { paragraphs: string[]; list?: string[]; steps?: StepNode[][]; caption?: string };
};

/** A project's diagram as numbered steps. */
function stepsOf(d: Diagram): StepNode[][] {
    switch (d.kind) {
        case "fanout":
            return [[d.source], d.agents, [d.sink], [d.out]];
        case "secure":
            return [[d.left], [{ label: d.tunnel }], [d.right]];
        default:
            return d.nodes.map((n) => [n]);
    }
}

function view(id: FlagshipId): FlagshipView {
    const framing = framingFor(id);
    if (id === "8x") {
        const job = EXPERIENCE_DATA[0];
        // highlights[0] (hired from the trial, full ownership) is this job's line in Career;
        // here the role's lede says it in that reader's terms.
        const [, built, ...internals] = job.highlights;
        return {
            framing,
            name: CHAPTER_NAMES["8x"],
            meta: "Flagship · Work",
            byline: (
                <>
                    {job.role} · <span className="normal-case">{job.company}</span> · {job.location} · {job.period}
                </>
            ),
            metrics: job.metrics,
            body: built ? [built] : [],
            stack: job.techStack,
            how: { paragraphs: [], list: internals },
        };
    }
    const p = PROJECTS.find((x) => x.slug === id);
    if (!p) throw new Error(`No project for flagship "${id}"`);
    const isSource = p.link.includes("github.com");
    // The project's own write-up (desc) and its diagram sit in "How it works"; the lede
    // and proof above it are the role's.
    return {
        framing,
        name: CHAPTER_NAMES[id],
        meta: "Flagship · Project",
        body: [],
        stack: p.tech,
        link: { href: p.link, label: isSource ? "Read the source" : "Open the live app" },
        how: { paragraphs: [p.desc], steps: stepsOf(p.diagram), caption: p.diagram.caption },
    };
}

export default function Flagship({
    id,
    scene,
}: {
    id: FlagshipId;
    /** The printed-3D centrepiece (Tasks 9–12). Without one, the plate shows a proof. */
    scene?: ReactNode;
}) {
    const v = view(id);
    const titleId = `${id}-title`;
    const rowA = v.metrics ? "lg:row-start-3" : "lg:row-start-2";
    const rowB = v.metrics ? "lg:row-start-4" : "lg:row-start-3";
    // The plate spans rows A and B; any slack it creates belongs under B, not between them.
    const rows = v.metrics ? "lg:grid-rows-[auto_auto_auto_1fr]" : "lg:grid-rows-[auto_auto_1fr]";
    const no = <ChapterNo id={id} />;

    return (
        <div className="wrap py-[clamp(72px,10vw,150px)]">
            <ChapterLabel no={no} name={v.name} meta={v.meta} />

            <div className={cn("mt-10 grid grid-cols-1 gap-y-10 lg:mt-14 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-12", rows)}>
                <header className="flagship-head lg:row-start-1">
                    <div className="flagship-kicker flex flex-wrap items-baseline gap-x-5 gap-y-2">
                        <p className="t-signature">{v.name}</p>
                        <RoleKicker id={id} explorer={v.framing.kicker} />
                    </div>
                    <ChapterTitle id={titleId} className="t-chapter mt-4">
                        <RoleHeadline id={id} explorer={v.framing.headline} />
                    </ChapterTitle>
                    {v.byline && <p className="t-label mt-6">{v.byline}</p>}
                </header>

                {v.metrics && <Metrics metrics={v.metrics} />}

                <div className={cn("flagship-text", rowA)}>
                    <p className="t-lede">
                        <RoleText id={id} explorer={v.framing.hook} />
                    </p>
                    {v.body.map((t) => (
                        <p key={t} className="t-body mt-5">
                            {t}
                        </p>
                    ))}
                </div>

                <div className={cn("flagship-stage", rowA, "lg:row-span-2 lg:self-start")}>
                    <Stage no={no} name={v.name} scene={scene} />
                </div>

                <div className={cn("flagship-text", rowB)}>
                    {/* Every role's framing has proof lines (lib/copy.test.ts). */}
                    <RoleProof id={id} explorer={v.framing.proof} />

                    <div className="mt-8">
                        <p className="t-label">Stack</p>
                        <ul aria-label="Stack" className="mt-3 flex flex-wrap gap-1.5">
                            {v.stack.map((s) => (
                                <li key={s} className="chip">
                                    {s}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {v.link && (
                        <MagneticButton
                            href={v.link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-ink mt-9"
                        >
                            {v.link.label}
                            <span aria-hidden="true">↗</span>
                        </MagneticButton>
                    )}

                    {/* The long version, on a page of its own (app/work/[slug]): in the
                        server HTML for every role, so crawlers find it from here. */}
                    <p className={v.link ? "mt-6" : "mt-9"}>
                        <a href={caseStudyPath(id)} className="link-rule text-[16px] font-semibold">
                            Read the full case study<span aria-hidden="true"> →</span>
                        </a>
                    </p>

                    {/* Open by default for engineers (HowItWorks reads the role). */}
                    <HowItWorks openFor="engineer">
                        {v.how.paragraphs.map((t) => (
                            <p key={t} className="t-body">
                                {t}
                            </p>
                        ))}
                        {v.how.list && (
                            <ol className="flex flex-col gap-5">
                                {v.how.list.map((t, i) => (
                                    <li key={t} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                                        <span className="t-label pt-1 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                                        <p className="t-body">{t}</p>
                                    </li>
                                ))}
                            </ol>
                        )}
                        {v.how.steps && <Steps steps={v.how.steps} caption={v.how.caption} />}
                    </HowItWorks>
                </div>
            </div>

            <ChapterFooter id={id} />
        </div>
    );
}

function Metrics({ metrics }: { metrics: Metric[] }) {
    return (
        <dl className="grid grid-cols-3 border-y-2 border-ink lg:col-span-12 lg:row-start-2">
            {metrics.map((m, i) => (
                <div
                    key={m.label}
                    className={cn("flex flex-col-reverse justify-end gap-3 py-5 sm:py-7", i > 0 ? "border-l-2 border-ink pl-3 sm:pl-6" : "pr-3")}
                >
                    <dt className="t-label">{m.label}</dt>
                    <dd className="t-stat text-ink [text-shadow:0.045em_0.03em_0_var(--color-orange)]">{m.value}</dd>
                </div>
            ))}
        </dl>
    );
}

/** The plate a printed scene lands on. Until one does, it shows a two-ink proof. A
 *  scene's plate is square on phones: at 4:3 it would be too short to hold the scene
 *  and its controls. */
function Stage({ no, name, scene }: { no: ReactNode; name: string; scene?: ReactNode }) {
    return (
        <figure>
            <div className="relative">
                <div
                    className={cn(
                        "relative overflow-hidden rounded-[14px] border-2 border-ink bg-sheet lg:aspect-[5/6]",
                        scene ? "aspect-square sm:aspect-[4/3]" : "aspect-[4/3]",
                    )}
                >
                    {scene ?? <Proof no={no} />}
                </div>
                <CropMarks />
            </div>
            <figcaption className="mt-4 flex items-center justify-between gap-4">
                <span className="t-label">
                    Plate {no}
                    <span className="t-slash" aria-hidden="true">/</span>
                    <span className={name === name.toLowerCase() ? "normal-case" : undefined}>{name}</span>
                </span>
                <span className="t-label hidden sm:inline">Two inks · one pass</span>
            </figcaption>
        </figure>
    );
}

const fadeTo = (at: string) => `radial-gradient(115% 95% at ${at}, #000 0%, transparent 68%)`;

/** Halftone screens in blue and orange, overprinted and a touch out of register. */
function Proof({ no }: { no: ReactNode }) {
    return (
        <div aria-hidden="true" className="absolute inset-0">
            <div
                className="halftone overprint absolute inset-0 text-blue"
                style={{ maskImage: fadeTo("88% 100%"), WebkitMaskImage: fadeTo("88% 100%") }}
            />
            <div
                className="halftone overprint absolute inset-0 text-orange"
                style={{ translate: "3px 2px", maskImage: fadeTo("10% 0%"), WebkitMaskImage: fadeTo("10% 0%") }}
            />
            <div className="absolute inset-0 grid place-items-center">
                <span className="relative font-display text-[clamp(150px,24vw,360px)] font-black leading-none tracking-[-0.04em] [font-stretch:62%]">
                    <span className="overprint absolute inset-0 translate-x-[0.035em] translate-y-[0.022em] text-orange">{no}</span>
                    <span className="overprint relative text-blue">{no}</span>
                </span>
            </div>
            <RegistrationMark size={22} className="absolute left-4 top-4 text-ink/60" />
            <RegistrationMark size={22} className="absolute bottom-4 right-4 text-ink/60" />
        </div>
    );
}

/** Crop marks: each trim edge extended out past the plate's corners, never touching it. */
function CropMarks() {
    const h = "pointer-events-none absolute h-px w-2.5 bg-ink/50";
    const v = "pointer-events-none absolute h-2.5 w-px bg-ink/50";
    return (
        <div aria-hidden="true">
            <span className={`${h} -left-4 top-0`} />
            <span className={`${v} -top-4 left-0`} />
            <span className={`${h} -right-4 top-0`} />
            <span className={`${v} -top-4 right-0`} />
            <span className={`${h} -left-4 bottom-0`} />
            <span className={`${v} -bottom-4 left-0`} />
            <span className={`${h} -right-4 bottom-0`} />
            <span className={`${v} -bottom-4 right-0`} />
        </div>
    );
}
