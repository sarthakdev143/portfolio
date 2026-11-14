// Doomscroller's deal, kept apart from three.js so it can be tested and so nothing here
// costs bundle weight. A stack of phones (one per channel) is dealt out into a fan, like
// a hand of cards: the centre phone stays where the stack stood, and the rest swing out
// to either side about a point below the fan, the outer ones a beat after the inner.
//
// Units are the phone's: x in phone widths from the stack's centre line, rot the in-plane
// tilt in radians (counter-clockwise, so left of centre leans left), z the phone's place
// in the stack in layers (0 on top, more negative further down).

import { clamp01, smooth } from "./math";

export type PhonePose = { x: number; rot: number; z: number };

/** How far the outermost phones of the open fan lean, radians. */
export const FAN_TILT = 0.35;

/** How far apart neighbouring phones' centres sit across the open fan, in phone widths:
 *  about half a phone, so each shows the outer half of its screen past its neighbour. */
const SPACING = 0.55;
/** How much later than the centre's neighbours the outermost phones set off, as a share
 *  of the deal. */
const STAGGER = 0.25;

/** The radius of the arc the open fan's centres sit on, in phone widths: the pivot is
 *  this far below the centre phone's middle. 0 for a single phone. */
export function fanRadius(n: number): number {
    const c = (n - 1) / 2;
    return c > 0 ? (SPACING * c) / Math.sin(FAN_TILT) : 0;
}

/**
 * Each phone's pose at `progress` (clamped to [0, 1]). At 0 the phones lie stacked (x and
 * rot 0, the centre one on top); they then fan out, mirrored about the centre, until at 1
 * the outermost lean ±FAN_TILT and x increases with index. A phone's x is the arc's sweep
 * at its tilt (x = -fanRadius(n) · sin(rot)); the arc's drop, fanRadius(n) · (cos(rot) - 1),
 * is the scene's to apply.
 */
export function fanLayout(progress: number, n: number): PhonePose[] {
    const p = clamp01(progress);
    const count = Math.max(0, Math.floor(n));
    const c = (count - 1) / 2;
    const r = fanRadius(count);
    // The nearest rank to the centre that moves: 1 with a phone on the centre line, 0.5
    // without.
    const inner = count % 2 === 1 ? 1 : 0.5;
    return Array.from({ length: count }, (_, i) => {
        const o = i - c;
        const rank = Math.abs(o);
        // Further out sits further down the stack; of each mirrored pair, the right one a
        // half layer below the left, so no two phones share a depth.
        const z = -(rank + (o > 0 ? 0.5 : 0)) + 0;
        if (rank === 0) return { x: 0, rot: 0, z };
        // Built from the rank alone and signed last, so a mirrored pair mirror exactly.
        const delay = c > inner ? (STAGGER * (rank - inner)) / (c - inner) : 0;
        const dealt = smooth((p - delay) / (1 - delay));
        const tilt = FAN_TILT * (rank / c) * dealt;
        const side = Math.sign(o);
        // `+ 0` turns a -0 (a negative side times a zero tilt) into 0.
        return { x: side * r * Math.sin(tilt) + 0, rot: -side * tilt + 0, z };
    });
}
