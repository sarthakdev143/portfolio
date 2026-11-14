// Where the work index's preview card goes, and how it gets there. Pure, so the rules
// the card lives by are tested rather than eyeballed:
//
// - It sits wholly above or wholly below the row it previews, never over the row's own
//   text. It follows the pointer sideways, and drifts only away from the row.
// - It keeps to the viewport, under the sticky header. When neither side has room it
//   prints smaller; when even that won't fit, it isn't shown at all.
// - It moves on a spring, with a little tilt from its sideways speed.

/** Hover previews only where there's a real hover and room for the card. Everywhere
 *  else a tap expands the row. (Mirrored by the `preview:` / `tap:` variants in
 *  app/globals.css.) */
export const PREVIEW_QUERY = "(hover: hover) and (pointer: fine) and (min-width: 768px)";

export type Box = { left: number; top: number; width: number; height: number };
export type Side = "above" | "below";
export type Placement = { x: number; y: number; side: Side; scale: number };

export type PlaceInput = {
    /** The previewed row, in viewport coordinates. */
    row: Box;
    /** The card's size at scale 1. */
    card: { width: number; height: number };
    /** The visible area: `top` is where the sticky header ends. */
    viewport: { width: number; height: number; top: number };
    /** The pointer, or null when the row has keyboard focus. */
    pointer: { x: number; y: number } | null;
    /** The side the card is on now, kept while it still fits so it doesn't flip-flop. */
    prefer?: Side;
};

/** Clear space between the row and the card. More than a tilted card's corner lifts. */
export const GAP = 18;
/** Clear space between the card and the viewport's edges. */
export const MARGIN = 16;
/** Smallest the card prints before it's left out instead. */
export const MIN_SCALE = 0.72;
/** How far the card drifts away from the row as the pointer moves across it. */
const DRIFT = 18;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function placePreview({ row, card, viewport, pointer, prefer = "below" }: PlaceInput): Placement | null {
    const rowBottom = row.top + row.height;
    const room: Record<Side, number> = {
        below: viewport.height - MARGIN - (rowBottom + GAP),
        above: row.top - GAP - (viewport.top + MARGIN),
    };
    const other: Side = prefer === "below" ? "above" : "below";
    const side: Side =
        room[prefer] >= card.height ? prefer : room[other] >= card.height ? other : room.below >= room.above ? "below" : "above";
    const scale = Math.min(1, room[side] / card.height);
    if (!(scale >= MIN_SCALE)) return null;

    const w = card.width * scale;
    const h = card.height * scale;
    const slack = room[side] - h;

    // Off the row's edge, drifting further off as the pointer nears that edge.
    const centre = row.top + row.height / 2;
    const drift = pointer ? clamp(((side === "below" ? pointer.y - centre : centre - pointer.y) / (row.height / 2)) * DRIFT, 0, Math.min(DRIFT, slack)) : 0;
    const y = side === "below" ? rowBottom + GAP + drift : row.top - GAP - h - drift;

    // Centred on the pointer, or for keyboard focus, flush with the row's right edge
    // (under its link).
    const want = pointer ? pointer.x - w / 2 : row.left + row.width - w;
    const x = clamp(want, MARGIN, Math.max(MARGIN, viewport.width - MARGIN - w));

    return { x, y, side, scale };
}

// ── Motion ───────────────────────────────────────────────────────────────────

export type Axis = { p: number; v: number };

/** A touch under critical damping: it arrives with one small overshoot. */
export const SPRING = { stiffness: 260, damping: 25 } as const;

/** Advance one axis of a damped spring towards `target` by `dt` seconds. */
export function springStep(a: Axis, target: number, dt: number, k: { stiffness: number; damping: number } = SPRING): Axis {
    let { p, v } = a;
    let left = Math.min(Math.max(dt, 0), 1 / 15); // a stalled tab doesn't fling the card
    while (left > 0) {
        const h = Math.min(left, 1 / 240);
        v += (-k.stiffness * (p - target) - k.damping * v) * h;
        p += v * h;
        left -= h;
    }
    return { p, v };
}

export function atRest(a: Axis, target: number): boolean {
    return Math.abs(a.p - target) < 0.25 && Math.abs(a.v) < 2;
}

/** Hold the card's top (below the row) or bottom (above it) clear of the row's edge:
 *  a spring that would swing it into the row is stopped at the edge instead. `limit`
 *  is the card's y where its edge meets that line. */
export function keepClear(a: Axis, side: Side, limit: number): Axis {
    if (side === "below" && a.p < limit) return { p: limit, v: Math.max(a.v, 0) };
    if (side === "above" && a.p > limit) return { p: limit, v: Math.min(a.v, 0) };
    return a;
}

/** Most the card leans, in degrees. */
export const MAX_TILT = 2.2;

/** The card's lean from its sideways speed (px/s), like a card being slid across a desk. */
export function tiltFor(vx: number): number {
    return clamp(vx * 0.0035, -MAX_TILT, MAX_TILT);
}

/** How far a corner of a `width`-wide card rises when it leans `deg` about its centre. */
export function cornerLift(width: number, height: number, deg: number): number {
    const t = (Math.abs(deg) * Math.PI) / 180;
    return (width / 2) * Math.sin(t) + (height / 2) * (1 - Math.cos(t));
}
