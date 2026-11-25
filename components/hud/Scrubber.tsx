"use client";
// components/hud/Scrubber.tsx
// The bar of hairline ticks at the top of the screen: where you are on the page, as a
// swell in the ticks. Drag or click it to travel; arrow keys step a chapter. Each tick
// you cross clicks (with sound on).
import { useEffect, useRef, useSyncExternalStore } from "react";
import { getLenis } from "@/lib/lenis";
import { lakeBus } from "@/components/world/bus";
import { CHAPTERS } from "@/components/world/chapters";
import { lakeSound, panFor } from "@/components/world/sound";
import { TICK_COUNT, progressAt, tickHeight, tickIndex, tickInfluence } from "./ticks";

function scrollToProgress(p: number) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = Math.max(0, Math.min(max, p * max));
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y });
}

function scrollToChapter(i: number) {
    const el = document.querySelector<HTMLElement>(`[data-chapter="${CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, i))].id}"]`);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y });
}

export default function Scrubber() {
    const barRef = useRef<HTMLDivElement>(null);
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);

    useEffect(() => {
        const bar = barRef.current;
        if (!bar) return;
        const ticks = Array.from(bar.querySelectorAll<HTMLElement>("i"));
        let hover: number | null = null;
        let dragging = false;
        let lastIdx = -1;
        let shown = -1;
        let raf = 0;

        const paint = () => {
            raf = requestAnimationFrame(paint);
            const { progress } = lakeBus.get();
            const idx = tickIndex(progress);
            if (idx !== lastIdx) {
                if (lastIdx >= 0) lakeSound.tick(panFor(0.5), 0.85 + (idx / TICK_COUNT) * 0.4);
                lastIdx = idx;
            }
            const key = Math.round(progress * 2000) + (hover === null ? -1 : Math.round(hover * 2000)) * 7919;
            if (key === shown) return;
            shown = key;
            ticks.forEach((t, i) => {
                const inf = Math.max(tickInfluence(i, progress), hover === null ? 0 : tickInfluence(i, hover, 0.05) * 0.8);
                t.style.height = `${tickHeight(inf, i % 8 === 0).toFixed(1)}px`;
                t.style.opacity = (0.32 + 0.68 * inf).toFixed(3);
            });
        };
        raf = requestAnimationFrame(paint);

        const at = (e: PointerEvent) => {
            const r = bar.getBoundingClientRect();
            return progressAt(e.clientX, r.left, r.width);
        };
        const down = (e: PointerEvent) => {
            dragging = true;
            bar.setPointerCapture(e.pointerId);
            scrollToProgress(at(e));
        };
        const move = (e: PointerEvent) => {
            hover = at(e);
            if (dragging) scrollToProgress(hover);
        };
        const up = (e: PointerEvent) => {
            dragging = false;
            if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
        };
        const leave = () => {
            if (!dragging) hover = null;
        };
        bar.addEventListener("pointerdown", down);
        bar.addEventListener("pointermove", move);
        bar.addEventListener("pointerup", up);
        bar.addEventListener("pointercancel", up);
        bar.addEventListener("pointerleave", leave);
        return () => {
            cancelAnimationFrame(raf);
            bar.removeEventListener("pointerdown", down);
            bar.removeEventListener("pointermove", move);
            bar.removeEventListener("pointerup", up);
            bar.removeEventListener("pointercancel", up);
            bar.removeEventListener("pointerleave", leave);
        };
    }, []);

    const onKey = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            scrollToChapter(lakeBus.get().index + 1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            e.preventDefault();
            scrollToChapter(lakeBus.get().index - 1);
        } else if (e.key === "Home") {
            e.preventDefault();
            scrollToChapter(0);
        } else if (e.key === "End") {
            e.preventDefault();
            scrollToChapter(CHAPTERS.length - 1);
        }
    };

    const no = String(snap.index + 1).padStart(2, "0");
    const total = String(CHAPTERS.length).padStart(2, "0");
    return (
        <div className="scrub">
            <div
                ref={barRef}
                className="scrub-bar"
                role="slider"
                tabIndex={0}
                aria-label="Where you are on the page"
                aria-valuemin={1}
                aria-valuemax={CHAPTERS.length}
                aria-valuenow={snap.index + 1}
                aria-valuetext={`Chapter ${snap.index + 1} of ${CHAPTERS.length}`}
                onKeyDown={onKey}
                data-reticle=""
            >
                {Array.from({ length: TICK_COUNT }, (_, i) => (
                    <i key={i} />
                ))}
            </div>
            <span className="scrub-count" aria-hidden="true">
                <span>{no}</span>
                <span className="scrub-box" />
                <span>{total}</span>
            </span>
        </div>
    );
}
