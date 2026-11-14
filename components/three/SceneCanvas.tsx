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
// Only the still, ever: under reduced motion, without WebGL2, and after the scene fails
// (a draw that throws, a context the browser takes back; it tries again once it has
// left and come back).
//
// The page has one context (lease.ts), and neighbouring chapters' plates can both be
// near at once, so it is handed round (`offer`): free, it goes to a near plate (one on
// screen first); held, it moves only to a plate on screen from one that isn't. So the
// plate being looked at is never cut back to its still for one that isn't, and a plate
// scrolled back to takes the context back as it comes on screen. The one giving it up
// shows its still meanwhile.
//
// The scene is fed a ScrollTrigger progress (measured only: nothing is pinned or tweened,
// least of all the section, which React moves when the role changes) and a clock:
// seconds since it mounted, or whatever `clock` makes of them. The progress is the
// chapter section's passage through the viewport, or with `track="plate"` the plate's
// own: 0 as its top comes up past the bottom of the screen, 1 as its bottom leaves the
// top. A scene that tells a story in order wants the plate's, since where the plate
// sits in its section changes with the role, the screen and an open "How it works".

type Props = {
    /** Fetch and build the scene. Called each time the plate goes live. */
    load: () => Promise<PrintScene>;
    /** The scene's printed still. */
    fallback: string;
    /** What the plate shows, for the still's alt text. */
    label: string;
    /** Maps seconds since the scene mounted to the scene's time (e.g. a song's position). */
    clock?: (wallSec: number) => number;
    /** Whose passage through the viewport is the scene's progress: the chapter section's
     *  (the default) or the plate's own. Read when the scene goes live. */
    track?: "section" | "plate";
};

type Live = {
    canvas: HTMLCanvasElement;
    pipeline: PrintPipeline;
    scene: PrintScene;
    trigger: ScrollTrigger;
    resize: ResizeObserver;
    tick: () => void;
};

/** A plate on the page, as the context's hand-round sees it. */
type Plate = {
    near: boolean;
    visible: boolean;
    /** Near, not live, not loading, not failed: it would go live if offered the context. */
    waiting(): boolean;
    loading(): boolean;
    start(): void;
};

const plates = new Map<string, Plate>();

/** Whether plate `id` may take the context now: nobody else holds it, or `id` is on
 *  screen and whoever holds it isn't. */
function mayTake(id: string): boolean {
    const holder = scenePool.active().find((h) => h !== id);
    if (holder === undefined) return true;
    return !!plates.get(id)?.visible && !plates.get(holder)?.visible;
}

/** Offers the context to the plates waiting for it, one on screen first. Called whenever
 *  a plate comes near or goes far, shows or hides, or settles a load. One load at a
 *  time: the one in flight offers again when it settles. */
function offer() {
    let pick: string | null = null;
    for (const [id, p] of plates) {
        if (p.loading()) return;
        if (!p.waiting() || !mayTake(id)) continue;
        if (pick === null || (p.visible && !plates.get(pick)?.visible)) pick = id;
    }
    if (pick !== null) plates.get(pick)?.start();
}

export default function SceneCanvas({ load, fallback, label, clock, track = "section" }: Props) {
    const hostRef = useRef<HTMLDivElement>(null);
    const id = useId();
    const reduced = useReducedMotion();

    // The latest callbacks, read when used: a parent re-render (a role switch) must not
    // tear the scene down and build it again.
    const loadRef = useRef(load);
    const clockRef = useRef(clock);
    const trackRef = useRef(track);
    useEffect(() => {
        loadRef.current = load;
        clockRef.current = clock;
        trackRef.current = track;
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
        let loading = false;
        let failed = false;
        const plate: Plate = {
            near: false,
            visible: false,
            waiting: () => plate.near && !live && !loading && !failed,
            loading: () => loading,
            start: () => void start(),
        };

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

        // Another plate took the context: the still until it's offered back.
        const onRevoke = () => {
            stop();
            mark("still");
        };

        // This plate can't draw: the still until it has gone far and come back.
        const fail = () => {
            failed = true;
            stop();
            mark("still");
            offer();
        };

        const start = async () => {
            if (live || loading || failed) return;
            if (!browserCanUseWebGL()) {
                failed = true;
                mark("still");
                return;
            }
            const gen = ++generation;
            loading = true;
            mark("loading");
            try {
                await bring(gen);
            } finally {
                loading = false;
                offer(); // however it went, the context may now be someone's to take
            }
        };

        const bring = async (gen: number) => {
            let pipelineModule: typeof import("./pipeline");
            let scene: PrintScene;
            try {
                [pipelineModule, scene] = await Promise.all([import("./pipeline"), loadRef.current()]);
            } catch {
                if (gen === generation) {
                    failed = true;
                    mark("still");
                }
                return;
            }
            if (gen !== generation) {
                scene.dispose(); // gone far while it loaded
                return;
            }
            if (!mayTake(id)) {
                scene.dispose(); // a plate on screen has the context: wait to be offered it
                mark("idle");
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
                failed = true;
                mark("still");
                return;
            }

            const size = () => ({ w: host.clientWidth, h: host.clientHeight });
            const first = size();
            pipeline.setSize(first.w, first.h);
            scene.mount(pipeline, first);

            const trigger = ScrollTrigger.create({
                trigger: trackRef.current === "plate" ? host : section,
                start: "top bottom",
                end: "bottom top",
            });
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
                if (shown && !plate.visible) return;
                const wall = (performance.now() - t0) / 1000;
                const t = clockRef.current ? clockRef.current(wall) : wall;
                try {
                    scene.update(trigger.progress, t);
                } catch {
                    fail();
                    return;
                }
                if (!shown) {
                    shown = true;
                    // Going live already on screen (handed the context as it came into
                    // view): swap fast, while only the plate's edge shows, rather than
                    // crossfade the still into a different moment of the scene.
                    if (plate.visible) canvas.style.transitionDuration = "150ms";
                    canvas.style.opacity = "1";
                    mark("live");
                }
            };
            gsap.ticker.add(tick);

            // A context the browser takes back (GPU reset, too many tabs) is a failure too.
            canvas.addEventListener("webglcontextlost", () => {
                if (live?.canvas === canvas) fail();
            });

            live = { canvas, pipeline, scene, trigger, resize, tick };
        };

        // An observer can deliver several entries for the plate at once (it moved again
        // before the first was delivered: a role switch reorders the chapters right after
        // the first layout), so only the latest says where it is now.
        const latest = (entries: IntersectionObserverEntry[]) => entries[entries.length - 1].isIntersecting;
        const near = new IntersectionObserver(
            (entries) => {
                plate.near = latest(entries);
                if (!plate.near) {
                    stop();
                    failed = false; // gone far away: it may try again when it comes back
                    mark("idle");
                }
                offer();
            },
            { rootMargin: "50% 0px" },
        );
        const onScreen = new IntersectionObserver((entries) => {
            plate.visible = latest(entries);
            offer();
        });
        plates.set(id, plate);
        mark("idle");
        near.observe(host);
        onScreen.observe(host);

        return () => {
            near.disconnect();
            onScreen.disconnect();
            plates.delete(id);
            stop();
            offer();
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
