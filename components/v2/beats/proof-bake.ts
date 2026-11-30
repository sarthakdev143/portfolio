// components/v2/beats/proof-bake.ts
// The Proof rock's textures, baked from the names: the inscription drawn on a canvas and
// read back, then the stone (relief, grain, veins, pits), the V-cut grooves from a distance
// transform, the light spill, and the colour. No three.js and no DOM of its own (the canvas
// comes from the caller), so proof.worker.ts can bake it off the main thread with an
// OffscreenCanvas while the rest of the world is built; proof.ts uploads what comes back.

/** A 2D canvas: an HTMLCanvasElement on the page, an OffscreenCanvas in a worker. */
export type Canvas2D = { width: number; height: number; getContext(id: "2d", opts?: { willReadFrequently?: boolean }): unknown };
export type ProofBake = { data: Uint8Array; color: Uint8Array; spans: [number, number][] };

export const FONT = "Georgia, 'Times New Roman', serif";
export const UVW = 5.4, UVH = 3.1;
export const DW = 1024, DH = 588;
export const CW = 512, CH = 294;
export const LW = 256, LH = 147;
export const ROW_PITCH = 0.43;
export const CAP = 0.235;
export const MAX_LINE = 3.9; // the widest name is scaled down to fit this, if needed
export const TRACKING = 0.12; // letter spacing, em (inscriptions are set wide)
export const rowY = (k: number) => (2 - k) * ROW_PITCH; // row 0 at the top

// ── Helpers ──────────────────────────────────────────────────────────────────────────

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};

// Seeded randomness (as tablet.ts), so the stone is the same on every visit.
function rng(seed: number) {
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
}

export type Noise = (x: number, y: number) => number;

/** Value noise in 0-1 on a 256² seeded lattice (wraps at 256: far beyond what we sample). */
export function valueNoise(seed: number): Noise {
    const r = rng(seed);
    const S = 256, M = S - 1;
    const g = new Float32Array(S * S);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const x0 = xi & M, y0 = yi & M, x1 = (xi + 1) & M, y1 = (yi + 1) & M;
        const a = g[y0 * S + x0], b = g[y0 * S + x1], c = g[y1 * S + x0], d = g[y1 * S + x1];
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
}

export function fbm(n: Noise, x: number, y: number, octaves: number) {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let o = 0; o < octaves; o++) {
        s += a * n(x * f + o * 17.3, y * f - o * 9.1);
        norm += a;
        a *= 0.5;
        f *= 2.03;
    }
    return s / norm;
}

/** Resampling n texels from ln: for each, the source texels either side and the weight
 *  of the second (texel centres aligned, edges clamped). */
function lerpTable(n: number, ln: number) {
    const i0 = new Int32Array(n), i1 = new Int32Array(n), f = new Float32Array(n);
    for (let k = 0; k < n; k++) {
        const s = Math.min(ln - 1, Math.max(0, ((k + 0.5) * ln) / n - 0.5));
        i0[k] = Math.floor(s);
        i1[k] = Math.min(ln - 1, i0[k] + 1);
        f[k] = s - i0[k];
    }
    return { i0, i1, f };
}

/** A low-resolution (LW × LH) field resampled to w × h, bilinearly: two separable,
 *  row-major passes (these bakes run over ~a million texels on the main thread). */
function upsample(src: Float32Array, w: number, h: number) {
    const tx = lerpTable(w, LW), ty = lerpTable(h, LH);
    const rows = new Float32Array(LH * w);
    for (let y = 0; y < LH; y++) {
        const r = y * LW, o = y * w;
        for (let x = 0; x < w; x++) {
            const a = src[r + tx.i0[x]];
            rows[o + x] = a + (src[r + tx.i1[x]] - a) * tx.f[x];
        }
    }
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
        const a = ty.i0[y] * w, b = ty.i1[y] * w, f = ty.f[y], o = y * w;
        for (let x = 0; x < w; x++) out[o + x] = rows[a + x] + (rows[b + x] - rows[a + x]) * f;
    }
    return out;
}

/** Separable box blur, in place, `passes` times (two passes look Gaussian). Running sums,
 *  so the cost doesn't grow with the radius; the column pass keeps a sum per column and
 *  walks the rows in order, so it stays cache-friendly. Edges are clamped. */
function boxBlur(f: Float32Array, w: number, h: number, radius: number, passes: number) {
    const tmp = new Float32Array(f.length);
    const col = new Float32Array(w);
    const k = 1 / (2 * radius + 1);
    for (let p = 0; p < passes; p++) {
        for (let y = 0; y < h; y++) {
            const o = y * w;
            let s = 0;
            for (let d = -radius; d <= radius; d++) s += f[o + Math.min(w - 1, Math.max(0, d))];
            for (let x = 0; x < w; x++) {
                tmp[o + x] = s * k;
                s += f[o + Math.min(w - 1, x + radius + 1)] - f[o + Math.max(0, x - radius)];
            }
        }
        col.fill(0);
        for (let d = -radius; d <= radius; d++) {
            const o = Math.min(h - 1, Math.max(0, d)) * w;
            for (let x = 0; x < w; x++) col[x] += tmp[o + x];
        }
        for (let y = 0; y < h; y++) {
            const o = y * w, add = Math.min(h - 1, y + radius + 1) * w, sub = Math.max(0, y - radius) * w;
            for (let x = 0; x < w; x++) {
                f[o + x] = col[x] * k;
                col[x] += tmp[add + x] - tmp[sub + x];
            }
        }
    }
}

