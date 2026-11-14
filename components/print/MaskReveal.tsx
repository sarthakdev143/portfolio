"use client";

import { Fragment, useEffect, useRef, type ReactNode, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion, useReducedMotion } from "./useReducedMotion";

// A headline set line by line, each line rising out of its own mask like type being
// pulled up into the forme. Lines are given, not measured, so the server HTML is
// final: no splitting on the client, no reflow, no layout shift.
//
// The hidden first frame lives in globals.css (.mask-line-inner), so it's in place
// before hydration. Under reduced motion that rule doesn't apply and this never
// animates: the lines simply sit where they are.

/** Mirrors `.mask-line-inner`'s transform in globals.css. */
const FROM_Y_PERCENT = 110;

type Props = {
    /** One entry per line, in reading order. Inline markup (accents, Misregister) is fine. */
    lines: ReactNode[];
    as?: "h1" | "h2" | "p";
    /** Tie the reveal to scroll position instead of playing once on enter. */
    scrub?: boolean;
    className?: string;
    id?: string;
    /** Seconds to wait after entering before the first line moves (ignored when scrubbing). */
    delay?: number;
    /** ScrollTrigger start. Defaults to the block's top passing 88% of the viewport
     *  (90% when scrubbing); content already in view at load plays at once. */
    start?: string;
    /** ScrollTrigger end, used when scrubbing. Clamped so a block near the page's
     *  end still finishes revealing at the bottom. */
    end?: string;
    /** The caller owns the lines' motion (the opening times its load-in in CSS, from
     *  first paint): render the masks only, with no GSAP reveal on top. */
    manual?: boolean;
};

export default function MaskReveal({
    lines,
    as = "p",
    scrub = false,
    className,
    id,
    delay = 0,
    start,
    end = "clamp(top 40%)",
    manual = false,
}: Props) {
    const ref = useRef<HTMLElement | null>(null);
    const reduced = useReducedMotion();
    // Re-run when the number of lines changes (new masks start hidden), not on every
    // new `lines` array, which would replay the reveal on each parent render.
    const lineCount = lines.length;

    useEffect(() => {
        const el = ref.current;
        if (!el || manual || reduced || prefersReducedMotion()) return;
        gsap.registerPlugin(ScrollTrigger);

        const ctx = gsap.context(() => {
            gsap.fromTo(
                ".mask-line-inner",
                // `y: 0` too: GSAP reads the CSS translateY(110%) as pixels of `y`.
                { yPercent: FROM_Y_PERCENT, y: 0 },
                {
                    yPercent: 0,
                    y: 0,
                    duration: 1.1,
                    ease: scrub ? "none" : "power4.out",
                    stagger: 0.09,
                    delay: scrub ? 0 : delay,
                    scrollTrigger: scrub
                        ? { trigger: el, start: start ?? "top 90%", end, scrub: true }
                        : {
                              trigger: el,
                              start: start ?? "top 88%",
                              once: true,
                              // Too near the page's end ever to reach `start`: reveal it
                              // now rather than leave it masked for good.
                              onRefresh: (self) => {
                                  if (self.start >= ScrollTrigger.maxScroll(window)) self.animation?.play();
                              },
                          },
                },
            );
        }, el);

        return () => ctx.revert();
    }, [reduced, scrub, delay, start, end, lineCount, manual]);

    // One element type stands in for the three allowed tags.
    const Tag = as as "p";

    return (
        <Tag ref={ref as RefObject<HTMLParagraphElement | null>} id={id} className={className}>
            {lines.map((line, i) => (
                <Fragment key={i}>
                    {/* Keeps the words apart in the text and accessible name. */}
                    {i > 0 && " "}
                    <span className="mask-line">
                        <span className="mask-line-inner">{line}</span>
                    </span>
                </Fragment>
            ))}
        </Tag>
    );
}
