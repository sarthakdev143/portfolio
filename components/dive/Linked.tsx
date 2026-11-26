"use client";
// components/dive/Linked.tsx
// Lists whose items are tied to something in the water: hovering a project wakes a
// jellyfish, a job lights its monument, a contribution makes its bottle glow.
import { useState } from "react";
import { oceanBus } from "@/components/ocean/bus";
import type { Job, MergedPR, MoreWork } from "@/lib/dive";
import { track } from "@/lib/track";

export function MoreList({ items }: { items: MoreWork[] }) {
    return (
        <ul className="dv-more">
            {items.map((p, i) => (
                <li key={p.name}>
                    <a
                        href={p.href}
                        {...(p.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        onPointerEnter={() => oceanBus.emit({ type: "jelly", index: i })}
                        onPointerLeave={() => oceanBus.emit({ type: "jelly", index: null })}
                        onFocus={() => oceanBus.emit({ type: "jelly", index: i })}
                        onBlur={() => oceanBus.emit({ type: "jelly", index: null })}
                    >
                        <b>{p.name}</b>
                        <span>{p.what}</span>
                        <i aria-hidden="true">{p.href.startsWith("http") ? "↗" : "→"}</i>
                    </a>
                </li>
            ))}
        </ul>
    );
}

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
                        <p className="dv-job-head">
                            <b>{j.role}</b>
                            <span>{j.company}</span>
                            <time>{j.period}</time>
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
                        {/* eslint-disable-next-line @next/next/no-img-element -- a 40 px org avatar */}
                        <img src={p.logo} alt="" width={40} height={40} loading="lazy" />
                        <span className="dv-bottle-repo">
                            {p.repo} <em>★ {p.stars}</em>
                        </span>
                        <span className="dv-bottle-title">{p.title}</span>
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
                                See the pull request ↗
                            </a>
                        </div>
                    )}
                </li>
            ))}
        </ul>
    );
}
