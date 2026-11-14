// The small easing arithmetic every scene and its layout share. No three.js here: the
// layout modules import it, and they stay out of the renderer's chunk and under test.

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smoothstep over [0, 1]: 0 below, 1 above, eased in and out between. */
export const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};

/** Frame-rate independent ease toward a target at `rate` per second. */
export const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt));
