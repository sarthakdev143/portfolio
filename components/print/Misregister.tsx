"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";
import { prefersReducedMotion, useReducedMotion } from "./useReducedMotion";

// Two-colour riso under a key plate. The text prints once, in its own colours, and the
// blue and orange plates are hard text-shadows beneath it, so the DOM (and textContent,
// crawlers, link previews, screen readers) holds each word exactly once. Shadows inherit,
// so nested markup such as an accent <em> carries the same plates.
//
// On enter the plates slide from well off register into near-register and stop a hair
// short: the 1–2px fringe is the print, not a bug. The first frame is in globals.css
// (.misreg), so it's set before hydration; under reduced motion the plates simply rest
// at the settled offset.

type Offset = { x: number; y: number };
type Plate = { name: "blue" | "orange"; from: Offset; rest: Offset };

const PLATES: readonly Plate[] = [
    { name: "orange", from: { x: 7, y: 4 }, rest: { x: 1.5, y: 1 } },
    { name: "blue", from: { x: -7, y: -5 }, rest: { x: -1.5, y: -1 } },
];

// Each plate's offset is rest + t × spread (see .misreg); GSAP tweens t from 1 to 0.
const PLATE_VARS = Object.fromEntries(
    PLATES.flatMap((p) => [
        [`--misreg-${p.name}-x`, `${p.rest.x}px`],
        [`--misreg-${p.name}-y`, `${p.rest.y}px`],
        [`--misreg-${p.name}-dx`, `${p.from.x - p.rest.x}px`],
        [`--misreg-${p.name}-dy`, `${p.from.y - p.rest.y}px`],
    ]),
) as CSSProperties;

/**
 * Adds the plates' settle, for every `.misreg` in `targets`, to a timeline at `at`
 * seconds: each from the CSS first frame (t = 1) into near-register (t = 0). For a
 * caller that owns the motion (MaskReveal's `settle`, over `manual` plates).
 */
export function settlePlates(tl: gsap.core.Timeline, targets: ArrayLike<HTMLElement>, at = 0) {
    const els = Array.from(targets);
    if (!els.length) return;
    PLATES.forEach((p, i) => {
        tl.to(els, { [`--misreg-${p.name}-t`]: 0, duration: 1.4, ease: "expo.out" }, at + i * 0.08);
    });
}

type Props = {
    children: ReactNode;
    className?: string;
    /** Seconds to wait after entering before the plates start to settle. */
    delay?: number;
    /** ScrollTrigger start; defaults to the top passing 88% of the viewport. Already
     *  in view at load, it settles at once. */
    start?: string;
    /** Always on screen at load (the opening's headline): settle after `delay`, with no
     *  ScrollTrigger to create and measure while the page hydrates. */
    immediate?: boolean;
    /** The caller settles the plates (settlePlates, in its own timeline): print them
     *  only, with no motion or trigger of their own. */
    manual?: boolean;
};

export default function Misregister({
    children,
    className,
    delay = 0,
    start = "top 88%",
    immediate = false,
    manual = false,
}: Props) {
    const ref = useRef<HTMLSpanElement>(null);
    const reduced = useReducedMotion();

    useEffect(() => {
        const el = ref.current;
        if (!el || manual || reduced || prefersReducedMotion()) return;
        gsap.registerPlugin(ScrollTrigger);

        const ctx = gsap.context(() => {
            const tl = gsap.timeline({
                delay,
                scrollTrigger: immediate
                    ? undefined
                    : {
                          trigger: el,
                          start,
                          once: true,
                          // Too near the page's end ever to reach `start`: settle now.
                          onRefresh: (self) => {
                              if (self.start >= ScrollTrigger.maxScroll(window)) self.animation?.play();
                          },
                      },
            });
            settlePlates(tl, [el]);
        }, el);

        return () => ctx.revert();
    }, [reduced, delay, start, immediate, manual]);

    return (
        <span ref={ref} className={cn("misreg", className)} style={PLATE_VARS}>
            {children}
        </span>
    );
}
