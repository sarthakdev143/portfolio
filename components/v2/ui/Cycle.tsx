"use client";
// components/v2/ui/Cycle.tsx
// The end of a statement that keeps changing: every few seconds it decodes into the next
// phrase (the letters scramble through glyphs and settle left to right, in gold), only
// while its beat's words are on screen and the tab is visible. It starts on (and the page
// carries, once) the first phrase; when it starts changing, screen readers are handed that
// phrase, whole, in a hidden copy (a changing line is noise to them), filled in only then so
// the page's HTML says it once. Reduced motion: it stays on the first.
import { useEffect, useRef } from "react";

const GLYPHS = "/\\_-+<>0123456789";
const HOLD = 3400; // ms a phrase stays
const DECODE = 720; // ms the change takes

export default function Cycle({ items }: { items: string[] }) {
    const ref = useRef<HTMLSpanElement>(null);
    const sr = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el || items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        el.setAttribute("aria-hidden", "true");
        if (sr.current) sr.current.textContent = items[0];
        const layer = el.closest(".v2-layer");
        let i = 0;
        let raf = 0;
        let timer = 0;
        const next = () => {
            // Only while its words are in (and someone's looking); otherwise check again soon.
            if (layer?.getAttribute("data-state") !== "in" || document.hidden) {
                timer = window.setTimeout(next, 900);
                return;
            }
            const to = items[(i = (i + 1) % items.length)];
            const start = performance.now();
            el.dataset.decoding = "";
            const tick = (now: number) => {
                const p = Math.min(1, (now - start) / DECODE);
                const settled = Math.floor(p * to.length);
                let s = "";
                for (let k = 0; k < to.length; k++) s += k < settled || to[k] === " " ? to[k] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
                el.textContent = s;
                if (p < 1) raf = requestAnimationFrame(tick);
                else {
                    el.textContent = to;
                    delete el.dataset.decoding;
                    timer = window.setTimeout(next, HOLD);
                }
            };
            raf = requestAnimationFrame(tick);
        };
        timer = window.setTimeout(next, HOLD + 1200); // the first stays a little longer
        return () => {
            clearTimeout(timer);
            cancelAnimationFrame(raf);
        };
    }, [items]);
    return (
        <>
            <span ref={ref} className="v2-cycle">
                {items[0]}
            </span>
            <span ref={sr} className="sr-only" />
        </>
    );
}
