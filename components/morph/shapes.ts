// components/morph/shapes.ts
// The forms the particle field takes, one per scene. Every shape has exactly `n`
// particles, so particle i of one shape flies to particle i of the next. Shapes are
// built from parts (an outline, a fill, a label...), each a share of the particles,
// then shuffled so a morph is a swarm, not blocks sliding across.
//
// Units: the camera sees about 6.9 units of height at z = 0. Project shapes are drawn
// about 6 wide and 5 tall; the name is about 9.2 wide. The stage scales them to fit.

export type Shape = {
    pos: Float32Array; // xyz per particle
    ink: Float32Array; // 0 = blue, 1 = orange, per particle
    spin: Float32Array; // 1 = turns with the record (vinyl only)
};

type Rng = () => number;
type Vec3 = [number, number, number];
type Part = { weight: number; ink: number | ((r: Rng) => number); spin?: number; gen: (r: Rng) => Vec3 };

/** A small seeded PRNG (mulberry32), so every visit draws the same shapes. */
export function seeded(seed: number): Rng {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const TAU = Math.PI * 2;

function build(n: number, parts: Part[], seed: number): Shape {
    const r = seeded(seed);
    const total = parts.reduce((s, p) => s + p.weight, 0);
    const pos = new Float32Array(n * 3);
    const ink = new Float32Array(n);
    const spin = new Float32Array(n);
    let i = 0;
    parts.forEach((part, k) => {
        const count = k === parts.length - 1 ? n - i : Math.round((part.weight / total) * n);
        for (let c = 0; c < count && i < n; c++, i++) {
            const [x, y, z] = part.gen(r);
            pos[i * 3] = x;
            pos[i * 3 + 1] = y;
            pos[i * 3 + 2] = z;
            ink[i] = typeof part.ink === "function" ? part.ink(r) : part.ink;
            spin[i] = part.spin ?? 0;
        }
    });
    // Shuffle (Fisher-Yates), so neighbours in one shape are strangers in the next.
    for (let a = n - 1; a > 0; a--) {
        const b = Math.floor(r() * (a + 1));
        for (let k = 0; k < 3; k++) [pos[a * 3 + k], pos[b * 3 + k]] = [pos[b * 3 + k], pos[a * 3 + k]];
        [ink[a], ink[b]] = [ink[b], ink[a]];
        [spin[a], spin[b]] = [spin[b], spin[a]];
    }
    return { pos, ink, spin };
}

// ── Geometry helpers ─────────────────────────────────────────────────────────

/** A point on the outline of a rounded rectangle centred at the origin. */
function roundRectEdge(r: Rng, w: number, h: number, rad: number): [number, number] {
    const sw = w - 2 * rad;
    const sh = h - 2 * rad;
    const arc = (TAU / 4) * rad;
    const perim = 2 * sw + 2 * sh + 4 * arc;
    let d = r() * perim;
    if (d < sw) return [-sw / 2 + d, h / 2];
    d -= sw;
    if (d < sw) return [-sw / 2 + d, -h / 2];
    d -= sw;
    if (d < sh) return [w / 2, -sh / 2 + d];
    d -= sh;
    if (d < sh) return [-w / 2, -sh / 2 + d];
    d -= sh;
    const corner = Math.floor(d / arc);
    const a = (d - corner * arc) / rad;
    const cx = corner === 0 || corner === 3 ? sw / 2 : -sw / 2;
    const cy = corner < 2 ? sh / 2 : -sh / 2;
    const base = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2][corner];
    return [cx + rad * Math.cos(base + a), cy + rad * Math.sin(base + a)];
}

/** A point inside a rounded rectangle (rejection sampling). */
function roundRectFill(r: Rng, w: number, h: number, rad: number): [number, number] {
    for (;;) {
        const x = (r() - 0.5) * w;
        const y = (r() - 0.5) * h;
        const dx = Math.max(Math.abs(x) - (w / 2 - rad), 0);
        const dy = Math.max(Math.abs(y) - (h / 2 - rad), 0);
        if (dx * dx + dy * dy <= rad * rad) return [x, y];
    }
}

const rot2 = (x: number, y: number, a: number): [number, number] => [
    x * Math.cos(a) - y * Math.sin(a),
    x * Math.sin(a) + y * Math.cos(a),
];

/** Tilt a finished shape so it reads as an object in space, not a flat drawing. */
function tilt(p: Vec3, yaw: number, pitch: number): Vec3 {
    let [x, y, z] = p;
    [x, z] = [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)];
    [y, z] = [y * Math.cos(pitch) - z * Math.sin(pitch), y * Math.sin(pitch) + z * Math.cos(pitch)];
    return [x, y, z];
}

