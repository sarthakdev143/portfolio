// components/world/adapt.ts
// How sharp to draw the lake: the render scale that keeps up with the screen. Pure, so
// the rule can be tested apart from WebGL.

export type AdaptInput = {
    scale: number;
    minScale: number;
    maxScale: number;
    /** The frame intervals (ms) of the last window. */
    frames: number[];
    /** The display's interval as calibrated so far this session (ms), or Infinity. */
    vsync: number;
};

/**
 * The display's interval is the fastest the page has ever run (the session minimum of
 * each window's 10th percentile), not this window's: a GPU that is steadily slow
 * would otherwise read as its own baseline, and the scale would creep up. Between
 * 1.1x and 1.3x of it the scale holds still (a dead band), so it never hunts.
 */
export function nextScale({ scale, minScale, maxScale, frames, vsync }: AdaptInput): { scale: number; vsync: number } {
    if (frames.length === 0) return { scale, vsync };
    const sorted = [...frames].sort((a, b) => a - b);
    const p10 = sorted[Math.floor(sorted.length * 0.1)];
    const base = Math.min(vsync, p10);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    let next = scale;
    if (avg > base * 1.3) next = Math.max(minScale, scale - 0.08);
    else if (avg < base * 1.1) next = Math.min(maxScale, scale + 0.05);
    return { scale: Math.round(next * 100) / 100, vsync: base };
}
