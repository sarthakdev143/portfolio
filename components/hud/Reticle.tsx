"use client";
// components/hud/Reticle.tsx
// Four hairline corners that close on whatever the mouse is over (links, buttons, the
// scrubber, index rows), and ease from one target to the next. Mouse only; nothing on
// touch, nothing under reduced motion.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/components/hooks/useReducedMotion";
import { lakeSound, panFor } from "@/components/world/sound";

const TARGETS = "a, button, summary, input, textarea, select, [data-reticle]";
const PAD = 6;

export default function Reticle() {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el || prefersReducedMotion()) return;
        const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
        if (!fine.matches) return;

        let target: Element | null = null;
        let raf = 0;
        const cur = { x: 0, y: 0, w: 0, h: 0 }, dst = { x: 0, y: 0, w: 0, h: 0 };

        const measure = () => {
            if (!target || !target.isConnected) return false;
            const r = target.getBoundingClientRect();
            if (r.width < 4 || r.height < 4 || r.width > window.innerWidth * 0.95) return false;
            dst.x = r.left - PAD;
            dst.y = r.top - PAD;
            dst.w = r.width + PAD * 2;
            dst.h = r.height + PAD * 2;
            return true;
        };
        const step = () => {
            raf = 0;
            if (!measure()) {
                release();
                return;
            }
            const k = 0.28;
            cur.x += (dst.x - cur.x) * k;
            cur.y += (dst.y - cur.y) * k;
            cur.w += (dst.w - cur.w) * k;
            cur.h += (dst.h - cur.h) * k;
            el.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0)`;
            el.style.width = `${cur.w.toFixed(1)}px`;
            el.style.height = `${cur.h.toFixed(1)}px`;
            raf = requestAnimationFrame(step);
        };
        const release = () => {
            target = null;
            el.dataset.on = "false";
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
        };
        const onMove = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            const hit = (e.target instanceof Element ? e.target : null)?.closest(TARGETS) ?? null;
            if (!hit) {
                if (target) release();
                return;
            }
            if (hit === target) return;
            const fresh = !target;
            target = hit;
            if (!measure()) {
                release();
                return;
            }
            if (fresh) Object.assign(cur, { x: dst.x - 10, y: dst.y - 10, w: dst.w + 20, h: dst.h + 20 });
            el.dataset.on = "true";
            lakeSound.tick(panFor((dst.x + dst.w / 2) / window.innerWidth), 1.25);
            if (!raf) raf = requestAnimationFrame(step);
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("blur", release);
        document.documentElement.addEventListener("pointerleave", release);
        return () => {
            if (raf) cancelAnimationFrame(raf);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("blur", release);
            document.documentElement.removeEventListener("pointerleave", release);
        };
    }, []);

    return (
        <div ref={ref} className="reticle" data-on="false" aria-hidden="true">
            <i data-c="tl" />
            <i data-c="tr" />
            <i data-c="bl" />
            <i data-c="br" />
        </div>
    );
}
