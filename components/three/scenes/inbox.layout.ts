// The 8x inbox's choreography, kept apart from three.js so it can be tested and so
// nothing here costs bundle weight. Conversations arrive from everywhere (chat bubbles
// flying in from both edges of the plate) and settle into one inbox column; once the
// column has formed, every ticket is tagged with its category, top to bottom.
//
// Units are the plate's: x = ±1 is its left and right edge and the column stands at
// x = 0; y runs down the column (screen order), with the column centred on y = 0.

export type BubblePose = {
    x: number;
    y: number;
    /** In-plane tilt, radians. */
    rot: number;
    /** How much of the bubble has printed: 0 is bare paper, 1 full ink. */
    opacity: number;
};

/** Progress past which the tickets get their category tags. */
export const TAGS_AT = 0.7;

/** Every bubble has landed by here, so the tags arrive on a settled column. */
const LANDED = 0.62;
/** One bubble's flight, as a share of progress; flights overlap, so it reads as a stream. */
const FLIGHT = 0.32;
/** How far apart the first and last tickets' centres sit. */
const COLUMN = 1.5;
/** One tag's pop. */
const TAG_RISE = 0.1;
/** The last tag is fully in by here. */
const TAGS_DONE = 0.97;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutQuad = (t: number) => 1 - (1 - t) ** 2;

/** A fixed jitter in [0, 1) per bubble and channel, so the scene flies the same way every
 *  visit. */
function jitter(i: number, channel: number): number {
    const s = Math.sin(i * 127.1 + channel * 311.7) * 43758.5453;
    return s - Math.floor(s);
}

/** Where a slot's ticket sits once the column has formed. */
function slotY(i: number, count: number): number {
    if (count <= 1) return 0;
    return (i - (count - 1) / 2) * (COLUMN / (count - 1));
}

/** How far through its flight bubble `i` is at `p`, 0..1. */
function flightOf(p: number, i: number, count: number): number {
    const lead = count > 1 ? (LANDED - FLIGHT) / (count - 1) : 0;
    return clamp01((p - i * lead) / FLIGHT);
}

/**
 * Each bubble's pose at `progress` (clamped to [0, 1]). At 0 every bubble waits past the
 * plate's edge, alternately left and right; they then fly in one after another on a
 * gentle curve, untilting and printing in as they come, and by LANDED they stand square
 * in the column, index 0 at the top.
 */
export function inboxLayout(progress: number, count: number): BubblePose[] {
    const p = clamp01(progress);
    return Array.from({ length: count }, (_, i) => {
        const t = flightOf(p, i, count);
        const side = i % 2 === 0 ? -1 : 1;
        // Out past the edge by more than a bubble's half-width, from a little above or
        // below the slot, tilted as if tossed in.
        const fromX = side * (1.75 + 0.3 * jitter(i, 0));
        const fromY = (jitter(i, 1) - 0.5) * 1.1;
        const fromRot = -side * (0.22 + 0.16 * jitter(i, 2));
        const travel = easeOutCubic(t);
        return {
            x: fromX * (1 - travel),
            // y settles a beat after x, so each path bends into its slot.
            y: slotY(i, count) + fromY * (1 - easeOutQuad(t)),
            rot: fromRot * (1 - easeOutCubic(Math.min(1, t * 1.15))),
            opacity: smooth(t / 0.3),
        };
    });
}

/** How far ticket `i`'s category tag has come in at `progress`: 0 up to TAGS_AT, then
 *  one tag after another down the column, all of them in by TAGS_DONE. */
export function tagReveal(progress: number, index: number, count: number): number {
    const p = clamp01(progress);
    const lead = count > 1 ? (TAGS_DONE - TAGS_AT - TAG_RISE) / (count - 1) : 0;
    return smooth((p - TAGS_AT - index * lead) / TAG_RISE);
}
