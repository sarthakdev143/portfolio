import { HOST_LINES } from "@/lib/copy";

// The opening's rules, kept pure so they can be tested.
//
// The intro is timed in CSS from the first paint (globals.css, "Opening"), so it plays
// before, and regardless of, hydration. The speech bubble is the one piece mounted from
// JS, because it has to know who is visiting; it follows the host's CSS entrance.

/**
 * The beat between the host landing and his bubble opening. It also keeps the bubble
 * out of hydration's own tick: RoleProvider reads a stored visitor in an effect, and
 * the greeting must not start typing only to be swapped for "Welcome back".
 */
export const BUBBLE_AFTER_HOST_MS = 140;

/** The host's entrance delay from the first paint. Mirrors `.opening-figure`'s
 *  animation-delay in globals.css. */
export const HOST_IN_DELAY_MS = 1300;

/**
 * The host's entrance waits, paused, for his picture, so the picture never paints for
 * the first time already visible (that would make a late decorative image the page's
 * LCP). When it has loaded, wind the paused entrance on by the time already spent since
 * the first paint: still on its beat if the picture was early, entering at once if late.
 */
export function entranceClock(msSinceFirstPaint: number): number {
    return Math.min(Math.max(msSinceFirstPaint, 0), HOST_IN_DELAY_MS);
}

/** What the host says: a returning visitor is greeted by name, anyone else is asked in. */
export function bubbleLine(returningName: string | null): string {
    return returningName ? HOST_LINES.returning(returningName) : HOST_LINES.greeting;
}

/**
 * A visitor known before the opening has finished was stored on an earlier visit.
 * One who appears afterwards has just come through the check-in, which only opens
 * once the opening is done, so they are not "back".
 */
export function isReturning(visitor: { name: string } | null, openingDone: boolean): boolean {
    return visitor !== null && !openingDone;
}
