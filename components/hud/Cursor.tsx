"use client";
// components/hud/Cursor.tsx
// The pointer, drawn as the HUD draws: a point, and four hairline corners that trail it.
// Over a link or button the corners close on the target; over an index row they say
// "Open"; on the scrubber, "Drag"; a press tightens them. Text fields keep the native
// caret. Fine pointers only, nothing under reduced motion.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/components/hooks/useReducedMotion";
import { lakeSound, panFor } from "@/components/world/sound";

// (html carries data-cursor too, for the page's own state: never a target.)
const TARGETS = "a, button, summary, select, [role='slider'], [data-cursor]:not(html)";
const TEXT = "input, textarea, [contenteditable='true']";
const PAD = 7;
const REST = 22;

export default function Cursor() {
    const dotRef = useRef<HTMLDivElement>(null);
    const ringRef = useRef<HTMLDivElement>(null);
    const labelRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const dot = dotRef.current, ring = ringRef.current, label = labelRef.current;
        if (!dot || !ring || !label || prefersReducedMotion()) return;
        const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
        if (!fine.matches) return;
        const root = document.documentElement;
        root.classList.add("cursor-on");

        const p = { x: -100, y: -100 };
        const cur = { x: -100, y: -100, w: REST, h: REST };
        const dst = { x: -100, y: -100, w: REST, h: REST };
        let target: Element | null = null;
        let visible = false;
        let pressed = false;
        let raf = 0;

        const frame = () => {
            raf = requestAnimationFrame(frame);
            // A target that a dialog has covered (made inert) or that has gone lets go.
            if (target && (!target.isConnected || target.closest("[inert]"))) lock(null);
            if (target && target.isConnected) {
                const r = target.getBoundingClientRect();
                dst.x = r.left - PAD;
                dst.y = r.top - PAD;
                dst.w = r.width + PAD * 2;
                dst.h = r.height + PAD * 2;
            } else {
                const s = pressed ? REST * 0.7 : REST;
                dst.x = p.x - s / 2;
                dst.y = p.y - s / 2;
                dst.w = s;
                dst.h = s;
            }
            const k = target ? 0.3 : 0.22;
            cur.x += (dst.x - cur.x) * k;
            cur.y += (dst.y - cur.y) * k;
            cur.w += (dst.w - cur.w) * k;
            cur.h += (dst.h - cur.h) * k;
            dot.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
            ring.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0)`;
            ring.style.width = `${cur.w.toFixed(1)}px`;
            ring.style.height = `${cur.h.toFixed(1)}px`;
        };
        raf = requestAnimationFrame(frame);

        const lock = (el: Element | null) => {
            if (el === target) return;
            target = el;
            const kind = el?.closest("[data-cursor]:not(html)")?.getAttribute("data-cursor") ?? (el?.closest(".idx-head") ? "open" : "");
            const words: Record<string, string> = { open: "Open", scrub: "Drag" };
            label.textContent = words[kind] ?? "";
            ring.dataset.mode = el ? "target" : "free";
            dot.dataset.mode = el ? "target" : "free";
            if (el) {
                const r = el.getBoundingClientRect();
                lakeSound.tick(panFor((r.left + r.width / 2) / window.innerWidth), 1.3);
            }
        };

        const onMove = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            p.x = e.clientX;
            p.y = e.clientY;
            if (!visible) {
                visible = true;
                cur.x = dst.x = p.x - REST / 2;
                cur.y = dst.y = p.y - REST / 2;
                root.dataset.cursor = "on";
            }
            const el = e.target instanceof Element ? e.target : null;
            if (el?.closest(TEXT)) {
                root.dataset.cursor = "text";
                lock(null);
                return;
            }
            root.dataset.cursor = "on";
            const hit = el?.closest(TARGETS) ?? null;
            // A target bigger than most of the screen (a whole row of text) gets the point, not the frame.
            if (hit) {
                const r = hit.getBoundingClientRect();
                lock(r.width < window.innerWidth * 0.9 && r.height < window.innerHeight * 0.6 ? hit : null);
            } else lock(null);
        };
        const onDown = () => {
            pressed = true;
            ring.dataset.pressed = "true";
        };
        const onUp = () => {
            pressed = false;
            ring.dataset.pressed = "false";
        };
        const onLeave = () => {
            visible = false;
            root.dataset.cursor = "off";
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointerup", onUp, { passive: true });
        document.documentElement.addEventListener("pointerleave", onLeave);
        window.addEventListener("blur", onLeave);
        return () => {
            cancelAnimationFrame(raf);
            root.classList.remove("cursor-on");
            delete root.dataset.cursor;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointerup", onUp);
            document.documentElement.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("blur", onLeave);
        };
    }, []);

    return (
        <div className="cursor" aria-hidden="true">
            <div ref={ringRef} className="cursor-ring" data-mode="free" data-pressed="false">
                <i data-c="tl" />
                <i data-c="tr" />
                <i data-c="bl" />
                <i data-c="br" />
                <span ref={labelRef} className="cursor-label" />
            </div>
            <div ref={dotRef} className="cursor-dot" data-mode="free" />
        </div>
    );
}