// ── The shapes ───────────────────────────────────────────────────────────────

/**
 * Text set in the site's display face, sampled from a canvas. One in eight particles
 * prints on an orange plate a hair off register, like a riso misprint.
 */
export function textShape(n: number, lines: string[], family: string, width: number, seed: number): Shape {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const size = 260;
    const lineH = size * 0.86;
    const font = `900 ${size}px ${family}`;
    ctx.font = font;
    if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "condensed";
    const widths = lines.map((l) => ctx.measureText(l).width);
    canvas.width = Math.ceil(Math.max(...widths)) + 40;
    canvas.height = Math.ceil(lineH * lines.length) + 60;
    // Resizing resets the context: set the face again.
    ctx.font = font;
    if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "condensed";
    ctx.fillStyle = "#000";
    ctx.textBaseline = "alphabetic";
    lines.forEach((l, i) => ctx.fillText(l, (canvas.width - ctx.measureText(l).width) / 2, 30 + size * 0.8 + i * lineH));

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const step = 2;
    const hits: number[] = [];
    for (let y = 0; y < canvas.height; y += step) {
        for (let x = 0; x < canvas.width; x += step) if (data[(y * canvas.width + x) * 4 + 3] > 140) hits.push(x, y);
    }
    const scale = width / canvas.width;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const pick = (r: Rng): [number, number] => {
        const k = Math.floor(r() * (hits.length / 2)) * 2;
        return [(hits[k] + r() * step - cx) * scale, -(hits[k + 1] + r() * step - cy) * scale];
    };
    return build(
        n,
        [
            { weight: 7, ink: 0, gen: (r) => [...pick(r), (r() - 0.5) * 0.12] },
            {
                weight: 1,
                ink: 1,
                gen: (r) => {
                    const [x, y] = pick(r);
                    return [x + 0.06, y - 0.05, (r() - 0.5) * 0.12 + 0.05];
                },
            },
        ],
        seed,
    );
}

/** 8x: support tickets settling into one inbox column, each with an orange tag. */
export function inboxShape(n: number): Shape {
    const bubbles = [0, 1, 2, 3, 4].map((i) => ({
        y: 2 - i * 1,
        x: i % 2 ? 0.35 : -0.25,
        z: (i - 2) * 0.22,
        w: 3.8 - (i % 3) * 0.35,
    }));
    const H = 0.72;
    const place = (r: Rng, f: (b: (typeof bubbles)[number]) => [number, number]) => {
        const b = bubbles[Math.floor(r() * bubbles.length)];
        const [x, y] = f(b);
        return tilt([b.x + x, b.y + y, b.z + (r() - 0.5) * 0.06], -0.38, 0.12);
    };
    return build(
        n,
        [
            { weight: 34, ink: 0, gen: (r) => place(r, (b) => roundRectEdge(r, b.w, H, 0.3)) },
            { weight: 16, ink: 0, gen: (r) => place(r, (b) => roundRectFill(r, b.w - 0.1, H - 0.1, 0.25)) },
            {
                // two lines of "text" in each bubble
                weight: 16,
                ink: 0,
                gen: (r) =>
                    place(r, (b) => {
                        const line = r() < 0.5 ? 0.12 : -0.12;
                        const len = line > 0 ? b.w * 0.55 : b.w * 0.38;
                        return [-b.w / 2 + 0.75 + r() * len, line + (r() - 0.5) * 0.04];
                    }),
            },
            {
                // the avatar dot on the left
                weight: 8,
                ink: 0,
                gen: (r) =>
                    place(r, (b) => {
                        const a = r() * TAU;
                        const rr = Math.sqrt(r()) * 0.17;
                        return [-b.w / 2 + 0.38 + rr * Math.cos(a), rr * Math.sin(a)];
                    }),
            },
            {
                // the orange category tag on the right
                weight: 14,
                ink: 1,
                gen: (r) => place(r, (b) => {
                    const [x, y] = roundRectFill(r, 0.62, 0.24, 0.12);
                    return [b.w / 2 - 0.55 + x, y];
                }),
            },
            {
                // the speech tail
                weight: 4,
                ink: 0,
                gen: (r) =>
                    place(r, (b) => {
                        const t = r();
                        const s = r() * (1 - t);
                        return [-b.w / 2 + 0.3 - t * 0.25 + s * 0.3, -H / 2 - t * 0.28];
                    }),
            },
            {
                // a header bar above the column
                weight: 8,
                ink: (r) => (r() < 0.2 ? 1 : 0),
                gen: (r) => tilt([(r() - 0.5) * 4.2, 2.75 + (r() - 0.5) * 0.08, -0.5], -0.38, 0.12),
            },
        ],
        11,
    );
}

