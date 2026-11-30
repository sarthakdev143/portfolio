"use client";
// components/v2/Stage.tsx
// The conductor. Scroll is a timeline: the page's height is only the length of the
// dive, and everything on screen (the 3D world, every line of text) is fixed and driven
// by where on that timeline the visitor is. It decides:
//  - where we are (u: beat index + progress through it, smoothed),
//  - which beat's words are in, entering or leaving (from position, never from events),
//  - when the scroll settles onto a beat after the visitor lets go,
//  - what the pointer and the keys do.
import { useEffect, useRef } from "react";
import { getLenis } from "@/lib/lenis";
import type { SceneApi } from "./scene";
import { HOLDS } from "./poses";
import { TRIDENT_FILES } from "@/components/stage/trident-files";

const SETTLE_IDLE = 160; // ms without input before the scroll settles
// One gesture moves one beat; the next can start only once the move has played and the
// new beat's words have come in and can be read.
const MOVE_DWELL = 1900; // ms after a move ends
const MOVE_TIME = 2.7; // s for a move to the next beat
const RISE_TIME = 4.2; // s for the rise from the last beat back to the surface

type Beat = { el: HTMLElement; layer: HTMLElement | null; top: number; h: number; hold: number };

export default function Stage() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const hitRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current!;
        const hit = hitRef.current!;
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // ?still: no settling (for looking at a frame mid-move while reviewing).
        const noSettle = new URLSearchParams(window.location.search).has("still");
        let disposed = false;
        let scene: SceneApi | null = null;

        // ── Beats, measured from the page itself ──
        let beats: Beat[] = [];
        const measure = () => {
            const els = [...document.querySelectorAll<HTMLElement>(".v2-beat")];
            beats = els.map((el, i) => ({
                el,
                layer: el.querySelector<HTMLElement>(".v2-layer"),
                top: el.offsetTop,
                // The last beat can only be scrolled until the page's bottom meets the
                // screen's: its timeline runs over that shorter span, so the very bottom
                // is the very end of the rise.
                h: el.offsetHeight - (i === els.length - 1 ? window.innerHeight : 0),
                // The still part of the beat, where its change plays out (data-hold).
                hold: Number(el.dataset.hold) || 0.35,
            }));
            beats.forEach((b, k) => (HOLDS[k] = b.hold));
        };
        measure();
        for (const b of beats) b.layer?.setAttribute("data-fresh", "");

        // Where a scroll position sits on the timeline: beat k plus progress through it.
        const uOf = (y: number) => {
            for (let k = beats.length - 1; k >= 0; k--) if (y >= beats[k].top) return k + Math.min(1.6, (y - beats[k].top) / beats[k].h);
            return 0;
        };
        // Where the scroll settles on a beat: just inside its hold, so its change is still to
        // come and the visitor scrolls it through.
        /** The end of a beat's hold: where a visitor who pushed a little past it comes back to
         *  (their place is kept; the change there has already played). */
        const holdEnd = (k: number) => beats[k].top + beats[k].h * beats[k].hold - 4;
        const holdMid = (k: number) => beats[k].top + beats[k].h * beats[k].hold * (k === 0 ? 0.3 : 0.04);
        /** The beat whose hold is nearest a scroll position. */
        const nearest = (y: number) => {
            let best = 0;
            beats.forEach((_, k) => {
                if (Math.abs(holdMid(k) - y) < Math.abs(holdMid(best) - y)) best = k;
            });
            return best;
        };

        // ── Scroll state ──
        let S = window.scrollY;
        let Sm = S; // smoothed: what the visuals follow
        let dir: "down" | "up" = "down";
        let lastY = S;
        let lastInput = performance.now();
        let settling = false;
        let speed = 0; // beats per second, smoothed
        const onInput = () => {
            lastInput = performance.now();
            settling = false;
        };

        // ── One gesture, one beat ──
        // A wheel spin, a trackpad flick, a swipe or a key moves exactly one beat, and the
        // page holds while the move plays and for a moment after arrival: a long flick or a
        // fast wheel can no longer race past a beat before its words have been read.
        let lockUntil = 0;
        let tween = 0;
        const locked = () => performance.now() < lockUntil;
        // Review (?probe): every move and why, to check one gesture makes one move.
        const moveLog: [number, string, number, number][] | null = /probe/.test(window.location.search) ? [] : null;
        if (moveLog) (window as unknown as { __moves: typeof moveLog }).__moves = moveLog;
        let why = "";
        const moveTo = (target: number, dur: number) => {
            moveLog?.push([Math.round(performance.now()), why || "?", Math.round(window.scrollY), Math.round(target)]);
            why = "";
            const lenis = getLenis() as unknown as { scrollTo: (t: number, o: object) => void } | null;
            settling = true;
            cancelAnimationFrame(tween);
            // Lenis animates only while it's smoothing (wheel); on touch it ignores scrollTo,
            // so there the move is a plain linear scroll (the camera path does the easing).
            if (lenis && root.classList.contains("lenis-smooth")) lenis.scrollTo(target, { duration: dur, easing: (t: number) => t, force: true });
            else {
                const y0 = window.scrollY;
                const t0 = performance.now();
                const run = (now: number) => {
                    const k = Math.min(1, (now - t0) / (dur * 1000));
                    window.scrollTo(0, y0 + (target - y0) * k);
                    if (k < 1) tween = requestAnimationFrame(run);
                };
                tween = requestAnimationFrame(run);
            }
            lockUntil = performance.now() + dur * 1000 + MOVE_DWELL;
        };
        const step = (d: 1 | -1) => {
            const k = nearest(S);
            if (d > 0 && k >= beats.length - 1) return moveTo(document.documentElement.scrollHeight - window.innerHeight, RISE_TIME);
            if (d < 0 && k <= 0) return;
            moveTo(holdMid(k + d), MOVE_TIME);
        };
        // Overlays that scroll themselves (the sheets, the terminal, the privacy notes).
        const ownScroll = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('[aria-modal="true"], .term-paper, .foot-privacy-body');
        const intercept = !reduce && !noSettle;
        let lastWheel = 0;
        let lastMag = 0;
        let spent = false; // this gesture has already moved a beat (or arrived while locked)
        let acc = 0;
        const onWheel = (e: WheelEvent) => {
            if (!intercept || ownScroll(e.target)) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            e.preventDefault();
            e.stopImmediatePropagation(); // the page itself never scrolls from the wheel: moves do
            onInput();
            const now = performance.now();
            const mag = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
            // A new gesture: after a pause, or a fresh push stronger than a fading tail.
            if (now - lastWheel > 180 || mag > lastMag * 1.6 + 4) {
                spent = false;
                acc = 0;
            }
            lastWheel = now;
            lastMag = mag;
            if (!live || spent) return;
            if (locked()) {
                spent = true; // its inertia must not start a move once the hold ends
                return;
            }
            acc += e.deltaY;
            if (Math.abs(acc) < 12) return;
            spent = true;
            why = "wheel";
            step(acc > 0 ? 1 : -1);
        };
        let touchY = 0;
        let touchLast = 0;
        let touching = false;
        const onTouchStart = (e: TouchEvent) => {
            if (!intercept || ownScroll(e.target)) return;
            touchY = touchLast = e.touches[0]?.clientY ?? 0;
            touching = true;
        };
        const onTouchMove = (e: TouchEvent) => {
            if (!intercept || !touching) return;
            touchLast = e.touches[0]?.clientY ?? touchLast;
            if (e.cancelable) e.preventDefault();
            onInput();
        };
        const onTouchEnd = () => {
            if (!touching) return;
            touching = false;
            onInput();
            const dy = touchY - touchLast; // the last move is where the finger left
            if (!live || locked() || Math.abs(dy) < 36) return;
            why = "touch";
            step(dy > 0 ? 1 : -1);
        };
        // The browser must not start its own pan under a swipe (it would carry the page past
        // a beat before a move could begin); the sheets and the terminal still scroll inside.
        if (intercept) root.style.touchAction = "none";
        window.addEventListener("wheel", onWheel, { passive: false, capture: true });
        window.addEventListener("touchstart", onTouchStart, { passive: true, capture: true });
        window.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
        window.addEventListener("touchend", onTouchEnd, { passive: true, capture: true });

        // ── Intro: the world fades up from the dark, the trident breaks the surface,
        // then the words. (After the film, the same with white in place of the dark.)
        let t0 = Infinity;
        let live = false;
        let cueShown = false;

        // ── Words in and out ──
        const state: ("in" | "out")[] = beats.map(() => "out");
        const decode = (layer: HTMLElement) => {
            const label = layer.querySelector<HTMLElement>("[data-decode]");
            if (!label || reduce) return;
            const html = label.dataset.html ?? (label.dataset.html = label.innerHTML);
            label.innerHTML = html;
            const text = label.textContent ?? "";
            const run = (Number(label.dataset.run) || 0) + 1;
            label.dataset.run = String(run);
            const glyphs = "/\\_-+<>0123456789";
            const start = performance.now();
            const tick = () => {
                if (label.dataset.run !== String(run)) return;
                const done = Math.floor((performance.now() - start) / 22);
                if (done >= text.length) {
                    label.innerHTML = html;
                    return;
                }
                let s = "";
                for (let i = 0; i < text.length; i++) s += i < done || text[i] === " " ? text[i] : glyphs[(Math.random() * glyphs.length) | 0];
                label.textContent = s;
                requestAnimationFrame(tick);
            };
            tick();
        };
        const setState = (k: number, next: "in" | "out") => {
            const layer = beats[k].layer;
            if (!layer || state[k] === next) return;
            state[k] = next;
            layer.removeAttribute("data-fresh");
            layer.dataset.dir = dir;
            layer.dataset.state = next;
            if (next === "in") decode(layer);
        };

        // ── Settle onto a beat after the visitor lets go ──
        const settle = () => {
            const u = uOf(S);
            const k = Math.floor(u);
            const f = u - k;
            if (k >= beats.length || f <= beats[k].hold) return;
            // Past the hold by any deliberate amount: one gesture, one beat.
            const pastPx = (f - beats[k].hold) * beats[k].h;
            const last = k + 1 >= beats.length;
            const end = document.documentElement.scrollHeight - window.innerHeight;
            let target: number;
            // Intent, either way: past a rest point by any deliberate amount means "go on".
            const leftPx = (1 - f) * beats[k].h; // how far short of the next beat
            if (dir === "down") target = pastPx >= 3 ? (last ? end : holdMid(k + 1)) : holdEnd(k);
            else target = leftPx >= 6 || last ? holdEnd(k) : holdMid(k + 1);
            const dist = Math.abs(target - S) / window.innerHeight;
            // The rise back to the surface is the longest move: give it room.
            const dur = target === end ? RISE_TIME : Math.min(MOVE_TIME, Math.max(1.2, 1.0 + 0.3 * dist));
            why = "settle";
            moveTo(target, dur);
        };

        // ── Keys: one beat at a time ──
        const go = (k: number) => {
            k = Math.max(0, Math.min(beats.length - 1, k));
            const steps = Math.abs(k - Math.round(uOf(S)));
            moveTo(holdMid(k), Math.min(4.2, MOVE_TIME + 0.35 * Math.max(0, steps - 1)));
        };
        const onKey = (e: KeyboardEvent) => {
            if (reduce || !live) return;
            const t = e.target as HTMLElement | null;
            if (t?.closest("input, textarea, select, [contenteditable]")) return;
            // A sheet (Write to me, the visitor log) is open: the dive stays where it is.
            if (t?.closest("[role=dialog], dialog") || document.querySelector(".v2-sheet")) return;
            if ((e.key === " " || e.key === "Spacebar") && t?.closest("a, button, summary, [role=button]")) return;
            const k = nearest(S);
            let to: number | null = null;
            if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) to = k + 1;
            else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) to = k - 1;
            else if (e.key === "Home") to = 0;
            else if (e.key === "End") to = beats.length - 1;
            if (to === null) return;
            e.preventDefault();
            onInput();
            if (locked()) return;
            const k0 = nearest(S);
            if (to === k0 + 1 || to === k0 - 1) step(to > k0 ? 1 : -1);
            else go(to);
        };
        window.addEventListener("keydown", onKey);
        // Chapter navigation (the dive line): { detail: { k } } moves to beat k, through the
        // same hold as every other move.
        const onGo = (e: Event) => {
            const k = (e as CustomEvent<{ k: number }>).detail?.k;
            if (!live || reduce || typeof k !== "number" || locked()) return;
            if (k === nearest(S)) return;
            go(k);
        };
        window.addEventListener("v2:go", onGo);

        // ── The trident is the way in: a button over it, one beat deeper ──
        const onHit = () => {
            const k = nearest(S);
            const href = beats[k]?.el.dataset.href;
            if (href) {
                if (href.startsWith("http")) window.open(href, "_blank", "noopener");
                else window.location.href = href;
                return;
            }
            scene?.flare();
            window.setTimeout(() => go(k + 1), 420);
        };
        hit.addEventListener("click", onHit);
        const onEnter = () => scene?.hover(true);
        const onLeaveHit = () => scene?.hover(false);
        hit.addEventListener("pointerenter", onEnter);
        hit.addEventListener("pointerleave", onLeaveHit);
        hit.addEventListener("focus", onEnter);
        hit.addEventListener("blur", onLeaveHit);
        const onWater = (e: PointerEvent) => {
            const t = e.target as Element | null;
            if (!live || t?.closest("a, button, input, textarea, select, label, [role=dialog], .v2-layer")) return;
            if (scene?.pick(e.clientX, e.clientY)) return;
            scene?.flare();
        };
        window.addEventListener("pointerdown", onWater);
        // Without a world (flat, below) a row lights itself: there's no beam to flare.
        let flatLit = -1;
        const onJob = (e: Event) => {
            const i = (e as CustomEvent<{ i: number | null }>).detail?.i ?? null;
            if (scene) return scene.select(i);
            flatLit = i === null || i === flatLit ? -1 : i;
            window.dispatchEvent(new CustomEvent("v2:job", { detail: { i: flatLit } }));
        };
        window.addEventListener("v2:job-select", onJob);

        // ── Pointer ──
        const pointer = { x: 0, y: 0, active: false };
        const onMove = (e: PointerEvent) => {
            pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
            pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
            pointer.active = true;
        };
        const onLeave = () => (pointer.active = false);
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onMove, { passive: true });
        document.addEventListener("pointerleave", onLeave);

        // ── Resize ──
        let rz = 0;
        const onResize = () => {
            window.clearTimeout(rz);
            rz = window.setTimeout(() => {
                measure();
                scene?.resize(window.innerWidth, window.innerHeight);
            }, 200);
        };
        window.addEventListener("resize", onResize);

        // ── The frame loop ──
        let raf = 0;
        let last = performance.now();
        const frame = (now: number) => {
            raf = requestAnimationFrame(frame);
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            S = window.scrollY;
            // Visuals follow a smoothed scroll, capped so a flick never whips the camera.
            const beatPx = (beats[0]?.h ?? window.innerHeight * 1.6) || 1;
            const want = S - Sm;
            const maxStep = 1.6 * beatPx * dt;
            const step = Math.max(-maxStep, Math.min(maxStep, want * (1 - Math.exp(-dt * 9))));
            Sm += step;
            if (noSettle) Sm = S; // review mode: the frame shows exactly where the scroll is
            if (Math.abs(Sm - lastY) > 0.005 * window.innerHeight) {
                dir = Sm > lastY ? "down" : "up";
                lastY = Sm;
            }
            speed += (Math.abs(step) / beatPx / Math.max(dt, 1e-3) - speed) * (1 - Math.exp(-dt * 8));

            const u = uOf(Sm);
            const intro = Math.max(0, Math.min(1, (now - t0) / 2600));
            // While the film covers the screen the world isn't drawn: the GPU is the film's.
            if (scene && root.dataset.v2Film !== "playing") {
                scene.update(u, now / 1000, dt, pointer, intro);
                const kNow = nearest(Sm);
                const r = scene.focusRect(kNow);
                const label = beats[kNow]?.el.dataset.hit ?? "Dive deeper";
                if (hit.getAttribute("aria-label") !== label) hit.setAttribute("aria-label", label);
                const play = beats[kNow]?.el.hasAttribute("data-play");
                if (r && live && !play && state[kNow] === "in") {
                    hit.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
                    hit.hidden = false;
                } else hit.hidden = true;
            }

            // The words: in while the scroll is on (or near) their beat and not racing past.
            if (live) {
                const H = window.innerHeight;
                // Reduced motion: the scroll is the visitor's own (no moves between beats), so
                // the nearest beat's words stay in for its whole span.
                const kNear = reduce ? nearest(Sm) : -1;
                beats.forEach((b, k) => {
                    if (reduce) {
                        setState(k, k === kNear ? "in" : "out");
                        return;
                    }
                    const h0 = b.top, h1 = b.top + b.h * b.hold, T = b.h * (1 - b.hold);
                    const a = dir === "down" ? 0.12 * T : 0.05 * T;
                    const bb = dir === "up" ? 0.12 * T : 0.05 * T;
                    const near = Sm >= h0 - (k === 0 ? H : a) && Sm <= h1 + bb;
                    const inHold = Sm >= h0 && Sm <= h1;
                    const racing = speed >= 1.2 && !inHold;
                    setState(k, near && !racing ? "in" : "out");
                });
                const cue = S < 0.02 * H;
                if (cue !== cueShown) {
                    cueShown = cue;
                    if (cue) root.dataset.v2Cue = "";
                    else delete root.dataset.v2Cue;
                }
            } else if (now - t0 > 1900) {
                live = true;
                root.dataset.v2 = "live";
            }

            // Settle once the visitor has let go inside a move between beats.
            if (!reduce && !noSettle && live && !settling && !locked() && now - lastInput > SETTLE_IDLE && Math.abs(step) < 0.0015 * window.innerHeight) settle();
            if (settling && Math.abs(S - Sm) < 1 && now - lastInput > SETTLE_IDLE + 1600) settling = false;
            const bottom = document.documentElement.scrollHeight - window.innerHeight;
            if (live && !reduce && bottom > 0 && Sm >= bottom - 2 && S >= bottom - 2) {
                // The rise ends on beat 1's opening shot: land exactly there.
                const top = beats[0].top + 1;
                const lenis = getLenis() as unknown as { scrollTo: (t: number, o: object) => void } | null;
                cancelAnimationFrame(tween);
                lenis?.scrollTo(top, { immediate: true, force: true });
                window.scrollTo(0, top); // (Lenis ignores scrollTo on touch)
                S = Sm = lastY = top;
                settling = false;
            }
        };

        // Resolves once the film (if one is playing) has handed over to the world.
        const filmDone = () =>
            new Promise<void>((res) => {
                if (root.dataset.v2Film !== "playing") return res();
                window.addEventListener("v2:handoff", () => res(), { once: true });
            });
        // No world: WebGL is missing or blocked (a policy, a privacy setting, a broken driver),
        // or the scene's code didn't load. The dive still works, as words over the water's
        // colour (html[data-v2-flat], home.css); the loader isn't kept waiting for a world that
        // won't come, and the words go live as soon as the film (if any) hands over.
        const flat = () => {
            if (disposed || "v2Flat" in root.dataset) return;
            root.dataset.v2Flat = "";
            scene = null;
            root.dataset.v2Ready = "";
            window.dispatchEvent(new Event("v2:ready"));
            if (!raf) raf = requestAnimationFrame(frame);
            void filmDone().then(() => {
                if (!disposed) t0 = performance.now() - 2600; // no world to open: straight to live
            });
        };

        // The trident's files (~780 KB) start downloading as soon as the page has loaded,
        // beside the scene's code, rather than once that code has arrived and run (seconds
        // later on a slow phone); not before, where they'd hold back the first paint. Its
        // loaders then read them from the HTTP cache, or join these requests in flight.
        const prefetch = () => {
            if (disposed) return;
            for (const u of [TRIDENT_FILES.url, TRIDENT_FILES.normalMap[0], TRIDENT_FILES.masks[0]])
                void fetch(u, { priority: "low" } as RequestInit)
                    .then((r) => r.arrayBuffer())
                    .catch(() => {});
        };
        if (document.readyState === "complete") prefetch();
        else window.addEventListener("load", prefetch, { once: true });

        // The world is built under the loader (which counts its progress and starts the film
        // only once it's ready), so nothing heavy runs while the film plays. It starts once the
        // page has loaded and its first frame is on the screen, not during hydration: building
        // it is a long stretch of main-thread work (seconds on a slow machine), and begun before
        // the first frame was shown it held that frame and everything else up behind it.
        const startWorld = () => {
            if (disposed) return;
            void import("./scene")
            .then(({ createScene }) => {
            if (disposed) return;
            let made: SceneApi;
            try {
                made = createScene(canvas, { reduce });
            } catch {
                return flat();
            }
            scene = made;
            scene.resize(window.innerWidth, window.innerHeight);
            raf = requestAnimationFrame(frame);
            // The world's opening starts when it's ready and (if the film is playing) once
            // the film hands over.
            const handedOver = filmDone();
            // The film holds its last frame until the world is ready (Intro listens).
            void scene.ready.then(() => {
                root.dataset.v2Ready = "";
                window.dispatchEvent(new Event("v2:ready"));
            });
            void Promise.all([scene.ready, handedOver]).then(() => {
                if (disposed) return;
                // Back from a case study (ui/crossing.ts sets data-v2-return): the world is
                // already open, so skip its opening and go live at once on the beat we left.
                const back = "v2Return" in root.dataset;
                t0 = back ? performance.now() - 2600 : performance.now();
                if (back) scene?.finish(nearest(window.scrollY));
            });
        })
            .catch(() => flat());
        };
        const afterFirstFrame = () => requestAnimationFrame(() => window.setTimeout(startWorld, 0));
        if (document.readyState === "complete") afterFirstFrame();
        else window.addEventListener("load", afterFirstFrame, { once: true });

        return () => {
            disposed = true;
            cancelAnimationFrame(raf);
            cancelAnimationFrame(tween);
            window.removeEventListener("wheel", onWheel, { capture: true });
            root.style.touchAction = "";
            window.removeEventListener("touchstart", onTouchStart, { capture: true });
            window.removeEventListener("touchmove", onTouchMove, { capture: true });
            window.removeEventListener("touchend", onTouchEnd, { capture: true });
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("v2:go", onGo);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerdown", onMove);
            document.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("resize", onResize);
            hit.removeEventListener("click", onHit);
            hit.removeEventListener("pointerenter", onEnter);
            hit.removeEventListener("pointerleave", onLeaveHit);
            hit.removeEventListener("focus", onEnter);
            hit.removeEventListener("blur", onLeaveHit);
            window.removeEventListener("pointerdown", onWater);
            window.removeEventListener("v2:job-select", onJob);
            window.removeEventListener("load", prefetch);
            window.removeEventListener("load", afterFirstFrame);
            delete root.dataset.v2;
            delete root.dataset.v2Cue;
            scene?.dispose();
        };
    }, []);

    return (
        <>
            <canvas ref={canvasRef} className="v2-canvas" aria-hidden="true" />
            <button ref={hitRef} type="button" className="v2-hit" aria-label="Dive deeper" hidden />
        </>
    );
}
