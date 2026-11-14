"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";
import { prefersReducedMotion, useReducedMotion } from "./useReducedMotion";

// Two-colour riso over a key plate. The children print three times: an orange and a
// blue plate in multiply, then the ink (key) copy on top, which is the only one a
// reader, screen reader or selection ever sees. On enter the plates slide from well
// off register into near-register, and stop a hair short: the 1–2px fringe is the
// print, not a bug.
//
// The plates' first frame is in globals.css (.misreg-plate), so it's set before
// hydration. Under reduced motion they simply rest at the settled offset.
//
// Children should be text (and currentColor icons). Plates force one flat colour, but
// backgrounds or ids in the children would print, or repeat, on every plate.

type Offset = { x: number; y: number };
type Plate = { name: string; ink: string; from: Offset; rest: Offset };

const PLATES: readonly Plate[] = [
    { name: "orange", ink: "var(--color-orange)", from: { x: 7, y: 4 }, rest: { x: 1.5, y: 1 } },
    { name: "blue", ink: "var(--color-blue)", from: { x: -7, y: -5 }, rest: { x: -1.5, y: -1 } },
];

type Props = {
    children: ReactNode;
    className?: string;
    /** Seconds to wait after entering before the plates start to settle. */
    delay?: number;
    /** ScrollTrigger start; defaults to the top passing 88% of the viewport. Already
     *  in view at load, it settles at once. */
    start?: string;
};

export default function Misregister({ children, className, delay = 0, start = "top 88%" }: Props) {
    const ref = useRef<HTMLSpanElement>(null);
    const reduced = useReducedMotion();

    useEffect(() => {
        const el = ref.current;
        if (!el || reduced || prefersReducedMotion()) return;
        gsap.registerPlugin(ScrollTrigger);

        const ctx = gsap.context(() => {
            const plates = gsap.utils.toArray<HTMLElement>(":scope > .misreg-plate", el);
            const tl = gsap.timeline({
                delay,
                scrollTrigger: {
                    trigger: el,
                    start,
                    once: true,
                    // Too near the page's end ever to reach `start`: settle now.
                    onRefresh: (self) => {
                        if (self.start >= ScrollTrigger.maxScroll(window)) self.animation?.play();
                    },
                },
            });
            PLATES.forEach((p, i) => {
                // From the CSS first frame (parsed as x/y) into near-register.
                tl.to(plates[i], { x: p.rest.x, y: p.rest.y, duration: 1.4, ease: "expo.out" }, i * 0.08);
            });
        }, el);

        return () => ctx.revert();
    }, [reduced, delay, start]);

    return (
        <span ref={ref} className={cn("misreg", className)}>
            {PLATES.map((p) => (
                <span
                    key={p.name}
                    aria-hidden="true"
                    inert
                    className="misreg-plate"
                    style={
                        {
                            "--misreg-ink": p.ink,
                            "--misreg-x": `${p.rest.x}px`,
                            "--misreg-y": `${p.rest.y}px`,
                            "--misreg-from-x": `${p.from.x}px`,
                            "--misreg-from-y": `${p.from.y}px`,
                        } as CSSProperties
                    }
                >
                    {children}
                </span>
            ))}
            <span className="misreg-key">{children}</span>
        </span>
    );
}