/**
 * Downbeat: a record on the platter, drawn flat (the shader turns it and tilts it
 * towards the camera). Grooves spin; the tonearm doesn't.
 */
export function vinylShape(n: number): Shape {
    const grooves = 26;
    return build(
        n,
        [
            {
                weight: 56,
                ink: 0,
                spin: 1,
                gen: (r) => {
                    const g = Math.floor(r() * grooves);
                    const rad = 0.95 + (g / (grooves - 1)) * 1.35 + (r() - 0.5) * 0.02;
                    const a = r() * TAU;
                    return [rad * Math.cos(a), rad * Math.sin(a), (r() - 0.5) * 0.03];
                },
            },
            {
                // the label
                weight: 16,
                ink: 1,
                spin: 1,
                gen: (r) => {
                    const a = r() * TAU;
                    const rad = 0.12 + Math.sqrt(r()) * 0.6;
                    return [rad * Math.cos(a), rad * Math.sin(a), 0.02];
                },
            },
            {
                // a printed mark on the label, so the spin reads
                weight: 3,
                ink: 0,
                spin: 1,
                gen: (r) => [0.2 + r() * 0.35, (r() - 0.5) * 0.06, 0.04],
            },
            {
                // the rim
                weight: 7,
                ink: 0,
                spin: 1,
                gen: (r) => {
                    const a = r() * TAU;
                    return [2.42 * Math.cos(a), 2.42 * Math.sin(a), (r() - 0.5) * 0.05];
                },
            },
            {
                // the tonearm: pivot, arm and head
                weight: 10,
                ink: (r) => (r() < 0.3 ? 1 : 0),
                gen: (r) => {
                    const part = r();
                    if (part < 0.25) {
                        const a = r() * TAU;
                        const rad = Math.sqrt(r()) * 0.28;
                        return [2.9 + rad * Math.cos(a), 2.3 + rad * Math.sin(a), 0.25];
                    }
                    if (part < 0.85) {
                        const t = r();
                        return [2.9 - t * 1.35, 2.3 - t * 1.55, 0.25 + (r() - 0.5) * 0.05];
                    }
                    return [1.45 + (r() - 0.5) * 0.3, 0.65 + (r() - 0.5) * 0.18, 0.18];
                },
            },
            {
                // the platter shadow ring, a halftone fringe
                weight: 8,
                ink: (r) => (r() < 0.6 ? 1 : 0),
                gen: (r) => {
                    const a = r() * TAU;
                    const rad = 2.5 + r() * 0.35;
                    return [rad * Math.cos(a), rad * Math.sin(a), -0.08];
                },
            },
        ],
        23,
    );
}


/** Wrap each part's generator in a fixed turn, so a flat drawing reads as an object. */
function turned(parts: Part[], yaw: number, pitch: number): Part[] {
    return parts.map((p) => ({ ...p, gen: (r: Rng) => tilt(p.gen(r), yaw, pitch) }));
}

/** OSS-Scout: a magnifying glass over a page of code; the fixed lines get orange ticks. */
export function magnifierShape(n: number): Shape {
    const rows = 13;
    const fixed = [2, 5, 8, 11];
    const R = 1.25;
    const tube = 0.17;
    const cx = 0.55;
    const cy = 0.45;
    const rowY = (row: number) => 2.4 - row * 0.4;
    const rowSpan = (row: number): [number, number] => [-2.7 + [0, 0.4, 0.8, 0.4][row % 4], 1.4 + ((row * 37) % 11) / 5];
    return build(
        n,
        turned(
            [
                {
                    // the page of code: dashes on rows
                    weight: 34,
                    ink: 0,
                    gen: (r) => {
                        const row = Math.floor(r() * rows);
                        const [x0, len] = rowSpan(row);
                        return [x0 + r() * len, rowY(row) + (r() - 0.5) * 0.05, -0.9];
                    },
                },
                {
                    // the fixed lines, overprinted orange
                    weight: 9,
                    ink: 1,
                    gen: (r) => {
                        const row = fixed[Math.floor(r() * fixed.length)];
                        const [x0, len] = rowSpan(row);
                        return [x0 + r() * len, rowY(row) + (r() - 0.5) * 0.05, -0.86];
                    },
                },
                {
                    // the ticks in the margin
                    weight: 5,
                    ink: 1,
                    gen: (r) => {
                        const row = fixed[Math.floor(r() * fixed.length)];
                        const t = r();
                        const [x, y] = t < 0.35 ? [-3.3 + t * 0.3, -t * 0.3] : [-3.2 + (t - 0.35) * 0.5, -0.1 + (t - 0.35) * 0.6];
                        return [x, rowY(row) + y + 0.05, -0.85];
                    },
                },
                {
                    // the lens ring (a torus)
                    weight: 30,
                    ink: 0,
                    gen: (r) => {
                        const u = r() * TAU;
                        const v = r() * TAU;
                        const rr = R + tube * Math.cos(v);
                        return [cx + rr * Math.cos(u), cy + rr * Math.sin(u), 0.6 + tube * Math.sin(v)];
                    },
                },
                {
                    // the glass: a sparse sheen
                    weight: 6,
                    ink: (r) => (r() < 0.15 ? 1 : 0),
                    gen: (r) => {
                        const a = r() * TAU;
                        const rad = Math.sqrt(r()) * (R - 0.1);
                        return [cx + rad * Math.cos(a), cy + rad * Math.sin(a), 0.62];
                    },
                },
                {
                    // the handle
                    weight: 16,
                    ink: 0,
                    gen: (r) => {
                        const a = -Math.PI / 4;
                        const t = r();
                        const th = r() * TAU;
                        const w = 0.2;
                        const [ox, oy] = rot2(0, w * Math.cos(th), a);
                        const sx = cx + (R + 0.15) * Math.cos(a);
                        const sy = cy + (R + 0.15) * Math.sin(a);
                        return [sx + Math.cos(a) * t * 2 + ox, sy + Math.sin(a) * t * 2 + oy, 0.6 + w * Math.sin(th)];
                    },
                },
            ],
            0.32,
            -0.12,
        ),
        37,
    );
}

