"use client";
// components/hud/HoverScramble.tsx
// Mono labels marked [data-scramble-hover] decode themselves again when the pointer
// arrives, once per arrival. Fine pointers only.
import { useEffect } from "react";
import { scrambleInto } from "@/components/world/scramble";
import { prefersReducedMotion } from "@/components/hooks/useReducedMotion";

export default function HoverScramble() {
    useEffect(() => {
        if (prefersReducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        const busy = new WeakSet<Element>();
        const onOver = (e: PointerEvent) => {
            const el = (e.target instanceof Element ? e.target : null)?.closest<HTMLElement>("[data-scramble-hover]");
            if (!el || busy.has(el)) return;
            const from = e.relatedTarget instanceof Node ? e.relatedTarget : null;
            if (from && el.contains(from)) return;
            busy.add(el);
            scrambleInto(el, el.textContent ?? "", 380);
            window.setTimeout(() => busy.delete(el), 420);
        };
        document.addEventListener("pointerover", onOver, { passive: true });
        return () => document.removeEventListener("pointerover", onOver);
    }, []);
    return null;
}
