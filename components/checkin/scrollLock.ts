import { getLenis } from "@/lib/lenis";

// Holding the page still, and out of reach, under a sheet: the check-in and the terminal.
// Both can be up at once (the terminal opened during the opening, the check-in arriving
// over it), and either may close first, so every hold is counted: the page goes back to
// how it was only when the last one is released, whatever the order. Each release is
// safe to call twice.

let scrollHolds = 0;
let scrollBefore: { overflow: string; gutter: string } | null = null;

/**
 * Holds the page still under a sheet; returns the release. Lenis (when there is one:
 * none under reduced motion) is stopped, but that only cancels wheel and touch, so the
 * root's own scroll is locked too, against Space, Page Down and the scrollbar. The
 * gutter stays, so nothing under the sheet reflows when the scrollbar goes.
 */
export function lockPageScroll(): () => void {
    const html = document.documentElement;
    if (scrollHolds++ === 0) {
        scrollBefore = { overflow: html.style.overflow, gutter: html.style.scrollbarGutter };
        getLenis()?.stop();
        html.style.scrollbarGutter = "stable";
        html.style.overflow = "hidden";
    }
    let released = false;
    return () => {
        if (released) return;
        released = true;
        if (--scrollHolds > 0) return;
        html.style.overflow = scrollBefore?.overflow ?? "";
        html.style.scrollbarGutter = scrollBefore?.gutter ?? "";
        scrollBefore = null;
        getLenis()?.start();
    };
}

/** Each element made inert by a hold: how many holds have it, and whether it was inert
 *  before the first. */
const inertHolds = new Map<HTMLElement, { count: number; was: boolean }>();

/**
 * Makes everything on the page but the sheet `keep` inert (no tabbing or clicking into
 * it, and screen readers stay in the sheet); returns the release. Counted per element,
 * so a page under two sheets comes back only when both have gone, and an element inert
 * before any sheet stays inert after.
 */
export function inertOutside(keep: Node): () => void {
    const held = Array.from(document.body.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && !el.contains(keep),
    );
    for (const el of held) {
        const entry = inertHolds.get(el);
        if (entry) entry.count++;
        else {
            inertHolds.set(el, { count: 1, was: el.inert });
            el.inert = true;
        }
    }
    let released = false;
    return () => {
        if (released) return;
        released = true;
        for (const el of held) {
            const entry = inertHolds.get(el);
            if (!entry || --entry.count > 0) continue;
            inertHolds.delete(el);
            el.inert = entry.was;
        }
    };
}

/**
 * Where focus goes once a sheet has closed, if it was left nowhere (on <body>, or on
 * something that went with the sheet). Back to `before`, where it was when the sheet
 * opened, if that's still on the page and can take it; else into another sheet still
 * open; else to <main> (tabIndex -1, page.tsx), so the next Tab starts in the page
 * rather than at its very top. Never scrolls.
 */
export function settleFocus(before: Element | null): void {
    const now = document.activeElement;
    if (now && now !== document.body && now.isConnected) return;
    const candidates = [
        before !== document.body ? before : null,
        document.querySelector('[role="dialog"][aria-modal="true"]'),
        document.querySelector("main"),
    ];
    for (const el of candidates) {
        if (!(el instanceof HTMLElement) || !el.isConnected) continue;
        el.focus({ preventScroll: true });
        if (document.activeElement === el) return;
    }
}
