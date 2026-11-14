import { getLenis } from "@/lib/lenis";

/**
 * Holds the page still under the check-in; returns the release. Lenis (when there is
 * one: none under reduced motion) is stopped, but that only cancels wheel and touch,
 * so the root's own scroll is locked too, against Space, Page Down and the scrollbar.
 * The gutter stays, so nothing under the sheet reflows when the scrollbar goes.
 */
export function lockPageScroll(): () => void {
    const html = document.documentElement;
    const prev = { overflow: html.style.overflow, gutter: html.style.scrollbarGutter };
    getLenis()?.stop();
    html.style.scrollbarGutter = "stable";
    html.style.overflow = "hidden";
    return () => {
        html.style.overflow = prev.overflow;
        html.style.scrollbarGutter = prev.gutter;
        getLenis()?.start();
    };
}
