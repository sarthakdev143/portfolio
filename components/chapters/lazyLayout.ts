// Lazy layout, for a first view only (globals.css, "Lazy layout"): app/layout.tsx marks
// <html> with LAZY_LAYOUT_ATTR, and until the mark goes, each chapter below the cover
// holds an estimated height until it first comes near. That is safe only while every
// section the reader hasn't seen is still below them. Anything that can put one above
// them ends it first, so the whole page is laid out at its real heights: an in-page
// jump (PathOrder), a role switch (RoleSwitch), and the visitor being let in, after
// which their role may re-order the path (OpeningFlow).

/** The mark on <html>. A plain string: app/layout.tsx's inline script sets it. */
export const LAZY_LAYOUT_ATTR = "data-lazy-layout";

/** Whether the page is still laying its chapters out as they come near. */
export function isLazyLayout(root: Element = document.documentElement): boolean {
    return root.hasAttribute(LAZY_LAYOUT_ATTR);
}

/** Lays the whole page out from now on, every section at its real height. */
export function endLazyLayout(root: Element = document.documentElement): void {
    root.removeAttribute(LAZY_LAYOUT_ATTR);
}
