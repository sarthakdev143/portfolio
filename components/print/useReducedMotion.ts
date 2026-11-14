"use client";

import { useSyncExternalStore } from "react";

// Whether the visitor asked the OS for less motion. A vestibular-safety setting, so
// every animated piece of the print shop checks it.

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** The live answer, for code that runs outside render (effects, event handlers). */
export function prefersReducedMotion(): boolean {
    return typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function subscribe(onChange: () => void) {
    const mql = window.matchMedia(REDUCED_MOTION_QUERY);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
}

/**
 * `false` on the server and during hydration (so markup always matches), then the
 * real preference, updating when the OS setting changes.
 *
 * The first effect pass after hydration still sees `false`. Effects that start
 * motion should gate on `prefersReducedMotion()` (or `gsap.matchMedia`) and use
 * this value only as a dependency, so nothing is created and torn down again.
 */
export function useReducedMotion(): boolean {
    return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

export default useReducedMotion;
