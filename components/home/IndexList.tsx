"use client";
// components/home/IndexList.tsx
// Night. The other seven projects, by name. Pointing at one raises its name out of the
// lake and lights its architecture on the water; its line slides in beside the name.
// A row opens in place for the one-sentence version and the source.
import { useId, useState } from "react";
import type { Project } from "@/lib/config";
import { setLakeHover } from "@/components/world/bus";
import Words from "./Words";

export default function IndexList({ projects }: { projects: Project[] }) {
    const [open, setOpen] = useState<string | null>(null);
    const base = useId();
    return (
        <div className="index-wrap">
            <h2 className="title">
                <Words text="Everything" />{" "}
                <em>
                    <Words text="else." from={1} />
                </em>
            </h2>
            <ol className="idx">
                {projects.map((p, i) => {
                    const isOpen = open === p.slug;
                    const panel = `${base}-${p.slug}`;
                    return (
                        <li key={p.slug} className="idx-row" data-open={isOpen} onPointerEnter={() => setLakeHover(p.slug)} style={{ "--r": i } as React.CSSProperties}>
                            <button
                                type="button"
                                className="idx-head"
                                aria-expanded={isOpen}
                                aria-controls={panel}
                                onFocus={() => setLakeHover(p.slug)}
                                onClick={() => {
                                    setOpen(isOpen ? null : p.slug);
                                    setLakeHover(p.slug);
                                }}
                            >
                                <span className="idx-no">{p.id}</span>
                                <span className="idx-name">{p.title}</span>
                                <span className="idx-tag">{p.tagline.toLowerCase()}</span>
                                <span className="idx-plus" aria-hidden="true" />
                            </button>
                            <div id={panel} className="idx-panel" hidden={!isOpen}>
                                <p className="line">{p.hook}</p>
                                <a className="cta cta-quiet" href={p.link} target="_blank" rel="noopener noreferrer" data-scramble-hover="">
                                    Source <span className="arr" aria-hidden="true">↗</span>
                                </a>
                            </div>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
