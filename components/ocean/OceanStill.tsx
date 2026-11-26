"use client";
// components/ocean/OceanStill.tsx
// The ocean behind a case study: held at that project's depth on the dive, sinking a
// little as the article is read. The pointer still steers the light.
import { useEffect, useRef } from "react";

export default function OceanStill({ depth }: { depth: number }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const root = document.documentElement;
        let dead = false;
        let stop = () => {};
        void import("./engine").then(({ OceanEngine }) => {
            if (dead) return;
            const engine = OceanEngine.create(canvas);
            if (!engine) {
                root.dataset.ocean = "off";
                return;
            }
            root.dataset.ocean = "on";
            engine.depth = engine.target = depth;
        const onMove = (e: PointerEvent) => engine.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
        const onResize = () => engine.resize();
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("resize", onResize);
        let raf = 0;
        const frame = () => {
            const vh = window.innerHeight;
            const read = Math.min(1, window.scrollY / (vh * 2.5));
            engine.target = depth - read * 4;
            const onSheet = window.scrollY > vh * 0.82;
            if (onSheet !== (root.dataset.sheet === "")) {
                if (onSheet) root.dataset.sheet = "";
                else delete root.dataset.sheet;
            }
            if (!document.hidden) engine.render();
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
            stop = () => {
                cancelAnimationFrame(raf);
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("resize", onResize);
                engine.dispose();
            };
        });
        return () => {
            dead = true;
            stop();
            delete root.dataset.sheet;
        };
    }, [depth]);
    return <canvas ref={ref} className="ocean-canvas" aria-hidden="true" />;
}
