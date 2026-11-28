"use client";
// components/v2/ui/DiveLine.tsx
// The chapters of the dive: one hairline on the right edge with a mark for each of the eight
// beats, gold for the part travelled. Over it (pointer or keyboard) the names unfold, the one
// under the pointer in full; a click or Enter moves the dive there through Stage ("v2:go"),
// the same glide as every other move. Each mark is a real link to its beat's section, so
// without script, or with reduced motion, the browser simply jumps there.
//
// It also sends the page's other links to a beat (the header's name and Contact) through the
// same move, and when the keyboard focuses a link in a beat that isn't showing, it brings
// that beat in, so Tab never lands on something invisible for long.
//
// Stage can ignore a move (during another move and the pause after it, or before the world
// is live): the last chapter asked for is asked again once the dive has come to rest, until
// it's reached, the visitor scrolls themselves, or a few seconds pass.
import { useEffect, useRef, useState } from "react";

export type Chapter = { id: string; name: string };

const RETRY_STILL = 350; // ms of a still page before asking again
const GIVE_UP = 9000; // ms

export default function DiveLine({ chapters }: { chapters: Chapter[] }) {
    const fill = useRef<HTMLSpanElement>(null);
    const [current, setCurrent] = useState(0);

    useEffect(() => {
        const el = fill.current!;
        const root = document.documentElement;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let sections: HTMLElement[] = [];
        let tops: number[] = [];
        let max = 1;
        const measure = () => {
            sections = [...document.querySelectorAll<HTMLElement>(".v2-beat")];
            tops = sections.map((s) => s.offsetTop);
            max = Math.max(1, root.scrollHeight - window.innerHeight);
        };
        measure();
        const last = tops.length - 1;

        // Beat k's mark sits at k/7 of the line. Between two beats the gold runs from one
        // mark to the next; on the rise from the last beat back to the surface it drains
        // away, and the dive starts again from the top.
        let raf = 0;
        let shown = -1;
        let cur = -1;
        const read = () => {
            raf = 0;
            if (last < 1) return;
            const y = window.scrollY;
            let k = 0;
            for (let i = last; i >= 0; i--)
                if (y >= tops[i] - 2) {
                    k = i;
                    break;
                }
            const clamp = (v: number) => Math.min(1, Math.max(0, v));
            const p = k >= last ? 1 - clamp((y - tops[last]) / Math.max(1, max - tops[last])) : (k + clamp((y - tops[k]) / Math.max(1, tops[k + 1] - tops[k]))) / last;
            if (Math.abs(p - shown) >= 0.0005) {
                shown = p;
                el.style.transform = `scaleY(${p.toFixed(4)})`;
            }
            if (k !== cur) {
                cur = k;
                setCurrent(k);
            }
        };
        const queue = () => {
            if (!raf) raf = requestAnimationFrame(read);
        };
        const onResize = () => {
            measure();
            queue();
        };
        queue();

        // ── Moves ──
        let pending = -1;
        let pendingUntil = 0;
        let lastY = window.scrollY;
        let stillSince = performance.now();
        const ask = (k: number) => window.dispatchEvent(new CustomEvent("v2:go", { detail: { k } }));
        const go = (k: number) => {
            pending = k;
            pendingUntil = performance.now() + GIVE_UP;
            stillSince = performance.now();
            ask(k);
        };
        const retry = window.setInterval(() => {
            if (pending < 0) return;
            const now = performance.now();
            if (cur === pending || now > pendingUntil) {
                pending = -1;
                return;
            }
            const y = window.scrollY;
            if (Math.abs(y - lastY) > 1) {
                lastY = y;
                stillSince = now;
                return;
            }
            if (now - stillSince < RETRY_STILL || root.dataset.v2 !== "live" || "sheet" in root.dataset) return;
            stillSince = now;
            ask(pending);
        }, 150);
        // The visitor's own wheel, swipe or keys take over from a chapter that's still pending.
        const cancel = () => (pending = -1);

        // Links to a beat's section (the marks, the header's name and Contact): a move, not a jump.
        const onClick = (e: MouseEvent) => {
            if (reduce || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element | null)?.closest?.("a[href^='#']");
            const k = a ? sections.findIndex((s) => "#" + s.id === a.getAttribute("href")) : -1;
            if (k < 0) return;
            e.preventDefault();
            go(k);
        };
        // The keyboard on a link in a beat that isn't showing: bring that beat in.
        const onFocus = (e: FocusEvent) => {
            const t = e.target as HTMLElement | null;
            if (!t?.matches?.(":focus-visible")) return;
            const layer = t.closest(".v2-track .v2-layer");
            if (!layer || layer.getAttribute("data-state") === "in") return;
            const k = sections.findIndex((s) => s.contains(layer));
            if (k < 0) return;
            if (reduce) window.scrollTo(0, tops[k] + 2);
            else go(k);
        };

        window.addEventListener("scroll", queue, { passive: true });
        window.addEventListener("resize", onResize);
        // Capture, beside Stage's own listeners (it stops the wheel from going further).
        window.addEventListener("wheel", cancel, { passive: true, capture: true });
        window.addEventListener("touchstart", cancel, { passive: true, capture: true });
        window.addEventListener("keydown", cancel, { capture: true });
        document.addEventListener("click", onClick);
        document.addEventListener("focusin", onFocus);
        return () => {
            cancelAnimationFrame(raf);
            window.clearInterval(retry);
            window.removeEventListener("scroll", queue);
            window.removeEventListener("resize", onResize);
            window.removeEventListener("wheel", cancel, { capture: true });
            window.removeEventListener("touchstart", cancel, { capture: true });
            window.removeEventListener("keydown", cancel, { capture: true });
            document.removeEventListener("click", onClick);
            document.removeEventListener("focusin", onFocus);
        };
    }, []);

    return (
        <nav className="v2-dive" aria-label="Chapters">
            <span className="v2-dive-line" aria-hidden="true">
                <span ref={fill} />
            </span>
            <ol style={{ ["--n" as string]: chapters.length - 1 }}>
                {chapters.map((c, k) => (
                    <li key={c.id} style={{ ["--k" as string]: k }}>
                        <a className="v2-dive-a" href={`#${c.id}`} aria-current={k === current ? "location" : undefined}>
                            <span className="v2-mono v2-dive-name">
                                <b aria-hidden="true">{String(k + 1).padStart(2, "0")}</b>
                                {c.name}
                            </span>
                        </a>
                    </li>
                ))}
            </ol>
        </nav>
    );
}
