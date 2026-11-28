"use client";
// components/v2/CaseEnter.tsx
// A case study's cover statement rises in on arrival, the way each beat's does on the dive
// (the same CSS in app/home.css, driven by the layer's data-state).
import { useEffect } from "react";

export default function CaseEnter() {
    useEffect(() => {
        const layer = document.querySelector<HTMLElement>(".v2-case-layer");
        if (!layer) return;
        // Two frames: the fresh (waiting) state must paint before the entrance starts.
        let id = requestAnimationFrame(() => {
            id = requestAnimationFrame(() => {
                layer.removeAttribute("data-fresh");
                layer.dataset.state = "in";
            });
        });
        return () => cancelAnimationFrame(id);
    }, []);
    return null;
}
