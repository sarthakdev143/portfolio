"use client";

import { Fragment, useEffect, useRef, type ReactNode, type RefObject } from "react";
import gsap from "gsap";
import { settlePlates } from "./Misregister";
import { prefersReducedMotion, useReducedMotion } from "./useReducedMotion";

// A headline set line by line, each line rising out of its own mask like type being
// pulled up into the forme. Lines are given, not measured, so the server HTML is
// final: no splitting on the client, no reflow, no layout shift. (A line may wrap; it
// rises as one.)
//
// The hidden first frame lives in globals.css (.mask-line-inner, translateY(110%)), so
// it's in place before hydration, and it's where the rise starts from: GSAP reads it
// back. Without scripts, or under reduced motion, that rule doesn't apply and this
// never animates: the lines simply sit where they are.
//
// It plays once, when the block's top first comes up past `at` of the screen. That is
// an IntersectionObserver, not a ScrollTrigger: nothing is measured until the block is
// on screen, so a chapter still waiting to be laid out (globals.css, "Lazy layout") is
// never laid out early for it, and nothing needs re-measuring when a role re-orders the
// chapters or a real height arrives. A block jumped past rises when it's scrolled back
// to; one already revealed stays revealed.

/** The observer's root margin for "the top has come up past `at` of the screen": the
 *  screen, cut short at the bottom by the rest. */
export function revealMargin(at: number): string {
    return `0px 0px ${-Math.round((1 - at) * 100)}% 0px`;
}

type Props = {
    /** One entry per line, in reading order. Inline markup (accents, Misregister) is fine. */
    lines: ReactNode[];
    as?: "h1" | "h2" | "p";
    className?: string;
    id?: string;
    /** Seconds to wait, once it's due, before the first line moves. */
    delay?: number;
    /** How far down the screen the block's top must come before it plays: 0.88 is 88%. */
    at?: number;
    /** Settle the Misregister plates inside (`manual` ones) in the same motion, so a
     *  headline has one observer for both. */
    settle?: boolean;
    /** The caller owns the lines' motion (the opening times its load-in in CSS, from
     *  first paint): render the masks only, with no reveal on top. */
    manual?: boolean;
};

export default function MaskReveal({
    lines,
    as = "p",
    className,
    id,
    delay = 0,
    at = 0.88,
    settle = false,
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

        const ctx = gsap.context(() => {}, el);
        const io = new IntersectionObserver(
            (entries) => {
                if (!entries.some((e) => e.isIntersecting)) return;
                io.disconnect();
                ctx.add(() => {
                    const tl = gsap.timeline({ delay });
                    // From the CSS first frame (GSAP reads it as pixels of `y`) to rest.
                    const inner = el.querySelectorAll<HTMLElement>(".mask-line-inner");
                    tl.to(inner, { y: 0, yPercent: 0, duration: 1.1, ease: "power4.out", stagger: 0.09 }, 0);
                    // The plates come into register as the type arrives.
                    if (settle) settlePlates(tl, el.querySelectorAll<HTMLElement>(".misreg"), 0.15);
                });
            },
            { rootMargin: revealMargin(at) },
        );
        io.observe(el);

        return () => {
            io.disconnect();
            ctx.revert();
        };
    }, [reduced, delay, at, settle, lineCount, manual]);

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
