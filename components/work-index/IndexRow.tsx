"use client";

import { memo, useState, type TransitionEvent } from "react";
import type { Project } from "@/lib/config";
import { describe } from "@/lib/schematic";
import DotList from "@/components/print/DotList";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import { remeasureSoon } from "@/components/chapters/HowItWorks";
import SchematicCard from "./SchematicCard";

// One line of the index: number, title, tagline, hook, stack, and a link to the code.
//
// Where there's a real hover (the `preview` variant), the link stretches over the
// whole row: one focusable, clickable thing, and IndexList floats the schematic beside
// it. Everywhere else (`tap`), a button stretches over the row instead and unfolds the
// schematic in place; the link sits on top of it, still one tap away.

/** Where the code lives, said in words for a screen reader. */
function whereIs(link: string) {
    return link.includes("github.com") ? "on GitHub" : "live";
}

function IndexRow({ project, no }: { project: Project; no: string }) {
    const [open, setOpen] = useState(false);
    const [drawKey, setDrawKey] = useState(0);
    const panelId = `idx-${project.slug}-schematic`;

    const toggle = () => {
        if (!open) setDrawKey((k) => k + 1); // draw it in afresh every time it opens
        setOpen(!open);
        // Opening moves everything below: re-measure the scroll triggers once it settles.
        if (prefersReducedMotion()) remeasureSoon();
    };
    const settled = (e: TransitionEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget && e.propertyName === "grid-template-rows") remeasureSoon();
    };

    return (
        <li data-index-row={project.slug} data-open={open ? "" : undefined} className="idx-row border-b-2 border-ink">
            <div className="idx-head relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 gap-y-4 py-7 sm:grid-cols-[3.5rem_minmax(0,1fr)] lg:grid-cols-12 lg:gap-x-8 lg:py-10">
                <span className="idx-no t-label pt-[0.45em] tabular-nums lg:col-span-1 lg:pl-1">{no}</span>

                <div className="min-w-0 lg:col-span-5">
                    <h3 className="idx-title">{project.title}</h3>
                    <p className="t-label mt-3.5">{project.tagline}</p>
                </div>

                <div className="col-start-2 min-w-0 lg:col-span-4 lg:col-start-7">
                    <p className="max-w-[52ch] text-[16px] leading-[1.55] text-ink-soft [text-wrap:pretty]">{project.hook}</p>
                    <p className="mt-4 font-mono text-[12px] leading-[1.7] tracking-[0.02em] text-muted">
                        <span className="sr-only">Stack: </span>
                        <DotList items={project.tech} dotClassName="text-orange" />
                    </p>
                    {/* The floating card is visual only; this is its words. (Where rows
                        unfold instead, the panel's drawing carries them.) */}
                    <p className="sr-only tap:hidden">How it&rsquo;s built: {describe(project.diagram)}</p>
                </div>

                <div className="col-start-2 flex flex-wrap items-center gap-2.5 lg:col-span-2 lg:col-start-11 lg:items-start lg:justify-end">
                    {/* The pill is a span inside the link: it lifts on hover, and a
                        transform on the link itself would shrink its stretched cover
                        down to the pill. */}
                    <a href={project.link} target="_blank" rel="noopener noreferrer" className="idx-link">
                        <span className="idx-pill">
                            Source
                            <span className="sr-only">
                                {" "}
                                of {project.title} {whereIs(project.link)} (opens in a new tab)
                            </span>
                            <span aria-hidden="true" className="idx-pill-mark">
                                ↗
                            </span>
                        </span>
                    </a>
                    <button
                        type="button"
                        className="idx-pill idx-toggle preview:hidden"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={toggle}
                    >
                        Schematic
                        <span className="sr-only"> of {project.title}</span>
                        <span aria-hidden="true" className="idx-pill-mark">
                            +
                        </span>
                    </button>
                </div>
            </div>

            <div id={panelId} className="idx-panel" inert={!open} onTransitionEnd={settled}>
                <div className="idx-panel-inner">
                    <div className="idx-panel-body sm:ml-[calc(3.5rem+0.75rem)] sm:max-w-[440px]">
                        {/* Drawn the first time it opens, then kept (so it folds away with
                            the panel). Closed, the panel is inert and, with a real hover,
                            never shown, so nobody misses it; and the page's first layout
                            skips seven drawings' worth of SVG text. */}
                        {drawKey > 0 && <SchematicCard project={project} no={no} draw={open} drawKey={drawKey} titled={false} />}
                    </div>
                </div>
            </div>
        </li>
    );
}

export default memo(IndexRow);
