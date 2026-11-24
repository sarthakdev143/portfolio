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
        let disposed = false;
        // ScrollTrigger's refresh listener is global: gsap keeps it in a
        // module-level array and a context does not track it, so the cleanup
        // takes it off by hand. Left on, it holds a closure over a disposed
        // stage, and React's StrictMode mounts twice.
        let removeRefreshListener: (() => void) | null = null;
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
            const { createStage, orderFromScenes, sceneForBounds } = await import("./stage");
            if (disposed) return;
            const snap = new URLSearchParams(window.location.search).has("snap");
            stage = createStage(canvas, { reducedMotion: reduced, fontFamily: family, snap });
            gsap.to(canvas, { opacity: 1, duration: 1.2, ease: "power2.out" });

            // The live DOM, every time: the scene sections are re-ordered for the
            // reader's role, so an array captured at mount goes stale — the bounds
            // would be built in the old order and the swarm would show the chapter
            // that *was* under the viewport.
            //
            // The scenes are the *sections*: `data-scene` on a section names the
            // shape it holds, and `shapeIndexFor` throws on a name it does not
            // know. The riso plates carry the same attribute for their own state
            // (components/three/SceneCanvas.tsx writes "idle" on them), so the
            // query asks for sections and leaves their states alone.
            const sceneSections = (): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>("section[data-scene]"));

            // Scene i holds while its section is pinned; the swarm flies to i + 1
            // across the hand-over, from just before the next section arrives until it
            // has settled in.
            let bounds: number[] = [];
            let order: number[] = [];
            const measure = () => {
                const sections = sceneSections();
                // The order and the bounds are recomputed together, never one
                // without the other: the position in the sequence means nothing
                // without the shape that sits at it.
                const next = orderFromScenes(sections.map((s) => s.dataset.scene ?? ""));
                bounds = sections.slice(0, -1).map((s) => s.offsetTop + s.offsetHeight);
                const changed = next.length !== order.length || next.some((v, i) => v !== order[i]);
                order = next;
                stage?.setSceneOrder(next);
                // The order changed under the reader: hold their place in the new
                // sequence rather than flying through the old one.
                if (changed) stage?.snapTo(sceneForBounds(bounds, window.scrollY, window.innerHeight));
            };
            measure();
            ScrollTrigger.addEventListener("refresh", measure);
            removeRefreshListener = () => ScrollTrigger.removeEventListener("refresh", measure);
            const vh = () => window.innerHeight;
            ctx.add(() => {
                ScrollTrigger.create({
                    trigger: root,
                    start: "top top",
                    end: "bottom bottom",
                    onUpdate: () => {
                        const y = window.scrollY;
                        const p = sceneForBounds(bounds, y, vh());
                        stage?.setTarget(p);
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
            ScrollTrigger.refresh();
        })().catch((error: unknown) => {
            // The swarm is a layer over the page: a failure here must not take the
            // page with it — but it must not be silent either.
            console.error("[morph] the swarm did not start", error);
        });

        return () => {
            disposed = true;
            removeRefreshListener?.();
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
