"use client";
// components/world/Lake.tsx
// The lake behind the whole page. Every frame it reads where the reader is (which
// chapter, how far through it), asks that chapter what the lake looks like there, lands
// the drops that scroll just passed, and draws. The page's sections carry
// data-chapter="<id>" in the order of CHAPTERS; that's the whole contract. It also
// marks the chapter in view [data-in] (its words rise), runs the opening (the name
// rising out of the water), drops a stone where you click, and lets the hanging drop
// lean toward the cursor.
import { useEffect, useRef } from "react";
import { AUGMENT_STEP, CHAPTERS, CONTACT_DROP_R, DROP, INDEX_STATIONS, RECORD_CLIENTS, RECORD_STATIONS, chapterIndex, rainCount, stepOf, type ChapterId, type SceneCtx } from "./chapters";
import { stepAt, stepCount } from "./constellation";
import { LakeEngine } from "./engine";
import { lakeBus, lakeInput } from "./bus";
import { buildLabelSet, placeLabelSet, type LabelSet } from "./labels";
import { lakeSound, panFor } from "./sound";
import { scrambleInto } from "./scramble";
import { clamp01, hash01, lerp, luminance, mixHex, mixWorld, project, screenRay, smooth, waterUnder, type Monument, type Vec3, type WorldState } from "./state";

