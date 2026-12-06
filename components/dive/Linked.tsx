"use client";
// components/dive/Linked.tsx
// Lists whose items are tied to something in the water: hovering a project wakes a
// jellyfish, a job lights its monument, a contribution makes its bottle glow.
import { useState } from "react";
import { oceanBus } from "@/components/ocean/bus";
import type { Job, MergedPR, MoreWork } from "@/lib/dive";
import { track } from "@/lib/track";

/** An index of the smaller projects: number, name, one line, and where it goes. */
export function MoreList({ items }: { items: MoreWork[] }) {
    return (
        <ul className="dv-more">
            {items.map((p, i) => {
                const ext = p.href.startsWith("http");
                return (
                    <li key={p.name}>
                        <a
                            href={p.href}
                            {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                            data-ext={ext || undefined}
                            onPointerEnter={() => oceanBus.emit({ type: "jelly", index: i })}
                            onPointerLeave={() => oceanBus.emit({ type: "jelly", index: null })}
                            onFocus={() => oceanBus.emit({ type: "jelly", index: i })}
                            onBlur={() => oceanBus.emit({ type: "jelly", index: null })}
                        >
                            <span className="dv-more-n" aria-hidden="true">
                                {String(i + 1).padStart(2, "0")}
                            </span>
                            <b className="dv-more-name">{p.name}</b>{" "}
                            <span className="dv-more-what">{p.what}</span>
                            <i className="dv-more-go" aria-hidden="true">
                                {ext ? "↗" : "→"}
                            </i>
                        </a>
                    </li>
                );
            })}
        </ul>
    );
}

/** The roles as a timeline: a node per job on a hairline spine, lit once its monument is. */
export function JobList({ jobs }: { jobs: Job[] }) {
    const [lit, setLit] = useState<boolean[]>(() => jobs.map(() => false));
    const on = (i: number) => {
        oceanBus.emit({ type: "job", index: i });
        setLit((l) => {
            if (l[i]) return l;
            const next = l.map((x, k) => x || k === i);
            if (next.every(Boolean)) track("relic_awake");
            return next;
        });
    };
    const count = lit.filter(Boolean).length;
    return (
        <>
            <ol className="dv-jobs">
                {jobs.map((j, i) => (
                    <li
                        key={j.company}
                        tabIndex={0}
                        data-lit={lit[i] || undefined}
                        onPointerEnter={() => on(i)}
                        onPointerLeave={() => oceanBus.emit({ type: "job", index: null })}
                        onFocus={() => on(i)}
                        onClick={() => on(i)}
                    >
                        <span className="dv-job-node" aria-hidden="true" />
                        <p className="dv-job-head">
                            <b className="dv-job-role">{j.role}</b>{" "}
                            <span className="dv-job-co">{j.company}</span>{" "}
                            <time className="dv-job-when">{j.period}</time>
                        </p>
                        <p className="dv-job-line">{j.line}</p>
                    </li>
                ))}
            </ol>
            <p className="dv-hint" aria-live="polite">
                {count < jobs.length ? `Touch each role to light its monument · ${count} of ${jobs.length}` : "All four lit. The relic is awake."}
            </p>
        </>
    );
}

/** The merged pull requests as a ledger: one ruled row each, opening onto the maintainer's note. */
export function Bottles({ prs }: { prs: MergedPR[] }) {
    const [open, setOpen] = useState<number | null>(null);
    return (
        <ul className="dv-bottles">
            {prs.map((p, i) => (
                <li key={p.href} data-open={open === i || undefined}>
                    <button
                        type="button"
                        aria-expanded={open === i}
                        onClick={() => {
                            if (open !== i) track("pr_note_open", { repo: p.repo });
                            setOpen(open === i ? null : i);
                        }}
                        onPointerEnter={() => oceanBus.emit({ type: "bottle", index: i })}
                        onPointerLeave={() => oceanBus.emit({ type: "bottle", index: null })}
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element -- a 32 px org avatar */}
                        <img src={p.logo} alt="" width={40} height={40} loading="lazy" />
                        <span className="dv-bottle-repo">
                            {p.repo} <em>★ {p.stars}</em>
                        </span>{" "}
                        <span className="dv-bottle-title">{p.title}</span>{" "}
                        <span className="dv-bottle-cta" aria-hidden="true">
                            {open === i ? "Close" : "Read the note"}
                        </span>
                    </button>
                    {open === i && (
                        <div className="dv-bottle-note">
                            {p.quote && (
                                <blockquote>
                                    <p>“{p.quote.text}”</p>
                                    <footer>{p.quote.by}</footer>
                                </blockquote>
                            )}
                            <p className="dv-bottle-by">
                                Merged by {p.mergedBy}, a maintainer, on {p.merged}
                            </p>
                            <a className="dv-link" href={p.href} target="_blank" rel="noopener noreferrer">
                                See the merged commit ↗
                            </a>
                        </div>
                    )}
                </li>
            ))}
        </ul>
    );
}
