import type { ReactNode } from "react";
import { diagramFor } from "@/lib/caseStudies";
import { EIGHTX_DIAGRAM, EXPERIENCE_DATA, PROJECTS } from "@/lib/config";
import { SCENES, type SceneCopy, type SceneStat } from "@/lib/copy";
import type { FlagshipId } from "@/lib/roles";
import { cn } from "@/lib/utils";
import MagneticButton from "@/components/print/MagneticButton";
import ProjectSchematic from "@/components/ProjectSchematic";
import ChapterLabel, { CHAPTER_NAMES } from "./ChapterLabel";
import ChapterTitle from "./ChapterTitle";
import ChapterFooter from "./ChapterFooter";
import { framingFor } from "./framingFor";
import type { ChapterCopy } from "@/lib/chapterCopy";
import HowItWorks, { Steps } from "./HowItWorks";
import { ChapterNo, RoleHeadline, RoleKicker, RoleProof, RoleText } from "./RoleCopy";
import type { Diagram } from "@/lib/schematic";

// A flagship spread, server-rendered once for every role. What changes with the reader
// is left to small islands (RoleCopy): the framing's words, the chapter's number, the
// running foot, and whether "How it works" opens (engineers). On wide screens the
// editorial copy stays in the left columns while the right columns hold an open,
// transparent viewport for the live WebGL swarm behind the page, anchored by the
// scene's own stat, architecture caption and case-study link from lib/copy.ts.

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

/** A flagship's scene copy from lib/copy.ts; throws loudly if one is missing. */
function sceneFor(id: FlagshipId): SceneCopy {
    const found = SCENES.find((s) => s.id === id);
    if (!found) throw new Error(`No scene copy for flagship "${id}"`);
    return found;
}

/** Formats a scene's headline figure in server HTML (count or word as-is). */
function formatStat(stat: SceneStat): string {
    if (stat.text !== undefined) return stat.text;
    return `${stat.prefix ?? ""}${stat.to.toLocaleString("en-US")}${stat.suffix ?? ""}`;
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
            how: { paragraphs: [], list: internals, steps: stepsOf(EIGHTX_DIAGRAM), caption: EIGHTX_DIAGRAM.caption },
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

export default function Flagship({ id }: { id: FlagshipId }) {
    const v = view(id);
    const scene = sceneFor(id);
    const titleId = `${id}-title`;
    const rowA = v.metrics ? "lg:row-start-3" : "lg:row-start-2";
    const rowB = v.metrics ? "lg:row-start-4" : "lg:row-start-3";
    // The open stage spans all rows on desktop; any vertical slack sits below row B.
    const rows = v.metrics ? "lg:grid-rows-[auto_auto_auto_1fr]" : "lg:grid-rows-[auto_auto_1fr]";
    const no = <ChapterNo id={id} />;

    return (
        <div className="flagship-wrap wrap">
            <div className="flagship-sheet-head">
                <ChapterLabel no={no} name={v.name} meta={v.meta} />
            </div>

            <div className={cn("flex flex-col lg:mt-14 lg:grid lg:grid-cols-12 lg:gap-x-12 lg:gap-y-10", rows)}>
                <div className="flagship-sheet-upper">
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
                </div>

                <div className="flagship-stage">
                    <Stage id={id} no={no} scene={scene} />
                </div>

                <div className={cn("flagship-text flagship-sheet-lower", rowB)}>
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

            <div className="flagship-sheet-foot">
                <ChapterFooter id={id} />
            </div>
        </div>
    );
}

function Metrics({ metrics }: { metrics: Metric[] }) {
    return (
        <dl className="flagship-metrics grid grid-cols-3 border-y-2 border-ink lg:row-start-2">
            {metrics.map((m, i) => (
                <div
                    key={m.label}
                    className={cn(
                        "flex flex-col-reverse justify-end gap-2.5 py-5 sm:py-6",
                        i > 0 ? "border-l-2 border-ink pl-3 sm:pl-5" : "pr-3",
                    )}
                >
                    <dt className="t-label">{m.label}</dt>
                    <dd className="t-stat text-ink [text-shadow:0.045em_0.03em_0_var(--color-orange)]">{m.value}</dd>
                </div>
            ))}
        </dl>
    );
}

/** Open architectural bay for the live WebGL swarm behind the page.
 *  Zero opaque card fill so the particle architecture shines directly through on paper;
 *  when WebGL is unavailable ([data-swarm="fallback"]), the 2D schematic stands in here. */
function Stage({ id, no, scene }: { id: FlagshipId; no: ReactNode; scene: SceneCopy }) {
    const keepCase = scene.name !== scene.name.toUpperCase() && scene.name === scene.name.toLowerCase();
    return (
        <figure className="flagship-stage-frame">
            <div className="flagship-stage-bay relative flex flex-1 flex-col">
                <div className="flagship-stage-bar">
                    <div className="flex items-center justify-between gap-4 border-b border-ink/20 pb-2.5">
                        <span className="t-label t-label-ink">
                            <span className="tabular-nums">{no}</span>
                            <span className="t-slash" aria-hidden="true">/</span>
                            <span className={keepCase ? "normal-case" : undefined}>{scene.name}</span>
                        </span>
                        <span className="t-label">Architecture</span>
                    </div>
                </div>
                <div className="flagship-stage-aperture flex min-h-0 flex-1 flex-col">
                    <div className="flagship-fallback">
                        <ProjectSchematic diagram={diagramFor(id)} />
                    </div>
                </div>
                <CropMarks />
            </div>

            {/* The long version, on a page of its own (app/work/[slug]): in the
                server HTML for every role, beside the scene's verified number and line. */}
            <figcaption className="flagship-stage-caption">
                <div className="border-t-2 border-ink pt-5">
                    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                        <div>
                            <p className="flagship-scene-stat text-ink [text-shadow:0.04em_0.025em_0_var(--color-orange)]">
                                {formatStat(scene.stat)}
                            </p>
                            <p className="t-label mt-2">{scene.stat.label}</p>
                        </div>
                        <a
                            href={scene.href}
                            className="link-rule inline-block shrink-0 pb-0.5 text-[15px] font-semibold"
                        >
                            Read the full case study
                            <span className="sr-only"> for {scene.name}</span>
                            <span aria-hidden="true" className="ml-1.5 inline-block no-underline">
                                →
                            </span>
                        </a>
                    </div>
                    <p className="flagship-scene-line mt-4">{scene.line}</p>
                </div>
            </figcaption>
        </figure>
    );
}

/** Delicate corner crop marks framing the open architectural bay without touching it. */
function CropMarks() {
    const h = "pointer-events-none absolute h-px w-2 bg-ink/45 sm:w-2.5";
    const v = "pointer-events-none absolute h-2 w-px bg-ink/45 sm:h-2.5";
    return (
        <div aria-hidden="true">
            <span className={`${h} -left-3 top-0 sm:-left-4`} />
            <span className={`${v} -top-3 left-0 sm:-top-4`} />
            <span className={`${h} -right-3 top-0 sm:-right-4`} />
            <span className={`${v} -top-3 right-0 sm:-top-4`} />
            <span className={`${h} -left-3 bottom-0 sm:-left-4`} />
            <span className={`${v} -bottom-3 left-0 sm:-bottom-4`} />
            <span className={`${h} -right-3 bottom-0 sm:-right-4`} />
            <span className={`${v} -bottom-3 right-0 sm:-bottom-4`} />
        </div>
    );
}
