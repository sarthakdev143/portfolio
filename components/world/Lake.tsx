"use client";
// components/world/Lake.tsx
// The lake behind the whole page. Every frame it reads where the reader is (which
// chapter, how far through it), asks that chapter what the lake looks like there, lands
// the drops that scroll just passed, and draws. The page's sections carry
// data-chapter="<id>" in the order of CHAPTERS; that's the whole contract.
import { useEffect, useRef } from "react";
import { AUGMENT_STEP, CHAPTERS, CONTACT_DROP_R, DROP, INDEX_STATIONS, RECORD_CLIENTS, RECORD_STATIONS, chapterIndex, rainCount, stepOf, type ChapterId, type SceneCtx } from "./chapters";
import { stepAt, stepCount } from "./constellation";
import { LakeEngine } from "./engine";
import { lakeBus, lakeInput } from "./bus";
import { buildLabelSet, placeLabelSet, type LabelSet } from "./labels";
import { lakeSound, panFor } from "./sound";
import { scrambleInto } from "./scramble";
import { clamp01, hash01, lerp, luminance, mixHex, mixWorld, project, smooth, waterUnder, type Monument, type WorldState } from "./state";

const MAX_EVENTS_PER_FRAME = 5;

export default function Lake() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const layerRef = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current, layer = layerRef.current, svg = svgRef.current;
        if (!canvas || !layer || !svg) return;
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const family = getComputedStyle(root).getPropertyValue("--font-display").trim() || "sans-serif";

        const engine = LakeEngine.create(canvas, { fontFamily: family });
        if (!engine) {
            root.dataset.lake = "off";
            lakeBus.set({ mode: "off" });
            return;
        }
        root.dataset.lake = "on";
        lakeBus.set({ mode: "webgl" });
        let idle = 0;
        document.fonts
            .load(`extra-condensed 800 100px ${family}`)
            .catch(() => undefined)
            .then(() => {
                engine.markFontsReady();
                // Every word the day will raise, drawn one per idle moment.
                const ctx0: SceneCtx = { aspect: window.innerWidth / Math.max(1, window.innerHeight), hover: null };
                const words = new Map<string, Monument>();
                const add = (s: WorldState) => s.monuments.forEach((m) => words.set(`${m.word}|${m.tracking}`, m));
                for (const ch of CHAPTERS) for (const p of [0, 0.3, 0.5, 0.7, 0.9, 1]) add(ch.state(p, ctx0));
                for (const slug of Object.keys(INDEX_STATIONS)) add(CHAPTERS[chapterIndex("index")].state(0.5, { ...ctx0, hover: slug }));
                const queue = [...words.values()];
                const next = () => {
                    const m = queue.shift();
                    if (!m) return;
                    engine.prewarm(m);
                    idle = window.requestIdleCallback ? window.requestIdleCallback(next, { timeout: 2000 }) : window.setTimeout(next, 120);
                };
                idle = window.setTimeout(next, 1500);
            });

        // ── HUD constellations ────────────────────────────────────────────────
        const sets = new Map<string, LabelSet>();
        for (const ch of CHAPTERS) {
            // Doomscroller's architecture is a loop, so its last station joins its first.
            if (ch.stations.length) sets.set(ch.id, buildLabelSet(layer, svg, ch.id, ch.stations, ch.id === "doomscroller"));
        }
        for (const [slug, st] of Object.entries(INDEX_STATIONS)) sets.set(`index:${slug}`, buildLabelSet(layer, svg, `index:${slug}`, st, false));
        sets.set("record:roles", buildLabelSet(layer, svg, "record:roles", RECORD_STATIONS, false));
        sets.set("record:clients", buildLabelSet(layer, svg, "record:clients", RECORD_CLIENTS, false));
        // Company names keep their own casing ("8x", "iMerit").
        sets.get("record:roles")?.nodes.forEach((n) => (n.root.dataset.keep = ""));
        // The line over a chapter's standing word, saying what it counts.
        const note = document.createElement("p");
        note.className = "lk-note";
        layer.appendChild(note);
        let noteText = "";

        // ── Pointer: the wake ────────────────────────────────────────────────
        const pointer = { x: -1, y: -1, moved: false, last: 0, lx: -1, ly: -1 };
        const onMove = (e: PointerEvent) => {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
            pointer.moved = true;
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        const onResize = () => engine.resize();
        window.addEventListener("resize", onResize);

        // ── Frame ────────────────────────────────────────────────────────────
        let sections: HTMLElement[] = [];
        const findSections = () => {
            sections = CHAPTERS.map((c) => document.querySelector<HTMLElement>(`[data-chapter="${c.id}"]`)).filter((x): x is HTMLElement => !!x);
        };
        findSections();

        let lastA = -1, lastP = 0;
        const vis: number[] = [];
        const setVis = (i: number, v: number) => {
            const r = Math.round(v * 100) / 100;
            if (vis[i] === r || !sections[i]) return;
            vis[i] = r;
            sections[i].style.setProperty("--vis", String(r));
        };
        let nextDrip = engine.now() + 2.5, nextDrizzle = 0;
        let hoverKey: string | null = null, hoverAt = 0;
        let beatStation = 0;
        let raf = 0;
        let lastInk = "";
        let current: WorldState | null = null;

        const emit = (x: number, z: number, amp: number, kind: "plink" | "splash" | "node") => {
            engine.addRipple(x, z, amp);
            if (!lakeSound.isEnabled() || !current) return;
            const sp = project([x, 0, z], current.camPos, engine.basis, current.fov, engine.width, engine.height);
            lakeSound.play(kind, panFor(sp.visible ? sp.x / engine.width : 0.5));
        };

        const frame = () => {
            raf = reduce ? 0 : requestAnimationFrame(frame);
            if (sections.length !== CHAPTERS.length) findSections();
            if (!sections.length) return;
            const vw = engine.width, vh = engine.height;
            const y = window.scrollY;
            let A = 0;
            const tops = sections.map((el) => el.getBoundingClientRect().top + y);
            for (let i = 0; i < tops.length; i++) if (tops[i] - vh <= y + 1) A = i;
            const tIn = A === 0 ? 1 : clamp01((y - (tops[A] - vh)) / vh);
            const len = sections[A].offsetHeight;
            const pA = clamp01((y - tops[A]) / Math.max(1, len - vh));
            const ctx: SceneCtx = { aspect: vw / vh, hover: lakeInput.hover };
            const ch = CHAPTERS[A];
            const cur = ch.state(pA, ctx);
            for (let i = 0; i < sections.length; i++) {
                if (i === A) setVis(i, A === 0 ? 1 : smooth((tIn - 0.3) / 0.55));
                else if (i === A - 1) setVis(i, 1 - smooth(tIn / 0.45));
                else setVis(i, i < A ? 0 : 1);
            }
            const st = A > 0 && tIn < 1 ? mixWorld(CHAPTERS[A - 1].state(1, ctx), cur, tIn) : cur;
            current = st;
            engine.setState(st);
            const now = engine.now();

            // Drops the scroll just passed.
            if (A === lastA && pA !== lastP && !reduce) {
                const lo = Math.min(lastP, pA), hi = Math.max(lastP, pA);
                const passed = ch.events.filter((e) => e.p > lo && e.p <= hi);
                for (const e of passed.slice(-MAX_EVENTS_PER_FRAME)) {
                    const x = e.sound === "splash" ? st.drop.pos[0] : e.x;
                    emit(x, e.z, e.amp, e.sound);
                }
            }
            lastA = A;
            lastP = pA;

            if (!reduce) {
                // The hero's drop drips while it hangs; the contact's once it has formed.
                const hanging = (ch.id === "hero" && pA < DROP.fallFrom) || (ch.id === "contact" && st.drop.r > CONTACT_DROP_R * 0.9);
                if (hanging && now > nextDrip) {
                    nextDrip = now + 4.5 + hash01(Math.floor(now)) * 2.5;
                    emit(st.drop.pos[0], st.drop.pos[2], 0.012, "plink");
                }
                // 8x: a light drizzle between the scrolled drops, so the water never stills.
                if (ch.id === "8x" && tIn > 0.6 && now > nextDrizzle) {
                    nextDrizzle = now + 0.22 + Math.random() * 0.3;
                    engine.addRipple(lerp(-3.4, 7.5, Math.random()), lerp(-2.2, -13.5, Math.random()), 0.012 + Math.random() * 0.008);
                }
                // Downbeat with sound on: Sarthak's track plays, and the lanterns take the beat.
                const beats = lakeSound.trackFrame(ch.id === "downbeat" && tIn > 0.5);
                if (beats.length && ch.stations.length) {
                    const s = ch.stations[beatStation++ % ch.stations.length];
                    emit(s.pos[0], s.pos[2], 0.016, "plink");
                }
                // The wake under the cursor.
                if (pointer.moved && now - pointer.last > 0.06) {
                    const d = Math.hypot(pointer.x - pointer.lx, pointer.y - pointer.ly);
                    if (d > 6) {
                        const w = waterUnder(pointer.x, pointer.y, st.camPos, engine.basis, st.fov, vw, vh);
                        if (w) engine.addRipple(w[0], w[2], Math.min(0.0065, 0.0035 + d * 0.00004));
                        pointer.last = now;
                        pointer.lx = pointer.x;
                        pointer.ly = pointer.y;
                    }
                    pointer.moved = false;
                }
            }

            // Index: a hovered project's lanterns fire one step after another.
            const hk = ch.id === "index" ? lakeInput.hover : null;
            if (hk !== hoverKey) {
                hoverKey = hk;
                hoverAt = now;
                if (hk) {
                    const st2 = INDEX_STATIONS[hk] ?? [];
                    st2.forEach((s) => window.setTimeout(() => lakeInput.hover === hk && emit(s.pos[0], s.pos[2], 0.014, "node"), s.step * 320));
                }
            }

            // Constellation tags.
            for (const [key, set] of sets) {
                let weight = 0;
                let lit: number[] = [];
                if (key.startsWith("record:")) {
                    const on = ch.id === "record";
                    const step = on ? stepOf(pA, ch.steps ?? 1) : 0;
                    weight = on ? smooth((tIn - 0.55) / 0.45) : CHAPTERS[A - 1]?.id === "record" && tIn < 1 ? Math.pow(1 - smooth(tIn / 0.5), 2) : 0;
                    if (key === "record:roles") lit = set.stations.map((s) => (s.step === step ? 1 : 0.3));
                    else lit = set.stations.map(() => (on && step === AUGMENT_STEP ? 1 : 0));
                } else if (key.startsWith("index:")) {
                    const on = ch.id === "index" && hoverKey === key.slice(6);
                    weight = on ? tIn : 0;
                    lit = set.stations.map((s) => smooth((now - hoverAt - s.step * 0.32) / 0.25));
                } else {
                    const ci = chapterIndex(key as ChapterId);
                    const steps = stepCount(set.stations);
                    if (ci === A) {
                        weight = smooth((tIn - 0.55) / 0.45);
                        lit = set.stations.map((s) => smooth((pA - stepAt(s.step, steps)) / 0.04));
                    } else if (ci === A - 1 && tIn < 1) {
                        weight = Math.pow(1 - smooth(tIn / 0.5), 2);
                        lit = set.stations.map(() => 1);
                    }
                }
                const pts = weight > 0.01 ? set.stations.map((s) => project(s.pos, st.camPos, engine.basis, st.fov, vw, vh)) : [];
                placeLabelSet(set, pts, weight, lit, vw);
            }

            // The standing word's note.
            const word = st.monuments.find((m) => m.sink < 0.05);
            const noteWeight = ch.note && word ? smooth((tIn - 0.6) / 0.4) : 0;
            if (noteWeight > 0.01 && word && ch.note) {
                const sp = project([word.x, word.height * 1.06, -word.z], st.camPos, engine.basis, st.fov, vw, vh);
                if (noteText !== ch.note) {
                    noteText = ch.note;
                    scrambleInto(note, ch.note, 600);
                }
                note.style.opacity = noteWeight.toFixed(3);
                note.style.transform = `translate3d(${sp.x.toFixed(1)}px, ${sp.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            } else if (note.style.opacity !== "0") {
                note.style.opacity = "0";
                noteText = "";
            }

            // What the HUD shows.
            const prev = CHAPTERS[Math.max(0, A - 1)];
            const minutes = A > 0 && tIn < 1 ? lerp(prev.clock[1], ch.clock[0], tIn) : lerp(ch.clock[0], ch.clock[1], pA);
            // The HUD sits over the upper sky; the copy over the horizon.
            const ink = luminance(mixHex(st.palette.skyTop, st.palette.skyHor, 0.55)) > 0.12 ? "dark" : "light";
            const pageInk = luminance(st.palette.skyHor) > 0.18 ? "dark" : "light";
            if (ink + pageInk !== lastInk) {
                lastInk = ink + pageInk;
                root.dataset.ink = ink;
                root.dataset.pageInk = pageInk;
            }
            const max = Math.max(1, document.documentElement.scrollHeight - vh);
            const eightx = chapterIndex("8x");
            lakeBus.set({
                live: true,
                chapter: ch.id,
                index: A,
                ink,
                minutes: Math.round(minutes),
                rain: A === eightx ? rainCount(pA) : A > eightx ? rainCount(1) : 0,
                step: ch.steps ? stepOf(pA, ch.steps) : 0,
                progress: clamp01(y / max),
            });

            engine.render();
        };

        if (reduce) {
            const draw = () => {
                if (!raf) raf = requestAnimationFrame(() => {
                    raf = 0;
                    frame();
                });
            };
            window.addEventListener("scroll", draw, { passive: true });
            window.addEventListener("resize", draw);
            draw();
            const t = window.setInterval(draw, 1000);
            return () => {
                window.clearInterval(t);
                window.clearTimeout(idle);
                window.cancelIdleCallback?.(idle);
                window.removeEventListener("scroll", draw);
                window.removeEventListener("resize", draw);
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("resize", onResize);
                cancelAnimationFrame(raf);
                engine.dispose();
                layer.replaceChildren();
                svg.replaceChildren();
            };
        }

        raf = requestAnimationFrame(frame);
        return () => {
            cancelAnimationFrame(raf);
            window.clearTimeout(idle);
            window.cancelIdleCallback?.(idle);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("resize", onResize);
            lakeSound.trackFrame(false);
            engine.dispose();
            layer.replaceChildren();
            svg.replaceChildren();
        };
    }, []);

    return (
        <div className="lake" aria-hidden="true">
            <canvas ref={canvasRef} className="lake-canvas" />
            <svg ref={svgRef} className="lake-wires" />
            <div ref={layerRef} className="lake-labels" />
        </div>
    );
}
