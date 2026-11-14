import { HOST_LINES, firstName } from "@/lib/copy";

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

/** Who the host is talking to in the opening. */
export type Greeting =
    | { kind: "first" }
    /** Stored on an earlier visit: greeted by name, and never shown the check-in. */
    | { kind: "returning"; name: string }
    /** Met through the check-in on this visit. */
    | { kind: "met"; name: string };

/**
 * Derived from the visitor alone, never from when the opening happened to finish: a
 * page restored past the opening can finish it before RoleProvider has read the
 * stored visitor. Any visitor this visit's check-in didn't create was stored before.
 */
export function greetingFor(visitor: { name: string } | null, checkedInThisVisit: boolean): Greeting {
    if (!visitor) return { kind: "first" };
    return { kind: checkedInThisVisit ? "met" : "returning", name: visitor.name };
}

/** What the host says: a returning visitor is greeted by name, anyone else is asked in. */
export function bubbleLine(g: Greeting): string {
    if (g.kind === "returning") return HOST_LINES.returning(firstName(g.name));
    if (g.kind === "met") return HOST_LINES.met(firstName(g.name));
    return HOST_LINES.greeting;
}
