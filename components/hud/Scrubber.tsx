"use client";
// components/hud/Scrubber.tsx
// The bar of hairline ticks at the top of the screen: where you are on the page, as a
// swell in the ticks, and the chapter's name beside it. Point at the bar and it names
// where you'd land; drag or click to travel; arrow keys step a chapter. Each tick you
// cross clicks (with sound on).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getLenis } from "@/lib/lenis";
import { lakeBus } from "@/components/world/bus";
import { CHAPTERS, CHAPTER_NAMES } from "@/components/world/chapters";
import { lakeSound, panFor } from "@/components/world/sound";
import { scrambleInto } from "@/components/world/scramble";
import { TICK_COUNT, progressAt, tickHeight, tickIndex, tickInfluence } from "./ticks";

const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

function scrollToY(y: number) {
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y });
}

function sectionTops() {
    return CHAPTERS.map((c) => {
        const el = document.querySelector<HTMLElement>(`[data-chapter="${c.id}"]`);
        return el ? el.getBoundingClientRect().top + window.scrollY : 0;
    });
}

function scrollToChapter(i: number) {
    const tops = sectionTops();
    scrollToY(tops[Math.max(0, Math.min(tops.length - 1, i))]);
}

/** The chapter you'd be reading at a point (0–1) of the page's scroll. */
function chapterAt(p: number): number {
    const y = p * maxScroll() + window.innerHeight * 0.5;
    const tops = sectionTops();
    let i = 0;
    tops.forEach((t, k) => {
        if (t <= y) i = k;
    });
    return i;
}

export default function Scrubber() {
    const barRef = useRef<HTMLDivElement>(null);
    const nameRef = useRef<HTMLSpanElement>(null);
    const tipRef = useRef<HTMLSpanElement>(null);
    const snap = useSyncExternalStore(lakeBus.subscribe, lakeBus.get, lakeBus.server);
    const [tip, setTip] = useState<{ x: number; i: number } | null>(null);
    const name = CHAPTER_NAMES[CHAPTERS[snap.index].id];

    // The chapter's name decodes when it changes.
    const shown = useRef(name);
    useEffect(() => {
        const el = nameRef.current;
        if (!el || shown.current === name) return;
        shown.current = name;
        return scrambleInto(el, name, 420);
    }, [name]);

    useEffect(() => {
        const bar = barRef.current;
        if (!bar) return;
        const ticks = Array.from(bar.querySelectorAll<HTMLElement>("i"));
        let hover: number | null = null;
        let dragging = false;
        let lastIdx = -1;
        let shownKey = -1;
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
            if (key === shownKey) return;
            shownKey = key;
            ticks.forEach((t, i) => {
                const inf = Math.max(tickInfluence(i, progress), hover === null ? 0 : tickInfluence(i, hover, 0.05) * 0.85);
                t.style.height = `${tickHeight(inf, i % 8 === 0).toFixed(1)}px`;
                t.style.opacity = (0.3 + 0.7 * inf).toFixed(3);
            });
        };
        raf = requestAnimationFrame(paint);

        const at = (e: PointerEvent) => {
            const r = bar.getBoundingClientRect();
            return { p: progressAt(e.clientX, r.left, r.width), x: e.clientX - r.left };
        };
        const down = (e: PointerEvent) => {
            dragging = true;
            bar.setPointerCapture(e.pointerId);
            scrollToY(at(e).p * maxScroll());
        };
        const move = (e: PointerEvent) => {
            const a = at(e);
            hover = a.p;
            setTip((t) => {
                const i = chapterAt(a.p);
                return t && t.i === i && Math.abs(t.x - a.x) < 0.5 ? t : { x: a.x, i };
            });
            if (dragging) scrollToY(a.p * maxScroll());
        };
        const up = (e: PointerEvent) => {
            dragging = false;
            if (bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId);
        };
        const leave = () => {
            if (!dragging) {
                hover = null;
                setTip(null);
            }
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

    // The tip decodes its name as it changes.
    const tipName = tip ? CHAPTER_NAMES[CHAPTERS[tip.i].id] : "";
    const tipShown = useRef("");
    useEffect(() => {
        const el = tipRef.current;
        if (!el || !tipName || tipShown.current === tipName) return;
        tipShown.current = tipName;
        return scrambleInto(el, tipName, 260);
    }, [tipName]);

    const onKey = (e: React.KeyboardEvent) => {
        const k = e.key;
        if (k === "ArrowRight" || k === "ArrowDown") scrollToChapter(lakeBus.get().index + 1);
        else if (k === "ArrowLeft" || k === "ArrowUp") scrollToChapter(lakeBus.get().index - 1);
        else if (k === "Home") scrollToChapter(0);
        else if (k === "End") scrollToChapter(CHAPTERS.length - 1);
        else return;
        e.preventDefault();
    };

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
                aria-valuetext={name}
                onKeyDown={onKey}
                data-cursor="scrub"
            >
                {Array.from({ length: TICK_COUNT }, (_, i) => (
                    <i key={i} />
                ))}
                <span className="scrub-tip" data-on={!!tip} style={{ transform: `translateX(${tip ? tip.x : 0}px)` }} aria-hidden="true">
                    <span ref={tipRef} />
                </span>
            </div>
            <span className="scrub-name" aria-hidden="true">
                <span className="scrub-no">{String(snap.index + 1).padStart(2, "0")}</span>
                <span ref={nameRef}>{name}</span>
            </span>
        </div>
    );
}
