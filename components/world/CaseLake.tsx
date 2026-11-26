"use client";
// components/world/CaseLake.tsx
// A case study's cover: the same lake, held at its chapter's moment, the architecture
// lit as lanterns and labelled. A pulse keeps walking the pipeline, one station after
// another, and the cursor still leaves its wake.
import { useEffect, useRef } from "react";
import { caseScene, type SceneCtx } from "./chapters";
import { stepCount } from "./constellation";
import { LakeEngine } from "./engine";
import { buildLabelSet, placeLabelSet } from "./labels";
import { lakeSound, panFor } from "./sound";
import { luminance, mixHex, project, smooth, waterUnder } from "./state";

export default function CaseLake({ slug }: { slug: string }) {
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
            return;
        }
        root.dataset.lake = "on";
        document.fonts
            .load(`extra-condensed 800 100px ${family}`)
            .catch(() => undefined)
            .then(() => engine.markFontsReady());

        const scene = caseScene(slug);
        const set = buildLabelSet(layer, svg, slug, scene.stations, slug === "doomscroller");
        const steps = stepCount(scene.stations);
        const born = engine.now();
        let nextStep = born + 1.2, step = 0;
        const pointer = { x: 0, y: 0, lx: 0, ly: 0, moved: false, last: 0 };
        const onMove = (e: PointerEvent) => {
            pointer.x = e.clientX;
            pointer.y = e.clientY;
            pointer.moved = true;
        };
        const onResize = () => engine.resize();
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("resize", onResize);

        let raf = 0;
        const frame = () => {
            raf = reduce ? 0 : requestAnimationFrame(frame);
            const vw = engine.width, vh = engine.height;
            const ctx: SceneCtx = { aspect: vw / vh, hover: null };
            const st = scene.state(ctx);
            // The cover fades as the article rises over it.
            const fade = 1 - smooth(window.scrollY / (vh * 0.9));
            engine.setState(st);
            const now = engine.now();
            if (!reduce && now > nextStep && steps > 0) {
                nextStep = now + 1.1;
                for (const s of scene.stations.filter((x) => x.step === step)) {
                    engine.addRipple(s.pos[0], s.pos[2], 0.016);
                    if (lakeSound.isEnabled()) {
                        const sp = project(s.pos, st.camPos, engine.basis, st.fov, vw, vh);
                        lakeSound.node(panFor(sp.x / vw));
                    }
                }
                step = (step + 1) % steps;
            }
            if (!reduce && pointer.moved && now - pointer.last > 0.06 && Math.hypot(pointer.x - pointer.lx, pointer.y - pointer.ly) > 6) {
                const w = waterUnder(pointer.x, pointer.y, st.camPos, engine.basis, st.fov, vw, vh);
                if (w) engine.addRipple(w[0], w[2], 0.005);
                pointer.last = now;
                pointer.lx = pointer.x;
                pointer.ly = pointer.y;
                pointer.moved = false;
            }
            const intro = smooth((now - born - 0.6) / 1.2);
            const pts = scene.stations.map((s) => project(s.pos, st.camPos, engine.basis, st.fov, vw, vh));
            placeLabelSet(set, pts, intro * fade, scene.stations.map((s) => smooth((now - born - 0.8 - s.step * 0.3) / 0.3)), vw);
            const onSheet = window.scrollY > vh * 0.82;
            root.dataset.ink = onSheet || luminance(mixHex(st.palette.skyTop, st.palette.skyHor, 0.55)) > 0.12 ? "dark" : "light";
            if (onSheet !== (root.dataset.sheet === "")) {
                if (onSheet) root.dataset.sheet = "";
                else delete root.dataset.sheet;
            }
            engine.render();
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
            const t = window.setInterval(draw, 1000);
            draw();
            return () => {
                window.clearInterval(t);
                window.removeEventListener("scroll", draw);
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
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("resize", onResize);
            engine.dispose();
            layer.replaceChildren();
            svg.replaceChildren();
        };
    }, [slug]);

    return (
        <div className="lake" aria-hidden="true">
            <canvas ref={canvasRef} className="lake-canvas" />
            <svg ref={svgRef} className="lake-wires" />
            <div ref={layerRef} className="lake-labels" />
        </div>
    );
}
