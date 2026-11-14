import { chaptersFor, type Role } from "@/lib/roles";
import { holdFor, readingSection, type Hold } from "@/lib/roleSwitch";
import { getLenis } from "@/lib/lenis";
import { endLazyLayout } from "@/components/chapters/lazyLayout";

// Holding the reader's place across a role switch, in the page (the rule is pure, in
// lib/roleSwitch). RoleSwitch notes the hold before the new order is committed and
// restores it after, before the browser paints.

/** Every section a reader can be in once past the opening, in page order. */
export const SECTIONS = "[data-chapter], #skills, #contact";

/** The sticky header's height (--header-h, globals.css): the highest a section's top can
 *  sit and still be seen. */
function headerBottom(): number {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
}

/**
 * Notes what's being read: the section crossing a line a third of the way down the
 * space under the header.
 *
 * First, the whole page is laid out. On a first view a chapter never yet near the
 * reader holds an estimated height (lazy layout); a switch can move it above them, and
 * its real height would then arrive there as they scroll back up, and the page would
 * jump. Laid out now, every section moves at its real height, and the hold is measured
 * against the page as it really is.
 */
export function captureHold(from: Role | null, to: Role): Hold | null {
    endLazyLayout();
    const top = headerBottom();
    const line = top + (window.innerHeight - top) / 3;
    const boxes = Array.from(document.querySelectorAll<HTMLElement>(SECTIONS), (el) => ({
        id: el.id,
        top: el.getBoundingClientRect().top,
    }));
    return holdFor(readingSection(boxes, line), chaptersFor(from), chaptersFor(to), top);
}

/** Scrolls by however far the held section moved, at once (no smooth scroll). */
export function restoreHold(hold: Hold) {
    const el = document.getElementById(hold.id);
    if (!el) return;
    const delta = el.getBoundingClientRect().top - hold.top;
    if (Math.abs(delta) < 1) return;
    const y = window.scrollY + delta;
    const lenis = getLenis();
    if (lenis) {
        lenis.resize(); // the page's height changed with the new framing
        lenis.scrollTo(y, { immediate: true });
    } else {
        window.scrollTo({ top: y, behavior: "instant" });
    }
}