const MAX_EVENTS_PER_FRAME = 5;
/** Anything a click means something on; a click anywhere else drops a stone in the lake. */
const INTERACTIVE = "a, button, input, textarea, select, label, summary, [role='slider'], [role='dialog'], .term";
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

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
            root.dataset.intro = "done";
            lakeBus.set({ mode: "off" });
            return;
        }
        root.dataset.lake = "on";
        lakeBus.set({ mode: "webgl" });

        // ── The opening: the name rises out of the lake, then the page arrives ──
        const intro = { start: -1, done: reduce || window.scrollY > 20 };
        root.dataset.intro = intro.done ? "done" : "run";
        const finishIntro = () => {
            if (intro.done) return;
            intro.done = true;
            root.dataset.intro = "done";
        };
        const introFallback = window.setTimeout(finishIntro, 6000);

        let idle = 0;
        document.fonts
            .load(`extra-condensed 800 100px ${family}`)
            .catch(() => undefined)
            .then(() => {
                engine.markFontsReady();
                intro.start = engine.now();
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
                idle = window.setTimeout(next, 3200);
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
        // The unit beside a chapter's standing word ("0 B" uploaded).
        const note = document.createElement("p");
        note.className = "lk-note";
        layer.appendChild(note);
        let noteText = "";

        // ── Pointer: the wake, the stone, the drop's lean ─────────────────────
        const pointer = { x: -1, y: -1, moved: false, last: 0, lx: -1, ly: -1, seen: false };
        const onMove = (e: PointerEvent) => {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
            pointer.moved = true;
            pointer.seen = true;
        };
        let current: WorldState | null = null;
        const onDown = (e: PointerEvent) => {
            if (reduce || !current || e.button !== 0) return;
            const t = e.target instanceof Element ? e.target : null;
            if (t?.closest(INTERACTIVE)) return;
            const w = waterUnder(e.clientX, e.clientY, current.camPos, engine.basis, current.fov, engine.width, engine.height);
            if (!w) return;
            engine.addRipple(w[0], w[2], 0.034);
            if (lakeSound.isEnabled()) lakeSound.plink(panFor(e.clientX / engine.width), 1.5);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });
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
        // A chapter's words rise when it arrives, and reset once it has gone, so they rise again.
        const setIn = (i: number, on: boolean) => {
            const el = sections[i];
            if (!el || (el.dataset.in === "") === on) return;
            if (on) {
                el.dataset.in = "";
                el.querySelectorAll<HTMLElement>("[data-scramble]").forEach((k, j) => {
                    const text = k.dataset.text ?? (k.dataset.text = k.textContent ?? "");
                    window.setTimeout(() => scrambleInto(k, text, 520), 120 + j * 90);
                });
            } else delete el.dataset.in;
        };
        let nextDrip = engine.now() + 3.5, nextDrizzle = 0;
        let hoverKey: string | null = null, hoverAt = 0;
        let beatStation = 0;
        let raf = 0;
        let lastInk = "";
        const lean = { x: 0, y: 0, z: 0, wob: 1 };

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
            const now = engine.now();
            let cur = ch.state(pA, ctx);

            // The opening.
            if (!intro.done && intro.start > 0 && A === 0) {
                const t = now - intro.start;
                const rise = easeOut((t - 0.3) / 2.6);
                cur = {
                    ...cur,
                    camPos: [cur.camPos[0], cur.camPos[1] + (1 - rise) * 0.35, cur.camPos[2] + (1 - rise) * 1.6],
                    monuments: cur.monuments.map((m) => ({ ...m, sink: Math.max(m.sink, 1 - rise) })),
                    drop: { ...cur.drop, r: cur.drop.r * smooth((t - 1.9) / 1.1) },
                };
                if (t > 2.4) finishIntro();
            } else if (!intro.done && intro.start < 0) {
                cur = { ...cur, monuments: cur.monuments.map((m) => ({ ...m, sink: 1 })), drop: { ...cur.drop, r: 0 } };
            } else if (!intro.done) finishIntro();

            for (let i = 0; i < sections.length; i++) {
                if (i === A) setVis(i, A === 0 ? 1 : smooth((tIn - 0.3) / 0.55));
                else if (i === A - 1) setVis(i, 1 - smooth(tIn / 0.45));
                else setVis(i, i < A ? 0 : 1);
                setIn(i, i === A ? (A === 0 ? intro.done : tIn > 0.5) : i === A - 1 && tIn < 0.5);
            }
            let st = A > 0 && tIn < 1 ? mixWorld(CHAPTERS[A - 1].state(1, ctx), cur, tIn) : cur;

            // The hanging drop leans toward a cursor that comes near, and trembles.
            if (st.drop.r > 0 && pointer.seen && !reduce) {
                const sp = project(st.drop.pos, st.camPos, engine.basis, st.fov, vw, vh);
                const rPx = (st.drop.r / Math.max(0.1, sp.depth)) / (2 * Math.tan((st.fov * Math.PI) / 360)) * vh;
                const d = Math.hypot(pointer.x - sp.x, pointer.y - sp.y);
                const near = sp.visible ? Math.exp(-Math.pow(d / (rPx * 3.2), 2)) : 0;
                const ray = screenRay(pointer.x, pointer.y, st.camPos, engine.basis, st.fov, vw, vh);
                const tz = (st.drop.pos[2] - st.camPos[2]) / (ray[2] || -1e-3);
                const at: Vec3 = [st.camPos[0] + ray[0] * tz, st.camPos[1] + ray[1] * tz, st.drop.pos[2]];
                const pull = 0.16 * near;
                const k = 0.08;
                lean.x += ((at[0] - st.drop.pos[0]) * pull - lean.x) * k;
                lean.y += ((at[1] - st.drop.pos[1]) * pull - lean.y) * k;
                lean.wob += (1 + 2.6 * near - lean.wob) * 0.06;
                st = { ...st, drop: { ...st.drop, pos: [st.drop.pos[0] + lean.x, st.drop.pos[1] + lean.y, st.drop.pos[2]], wobble: lean.wob } };
            }
            current = st;
            engine.setState(st);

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
                const hanging = intro.done && ((ch.id === "hero" && pA < DROP.fallFrom) || (ch.id === "contact" && st.drop.r > CONTACT_DROP_R * 0.9));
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

            // The unit beside the standing word, set at its top right like a superscript.
            const word = st.monuments.find((m) => m.sink < 0.05);
            const width = word ? engine.wordWidth(word) : null;
            const noteWeight = ch.note && word && width ? smooth((tIn - 0.6) / 0.4) : 0;
            if (noteWeight > 0.01 && word && width && ch.note) {
                const sp = project([word.x + width * 0.5, word.height * 0.98, -word.z], st.camPos, engine.basis, st.fov, vw, vh);
                if (noteText !== ch.note) {
                    noteText = ch.note;
                    scrambleInto(note, ch.note, 600);
                }
                note.style.opacity = noteWeight.toFixed(3);
                note.style.transform = `translate3d(${sp.x.toFixed(0)}px, ${sp.y.toFixed(0)}px, 0)`;
            } else if (note.style.opacity !== "0") {
                note.style.opacity = "0";
                noteText = "";
            }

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
                rain: A === eightx ? rainCount(pA) : A > eightx ? rainCount(1) : 0,
                step: ch.steps ? stepOf(pA, ch.steps) : 0,
                progress: clamp01(y / max),
            });

            engine.render();
        };

        const cleanup = () => {
            window.clearTimeout(introFallback);
            window.clearTimeout(idle);
            window.cancelIdleCallback?.(idle);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("resize", onResize);
            engine.dispose();
            layer.replaceChildren();
            svg.replaceChildren();
        };

        if (reduce) {
            const draw = () => {
                if (!raf)
                    raf = requestAnimationFrame(() => {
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
                window.removeEventListener("scroll", draw);
                window.removeEventListener("resize", draw);
                cancelAnimationFrame(raf);
                cleanup();
            };
        }

        raf = requestAnimationFrame(frame);
        return () => {
            cancelAnimationFrame(raf);
            lakeSound.trackFrame(false);
            cleanup();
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
