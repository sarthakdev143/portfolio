import type { LeasePool } from "./lease";

// Who gets the page's one WebGL context (lease.ts), decided from a snapshot of the
// plates, so the rules can be tested without a browser. SceneCanvas asks these questions
// whenever a plate comes near or goes far, shows or hides, or settles a load.
//
// Free, the context goes to a near plate, one on screen first (so a plate half a screen
// away warms up before it's seen). Held, it moves only to a plate on screen, and only
// from a holder that isn't: the plate being looked at is never cut back to its still for
// one that isn't, and two plates on screen together can't trade it back and forth.
//
// One load at a time, except that a plate on screen never waits behind an off-screen
// warm-up: it loads alongside, and when the warm-up settles it yields (its scene is
// thrown away; the imports it fetched are cached, so nothing is lost).

/** A plate on the page, as the hand-round sees it. */
export type Seat = {
    id: string;
    /** Within half a screen of the viewport. */
    near: boolean;
    /** Any of it on screen. */
    visible: boolean;
    /** Near, not live, not loading, not failed: it would go live if offered the context. */
    waiting: boolean;
    /** Fetching and building its scene. */
    loading: boolean;
};

type Pool = Pick<LeasePool, "active">;

/** Whether plate `id` may take the context now: nobody else holds it, or `id` is on
 *  screen and whoever holds it isn't. */
export function mayTake(id: string, seats: readonly Seat[], pool: Pool): boolean {
    const holder = pool.active().find((h) => h !== id);
    if (holder === undefined) return true;
    const me = seats.find((s) => s.id === id);
    const them = seats.find((s) => s.id === holder);
    return !!me?.visible && !them?.visible;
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
 *  screen wants it (loading, or waiting and free to take it). */
export function shouldLand(id: string, seats: readonly Seat[], pool: Pool): boolean {
    if (!mayTake(id, seats, pool)) return false;
    if (seats.find((s) => s.id === id)?.visible) return true;
    return !seats.some(
        (s) => s.id !== id && s.visible && (s.loading || (s.waiting && mayTake(s.id, seats, pool))),
    );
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
