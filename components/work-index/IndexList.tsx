"use client";

import { useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/config";
import { getLenis, type LenisLike } from "@/lib/lenis";
import { prefersReducedMotion } from "@/components/print/useReducedMotion";
import IndexRow from "./IndexRow";
import SchematicCard from "./SchematicCard";
import {
    GAP,
    PREVIEW_QUERY,
    atRest,
    keepClear,
    placePreview,
    springStep,
    tiltFor,
    type Axis,
    type Placement,
    type Side,
} from "./preview";

// The index's rows, and the one printed card that previews them where there's a real
// hover. The card hangs above or below the row being read (never over its text),
// follows the pointer sideways on a spring and draws that project's schematic. Tabbing
// to a row shows the same card, flush with the row's link. Escape puts it away.
//
// The card lives in the list's own coordinates, so scrolling carries it with its row;
// scroll and resize only re-check which side it fits on. Its motion is written straight
// to the DOM, frame by frame; React only swaps which project it shows.

const two = (i: number) => String(i + 1).padStart(2, "0");

type Target = Placement & { /** The card's y where it would touch the row. */ limit: number };

export default function IndexList({ projects }: { projects: Project[] }) {
    const wrapRef = useRef<HTMLDivElement>(null);
    const posRef = useRef<HTMLDivElement>(null);
    const tiltRef = useRef<HTMLDivElement>(null);
    const faceRef = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState({ i: 0, key: 0 });

    useEffect(() => {
        const wrap = wrapRef.current;
        const pos = posRef.current;
        const tilt = tiltRef.current;
        const face = faceRef.current;
        if (!wrap || !pos || !tilt || !face) return;
        const mql = window.matchMedia(PREVIEW_QUERY);

        let row: HTMLElement | null = null;
        let mode: "pointer" | "focus" | null = null;
        let pointer: { x: number; y: number } | null = null;
        /** A row put away with Escape stays away until the reader moves to another. */
        let dismissed: HTMLElement | null = null;
        let target: Target | null = null;
        let visible = false;
        let side: Side = "below";
        let x: Axis = { p: 0, v: 0 };
        let y: Axis = { p: 0, v: 0 };
        let raf = 0;
        let last = 0;
        let key = 0;

        const headerHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;

        const measure = (): Target | null => {
            if (!row) return null;
            const r = row.getBoundingClientRect();
            const origin = wrap.getBoundingClientRect();
            const card = { width: face.offsetWidth, height: face.offsetHeight };
            const p = placePreview({
                row: { left: r.left, top: r.top, width: r.width, height: r.height },
                card,
                viewport: { width: document.documentElement.clientWidth, height: window.innerHeight, top: headerHeight() },
                pointer: mode === "pointer" ? pointer : null,
                prefer: side,
            });
            if (!p) return null;
            const limit = p.side === "below" ? r.bottom + GAP : r.top - GAP - card.height * p.scale;
            return { ...p, x: p.x - origin.left, y: p.y - origin.top, limit: limit - origin.top };
        };

        const paint = (lean: number) => {
            pos.style.transform = `translate3d(${x.p.toFixed(2)}px, ${y.p.toFixed(2)}px, 0) scale(${target?.scale ?? 1})`;
            tilt.style.transform = lean ? `rotate(${lean.toFixed(3)}deg)` : "";
        };

        const tick = (now: number) => {
            raf = 0;
            if (!target) return;
            const dt = (now - last) / 1000;
            last = now;
            x = springStep(x, target.x, dt);
            y = keepClear(springStep(y, target.y, dt), target.side, target.limit);
            const settled = atRest(x, target.x) && atRest(y, target.y);
            paint(settled ? 0 : tiltFor(x.v));
            if (!settled) raf = requestAnimationFrame(tick);
        };

        const hide = () => {
            target = null;
            cancelAnimationFrame(raf);
            raf = 0;
            if (!visible) return;
            visible = false;
            delete pos.dataset.shown;
        };

        /** Put the card where it belongs for the current row; `fresh` when the row changed. */
        const place = (fresh: boolean) => {
            const t = row && row !== dismissed ? measure() : null;
            if (!t) return hide();
            target = t;
            side = t.side;
            pos.dataset.side = t.side;
            const still = prefersReducedMotion();
            if (!visible || still) {
                // Appear in place (nothing slides in from where it last was).
                x = { p: t.x, v: 0 };
                y = { p: t.y, v: 0 };
            } else {
                // A new row or side can't pull the card across the row on its way.
                y = keepClear(y, t.side, t.limit);
            }
            paint(0);
            if (!visible || fresh) {
                const i = row ? Array.prototype.indexOf.call(wrap.querySelectorAll("[data-index-row]"), row) : -1;
                if (i >= 0) setShown({ i, key: ++key }); // a new key draws the schematic in again
                if (visible && !still) face.animate([{ transform: "scale(0.975)" }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(0.2, 0.9, 0.25, 1.2)" });
            }
            if (!visible) {
                visible = true;
                pos.dataset.shown = "";
            }
            if (!still && !raf) {
                last = performance.now();
                raf = requestAnimationFrame(tick);
            }
        };

        const select = (next: HTMLElement | null, how: "pointer" | "focus") => {
            followLenis(!!next);
            if (!next) {
                row = null;
                mode = null;
                return hide();
            }
            const fresh = next !== row;
            row = next;
            mode = how;
            place(fresh);
        };

        const rowAt = (el: EventTarget | Element | null) =>
            el instanceof Element && wrap.contains(el) ? el.closest<HTMLElement>("[data-index-row]") : null;

        const onMove = (e: PointerEvent) => {
            if (!mql.matches || e.pointerType === "touch") return;
            pointer = { x: e.clientX, y: e.clientY };
            const next = rowAt(e.target);
            if (next !== dismissed) dismissed = null;
            if (next || mode === "pointer") select(next, "pointer");
        };
        const onLeave = (e: PointerEvent) => {
            if (e.pointerType === "touch") return;
            dismissed = null;
            if (mode === "pointer") select(null, "pointer");
        };
        const onFocusIn = (e: FocusEvent) => {
            if (!mql.matches) return;
            const el = e.target as Element;
            if (!el.matches(":focus-visible")) return;
            const next = rowAt(el);
            if (!next) return;
            dismissed = null;
            select(next, "focus");
        };
        const onFocusOut = (e: FocusEvent) => {
            if (mode !== "focus") return;
            if (!rowAt(e.relatedTarget)) select(null, "focus");
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape" || !visible || !row) return;
            dismissed = row;
            hide();
        };
        // A wheel scroll moves the rows under a still pointer without any pointer event:
        // look again at what's under it, and check the card still fits where it is.
        // Done at once, not a frame later, so the card is never painted over the row the
        // page has just slid under the pointer. Lenis moves the page inside its own
        // frame and says so straight away; the browser's scroll event covers the rest.
        const onScroll = () => {
            if (!row) return;
            if (mode === "pointer" && pointer) {
                const next = rowAt(document.elementFromPoint(pointer.x, pointer.y));
                if (next !== row) return select(next, "pointer");
            }
            place(false);
        };
        let lenis: LenisLike | null = null;
        const followLenis = (on: boolean) => {
            const now = on ? getLenis() : null;
            if (now === lenis) return;
            lenis?.off("scroll", onScroll);
            lenis = now;
            lenis?.on("scroll", onScroll);
        };
        const onResize = () => row && place(false);
        const onMedia = () => !mql.matches && select(null, "pointer");

        wrap.addEventListener("pointermove", onMove);
        wrap.addEventListener("pointerleave", onLeave);
        wrap.addEventListener("focusin", onFocusIn);
        wrap.addEventListener("focusout", onFocusOut);
        document.addEventListener("keydown", onKey);
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onResize);
        mql.addEventListener("change", onMedia);
        return () => {
            wrap.removeEventListener("pointermove", onMove);
            wrap.removeEventListener("pointerleave", onLeave);
            wrap.removeEventListener("focusin", onFocusIn);
            wrap.removeEventListener("focusout", onFocusOut);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onResize);
            mql.removeEventListener("change", onMedia);
            cancelAnimationFrame(raf);
            followLenis(false);
        };
    }, []);

    const project = projects[shown.i] ?? projects[0];

    return (
        <div ref={wrapRef} className="relative">
            <ol className="idx-list border-t-2 border-ink">
                {projects.map((p, i) => (
                    <IndexRow key={p.slug} project={p} no={two(i)} />
                ))}
            </ol>

            {/* Decorative: everything on the card is also in the row (and its unfolding
                panel) for a screen reader. */}
            <div ref={posRef} className="idx-preview" aria-hidden="true">
                <div ref={tiltRef} className="idx-preview-tilt">
                    <div ref={faceRef} className="idx-preview-face">
                        <SchematicCard project={project} no={two(shown.i)} draw drawKey={`${project.slug}-${shown.key}`} />
                    </div>
                </div>
            </div>
        </div>
    );
}
