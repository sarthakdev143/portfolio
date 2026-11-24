"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import ChapterLabel from "@/components/chapters/ChapterLabel";
import MaskReveal from "@/components/print/MaskReveal";
import Misregister from "@/components/print/Misregister";
import Preload from "@/components/print/Preload";
import { OPENING_COPY } from "@/lib/copy";

// The cover sheet: the same for everyone.
//
// 1. Intro, timed in CSS from the first paint (globals.css, "Opening"): the press lines
//    up (Preload), the headline rises out of its masks line by line, and the proof line
//    follows. No script is needed to see any of it, so the first frame is plain HTML and
//    CSS (LCP), and the headline never waits on hydration. The swarm behind the sheet
//    holds the name (`data-scene="hero"`).
// 2. Scroll: the stage is held by `position: sticky` for 100svh of scroll (also CSS, so
//    there's no pin-spacer and the server HTML is final). That scroll scrubs the type
//    back into its masks, plates slipping off register as it goes. At the end, `onDone`
//    fires so the check-in can offer itself.
//
// Reduced motion: no preload, no pin, no scrub, everything at rest; `onDone` fires once
// the visitor has scrolled most of the way past the opening.

type Props = {
    /** Called once: at the end of the scrub, or (reduced motion) once the visitor has
     *  scrolled past the opening. */
    onDone: () => void;
};

/** Each headline line rides inside its mask; the scrub moves this, the CSS intro moves the mask's inner line. */
function Sink({ children }: { children: React.ReactNode }) {
    return <span className="opening-sink">{children}</span>;
}

const { headline, proof } = OPENING_COPY;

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

export default function Opening({ onDone }: Props) {
    const sectionRef = useRef<HTMLElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);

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
                    // A beat of stillness before the check-in offers itself.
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
            data-scene="hero"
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
