"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import Host from "@/components/host/Host";
import HostBubble, { HostFacesPrefetch } from "@/components/host/HostBubble";
import MaskReveal from "@/components/print/MaskReveal";
import Misregister from "@/components/print/Misregister";
import Preload from "@/components/print/Preload";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import { OPENING_COPY } from "@/lib/copy";
import { BUBBLE_AFTER_HOST_MS, bubbleLine, entranceClock, type Greeting } from "./rules";

// The cover sheet: the same for everyone, about ten seconds.
//
// 1. Intro, timed in CSS from the first paint (globals.css, "Opening"): the press lines
//    up (Preload), the headline rises out of its masks line by line, the proof line
//    follows, and the host steps in waving. No script is needed to see any of it, so
//    the first frame is plain HTML and CSS (LCP), and the headline never waits on
//    hydration. Only the speech bubble is mounted from here: it has to know who's visiting.
// 2. Scroll: the stage is held by `position: sticky` for 100svh of scroll (also CSS, so
//    there's no pin-spacer and the server HTML is final). That scroll scrubs the type
//    back into its masks, plates slipping off register as it goes, and leaves the host
//    and his question on the sheet. At the end, `onDone` (the check-in docks, Task 7).
//
// Returning visitors are greeted by name and `onDone` fires at once. Who's visiting is
// decided by OpeningFlow from the visitor itself (rules.ts, `greetingFor`), never from
// when this finished.
// Reduced motion: no preload, no pin, no scrub, everything at rest; `onDone` fires once
// the visitor has scrolled most of the way past the opening.

type Props = {
    /** Called once: at the end of the scrub, at once for a returning visitor, or (reduced
     *  motion) once the visitor has scrolled past the opening. */
    onDone: () => void;
    /** Who the host is talking to. */
    greeting: Greeting;
};

/** Each headline line rides inside its mask; the scrub moves this, the CSS intro moves the mask's inner line. */
function Sink({ children }: { children: React.ReactNode }) {
    return <span className="opening-sink">{children}</span>;
}

const { headline, proof } = OPENING_COPY;

/** The host's expression when his line is said (it alternates with "talking" while typing). */
const BUBBLE_FACE = "smile" as const;

// Plates settle in step with each line's rise (seconds after hydration).
const PLATE_DELAY = [0.35, 0.45, 0.55];

const TITLE_LINES = [
    ...headline.lines.map((line, i) => (
        <Sink key={line}>
            <Misregister delay={PLATE_DELAY[i]} immediate>{line}</Misregister>
        </Sink>
    )),
    <Sink key="accent">
        <Misregister delay={PLATE_DELAY[2]} immediate>
            <em className="t-accent">{headline.accent}</em>
            {headline.end}
        </Misregister>
    </Sink>,
];

const PROOF_LINES = proof.map((line) => <Sink key={line}>{line}</Sink>);

/** The host's CSS entrance, if it is running on this element. */
function hostEntrance(el: HTMLElement): Animation | undefined {
    return el.getAnimations?.().find((a) => (a as CSSAnimation).animationName === "opening-host-in");
}

