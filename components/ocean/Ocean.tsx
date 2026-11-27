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
import type { OceanEngine } from "./engine";

export default function Ocean() {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        if (!canvas) return;
        let cleanup = () => {};
        let dead = false;
        void import("./engine").then(({ OceanEngine }) => {
            if (dead) return;
            const engine = OceanEngine.create(canvas);
            if (!engine) {
                document.documentElement.dataset.ocean = "off";
                return;
            }
            cleanup = run(engine);
        });
        return () => {
            dead = true;
            cleanup();
        };
    }, []);

    return <canvas ref={ref} className="ocean-canvas" aria-hidden="true" />;
}

function run(engine: OceanEngine) {
    {
        const root = document.documentElement;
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
            const x = (e.clientX / window.innerWidth) * 2 - 1, y = -((e.clientY / window.innerHeight) * 2 - 1);
            if (engine.depth > 0.5) engine.rippleAt(x, y, 0.09);
            // Under water, a click (or tap) on the open scene sends a pulse of light.
            else if (!(e.target as Element | null)?.closest?.("a, button, input, textarea, select, label, [role=tab], summary")) engine.pulse(x, y);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });

        // In-page links glide down (or up) through the water instead of cutting to it.
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
            const a = (e.target as Element | null)?.closest?.("a[href^='#']") as HTMLAnchorElement | null;
            const id = a?.getAttribute("href")?.slice(1);
            const el = id ? document.getElementById(id) : null;
            const lenis = getLenis();
            if (!el || !lenis) return;
            e.preventDefault();
            const y = id === "top" ? 0 : el.getBoundingClientRect().top + window.scrollY;
            lenis.scrollTo(y, { duration: Math.min(5, 1.4 + Math.abs(y - window.scrollY) / 4500) });
            history.replaceState(null, "", `#${id}`);
        };
        document.addEventListener("click", onClick);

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
        let announced = false;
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
            // Past the deepest stop the camera is rising back to the surface.
            const deepest = anchors.reduce((m, a, i) => (a.depth < anchors[m].depth ? i : m), 0);
            engine.ascending = anchors.length > 0 && y > anchors[deepest].bottom + window.innerHeight * 0.25;
            if (maxScroll > window.innerHeight * 3 && y >= maxScroll - 2) loop();
            root.style.setProperty("--depth", engine.depth.toFixed(2));
            engine.render();
            if (!announced && engine.isReady()) {
                announced = true;
                oceanBus.emit({ type: "ready" });
            }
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
            document.removeEventListener("click", onClick);
            document.removeEventListener("visibilitychange", onVis);
            engine.dispose();
        };
    }
}
