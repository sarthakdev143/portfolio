"use client";
// components/dive/Feature.tsx
// A featured project as a chapter title: what it is, what it does and the problem it
// solves, large, over the scene, with its links. The results, something to play with
// and the tech open on demand in a panel from the right. All of it is in the HTML.
import { useEffect, useId, useRef, useState } from "react";
import { getLenis } from "@/lib/lenis";
import { track } from "@/lib/track";
import type { Featured } from "@/lib/dive";

export default function Feature({ p, n, toy }: { p: Featured; n: number; toy: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const openBtn = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const closeBtn = useRef<HTMLButtonElement>(null);
    const id = useId();
    const sheet = `${id}-sheet`;

    useEffect(() => {
        if (!open) return;
        const root = document.documentElement;
        root.dataset.sheet = "open";
        getLenis()?.stop();
        closeBtn.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setOpen(false);
                return;
            }
            // Keep Tab inside the panel while it is open.
            if (e.key !== "Tab" || !panel.current) return;
            const f = [...panel.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")];
            if (f.length === 0) return;
            const first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        const opener = openBtn.current;
        return () => {
            window.removeEventListener("keydown", onKey);
            delete root.dataset.sheet;
            getLenis()?.start();
            opener?.focus({ preventScroll: true });
        };
    }, [open]);

    return (
        <article className="dv-ch" aria-labelledby={`p-${p.id}`} data-open={open || undefined}>
            <p className="dv-ch-index">
                <span>{String(n).padStart(2, "0")}</span>
                <i aria-hidden="true" />
                {p.kind}
            </p>
            <h3 id={`p-${p.id}`} className="dv-ch-name">
                <span>{p.name}</span>
            </h3>
            <p className="dv-ch-what">{p.what}</p>
            <p className="dv-ch-why">
                <b>The problem</b> {p.problem}
            </p>
            <div className="dv-ch-actions">
                <button
                    ref={openBtn}
                    type="button"
                    className="dv-ch-open"
                    aria-expanded={open}
                    aria-controls={sheet}
                    onClick={() => {
                        setOpen(true);
                        track("project_open", { id: p.id });
                    }}
                >
                    <span>Results &amp; try it</span>
                    <i aria-hidden="true" />
                </button>
                {p.links.map((l) => (
                    <a key={l.href} className="dv-link" href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        {l.label} {l.href.startsWith("http") ? "↗" : "→"}
                    </a>
                ))}
            </div>

            <div className="dv-sheet-veil" aria-hidden="true" onClick={() => setOpen(false)} />
            <div ref={panel} id={sheet} className="dv-sheet" role="dialog" aria-modal="true" aria-labelledby={`${sheet}-t`} data-lenis-prevent>
                <div className="dv-sheet-head">
                    <p className="dv-ch-index">
                        <span>{String(n).padStart(2, "0")}</span>
                        <i aria-hidden="true" />
                        {p.kind}
                    </p>
                    <button ref={closeBtn} type="button" className="dv-sheet-close" onClick={() => setOpen(false)}>
                        Close <i aria-hidden="true" />
                    </button>
                </div>
                <p id={`${sheet}-t`} className="dv-sheet-name">
                    {p.name}
                </p>
                <ul className="dv-sheet-proof" aria-label="Results">
                    {p.proof.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ul>
                <div className="dv-sheet-toy">{toy}</div>
                <p className="dv-sheet-tech">
                    <b>Built with</b> {p.tech.join(" · ")}
                </p>
            </div>
        </article>
    );
}
