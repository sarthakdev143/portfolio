"use client";
// components/v2/ui/DiveLine.tsx
// Where you are in the dive: one hairline on the right edge, gold for the part travelled.
// No numbers, no labels. It reads the scroll (scrollY / the most it can scroll) once per
// frame at most, only while the page is scrolling; app/home.css shows it once the world
// is live and hides it under the scroll cue and the contact panel.
import { useEffect, useRef } from "react";

export default function DiveLine() {
    const fill = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const el = fill.current!;
        let raf = 0;
        let shown = -1;
        const read = () => {
            raf = 0;
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
            if (Math.abs(p - shown) < 0.0005) return;
            shown = p;
            el.style.transform = `scaleY(${p.toFixed(4)})`;
        };
        const queue = () => {
            if (!raf) raf = requestAnimationFrame(read);
        };
        read();
        window.addEventListener("scroll", queue, { passive: true });
        window.addEventListener("resize", queue);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener("scroll", queue);
            window.removeEventListener("resize", queue);
        };
    }, []);

    return (
        <div className="v2-dive" aria-hidden="true">
            <span ref={fill} />
        </div>
    );
}
