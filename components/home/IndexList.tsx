"use client";
// components/home/IndexList.tsx
// Night. The seven other projects as a list; hovering (or focusing) one raises its name
// out of the lake and lights its architecture on the water. Each row opens in place.
import { useId, useState } from "react";
import type { Project } from "@/lib/config";
import { lakeInput } from "@/components/world/bus";

export default function IndexList({ projects, no, total }: { projects: Project[]; no: string; total: string }) {
    const [open, setOpen] = useState<string | null>(null);
    const base = useId();
    const hover = (slug: string | null) => {
        lakeInput.hover = slug;
    };
    return (
        <div className="index-wrap">
            <header className="index-head">
                <p className="kicker">
                    {no} <span className="dim">/ {total} — Index · {projects.length} more projects</span>
                </p>
                <h2 className="title">
                    Everything <em>else.</em>
                </h2>
            </header>
            <ol className="idx">
                {projects.map((p) => {
                    const isOpen = open === p.slug;
                    const panel = `${base}-${p.slug}`;
                    return (
                        <li key={p.slug} className="idx-row" data-open={isOpen} onPointerEnter={() => hover(p.slug)}>
                            <button
                                type="button"
                                className="idx-head"
                                aria-expanded={isOpen}
                                aria-controls={panel}
                                onFocus={() => hover(p.slug)}
                                onClick={() => {
                                    const next = isOpen ? null : p.slug;
                                    setOpen(next);
                                    hover(next ?? p.slug);
                                }}
                            >
                                <span className="idx-no">{p.id}</span>
                                <span className="idx-text">
                                    <span className="idx-name">{p.title}</span>
                                    <span className="idx-tag">{p.tagline.toLowerCase()}</span>
                                </span>
                                <span className="idx-plus" aria-hidden="true" />
                            </button>
                            <div id={panel} className="idx-panel" hidden={!isOpen}>
                                <p className="body">{p.desc}</p>
                                <p className="caption">
                                    <span className="cross" aria-hidden="true" />
                                    {p.diagram.caption}
                                </p>
                                <ul className="stack" aria-label="Built with">
                                    {p.tech.map((t) => (
                                        <li key={t}>{t}</li>
                                    ))}
                                </ul>
                                <a className="cta cta-quiet" href={p.link} target="_blank" rel="noopener noreferrer">
                                    Read the source <span aria-hidden="true">↗</span>
                                </a>
                            </div>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
