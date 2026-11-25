// components/SmoothScroll.tsx
"use client";
import React, { useEffect } from "react";
import Lenis from "@studio-freight/lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { setLenis } from "@/lib/lenis";
import { prefersReducedMotion, useReducedMotion } from "@/components/hooks/useReducedMotion";

// One smooth-scroll instance for the page, driven by GSAP's ticker only, so Lenis and
// ScrollTrigger advance on the same clock once per frame. (A second requestAnimationFrame
// driver advanced Lenis twice a frame, on two different clocks, so scrolling ran fast.)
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

    gsap.registerPlugin(ScrollTrigger);

    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
    });

    // Expose the instance so overlays can pause/resume page scroll.
    setLenis(lenis);

    const tickerCallback = (time: number) => lenis.raf(time * 1000);

    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tickerCallback);
      setLenis(null);
      lenis.destroy();
    };
  }, [reduced]);

  return <>{children}</>;
}
