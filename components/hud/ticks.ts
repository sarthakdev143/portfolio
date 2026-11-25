// components/hud/ticks.ts
// The scrubber's arithmetic: 33 hairline ticks, a Gaussian swell around where you are
// (and around the pointer, when it's over the bar), and the detents that click.

export const TICK_COUNT = 33;

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** How strongly a tick swells for a focus point (both 0–1 along the bar). */
export function tickInfluence(i: number, focus: number, sigma = 0.07, count = TICK_COUNT): number {
    if (count <= 1 || sigma <= 0) return 0;
    const d = (clamp01(i / (count - 1)) - clamp01(focus)) / sigma;
    return Math.exp(-0.5 * d * d);
}

/** A tick's height in px: majors (every 8th) stand a little taller at rest. */
export function tickHeight(influence: number, major: boolean): number {
    const lo = major ? 12 : 8, hi = major ? 22 : 20;
    return lo + (hi - lo) * clamp01(influence);
}

/** The tick nearest a progress value. */
export function tickIndex(progress: number, count = TICK_COUNT): number {
    return count <= 1 ? 0 : Math.round(clamp01(progress) * (count - 1));
}

/** Progress (0–1) under an x position on the bar. */
export function progressAt(x: number, left: number, width: number): number {
    return width <= 0 ? 0 : clamp01((x - left) / width);
}
