"use client";

import type { ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Role } from "@/lib/roles";
import { useRole } from "@/components/role/RoleProvider";

// A native disclosure: keyboard and screen-reader behaviour for free, and the full
// text sits in the HTML for crawlers even while it is closed. Engineers get it open
// by default (`openFor`, read against the reader's role).
//
// Opening or closing it changes the chapter's height, which moves everything below,
// so every scroll trigger measured before (the swarm's scene hand-overs among them)
// is re-measured the frame after: once, however many toggle together (a role switch
// opens or closes all four).

let pending = 0;

/** Re-measure every scroll trigger the frame after a layout change, once however many
 *  changes ask for it together. Anything that opens or closes in place calls this. */
export function remeasureSoon() {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
        pending = 0;
        gsap.registerPlugin(ScrollTrigger);
        ScrollTrigger.refresh();
    });
}

export default function HowItWorks({
    openFor,
    children,
    label = "How it works",
}: {
    /** The role it starts open for; a role switch opens or closes it to match. */
    openFor: Role;
    children: ReactNode;
    label?: string;
}) {
    const open = useRole().role === openFor;
    return (
        <details open={open} onToggle={remeasureSoon} className="group mt-10 border-y-2 border-ink">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
                <span className="t-label t-label-ink">{label}</span>
                <span
                    aria-hidden="true"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-sheet font-mono text-[18px] leading-none transition-[transform,background-color,color] duration-300 group-open:rotate-45 group-open:bg-ink group-open:text-paper group-hover:bg-orange group-open:group-hover:bg-blue"
                >
                    +
                </span>
            </summary>
            <div className="pb-7 pt-1">{children}</div>
        </details>
    );
}

type StepNode = { label: string; sub?: string };

/** An architecture drawn as numbered steps; a step can hold parallel parts. */
export function Steps({ steps, caption }: { steps: StepNode[][]; caption?: string }) {
    return (
        <figure className="mt-6">
            <ol className="border-t border-ink/25">
                {steps.map((group, i) => (
                    <li
                        key={i}
                        className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-baseline gap-3 border-b border-ink/25 py-2.5"
                    >
                        <span className="t-label tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                        <span className="font-mono text-[13px] font-semibold uppercase leading-snug tracking-[0.05em] text-ink">
                            {group.map((n, j) => (
                                <span key={n.label}>
                                    {/* The "+" is drawn, not read: a comma says it. */}
                                    {j > 0 && (
                                        <>
                                            <span aria-hidden="true" className="text-orange">
                                                {" "}
                                                +{" "}
                                            </span>
                                            <span className="sr-only">, </span>
                                        </>
                                    )}
                                    {n.label}
                                    {n.sub && <span className="font-normal normal-case tracking-normal text-muted"> ({n.sub})</span>}
                                </span>
                            ))}
                        </span>
                    </li>
                ))}
            </ol>
            {caption && <figcaption className="t-label mt-3">{caption}</figcaption>}
        </figure>
    );
}
