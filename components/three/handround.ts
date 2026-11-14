import type { LeasePool } from "./lease";

// Who gets the page's one WebGL context (lease.ts), decided from a snapshot of the
// plates, so the rules can be tested without a browser. SceneCanvas asks these questions
// whenever a plate comes near or goes far, shows more or less of itself, settles a load,
// or a holder's hold runs out.
//
// Free, the context goes to a near plate, one on screen first (so a plate half a screen
// away warms up before it's seen). Held, it moves only to a plate on screen: at once from
// a holder that has left the screen; from a holder still on screen, only once the other
// plate clearly shows more of itself (by HANDOVER_MARGIN of its height) and the holder
// has had the context for MIN_HOLD_MS. So scrolling from one plate to the next, the next
// takes over while little of either shows, rather than once the last has gone (by then
// the next would be a third of the way up the screen, swapping from its still to live in
// full view); and two plates on screen together can't trade it back and forth.
//
// One load at a time, except that a plate on screen never waits behind an off-screen
// warm-up: it loads alongside, and when the warm-up settles it yields (its scene is
// thrown away; the imports it fetched are cached, so nothing is lost).

/** How much more of its height a plate on screen must show than the holder on screen
 *  before it takes the context. With two plates in view the gap between them takes the
 *  rest of the screen, so their shares trade off: this decides how far past the point
 *  where they show equally the handover comes, and how far back a reader must scroll
 *  before it comes back. */
export const HANDOVER_MARGIN = 0.08;

/** How long a holder on screen keeps the context before a plate showing more may take
 *  it: a reader scrolling back and forth over a handover can't make the plates trade it
 *  (and rebuild their scenes) faster than this. */
export const MIN_HOLD_MS = 700;

/** A plate on the page, as the hand-round sees it. */
export type Seat = {
    id: string;
    /** Within half a screen of the viewport. */
    near: boolean;
    /** Any of it on screen. */
    visible: boolean;
    /** How much of its height is on screen, 0 to 1. */
    share: number;
    /** Near, not live, not loading, not failed: it would go live if offered the context. */
    waiting: boolean;
    /** Fetching and building its scene. */
    loading: boolean;
    /** How long it has held the context, ms (read only for the holder). */
    heldMs: number;
};

type Pool = Pick<LeasePool, "active">;

/** Whether plate `id` may take the context now: nobody else holds it; or `id` is on
 *  screen and whoever holds it isn't; or both are on screen, `id` clearly shows more of
 *  itself, and the holder has had it for MIN_HOLD_MS. */
export function mayTake(id: string, seats: readonly Seat[], pool: Pool): boolean {
    const holder = pool.active().find((h) => h !== id);
    if (holder === undefined) return true;
    const me = seats.find((s) => s.id === id);
    if (!me?.visible) return false;
    const them = seats.find((s) => s.id === holder);
    if (!them?.visible) return true;
    return me.share > them.share + HANDOVER_MARGIN && them.heldMs >= MIN_HOLD_MS;
}

/** The plate to start loading now, or null: a waiting plate that may take the context,
 *  one on screen first. Nothing starts while a plate on screen is loading; beside an
 *  off-screen warm-up, only a plate on screen may start. */
export function nextToStart(seats: readonly Seat[], pool: Pool): string | null {
    if (seats.some((s) => s.loading && s.visible)) return null;
    const warming = seats.some((s) => s.loading);
    let pick: Seat | null = null;
    for (const s of seats) {
        if (!s.waiting || (warming && !s.visible) || !mayTake(s.id, seats, pool)) continue;
        if (pick === null || (s.visible && !pick.visible)) pick = s;
    }
    return pick?.id ?? null;
}

/** Whether plate `id`, its scene just built, should take the context, or put the scene
 *  down and wait to be offered it: it may not take it, or it is off screen and a plate on
 *  screen is loading or waiting. (An off-screen plate may only take a free context, and
 *  any plate on screen may take that, so a warm-up never lands past one.) */
export function shouldLand(id: string, seats: readonly Seat[], pool: Pool): boolean {
    if (!mayTake(id, seats, pool)) return false;
    if (seats.find((s) => s.id === id)?.visible) return true;
    return !seats.some((s) => s.id !== id && s.visible && (s.loading || s.waiting));
}

/** How long a plate's canvas takes to fade in over its still, given how much of the plate
 *  is on screen as its first frame draws (0 to 1).
 *  - Off screen (a warm-up): a slow fade nobody sees.
 *  - Only an edge showing (handed the context as it scrolls in): a fast swap, done while
 *    just the plate's top or bottom band shows, which each scene keeps the same in its
 *    still and its live frame.
 *  - Much of it showing (a jump, a reload, a fling): a gentle crossfade, so the still
 *    dissolves into the live moment rather than cutting to it. */
export function fadeInMs(visibleShare: number): number {
    if (visibleShare <= 0) return 700;
    return visibleShare < 0.25 ? 150 : 450;
}
