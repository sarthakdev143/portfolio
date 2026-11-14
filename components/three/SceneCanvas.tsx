"use client";

import { useEffect, useId, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion, useReducedMotion } from "@/components/print/useReducedMotion";
import { scenePool } from "./lease";
import { fadeInMs, MIN_HOLD_MS, nextToStart, shouldLand, type Seat } from "./handround";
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
// near at once, so it is handed round (`offer`, by the rules in handround.ts): free, it
// goes to a near plate (one on screen first); held, it moves only to a plate on screen:
// from a holder off screen at once, from one on screen once the other clearly shows more
// of itself. So the plate being looked at is never cut back to its still for one that
// isn't, and scrolling from one plate to the next, the next takes over while only its
// edge shows. The one giving it up shows its still meanwhile.
//
// The scene is fed a ScrollTrigger progress (measured only: nothing is pinned or tweened,
// least of all the section, which React moves when the role changes) and a clock:
// seconds since it mounted, or whatever `clock` makes of them. The progress is the
// chapter section's passage through the viewport, or with `track="plate"` the plate's
// own: 0 as its top comes up past the bottom of the screen, 1 as its bottom leaves the
// top. A scene that tells a story in order wants the plate's, since where the plate
// sits in its section changes with the role, the screen and an open "How it works".

export type SceneCanvasProps = {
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
    /** How much of its height is on screen now, 0 to 1. */
    share(): number;
    /** Near, not live, not loading, not failed: it would go live if offered the context. */
    waiting(): boolean;
    loading(): boolean;
    /** How long it has held the context, ms (0 if it doesn't). */
    heldMs(): number;
    start(): void;
};

const plates = new Map<string, Plate>();

/** The plates as they stand, for the hand-round's rules. */
function seats(): Seat[] {
    return Array.from(plates, ([id, p]) => ({
        id,
        near: p.near,
        visible: p.visible,
        share: p.visible ? p.share() : 0,
        waiting: p.waiting(),
        loading: p.loading(),
        heldMs: p.heldMs(),
    }));
}

/** Offers the context to the plates waiting for it, one on screen first. Called whenever
 *  a plate comes near or goes far, shows more or less of itself, settles a load, or its
 *  hold on the context runs out. A load in flight offers again when it settles. */
function offer() {
    const id = nextToStart(seats(), scenePool);
    if (id !== null) plates.get(id)?.start();
}

/** How much of `el` is inside the viewport, 0 to 1. */
function shareOnScreen(el: Element): number {
    const r = el.getBoundingClientRect();
    if (r.height <= 0) return 0;
    return Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)) / r.height;
}

/** Share-on-screen steps at which a plate re-offers the context (every 4% of it), so a
 *  handover between two plates on screen follows the scroll. */
const SHARE_STEPS = Array.from({ length: 26 }, (_, i) => i / 25);

/** Runs a step of a teardown; if it throws, the rest still runs. */
function attempt(step: () => void) {
    try {
        step();
    } catch {
        // a scene or renderer that won't dispose cleanly: the context goes regardless
    }
}

