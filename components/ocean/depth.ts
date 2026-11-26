// components/ocean/depth.ts
// Where the camera is in the water, and what the water looks like there. Pure, so it
// can be tested apart from WebGL.

/** A stretch of scroll (px) over which the camera holds at one depth (world y, m). */
export type Anchor = { top: number; bottom: number; depth: number };

export const smootherstep = (t: number) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * x * (x * (x * 6 - 15) + 10);
};

/**
 * The camera's depth for a scroll position: it holds still while a section is being
 * read, and glides (ease in, ease out) between one section's depth and the next.
 */
export function cameraDepth(anchors: Anchor[], y: number): number {
    if (anchors.length === 0) return 0;
    if (y <= anchors[0].top) return anchors[0].depth;
    for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        if (y <= a.bottom) return a.depth;
        const b = anchors[i + 1];
        if (!b) return a.depth;
        if (y < b.top) return a.depth + (b.depth - a.depth) * smootherstep((y - a.bottom) / Math.max(1, b.top - a.bottom));
    }
    return anchors[anchors.length - 1].depth;
}

export type Rgb = [number, number, number];

export type Water = {
    /** Water colour looking up, and looking down (sRGB 0–1). */
    top: Rgb;
    bottom: Rgb;
    /** How quickly things fade into the water (per metre). */
    density: number;
    /** How much sunlight reaches this depth (0–1). */
    light: number;
    /** Glow of living things in the dark (0–1). */
    glow: number;
};

const hex = (h: string): Rgb => {
    const n = parseInt(h.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** Light and colour fall away with depth; the deep starts to glow. */
const KEYS: { depth: number; top: string; bottom: string; density: number; light: number; glow: number }[] = [
    { depth: 0, top: "#5fc0d3", bottom: "#0f5470", density: 0.028, light: 1, glow: 0 },
    { depth: -15, top: "#3a9cba", bottom: "#0b405c", density: 0.03, light: 0.82, glow: 0 },
    { depth: -35, top: "#1f6d8e", bottom: "#062c45", density: 0.033, light: 0.56, glow: 0.1 },
    { depth: -55, top: "#134a68", bottom: "#041d31", density: 0.032, light: 0.36, glow: 0.45 },
    { depth: -75, top: "#0e3450", bottom: "#031628", density: 0.032, light: 0.24, glow: 0.8 },
    { depth: -100, top: "#0a2236", bottom: "#020c17", density: 0.033, light: 0.14, glow: 1 },
];

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function waterAt(depth: number): Water {
    const d = Math.min(0, depth);
    let i = 0;
    while (i < KEYS.length - 2 && d < KEYS[i + 1].depth) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = Math.min(1, Math.max(0, (d - a.depth) / (b.depth - a.depth)));
    return {
        top: mix(hex(a.top), hex(b.top), t),
        bottom: mix(hex(a.bottom), hex(b.bottom), t),
        density: a.density + (b.density - a.density) * t,
        light: a.light + (b.light - a.light) * t,
        glow: a.glow + (b.glow - a.glow) * t,
    };
}

/** World depths of each part of the dive (m, negative is down). */
export const DEPTHS = {
    surface: 2.2,
    about: -9,
    projects: -21,
    pair1: -34,
    pair2: -48,
    more: -62,
    experience: -77,
    proof: -93,
    contact: -98,
} as const;

/** The sea floor sits just below the deepest stop. */
export const FLOOR = -104;
