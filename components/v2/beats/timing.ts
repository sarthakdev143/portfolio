// components/v2/beats/timing.ts
// The beats' shared sense of time. (No imports: poses.ts uses it too, and it is loaded
// with the page.)
//
// The scene plays each beat's change by itself over AUTO seconds (poses.ts) as a
// smoothstep of the time since arrival, and hands each object that progress, smoothed
// (scene.ts). That progress is already eased: its middle runs half as fast again as its
// average and its ends crawl, so a phase placed in the middle of it plays fast, and easing
// it again only makes the middle faster. clock() undoes the smoothstep: the beat's own
// clock, 0 on arrival to 1 at the end, running at an even pace. Each phase of a change is
// placed on that clock and given its own ease, so its speed is what it says, in seconds.
// Both are pure functions of the progress, so scrolling back still plays it backwards.

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The beat's own clock (0-1, even in time) from the progress the scene hands an object. */
export function clock(p: number): number {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    return 0.5 - Math.sin(Math.asin(1 - 2 * p) / 3);
}

/** And back: the progress at which the beat's clock reads t. */
export function progressAt(t: number): number {
    t = clamp01(t);
    return t * t * (3 - 2 * t);
}

/** 0 before a, 1 after b, eased in and out between: slow to leave, slow to arrive. */
export function ease(a: number, b: number, t: number): number {
    const x = clamp01((t - a) / (b - a));
    return x * x * (3 - 2 * x);
}

/** 0 before a, 1 after b, gathering speed all the way: a drive that ends in an impact. */
export function easeIn(a: number, b: number, t: number): number {
    const x = clamp01((t - a) / (b - a));
    return x * x;
}

/** Leaves at speed and comes to rest: a ring running out from an impact, a rising light. */
export function easeOut(a: number, b: number, t: number): number {
    const x = 1 - clamp01((t - a) / (b - a));
    return 1 - x * x * x;
}

/** 0 before a, 1 after b, at an even speed between, easing up to it over the first `r` of
 *  the way and down from it over the last: for something that runs (a front of gold, a
 *  light lapping a frame), whose speed should read as steady. Its top speed is only
 *  1 / (1 - r) times its average (a smoothstep's is 1.5 times). */
export function cruise(a: number, b: number, t: number, r = 0.25): number {
    const x = clamp01((t - a) / (b - a));
    const v = 1 / (1 - r);
    if (x < r) return (v * x * x) / (2 * r);
    if (x > 1 - r) return 1 - (v * (1 - x) * (1 - x)) / (2 * r);
    return v * (x - r / 2);
}

/** Up between a and b, held, down between c and d (each eased); 0 outside. */
export function bell(t: number, a: number, b: number, c: number, d: number): number {
    return (b > a ? ease(a, b, t) : t >= a ? 1 : 0) * (1 - (d > c ? ease(c, d, t) : t >= c ? 1 : 0));
}

// ── Each beat's cues, on its own clock (0-1 over AUTO seconds) ───────────────────────
// Shared by the objects and the trident's act (poses.ts actAt), so retiming an object
// retimes what the trident does with it. Every change is done by about 0.9 and then held.

/** Beat 3, OSS-Scout: the gold runs down the crack (it starts after the trident has bowed
 *  to it, at no more than its old top speed, and the seal is held for the last part). */
export const HEAL: readonly [number, number] = [0.12, 0.86];

/** Beat 4, Doomscroller (7 s). The card comes first and then lives: light draws the frame
 *  (two lights from the top's middle, meeting at the bottom's: `trace`), while the school
 *  that is already milling round the spot gathers into it: each picture fish leaves the
 *  school between gather[0] and about gather[1] - glide and glides into its place over
 *  about `glide`, brightest first, so the picture comes up like a photograph developing
 *  (the frame is drawn by about 1.7 s, the card reads by 2 s and is whole by about 3.5 s).
 *  The stream condenses out of the school onto the frame's edge just behind the light
 *  (each fish over `join`, the far end of the way in up to `upstream` later). Then the
 *  picture's contrast keeps coming up, the fish on the edge quieten, and the playback
 *  line plays, steadily, to the end. */
export const REEL = {
    trace: [0.03, 0.21] as const,
    gather: [0.05, 0.46] as const,
    glide: 0.2,
    join: 0.14,
    upstream: 0.08,
    develop: [0.18, 0.72] as const,
    quiet: [0.45, 0.75] as const,
    bar: [0.5, 0.94] as const,
};

/** Beat 5, Unkneel: the twelve join a beat apart from `join` (every `step`), the ring
 *  ignites in gold as the last closes it (the trident's strike lands at gold[0]), then the
 *  players drop inside and play. */
export const ARENA = {
    join: 0.33,
    step: 0.026,
    gold: [0.69, 0.84] as const,
    play: [0.72, 0.95] as const,
};

/** Beat 6, Toolwarden: the lattice grows from the trident's head, the rim sweeps round
 *  and closes, the ward fires (the eel flinches), it whips round and flees. */
export const WARD = {
    grow: [0.06, 0.62] as const,
    rim: [0.48, 0.7] as const,
    fire: 0.7,
    turn: [0.7, 0.84] as const,
    flee: [0.74, 0.96] as const,
};

/** The Experience beat: five jellyfish rise into the light, oldest first, each over its
 *  own window, overlapping; then a wave of light runs down each in turn (`glow`, when it
 *  sets off), the page's row for it lighting with it; the last is now. */
export const CAREER = {
    rise: [
        [0.0, 0.4],
        [0.05, 0.45],
        [0.1, 0.5],
        [0.15, 0.55],
        [0.2, 0.6],
    ] as const,
    glow: [0.42, 0.52, 0.62, 0.72, 0.83] as const,
};

/** Beat 8, Proof: name k's gold runs from t0 + k * step, for dur (each eased: it pours in
 *  and settles), the next starting as the last finishes; the fifth is done by 0.92. */
export const NAMES = { t0: 0.08, step: 0.16, dur: 0.2 };

/** Beat 8, the seabed: the progress at which the trident meets the sand (the ring, the
 *  column and the thump all start here; poses.ts drives the trident down to it). */
export const STRIKE = 0.34;