/** Doomscroller: five phones fanned like a hand of cards, each playing a Short. */
export function phonesShape(n: number): Shape {
    const W = 1.35;
    const H = 2.75;
    const angles = [-0.66, -0.33, 0, 0.33, 0.66];
    const pivot: [number, number] = [0, -3.3];
    const onPhone = (r: Rng, local: (r: Rng) => [number, number]): Vec3 => {
        const i = Math.floor(r() * angles.length);
        const a = angles[i];
        const [lx, ly] = local(r);
        const [cxo, cyo] = rot2(0, 2.55 + H / 2 - 0.4, a);
        const [px, py] = rot2(lx, ly, a);
        return [pivot[0] + cxo + px, pivot[1] + cyo + py, -Math.abs(i - 2) * 0.35 + (r() - 0.5) * 0.04];
    };
    return build(
        n,
        turned(
            [
                { weight: 34, ink: 0, gen: (r) => onPhone(r, (r) => roundRectEdge(r, W, H, 0.2)) },
                {
                    // the soft orange shape on screen
                    weight: 16,
                    ink: 1,
                    gen: (r) =>
                        onPhone(r, (r) => {
                            const a = r() * TAU;
                            const rad = Math.sqrt(r()) * 0.42;
                            return [rad * Math.cos(a), 0.35 + rad * Math.sin(a) * 1.1];
                        }),
                },
                {
                    // two caption lines
                    weight: 14,
                    ink: 0,
                    gen: (r) =>
                        onPhone(r, (r) => {
                            const line = r() < 0.5 ? -0.55 : -0.75;
                            return [(r() - 0.5) * (line > -0.6 ? 0.95 : 0.7), line + (r() - 0.5) * 0.05];
                        }),
                },
                {
                    // the spoken word, in orange
                    weight: 5,
                    ink: 1,
                    gen: (r) => onPhone(r, (r) => [0.1 + r() * 0.3, -0.55 + (r() - 0.5) * 0.06]),
                },
                {
                    // the progress bar
                    weight: 6,
                    ink: (r) => (r() < 0.45 ? 1 : 0),
                    gen: (r) => onPhone(r, (r) => [(r() - 0.5) * 1.0, -1.1 + (r() - 0.5) * 0.03]),
                },
                {
                    // the halftone screen behind
                    weight: 12,
                    ink: 0,
                    gen: (r) => onPhone(r, (r) => roundRectFill(r, W - 0.2, H - 0.25, 0.12)),
                },
            ],
            0.18,
            0.05,
        ),
        53,
    );
}

/** The close: a slow, loose spiral, the swarm at rest behind the last words. */
export function galaxyShape(n: number): Shape {
    return build(
        n,
        [
            {
                weight: 1,
                ink: (r) => (r() < 0.14 ? 1 : 0),
                gen: (r) => {
                    const arm = Math.floor(r() * 3);
                    const t = Math.pow(r(), 0.7);
                    const a = arm * (TAU / 3) + t * 4.2 + (r() - 0.5) * 0.6;
                    const rad = 0.3 + t * 5.5;
                    return [rad * Math.cos(a), (r() - 0.5) * 0.5 * (1.2 - t), rad * Math.sin(a) * 0.55];
                },
            },
        ],
        71,
    );
}
