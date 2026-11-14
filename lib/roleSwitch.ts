import type { ChapterId } from "./roles";

// Where to hold the page when the visitor switches roles mid-scroll. The chapters
// re-order under them, so without a hold the browser (or Lenis) keeps the same scrollY
// and the reader lands in the middle of some other chapter.
//
// The rule: the section being read stays exactly where it is on screen, and the rest of
// the path re-orders around it (its number changes; its text doesn't move). The one
// exception is a reader still in the first chapter: they are at the start of the path,
// and switching roles there means "start me on that path", so the new first chapter
// takes the old one's place (or the top of the screen, if they were deep into it).

/** A section on screen: its id and where its top edge sits, in px from the viewport top. */
export type SectionBox = { id: string; top: number };

/** The section to keep on screen across the switch, and where its top should sit. */
export type Hold = { id: string; top: number };

/** The section being read: the last one (in page order) whose top has passed the line. */
export function readingSection(boxes: readonly SectionBox[], line: number): SectionBox | null {
    let hit: SectionBox | null = null;
    for (const b of boxes) if (b.top <= line) hit = b;
    return hit;
}

/**
 * What to hold across a switch from one chapter order to another. `headerBottom` is the
 * sticky header's height: the highest a section's top can sit and still be seen.
 * Null means nothing needs holding (the reader is above the path, in the opening).
 */
export function holdFor(
    reading: SectionBox | null,
    from: readonly ChapterId[],
    to: readonly ChapterId[],
    headerBottom: number,
): Hold | null {
    if (!reading) return null;
    if (reading.id === from[0] && to[0] !== from[0]) {
        return { id: to[0], top: Math.max(reading.top, headerBottom) };
    }
    return { id: reading.id, top: reading.top };
}
