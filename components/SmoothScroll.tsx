// components/SmoothScroll.tsx
"use client";
import React, { useEffect } from "react";
import Lenis from "@studio-freight/lenis";
import { setLenis } from "@/lib/lenis";
import { prefersReducedMotion, useReducedMotion } from "@/components/hooks/useReducedMotion";

// One smooth-scroll instance for the page, on one requestAnimationFrame loop. The lake
// reads window.scrollY each frame, so the water and the copy move on the same clock.
// Under reduced motion there is no Lenis at all: the browser's own scroll.

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
    const reduced = useReducedMotion();

    useEffect(() => {
        // The hook reads `false` during hydration; check the live preference so a
        // reduced-motion visitor never gets a Lenis instance, even briefly.
        if (reduced || prefersReducedMotion()) {
            setLenis(null);
            return;
        }

        const lenis = new Lenis({
            duration: 1.2,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            orientation: "vertical",
            gestureOrientation: "vertical",
            smoothWheel: true,
        });
        // Expose the instance so overlays can pause/resume page scroll.
        setLenis(lenis);

        let raf = 0;
        const loop = (time: number) => {
            lenis.raf(time);
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(raf);
            setLenis(null);
            lenis.destroy();
        };
    }, [reduced]);

    return <>{children}</>;
}
