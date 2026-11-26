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
    /** Don't grow past this (set for a while after a shrink, so the scale doesn't hunt). */
    ceiling?: number;
};

/**
 * A frame budget: below about 30 fps (34 ms) the scene draws smaller, in proportion to
 * how far behind it is; while frames keep pace with the display (within 10% of its
 * interval, and under 30 ms), or there's headroom and the picture is soft, it draws larger.
 * Anything between holds still, so the scale settles instead of hunting. The display's
 * interval is the fastest the page has run this session (each window's 10th percentile).
 */
/** Below this the upscaled lake reads as soft; it climbs back here whenever it can. */
export const SHARP = 0.85;

export function nextScale({ scale, minScale, maxScale, frames, vsync, ceiling = Infinity }: AdaptInput): { scale: number; vsync: number } {
    if (frames.length === 0) return { scale, vsync };
    const sorted = [...frames].sort((a, b) => a - b);
    const p10 = sorted[Math.floor(sorted.length * 0.1)];
    const base = Math.min(vsync, p10);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    let next = scale;
    // Cost goes with pixel count (scale squared): one step lands near the budget.
    if (avg > 34) next = Math.max(minScale, Math.min(scale - 0.03, scale * Math.sqrt(30 / avg)));
    else if ((avg <= base * 1.1 && avg < 30) || (avg < 27 && scale < SHARP)) next = Math.max(scale, Math.min(maxScale, ceiling, scale + 0.05));
    return { scale: Math.round(next * 100) / 100, vsync: base };
}
