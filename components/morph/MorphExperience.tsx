"use client";

// components/morph/MorphExperience.tsx
// The swarm: one field of particles behind the whole page. It spells the name,
// then becomes each project's architecture in turn. The page's own sections say
// which is where — the order is read from the DOM, because a role re-orders the
// chapters and the swarm has to follow.
import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import { startSwarm, type Swarm } from "./swarm";
import type { Stage } from "./stage";
import "./morph.css";

export default function MorphExperience({ children }: { children?: ReactNode }): React.ReactElement {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const root = rootRef.current;
        const canvas = canvasRef.current;
        if (!root || !canvas) return;
        const reduced = prefersReducedMotion();
        gsap.registerPlugin(ScrollTrigger);
        let stage: Stage | null = null;
        let swarm: Swarm | null = null;
        let disposed = false;
        const ctx = gsap.context(() => {}, root);

        // The font wait is a nicety: the particle text is measured in the display
        // face, so the name is drawn in the right typeface. It must not gate the
        // experience — a reader on a slow connection, or a face that never loads,
        // would get a page with no swarm at all. So each wait is raced against a
        // short timeout, and a shorthand the browser will not take cannot reject
        // the chain.
        const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

        (async () => {
            await Promise.race([document.fonts.ready, after(4000)]);
            const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
            await Promise.race([document.fonts.load(`900 100px ${family}`).catch(() => undefined), after(2000)]);
            const [{ createStage, orderFromScenes, sceneForBounds, stageParticleCount }, { sceneShapesAsync }] =
                await Promise.all([import("./stage"), import("./scenes")]);
            if (disposed) return;
            const n = stageParticleCount(window.innerWidth, window.innerHeight);
            const shapes = await sceneShapesAsync(n, family);
            await after(0);
            if (disposed) return;
            const snap = new URLSearchParams(window.location.search).has("snap");
            stage = createStage(canvas, { reducedMotion: reduced, fontFamily: family, snap, shapes });
            root.setAttribute("data-swarm", "live");
            if (reduced) {
                gsap.set(canvas, { opacity: 1 });
            } else {
                gsap.to(canvas, { opacity: 1, duration: 1.2, ease: "power2.out" });
            }

            await after(0);
            if (disposed) return;

            // The swarm reads the page: the scene sections, their order, and
            // where the hand-overs fall. It does the reading itself, so the
            // component hands over the root and nothing else.
            swarm = startSwarm({
                root,
                stage,
                scrollTrigger: ScrollTrigger,
                scrollY: () => window.scrollY,
                viewport: () => window.innerHeight,
                orderOf: orderFromScenes,
                placeOf: sceneForBounds,
            });

            ctx.add(() => {
                ScrollTrigger.create({
                    trigger: root,
                    start: "top top",
                    end: "bottom bottom",
                    onUpdate: () => {
                        stage?.setTarget(swarm ? swarm.place() : 0);
                    },
                });

                if (reduced) return;

                // The close: its last words grow in. The ending marks the close,
                // but the words it grows in are Task 10's, so the block is skipped
                // when the page does not hold them yet.
                const close = root.querySelector<HTMLElement>("section[data-scene='close']");
                if (!close) return;
                const lines = close.querySelectorAll(".mx-close-line");
                if (lines.length === 0) return;
                gsap.fromTo(lines, { yPercent: 100, opacity: 0 }, {
                    yPercent: 0,
                    opacity: 1,
                    stagger: 0.12,
                    ease: "power3.out",
                    scrollTrigger: { trigger: close, start: "top 70%", end: "top 10%", scrub: 0.8 },
                });
            });
        })().catch((error: unknown) => {
            // The swarm is a layer over the page: a failure here must not take the
            // page with it — reveal the 2D schematics in its place, and stay loud in logs.
            if (!disposed) root.setAttribute("data-swarm", "fallback");
            console.error("[morph] the swarm did not start", error);
        });

        return () => {
            disposed = true;
            root.removeAttribute("data-swarm");
            // ScrollTrigger's refresh listener is global: gsap keeps it in a
            // module-level array and a context does not track it, so the swarm
            // takes its own listener off by hand. Left on, it holds a closure
            // over a disposed stage, and React's StrictMode mounts twice.
            swarm?.dispose();
            ctx.revert();
            stage?.dispose();
        };
    }, []);

    return (
        // The root is positioned but makes no stacking context (no z-index), so
        // the canvas's negative z-index paints it behind every word of the page
        // and above the paper background.
        <div ref={rootRef} className="mx-root relative">
            <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-svh w-full opacity-0" />
            {children}
        </div>
    );
}