// ── The inscription ──────────────────────────────────────────────────────────────────

/**
 * Draws the five names into a canvas the size of the data texture and reads back their
 * coverage (0-255), flipped so row 0 is v = 0 (the bottom), as the DataTextures expect.
 * Capitals are placed glyph by glyph with measureText (letterSpacing isn't everywhere),
 * which also gives each name's left and right edge in UV for the gold's sweep.
 */
function drawInscription(names: readonly string[], makeCanvas: (w: number, h: number) => Canvas2D): { cov: Uint8Array; spans: [number, number][] } {
    const cov = new Uint8Array(DW * DH);
    const spans: [number, number][] = names.map(() => [0.45, 0.55]);
    const canvas = makeCanvas(DW, DH);
    const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) return { cov, spans }; // no canvas: plain stone, still a stone

    const tpuX = DW / UVW, tpuY = DH / UVH;
    const fontAt = (px: number) => `bold ${px.toFixed(2)}px ${FONT}`;
    ctx.font = fontAt(100);
    const capRatio = ctx.measureText("H").actualBoundingBoxAscent / 100 || 0.7;
    const widthOf = (name: string, px: number) => {
        ctx.font = fontAt(px);
        let w = 0;
        for (const ch of name) w += ctx.measureText(ch).width;
        return w + TRACKING * px * (name.length - 1);
    };
    let px = (CAP * tpuY) / capRatio;
    const widest = Math.max(...names.map((n) => widthOf(n, px)));
    if (widest > MAX_LINE * tpuX) px *= (MAX_LINE * tpuX) / widest;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, DW, DH);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    names.forEach((name, k) => {
        const w = widthOf(name, px); // also sets the font
        let x = DW / 2 - w / 2;
        // Centre the capitals on the row: the baseline sits half a cap below its middle.
        const baseline = DH / 2 - rowY(k) * tpuY + (capRatio * px) / 2;
        spans[k] = [x / DW, (x + w) / DW];
        for (const ch of name) {
            ctx.fillText(ch, x, baseline);
            x += ctx.measureText(ch).width + TRACKING * px;
        }
    });
    const img = ctx.getImageData(0, 0, DW, DH).data;
    for (let y = 0; y < DH; y++) {
        const src = (DH - 1 - y) * DW;
        for (let x = 0; x < DW; x++) cov[y * DW + x] = img[(src + x) * 4];
    }
    // Let the browser drop the canvas's backing store now rather than at GC.
    canvas.width = canvas.height = 0;
    return { cov, spans };
}

// ── The stone ────────────────────────────────────────────────────────────────────────

