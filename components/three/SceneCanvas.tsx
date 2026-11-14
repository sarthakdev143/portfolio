"use client";

import { useEffect, useId, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion, useReducedMotion } from "@/components/print/useReducedMotion";
import { scenePool } from "./lease";
import { browserCanUseWebGL, pixelRatioFor } from "./webgl";
import type { PrintPipeline, PrintScene } from "./pipeline";

// A plate that prints a live 3D scene once its chapter comes near, and the same scene's
// still the rest of the time.
//
// The still (`fallback`) is the base layer, server-rendered, so crawlers, no-JS and
// slow loads see the plate printed. When the stage comes within half a screen, three.js
// and the scene are fetched (dynamic import: nothing of either is in the first load),
// a context is leased from the page's single-context pool and a canvas fades in over
// the still. Far away again, the canvas, its context and the scene are thrown away.
//
// Only the still, ever: under reduced motion, without WebGL2, and after another scene
// takes the context (a revoke; the plate tries again once it has left and come back).
//
// The scene is fed the ScrollTrigger progress of the chapter's section (measured only:
// nothing is pinned or tweened on the section, which React moves when the role changes)
// and a clock: seconds since it mounted, or whatever `clock` makes of them.

type Props = {
    /** Fetch and build the scene. Called each time the plate goes live. */
    load: () => Promise<PrintScene>;
    /** The scene's printed still. */
    fallback: string;
    /** What the plate shows, for the still's alt text. */
    label: string;
    /** Maps seconds since the scene mounted to the scene's time (e.g. a song's position). */
    clock?: (wallSec: number) => number;
};

type Live = {
    canvas: HTMLCanvasElement;
    pipeline: PrintPipeline;
    scene: PrintScene;
    trigger: ScrollTrigger;
    resize: ResizeObserver;
    tick: () => void;
};

export default function SceneCanvas({ load, fallback, label, clock }: Props) {
    const hostRef = useRef<HTMLDivElement>(null);
    const id = useId();
    const reduced = useReducedMotion();

    // The latest callbacks, read when used: a parent re-render (a role switch) must not
    // tear the scene down and build it again.
    const loadRef = useRef(load);
    const clockRef = useRef(clock);
    useEffect(() => {
        loadRef.current = load;
        clockRef.current = clock;
    });

    useEffect(() => {
        const host = hostRef.current;
        if (!host) return;
        const mark = (state: "idle" | "loading" | "live" | "still") => {
            host.dataset.scene = state;
        };
        // The hook reads false through hydration; ask the live preference too.
        if (reduced || prefersReducedMotion()) {
            mark("still");
            return;
        }

        gsap.registerPlugin(ScrollTrigger);
        const section = host.closest("section") ?? host;
        let live: Live | null = null;
        let generation = 0;
        let loading = -1; // the generation of the load in flight, if any
        let revoked = false;
        let visible = false;

        const stop = () => {
            generation++; // any load still in flight is now stale
            const l = live;
            if (!l) return;
            live = null;
            gsap.ticker.remove(l.tick);
            l.resize.disconnect();
            l.trigger.kill();
            try {
                l.scene.dispose();
            } finally {
                l.pipeline.dispose();
                l.canvas.remove();
                scenePool.release(id);
            }
        };

        const onRevoke = () => {
            revoked = true;
            stop();
            mark("still");
        };

        const start = async () => {
            if (live || revoked || loading === generation) return;
            if (!browserCanUseWebGL()) {
                mark("still");
                return;
            }
            const gen = ++generation;
            loading = gen;
            mark("loading");
            let pipelineModule: typeof import("./pipeline");
            let scene: PrintScene;
            try {
                [pipelineModule, scene] = await Promise.all([import("./pipeline"), loadRef.current()]);
            } catch {
                if (gen === generation) mark("still");
                return;
            } finally {
                if (loading === gen) loading = -1;
            }
            if (gen !== generation || revoked) {
                scene.dispose();
                return;
            }

            // Lease first, so whoever held the context has let it go before ours exists.
            scenePool.acquire(id, onRevoke);
            const canvas = document.createElement("canvas");
            canvas.setAttribute("aria-hidden", "true");
            canvas.className =
                "pointer-events-none absolute inset-0 block h-full w-full opacity-0 transition-opacity duration-700 ease-out";
            host.appendChild(canvas);

            const pipeline = pipelineModule.createPrintPipeline(canvas, {
                dpr: pixelRatioFor(window.innerWidth, window.devicePixelRatio),
            });
            if (!pipeline) {
                canvas.remove();
                scenePool.release(id);
                scene.dispose();
                mark("still");
                return;
            }

            const size = () => ({ w: host.clientWidth, h: host.clientHeight });
            const first = size();
            pipeline.setSize(first.w, first.h);
            scene.mount(pipeline, first);

            const trigger = ScrollTrigger.create({ trigger: section, start: "top bottom", end: "bottom top" });
            const resize = new ResizeObserver(() => {
                const s = size();
                if (s.w > 0 && s.h > 0) pipeline.setSize(s.w, s.h);
            });
            resize.observe(host);

            const t0 = performance.now();
            let shown = false;
            const tick = () => {
                // The first frame draws at once, still half a screen away, so the shaders
                // compile there rather than as the plate scrolls in. After that, only
                // frames someone can see.
                if (shown && !visible) return;
                const wall = (performance.now() - t0) / 1000;
                const t = clockRef.current ? clockRef.current(wall) : wall;
                try {
                    scene.update(trigger.progress, t);
                } catch {
                    onRevoke(); // a scene that can't draw falls back to its still for good
                    return;
                }
                if (!shown) {
                    shown = true;
                    canvas.style.opacity = "1";
                    mark("live");
                }
            };
            gsap.ticker.add(tick);

            // A context the browser takes back (GPU reset, too many tabs) is a revoke too.
            canvas.addEventListener("webglcontextlost", () => {
                if (live?.canvas === canvas) onRevoke();
            });

            live = { canvas, pipeline, scene, trigger, resize, tick };
        };

        const near = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    void start();
                } else {
                    stop();
                    revoked = false; // gone far away: it may try again when it comes back
                    mark("idle");
                }
            },
            { rootMargin: "50% 0px" },
        );
        const onScreen = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
        });
        mark("idle");
        near.observe(host);
        onScreen.observe(host);

        return () => {
            near.disconnect();
            onScreen.disconnect();
            stop();
        };
    }, [reduced, id]);

    return (
        <div ref={hostRef} className="absolute inset-0">
            {/* The still is the plate whenever the scene isn't running; a plain img, sized
                by its frame, lazy so it costs nothing until the chapter is near. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={fallback}
                alt={label}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
            />
        </div>
    );
}