export default function SceneCanvas({ load, fallback, label, clock, track = "section" }: SceneCanvasProps) {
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
        let heldSince = 0;
        let holdTimer = 0;
        const plate: Plate = {
            near: false,
            visible: false,
            share: () => shareOnScreen(host),
            waiting: () => plate.near && !live && !loading && !failed,
            loading: () => loading,
            heldMs: () => (live ? performance.now() - heldSince : 0),
            start: () => void start(),
        };

        // Puts back everything a scene took, live or half set up: the lease and the canvas
        // first, then each of the rest on its own, so a dispose that throws can't keep the
        // page's one context.
        const teardown = (parts: Partial<Live> & Pick<Live, "canvas" | "scene">) => {
            window.clearTimeout(holdTimer);
            scenePool.release(id);
            parts.canvas.remove();
            if (parts.tick) gsap.ticker.remove(parts.tick);
            attempt(() => parts.resize?.disconnect());
            attempt(() => parts.trigger?.kill());
            attempt(() => parts.scene.dispose());
            attempt(() => parts.pipeline?.dispose());
        };

        const stop = () => {
            generation++; // any load still in flight is now stale
            const l = live;
            if (!l) return;
            live = null;
            teardown(l);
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
            } catch {
                // bring() settles its own failures; anything else is one too.
                if (gen === generation && !live) {
                    failed = true;
                    mark("still");
                }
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
                attempt(() => scene.dispose()); // gone far while it loaded
                return;
            }
            if (!shouldLand(id, seats(), scenePool)) {
                // A plate on screen has the context or wants it: wait to be offered it.
                attempt(() => scene.dispose());
                mark("idle");
                return;
            }

            // Lease first, so whoever held the context has let it go before ours exists.
            scenePool.acquire(id, onRevoke);
            heldSince = performance.now();
            const canvas = document.createElement("canvas");
            canvas.setAttribute("aria-hidden", "true");
            canvas.className =
                "pointer-events-none absolute inset-0 block h-full w-full opacity-0 transition-opacity duration-700 ease-out";
            host.appendChild(canvas);

            // Everything taken from here on, so a throw anywhere in the set-up puts it all
            // back (nothing is `live` yet, so stop() has nothing to undo).
            const parts: Partial<Live> & Pick<Live, "canvas" | "scene"> = { canvas, scene };
            try {
                const size = () => ({ w: host.clientWidth, h: host.clientHeight });
                const press = pipelineModule.createPrintPipeline(canvas, {
                    dpr: pixelRatioFor(window.innerWidth, window.devicePixelRatio),
                });
                if (!press) throw new Error("no WebGL2 context");
                parts.pipeline = press;
                const first = size();
                press.setSize(first.w, first.h);
                scene.mount(press, first);

                const trigger = ScrollTrigger.create({
                    trigger: trackRef.current === "plate" ? host : section,
                    start: "top bottom",
                    end: "bottom top",
                });
                parts.trigger = trigger;
                const resize = new ResizeObserver(() => {
                    const s = size();
                    if (s.w > 0 && s.h > 0) press.setSize(s.w, s.h);
                });
                parts.resize = resize;
                resize.observe(host);

                const t0 = performance.now();
                let shown = false;
                const tick = () => {
                    // The first frame draws at once, still half a screen away, so the
                    // shaders compile there rather than as the plate scrolls in. After
                    // that, only frames someone can see.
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
                        // Off screen it fades in slowly; on screen, how fast depends on
                        // how much of the plate shows (handround.ts fadeInMs).
                        const ms = fadeInMs(plate.visible ? shareOnScreen(host) : 0);
                        canvas.style.transitionDuration = `${ms}ms`;
                        // A crossfade someone watches eases in as well as out.
                        if (plate.visible && ms > 150) canvas.style.transitionTimingFunction = "ease-in-out";
                        canvas.style.opacity = "1";
                        mark("live");
                    }
                };
                gsap.ticker.add(tick);
                parts.tick = tick;

                // A context the browser takes back (GPU reset, too many tabs) is a failure too.
                canvas.addEventListener("webglcontextlost", () => {
                    if (live?.canvas === canvas) fail();
                });

                live = { canvas, scene, pipeline: press, trigger, resize, tick };
            } catch {
                // Couldn't set up: put back everything taken and print the still until it
                // comes back.
                teardown(parts);
                failed = true;
                mark("still");
                return;
            }
            // Once the hold is up, a plate on screen showing clearly more may take over:
            // ask then, in case nothing scrolls in the meantime.
            holdTimer = window.setTimeout(offer, MIN_HOLD_MS + 50);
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
        // Fires as the plate comes on screen and leaves it, and at every SHARE_STEPS step
        // of it on screen between, so a handover between two plates on screen follows
        // the scroll.
        const onScreen = new IntersectionObserver(
            (entries) => {
                plate.visible = latest(entries);
                offer();
            },
            { threshold: SHARE_STEPS },
        );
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