/** Bakes the data texture (R height, G groove depth, B light spill) and the colour. */
function bakeFace(cov: Uint8Array) {
    // This runs on the main thread at load, over ~a million texels: the per-texel work is
    // kept to table lookups and arithmetic. Noise is only evaluated at a quarter of the
    // resolution (and, for the letters' weathered edges, only on their antialiased rims).
    const stoneN = valueNoise(11), warpN = valueNoise(23), veinN = valueNoise(47), pitN = valueNoise(83), chipN = valueNoise(61);

    // Low-frequency fields over the whole frame, combined before they are resampled (a
    // bilinear resample is linear, so this is exact and saves the work per texel):
    //   relief: the stone's body, its quartz veins a touch proud, small weathering pits;
    //   tone:   dark basalt, paler along a vein, with broad faint patches.
    const L = LW * LH;
    const relief = new Float32Array(L), tone = new Float32Array(L);
    for (let y = 0; y < LH; y++)
        for (let x = 0; x < LW; x++) {
            const wx = ((x + 0.5) / LW - 0.5) * UVW, wy = ((y + 0.5) / LH - 0.5) * UVH;
            const i = y * LW + x;
            const stone = fbm(stoneN, wx * 1.8, wy * 1.8, 5);
            const w = fbm(warpN, wx * 0.7, wy * 0.7, 3);
            const vein = Math.pow(1 - Math.abs(2 * veinN(wx * 0.45 + w * 1.8, wy * 1.1 + w * 1.2) - 1), 16);
            const patch = fbm(stoneN, wx * 1.67 + 40, wy * 1.6 + 40, 2);
            const pit = smooth(0.84, 0.94, pitN(x * 0.45, y * 0.45));
            relief[i] = 0.62 + (stone - 0.5) * 0.5 + vein * 0.04 - pit * 0.1;
            tone[i] = 0.13 + stone * 0.14 + vein * 0.1 - (patch - 0.5) * 0.04;
        }

    // Grain: white noise (xorshift: cheap and plenty here) softened over ~3 texels, the
    // stone's crystals.
    const N = DW * DH;
    const grain = new Float32Array(N);
    let xs = 2463534242;
    for (let i = 0; i < N; i++) {
        xs ^= xs << 13;
        xs ^= xs >>> 17;
        xs ^= xs << 5;
        grain[i] = (xs >>> 0) / 4294967296;
    }
    boxBlur(grain, DW, DH, 1, 1);

    // The cuts. Weather the letters' edges a little (inside the antialiased rim the
    // threshold wanders with a noise), then a distance transform inside them: depth grows
    // with distance from the edge, so each stroke becomes a V meeting at its spine
    // (hairlines and serifs stay shallow, as a chisel leaves them).
    const dist = new Float32Array(N);
    let y0 = DH, y1 = -1; // the band of rows with any lettering: the transform only runs there
    for (let y = 0; y < DH; y++)
        for (let x = 0; x < DW; x++) {
            const i = y * DW + x, c = cov[i];
            if (c === 0) continue;
            const threshold = c === 255 ? 0 : 128 + (chipN(x * 0.14, y * 0.14) - 0.5) * 150;
            if (c > threshold) {
                dist[i] = 1e6;
                if (y < y0) y0 = y;
                y1 = y;
            }
        }
    // Two-pass chamfer distance (1, √2), the frame's border counting as outside.
    const D = Math.SQRT2;
    for (let y = y0; y <= y1; y++)
        for (let x = 0; x < DW; x++) {
            const i = y * DW + x;
            if (dist[i] === 0) continue;
            let m = dist[i];
            m = Math.min(m, x > 0 ? dist[i - 1] + 1 : 1);
            if (y > 0) {
                m = Math.min(m, dist[i - DW] + 1);
                if (x > 0) m = Math.min(m, dist[i - DW - 1] + D);
                if (x < DW - 1) m = Math.min(m, dist[i - DW + 1] + D);
            } else m = Math.min(m, 1);
            dist[i] = m;
        }
    let maxD = 0;
    for (let y = y1; y >= y0; y--)
        for (let x = DW - 1; x >= 0; x--) {
            const i = y * DW + x;
            if (dist[i] === 0) continue;
            let m = dist[i];
            m = Math.min(m, x < DW - 1 ? dist[i + 1] + 1 : 1);
            if (y < DH - 1) {
                m = Math.min(m, dist[i + DW] + 1);
                if (x < DW - 1) m = Math.min(m, dist[i + DW + 1] + D);
                if (x > 0) m = Math.min(m, dist[i + DW - 1] + D);
            } else m = Math.min(m, 1);
            dist[i] = m;
            if (m > maxD) maxD = m;
        }
    // Normalise so the main stems reach full depth, then soften the stair-steps.
    const deep = Math.max(2, maxD * 0.85);
    const groove = new Float32Array(N);
    for (let i = 0; i < N; i++) groove[i] = dist[i] > 0 ? Math.min(1, (dist[i] - 0.5) / deep) : 0;
    boxBlur(groove, DW, DH, 1, 1);

    // Where the letters' light falls on the stone around them: their coverage, at the
    // low resolution, blurred wide (but not across into the next row).
    const spill = new Float32Array(LW * LH);
    const fx = DW / LW, fy = DH / LH;
    for (let y = 0; y < LH; y++)
        for (let x = 0; x < LW; x++) {
            let s = 0;
            for (let dy = 0; dy < fy; dy++) for (let dx = 0; dx < fx; dx++) s += cov[(y * fy + dy) * DW + x * fx + dx];
            spill[y * LW + x] = s / (fx * fy * 255);
        }
    boxBlur(spill, LW, LH, 2, 2);

    // Height (the relief, the grain and the cuts), groove depth, spill.
    const reliefHi = upsample(relief, DW, DH), spillHi = upsample(spill, DW, DH);
    const data = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
        const g = groove[i];
        const h = reliefHi[i] + (grain[i] - 0.5) * 0.08 - g * 0.44;
        const o = i * 4;
        data[o] = clamp01(h) * 255;
        data[o + 1] = g * 255;
        data[o + 2] = clamp01(spillHi[i] * 2.5) * 255;
        data[o + 3] = 255;
    }

    // Colour, with a cool cast. (The cuts are darkened in the shader, from G, at full
    // resolution.)
    const toneHi = upsample(tone, CW, CH);
    const col = new Uint8Array(CW * CH * 4);
    for (let i = 0; i < CW * CH; i++) {
        const c = toneHi[i], o = i * 4;
        col[o] = clamp01(c * 0.9) * 255;
        col[o + 1] = clamp01(c) * 255;
        col[o + 2] = clamp01(c * 1.05) * 255;
        col[o + 3] = 255;
    }

    return { data, color: col };
}

/** The whole bake: the names drawn and the stone made around them. */
export function bakeProof(names: readonly string[], makeCanvas: (w: number, h: number) => Canvas2D): ProofBake {
    const { cov, spans } = drawInscription(names, makeCanvas);
    const { data, color } = bakeFace(cov);
    return { data, color, spans };
}
