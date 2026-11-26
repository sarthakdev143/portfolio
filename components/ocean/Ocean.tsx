"use client";
// components/ocean/Ocean.tsx
// The ocean behind the page. Scroll sets how deep the camera goes (each section has its
// depth); the pointer steers the light and stirs the water. At the very end of the page
// the camera has risen back to the surface, and the page quietly starts again at the top.
import { useEffect, useRef } from "react";
import { getLenis } from "@/lib/lenis";
import { track } from "@/lib/track";
import { oceanBus } from "./bus";
import { cameraDepth, type Anchor } from "./depth";
import { OceanEngine } from "./engine";

export default function Ocean() {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        const root = document.documentElement;
        const engine = OceanEngine.create(canvas);
        if (!engine) {
            root.dataset.ocean = "off";
            return;
        }
        root.dataset.ocean = "on";

        let anchors: Anchor[] = [];
        let maxScroll = 0;
        const measure = () => {
            const vh = window.innerHeight;
            anchors = Array.from(document.querySelectorAll<HTMLElement>("[data-depth]")).map((el) => {
                const top = el.getBoundingClientRect().top + window.scrollY;
                const a = top - vh * 0.32;
                return { top: a, bottom: Math.max(a, top + el.offsetHeight - vh * 0.68), depth: Number(el.dataset.depth) };
            });
            maxScroll = document.documentElement.scrollHeight - vh;
        };
        measure();
        engine.depth = engine.target = cameraDepth(anchors, window.scrollY);

        const onResize = () => {
            engine.resize();
            measure();
        };
        const ro = new ResizeObserver(() => measure());
        ro.observe(document.body);
        window.addEventListener("resize", onResize);

        let lastRipple = 0;
        const onMove = (e: PointerEvent) => {
            const x = (e.clientX / window.innerWidth) * 2 - 1, y = -((e.clientY / window.innerHeight) * 2 - 1);
            engine.pointer.set(x, y);
            const now = performance.now();
            if (engine.depth > 0.5 && now - lastRipple > 70 && (e.buttons || e.pointerType !== "mouse")) {
                engine.rippleAt(x, y, 0.06);
                lastRipple = now;
            } else if (engine.depth > 0.5 && now - lastRipple > 260) {
                engine.rippleAt(x, y, 0.018);
                lastRipple = now;
            }
        };
        const onDown = (e: PointerEvent) => {
            if (engine.depth > 0.5) engine.rippleAt((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1), 0.09);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });

        const off = oceanBus.on((e) => {
            if (e.type === "job") engine.setJob(e.index);
            else if (e.type === "jelly") engine.setJelly(e.index);
            else if (e.type === "bottle") engine.setBottle(e.index);
            else if (e.type === "launch") engine.launch();
            else if (e.type === "splash") engine.rippleAt(e.x, e.y, 0.12);
        });

        // Back to the top, invisibly: the last screen is the surface again.
        let looping = false;
        const loop = () => {
            if (looping) return;
            looping = true;
            track("dive_loop");
            const lenis = getLenis();
            if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
            else window.scrollTo(0, 0);
            engine.depth = engine.target = cameraDepth(anchors, 0);
            window.setTimeout(() => (looping = false), 400);
        };

        let raf = 0;
        let hidden = document.hidden;
        const onVis = () => {
            hidden = document.hidden;
            if (!hidden && !raf) raf = requestAnimationFrame(frame);
        };
        document.addEventListener("visibilitychange", onVis);
        const frame = () => {
            raf = 0;
            if (hidden) return;
            const y = window.scrollY;
            engine.target = cameraDepth(anchors, y);
            if (maxScroll > window.innerHeight * 3 && y >= maxScroll - 2) loop();
            root.style.setProperty("--depth", engine.depth.toFixed(2));
            engine.render();
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);

        return () => {
            cancelAnimationFrame(raf);
            off();
            ro.disconnect();
            window.removeEventListener("resize", onResize);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerdown", onDown);
            document.removeEventListener("visibilitychange", onVis);
            engine.dispose();
        };
    }, []);

    return <canvas ref={ref} className="ocean-canvas" aria-hidden="true" />;
}
