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

const SETTLE_IDLE = 160; // ms without input before the scroll settles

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
        window.addEventListener("wheel", onInput, { passive: true });
        window.addEventListener("touchmove", onInput, { passive: true });
        window.addEventListener("touchend", onInput, { passive: true });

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
            const lenis = getLenis() as unknown as { scrollTo: (t: number, o: object) => void } | null;
            settling = true;
            // The rise back to the surface is the longest move: give it room.
            const dur = target === end ? 3.8 : Math.min(3.0, Math.max(2.4, 2.0 + 0.3 * dist));
            if (lenis) lenis.scrollTo(target, { duration: dur, easing: (t: number) => t });
            else window.scrollTo({ top: target, behavior: "smooth" });
        };

        // ── Keys: one beat at a time ──
        const go = (k: number) => {
            k = Math.max(0, Math.min(beats.length - 1, k));
            const lenis = getLenis() as unknown as { scrollTo: (t: number, o: object) => void } | null;
            const steps = Math.abs(k - Math.round(uOf(S)));
            settling = true;
            if (lenis) lenis.scrollTo(holdMid(k), { duration: Math.min(3.8, 2.4 + 0.35 * Math.max(0, steps - 1)), easing: (t: number) => t });
            else window.scrollTo({ top: holdMid(k), behavior: "smooth" });
        };
        const onKey = (e: KeyboardEvent) => {
            if (reduce || !live) return;
            const t = e.target as HTMLElement | null;
            if (t?.closest("input, textarea, select, [contenteditable]")) return;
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
            go(to);
        };
        window.addEventListener("keydown", onKey);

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
            scene?.flare();
        };
        window.addEventListener("pointerdown", onWater);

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
            if (scene) {
                scene.update(u, now / 1000, dt, pointer, intro);
                const kNow = nearest(Sm);
                const r = scene.focusRect(kNow);
                const label = beats[kNow]?.el.dataset.hit ?? "Dive deeper";
                if (hit.getAttribute("aria-label") !== label) hit.setAttribute("aria-label", label);
                if (r && live && state[kNow] === "in") {
                    hit.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
                    hit.hidden = false;
                } else hit.hidden = true;
            }

            // The words: in while the scroll is on (or near) their beat and not racing past.
            if (live) {
                const H = window.innerHeight;
                beats.forEach((b, k) => {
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
            if (!reduce && !noSettle && live && !settling && now - lastInput > SETTLE_IDLE && Math.abs(step) < 0.0015 * window.innerHeight) settle();
            if (settling && Math.abs(S - Sm) < 1 && now - lastInput > SETTLE_IDLE + 1600) settling = false;
            const bottom = document.documentElement.scrollHeight - window.innerHeight;
            if (live && !reduce && bottom > 0 && Sm >= bottom - 2 && S >= bottom - 2) {
                // The rise ends on beat 1's opening shot: land exactly there.
                const top = beats[0].top + 1;
                const lenis = getLenis() as unknown as { scrollTo: (t: number, o: object) => void } | null;
                if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
                else window.scrollTo(0, top);
                S = Sm = lastY = top;
                settling = false;
            }
        };

        // While the loader counts, the page must stay free (a frozen counter reads as broken):
        // build the world only once the film is actually playing (video decodes off the main
        // thread), or straight away when there's no film. It is ready long before the film ends.
        const filmPlaying = () =>
            new Promise<void>((res) => {
                if (root.dataset.v2Film !== "playing") return res();
                const started = performance.now();
                const id = window.setInterval(() => {
                    const v = document.querySelector<HTMLVideoElement>(".v2-intro video, video");
                    if (root.dataset.v2Film !== "playing" || (v && v.currentTime > 0.15) || performance.now() - started > 12000) {
                        window.clearInterval(id);
                        res();
                    }
                }, 100);
            });
        void filmPlaying()
            .then(() => import("./scene"))
            .then(({ createScene }) => {
            if (disposed) return;
            scene = createScene(canvas, { reduce });
            scene.resize(window.innerWidth, window.innerHeight);
            raf = requestAnimationFrame(frame);
            // The world's opening starts when it's ready and (if the film is playing) once
            // the film hands over.
            const filmDone = new Promise<void>((res) => {
                if (root.dataset.v2Film !== "playing") return res();
                window.addEventListener("v2:handoff", () => res(), { once: true });
            });
            // The film holds its last frame until the world is ready (Intro listens).
            void scene.ready.then(() => {
                root.dataset.v2Ready = "";
                window.dispatchEvent(new Event("v2:ready"));
            });
            void Promise.all([scene.ready, filmDone]).then(() => {
                if (!disposed) t0 = performance.now();
            });
        });

        return () => {
            disposed = true;
            cancelAnimationFrame(raf);
            window.removeEventListener("wheel", onInput);
            window.removeEventListener("touchmove", onInput);
            window.removeEventListener("touchend", onInput);
            window.removeEventListener("keydown", onKey);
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