export default function Opening({ onDone, greeting }: Props) {
    const sectionRef = useRef<HTMLElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const figureRef = useRef<HTMLDivElement>(null);

    // `onDone` fires exactly once, whichever of its triggers comes first.
    const doneRef = useRef(false);
    const [done, setDone] = useState(false);
    const onDoneRef = useRef(onDone);
    useEffect(() => {
        onDoneRef.current = onDone;
    });
    const finish = useCallback(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        setDone(true);
        onDoneRef.current();
    }, []);

    // A visitor stored on an earlier visit arrives from RoleProvider's effect, just after
    // hydration (or after `finish`, on a page restored past the opening). Either way
    // they're greeted by name and skip the check-in.
    const returning = greeting.kind === "returning";
    useEffect(() => {
        if (returning) finish();
    }, [returning, finish]);

    // The host waits for his picture (globals.css holds him hidden until `data-ready`), so
    // it is never first painted already visible: a decorative figure arriving late on a
    // slow phone must not become the page's LCP. Once it's in, his entrance resumes on
    // its beat, or at once if the beat has passed.
    const [hostReady, setHostReady] = useState(false);
    useEffect(() => {
        const figure = figureRef.current;
        const img = figure?.querySelector("img");
        if (!figure || !img) return;
        let live = true;
        const ready = () => {
            if (!live) return;
            const entrance = hostEntrance(figure);
            const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime;
            if (entrance) entrance.currentTime = entranceClock(fcp === undefined ? Infinity : performance.now() - fcp);
            setHostReady(true);
        };
        if (img.complete) ready();
        else {
            img.addEventListener("load", ready);
            img.addEventListener("error", ready);
        }
        return () => {
            live = false;
            img.removeEventListener("load", ready);
            img.removeEventListener("error", ready);
        };
    }, []);

    // The bubble opens once he has landed (his entrance is CSS; follow it).
    const [bubbleOn, setBubbleOn] = useState(false);
    useEffect(() => {
        if (!hostReady) return;
        let timer = 0;
        let live = true;
        const show = () => {
            if (live) timer = window.setTimeout(() => setBubbleOn(true), BUBBLE_AFTER_HOST_MS);
        };
        const entrance = figureRef.current ? hostEntrance(figureRef.current) : undefined;
        // No entrance to wait for (reduced motion, or it already ended): open now.
        // A cancelled entrance (motion preference switched mid-way) rejects: open anyway.
        if (!entrance || prefersReducedMotion()) show();
        else entrance.finished.then(show, show);
        return () => {
            live = false;
            window.clearTimeout(timer);
        };
    }, [hostReady]);

    // The scrub (motion), or a plain "scrolled past" trigger (reduced motion).
    useEffect(() => {
        const section = sectionRef.current;
        const stage = stageRef.current;
        if (!section || !stage) return;
        gsap.registerPlugin(ScrollTrigger);

        const mm = gsap.matchMedia();
        mm.add(
            { motion: "(prefers-reduced-motion: no-preference)", still: "(prefers-reduced-motion: reduce)" },
            (ctx) => {
                // No pin to scrub: under reduced motion, or where the CSS that adds the
                // pin's scroll didn't apply (a browser without the `scripting` media
                // feature). A zero-length scrub would fire `onDone` on the first pixel of
                // scroll, so finish once most of the opening is above the fold instead.
                const pinned = section.offsetHeight - stage.offsetHeight > 2;
                if (ctx.conditions?.still || !pinned) {
                    ScrollTrigger.create({
                        trigger: section,
                        start: "bottom 40%",
                        onEnter: finish,
                        onRefresh: (self) => {
                            if (self.progress > 0) finish();
                        },
                    });
                    return;
                }

                // The sticky stage holds from the moment the section reaches the header
                // until its bottom reaches the stage's bottom: exactly the pin. These are
                // the opening's own positions, not MaskReveal's in-flow defaults.
                const stickyTop = () => parseFloat(getComputedStyle(stage).top) || 0;
                const atEnd = (p: number) => {
                    if (p >= 0.995) finish();
                };

                const tl = gsap.timeline({
                    defaults: { ease: "none" },
                    scrollTrigger: {
                        trigger: section,
                        start: () => `top top+=${stickyTop()}`,
                        end: () => `bottom top+=${stickyTop() + stage.offsetHeight}`,
                        scrub: 0.5,
                        invalidateOnRefresh: true,
                        onUpdate: (self) => atEnd(self.progress),
                        // Loaded (or restored) already past the opening.
                        onRefresh: (self) => atEnd(self.progress),
                    },
                });

                const sinkTitle = gsap.utils.toArray<HTMLElement>(".opening-title .opening-sink", section);
                const sinkProof = gsap.utils.toArray<HTMLElement>(".opening-proof .opening-sink", section);
                const plates = gsap.utils.toArray<HTMLElement>(".opening-title .misreg", section);

                tl.to(".opening-cue", { autoAlpha: 0, duration: 0.08 }, 0)
                    // The type slips off register as it lifts from the sheet (its own
                    // --lift, so Misregister's settle is never interrupted)…
                    .to(plates, { "--lift": 1.6, duration: 0.34, stagger: 0.07, ease: "power1.in" }, 0.14)
                    // …and sinks back into its masks, in reading order.
                    .to(sinkTitle, { yPercent: 135, duration: 0.3, stagger: 0.07, ease: "power2.in" }, 0.22)
                    .to(sinkProof, { yPercent: 135, duration: 0.22, stagger: 0.05, ease: "power2.in" }, 0.46)
                    .to(".opening-slug", { autoAlpha: 0, y: -12, duration: 0.2, ease: "power1.in" }, 0.62)
                    // A beat of stillness before the check-in docks.
                    .to({}, { duration: 0.16 });
            },
            section,
        );

        return () => mm.revert();
    }, [finish]);

    return (
        <section
            ref={sectionRef}
            id="top"
            className="opening"
            aria-labelledby="opening-title"
            data-opening={done ? "done" : "playing"}
        >
            <div ref={stageRef} className="opening-stage">
                <Preload className="opening-preload" />

                <div className="wrap opening-sheet">
                    <div className="opening-slug">
                        <div className="opening-in opening-in-slug">
                            <ChapterLabel no="00" name="Hello" meta="Indore, India" />
                        </div>
                    </div>

                    <div className="opening-body">
                        <div className="opening-copy">
                            <MaskReveal as="h1" id="opening-title" manual className="opening-title" lines={TITLE_LINES} />
                            <MaskReveal as="p" manual className="opening-proof" lines={PROOF_LINES} />
                        </div>

                        <div className="opening-host">
                            <div className="opening-bubble">
                                {/* While he steps in, fetch the bubble's faces so its chip is never empty. */}
                                {hostReady && !bubbleOn && <HostFacesPrefetch faces={[BUBBLE_FACE]} />}
                                {bubbleOn && (
                                    <HostBubble
                                        text={bubbleLine(greeting)}
                                        face={BUBBLE_FACE}
                                        side="right"
                                        // Tip over his head: the face is ~0.256 × height in from
                                        // the right of the wave pose; the tip is 8px in from the inset.
                                        tailInset="calc(var(--host-h) * 0.256 - 8px)"
                                        className="opening-bubble-in"
                                    />
                                )}
                            </div>
                            <div ref={figureRef} className="opening-figure" data-ready={hostReady ? "" : undefined}>
                                <Host
                                    pose="wave"
                                    height="100%"
                                    sizes="(max-width: 1023px) 140px, 240px"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="opening-cue" aria-hidden="true">
                        <div className="opening-in opening-in-cue">
                            <span className="t-label">Scroll</span>
                            <span className="opening-cue-rule" />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
