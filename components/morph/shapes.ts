// components/morph/shapes.ts
// Shared particle-shape primitives (`Shape`, `seeded`) used by `arch.ts`, plus
// `textShape` for sampling the name (and close) from a 2D canvas. Every shape carries
// exactly `n` particles, shuffled so particle i of one shape flies across the field
// to particle i of the next.
//
// Units: the camera sees about 6.9 units of height at z = 0. The name is drawn about
// 9.2 wide; the project architectures live in `arch.ts` and the stage scales each to fit.

export type Shape = {
    pos: Float32Array; // xyz per particle
    ink: Float32Array; // 0 = blue, 1 = orange, per particle
    spin: Float32Array; // per-particle spin channel (currently 0 for all shapes; kept for arch.ts/stage.ts)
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

/**
 * Text set in the site's display face, sampled from a canvas. One in eight particles
 * prints on an orange plate a hair off register, like a riso misprint.
 */
export function textShape(n: number, lines: string[], family: string, width: number, seed: number): Shape {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("textShape: no 2d context — the canvas could not give one");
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
