// components/v2/beats/proof.ts
// Beat 7, Proof: "My code is merged into Apache, OWASP and Kornia."
//
// A face of dark rock hangs in the water, its middle dressed smooth by a mason and cut with
// five names in classical capitals, a roll of honour: APACHE AMORO, OWASP, KORNIA,
// TABULARIS, CAREER-OPS. Through the beat's hold, gold light runs into the cuts one name
// after another, each from left to right, settling first in the bottom of each V-cut and
// then filling it to its edges, with a white-hot front where it is running now. The names
// are a beat apart in time (on the beat's own clock, timing.ts NAMES), each pours in
// slowly, runs and slows into its last letter; the last completes at 0.92 and is held.
//
// Everything is baked on the CPU at load, so the frame costs one draw call:
//   the names are drawn with Canvas 2D (a generic serif: web fonts aren't loaded into
//   canvas), turned into V-cut grooves by a distance transform, and merged with the stone
//   into one data texture: R height (the bump), G groove depth, B a wide blur of the
//   letters (where their light spills onto the stone). A smaller texture holds the colour.
// The gold front is computed per pixel from the UV (which row, how far along the name), so
// it moves smoothly at any speed, with no 8-bit stepping.
import * as THREE from "three";
import { injectAt, injectWaterFog, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { clock, NAMES as NAME_CUES } from "./timing";
import { ROCK_NAMES } from "@/lib/merged";

// ── Tunables ─────────────────────────────────────────────────────────────────────────

/** From GitHub's data (lib/merged): Apache and OWASP, then the biggest of the rest. */
const NAMES = ROCK_NAMES;
const FONT = "Georgia, 'Times New Roman', serif";

/** The face's half size (5 × 2.8 units), before its ragged outline. */
const HW = 2.5, HH = 1.4;
/** The flat frame the textures cover (a little larger than the face, for the outline). */
const UVW = 5.4, UVH = 3.1;
/** Data texture: ~190 texels per unit (square), about a texel per pixel at the usual
 *  render scale; the letters' caps are ~45 texels tall. (Its bake is the load-time cost,
 *  ~a million texels would double it.) */
const DW = 1024, DH = 588;
/** Colour texture and the low-frequency fields (stone, veins, light spill). The data
 *  texture must be a whole multiple of the low fields (the spill is box-downsampled). */
const CW = 512, CH = 294;
const LW = 256, LH = 147;
/** Grid of the face's mesh (100 × 56 quads, 11.2k triangles). */
const NX = 100, NY = 56;

/** The inscription: five rows, centred; cap height and row pitch in units. */
const ROW_PITCH = 0.43;
const CAP = 0.235;
const MAX_LINE = 3.9; // the widest name is scaled down to fit this, if needed
const TRACKING = 0.12; // letter spacing, em (inscriptions are set wide)
/** When each name's gold runs (the beat's clock): name k from T0 + k·STEP, for DUR. */
const { t0: T0, step: STEP, dur: DUR } = NAME_CUES;

const rowY = (k: number) => (2 - k) * ROW_PITCH; // row 0 at the top

/** The visitor (pointer()): a soft pool of light follows the cursor across the rock.
 *  POOL_R: its radius (units). POOL_LIFT: how far in front of the face its light hangs
 *  (lower rakes the carving harder). POOL_GAIN: its strength (a fake diffuse light, times
 *  the stone's own colour, so it lights the stone rather than painting on it). POOL_GOLD:
 *  how much brighter lit letters glow under it. POOL_RATE / POOL_FOLLOW: how fast it eases
 *  in and out, and follows the cursor (per second). FACE_Z: the face's front, where the
 *  pointer's ray is met (the dressed panel sits about there). */
const POOL_R = 0.6;
const POOL_LIFT = 0.5;
const POOL_GAIN = 2.4;
const POOL_GOLD = 1.3;
const POOL_RATE = 4;
const POOL_FOLLOW = 8;
const FACE_Z = 0.12;
const glslFloat = (x: number) => x.toFixed(5);

// ── Helpers ──────────────────────────────────────────────────────────────────────────

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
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

type Noise = (x: number, y: number) => number;

/** Value noise in 0-1 on a 256² seeded lattice (wraps at 256: far beyond what we sample). */
function valueNoise(seed: number): Noise {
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

function fbm(n: Noise, x: number, y: number, octaves: number) {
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

function dataTexture(data: Uint8Array, w: number, h: number, srgb: boolean) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

// ── The inscription ──────────────────────────────────────────────────────────────────

/**
 * Draws the five names into a canvas the size of the data texture and reads back their
 * coverage (0-255), flipped so row 0 is v = 0 (the bottom), as the DataTextures expect.
 * Capitals are placed glyph by glyph with measureText (letterSpacing isn't everywhere),
 * which also gives each name's left and right edge in UV for the gold's sweep.
 */
function drawInscription(): { cov: Uint8Array; spans: [number, number][] } {
    const cov = new Uint8Array(DW * DH);
    const spans: [number, number][] = NAMES.map(() => [0.45, 0.55]);
    const canvas = document.createElement("canvas");
    canvas.width = DW;
    canvas.height = DH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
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
    const widest = Math.max(...NAMES.map((n) => widthOf(n, px)));
    if (widest > MAX_LINE * tpuX) px *= (MAX_LINE * tpuX) / widest;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, DW, DH);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    NAMES.forEach((name, k) => {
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

    return { data: dataTexture(data, DW, DH, false), color: dataTexture(col, CW, CH, true) };
}

/**
 * The rock: one displaced grid. Its outline is a rounded rectangle (a superellipse) with
 * a ragged noise; its rim falls away behind in a rounded break (so the face reads as the
 * front of a boulder, not a sheet); outside the dressed panel the surface is rough, inside
 * it is nearly flat. Rows and columns crowd toward the rim, where the shape turns fastest.
 * UVs are the flat (x, y) in the texture frame, so the lettering is never distorted.
 */
function buildFace(): THREE.BufferGeometry {
    const reliefN = valueNoise(5), chipN = valueNoise(7);
    const cols = NX + 1;
    const pos = new Float32Array((NX + 1) * (NY + 1) * 3);
    const uv = new Float32Array((NX + 1) * (NY + 1) * 2);
    const R = 0.4, DEPTH = 0.5, PULL = 0.08; // the rounded break: width, depth, undercut
    for (let j = 0; j <= NY; j++)
        for (let i = 0; i <= NX; i++) {
            const a = (i / NX) * 2 - 1, b = (j / NY) * 2 - 1;
            const t = Math.max(Math.abs(a), Math.abs(b));
            let sx = 0, sy = 0, rho = 0;
            if (t > 0) {
                // The square's ring at t → the superellipse's ring at rho (dense near 1).
                const dx = a / t, dy = b / t;
                const se = Math.pow(Math.abs(dx) ** 5 + Math.abs(dy) ** 5, 1 / 5);
                rho = 1 - Math.pow(1 - t, 1.6);
                sx = (dx / se) * rho;
                sy = (dy / se) * rho;
            }
            const th = Math.atan2(sy, sx);
            const ragged = 1 + 0.09 * (reliefN(Math.cos(th) * 2.2 + 9, Math.sin(th) * 2.2 + 9) - 0.5) + 0.04 * (reliefN(Math.cos(th) * 6 + 30, Math.sin(th) * 6 + 30) - 0.5);
            const out = 1 + (ragged - 1) * rho ** 3;
            let x = sx * HW * out, y = sy * HH * out;
            // Distance in from the rim (world units, along whichever side is nearer).
            const ax = Math.abs(sx) ** 4, ay = Math.abs(sy) ** 4;
            const side = ax / (ax + ay + 1e-9);
            const de = (1 - rho) * (HH + (HW - HH) * side);
            const e = Math.max(0, de + (chipN(x * 2.3, y * 2.3) - 0.5) * 0.1); // the break isn't clean
            let z = 0;
            if (e < R) {
                const q = 1 - e / R;
                z -= DEPTH * (1 - Math.sqrt(Math.max(0, 1 - q * q)));
                const pull = (PULL * q * q) / Math.max(1e-6, Math.hypot(sx * HW, sy * HH));
                x -= sx * HW * pull;
                y -= sy * HH * pull;
            }
            // The mason dressed the middle; the rest is rough rock, on a gentle bulge.
            const dressed = (1 - smooth(1.85, 2.3, Math.abs(x))) * (1 - smooth(1.05, 1.32, Math.abs(y)));
            z += (fbm(reliefN, x * 0.9, y * 0.9, 4) - 0.5) * (0.24 - 0.19 * dressed);
            z += (reliefN(x * 3.1 + 50, y * 3.1 + 50) - 0.5) * (0.05 - 0.04 * dressed);
            z += 0.16 * (1 - 0.55 * (x / HW) ** 2 - 0.45 * (y / HH) ** 2);
            const k = j * cols + i;
            pos.set([x, y, z], k * 3);
            uv.set([x / UVW + 0.5, y / UVH + 0.5], k * 2);
        }
    const index: number[] = [];
    for (let j = 0; j < NY; j++)
        for (let i = 0; i < NX; i++) {
            const q = j * cols + i;
            index.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols);
        }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
}

// ── Shading ──────────────────────────────────────────────────────────────────────────

const PF_DECLS = /* glsl */ `
uniform float uPfProgress;
uniform float uPfTime;
uniform vec3 uPfGold;
uniform vec2 uPfRows;      // x: v of the first row's middle, y: the row pitch in v
uniform vec4 uPfNames[5];  // per name: left and right edge (u), when its gold starts and ends
uniform vec3 uPfHover;     // the visitor's pool of light: xy its centre (uv), z how much
uniform vec3 uPfLamp;      // its light, world space, just in front of the face`;

// Unlit, the cuts must still read as cuts: darker inside (less light reaches into a
// groove), darkest along the spine. The bump does the rest.
const PF_COLOR = /* glsl */ `
vec4 pfData = texture2D(bumpMap, vBumpMapUv);
float pfCut = smoothstep(0.03, 0.5, pfData.g);
diffuseColor.rgb *= 1.0 - 0.6 * pfCut * (0.6 + 0.4 * pfData.g);`;

const PF_EMISSIVE = /* glsl */ `
// The visitor's pool of light: a soft light just in front of the face where the pointer
// is. It shades the stone with the bumped normal, so the carving under it stands out.
vec2 pfHd = (vBumpMapUv - uPfHover.xy) * vec2(${glslFloat(UVW)}, ${glslFloat(UVH)});
float pfTouch = uPfHover.z * exp(-dot(pfHd, pfHd) / ${glslFloat(POOL_R * POOL_R)});
vec3 pfToLamp = normalize((viewMatrix * vec4(uPfLamp, 1.0)).xyz + vViewPosition);
totalEmissiveRadiance += diffuseColor.rgb * vec3(0.8, 0.93, 1.0) * (${glslFloat(POOL_GAIN)} * pfTouch * max(dot(normal, pfToLamp), 0.0));
// Which name this is (rows are evenly spaced, row 0 at the top), and when the gold
// reaches this point of it: linearly from the name's left edge to its right.
float pfRowF = (uPfRows.x - vBumpMapUv.y) / uPfRows.y;
vec4 pfName = uPfNames[int(clamp(floor(pfRowF + 0.5), 0.0, 4.0))];
float pfAlong = clamp((vBumpMapUv.x - pfName.x) / max(pfName.y - pfName.x, 1e-4), 0.0, 1.0);
// The front runs eased (slow out of the first letter, slow into the last): this point is
// reached when a smoothstep of the name's own time reads pfAlong (its inverse, here).
float pfT = mix(pfName.z, pfName.w, 0.5 - sin(asin(1.0 - 2.0 * pfAlong) / 3.0));
// Gold settles in the bottom of the V first, then fills it to its edges.
float pfTs = pfT + (1.0 - pfData.g) * 0.006;
float pfFill = smoothstep(pfTs, pfTs + 0.004, uPfProgress);
// The white-hot front where it is running now (zero ahead of it, and long gone behind).
float pfFq = (uPfProgress - pfTs) / 0.011;
float pfFront = exp(-pfFq * pfFq) * smoothstep(pfTs - 0.003, pfTs + 0.002, uPfProgress);
float pfFlick = 0.9 + 0.1 * sin(uPfTime * 2.3 + vBumpMapUv.x * 41.0 + vBumpMapUv.y * 17.0);
float pfPool = 0.65 + 0.35 * pfData.g;
totalEmissiveRadiance += pfCut * pfPool * (uPfGold * (2.6 * pfFill * pfFlick * (1.0 + ${glslFloat(POOL_GOLD)} * pfTouch)) + mix(uPfGold, vec3(1.0, 0.86, 0.64), 0.55) * (7.5 * pfFront));
// Its light on the stone around the letters: a faint warmth once lit, more by the front.
float pfLit = smoothstep(pfT, pfT + 0.012, uPfProgress);
float pfNq = (uPfProgress - pfT) / 0.02;
float pfNear = exp(-pfNq * pfNq);
totalEmissiveRadiance += uPfGold * (pfData.b * (0.05 * pfLit + 0.25 * pfNear));`;

// ── The beat object ──────────────────────────────────────────────────────────────────

export function createProof(water: WaterUniforms, envMap: THREE.Texture | null): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void } {
    const group = new THREE.Group();
    const geo = buildFace();
    const { cov, spans } = drawInscription();
    const tex = bakeFace(cov);

    const uniforms = {
        uPfProgress: { value: 0 },
        uPfTime: { value: 0 },
        uPfGold: { value: new THREE.Color("#ffc476") },
        uPfRows: { value: new THREE.Vector2(0.5 + rowY(0) / UVH, ROW_PITCH / UVH) },
        uPfNames: { value: spans.map(([x0, x1], k) => new THREE.Vector4(x0, x1, T0 + k * STEP, T0 + k * STEP + DUR)) },
        uPfHover: { value: new THREE.Vector3(0.5, 0.5, 0) },
        uPfLamp: { value: new THREE.Vector3() },
    };
    // Stone as tablet.ts: baked colour and bump, rough, a little of the environment.
    // bumpScale is higher than the tablet's because the V-cut walls are gentle slopes, not
    // steps (three's bump is per pixel, so steeper looks stronger).
    const mat = new THREE.MeshStandardMaterial({ map: tex.color, bumpMap: tex.data, bumpScale: 4, roughness: 0.9, metalness: 0, envMap, envMapIntensity: 0.5 });
    mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        injectWaterFog(shader, water);
        let f = shader.fragmentShader;
        f = injectAt(f, "#include <common>", PF_DECLS);
        f = injectAt(f, "#include <map_fragment>", PF_COLOR);
        f = injectAt(f, "#include <emissivemap_fragment>", PF_EMISSIVE);
        shader.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => "v2-proof-face";
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    // The visitor: pointer() only records the ray; update() eases the pool toward it (it
    // knows the time step). All scratch objects are made once, here.
    const rayW = new THREE.Ray();
    const rayL = new THREE.Ray();
    const inv = new THREE.Matrix4();
    const at = new THREE.Vector2(); // the pool's centre on the face (mesh space), eased
    const hover = uniforms.uPfHover.value;
    const lamp = uniforms.uPfLamp.value;
    let hasRay = false;
    let strength = 0;
    let last = -1;

    return {
        group,
        pointer(ray, s) {
            hasRay = ray !== null && s > 0;
            strength = clamp01(s);
            if (ray) rayW.copy(ray);
        },
        update(progress, time) {
            uniforms.uPfProgress.value = clock(clamp01(progress));
            uniforms.uPfTime.value = time;
            // It hangs in the water, all but still: just enough to move the light on it.
            mesh.rotation.y = Math.sin(time * 0.19) * 0.02;
            mesh.rotation.x = Math.sin(time * 0.15) * 0.012;
            mesh.position.y = Math.sin(time * 0.3) * 0.035;

            // The pool: where the ray meets the face's front (from in front only), fading
            // out as the cursor leaves the rock. A fresh touch starts where it lands; a held
            // one glides after the cursor.
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            let target = 0, hx = at.x, hy = at.y;
            if (hasRay) {
                rayL.copy(rayW).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
                const dz = rayL.direction.z;
                const t = dz < -1e-4 ? (FACE_Z - rayL.origin.z) / dz : -1;
                if (t > 0) {
                    hx = rayL.origin.x + rayL.direction.x * t;
                    hy = rayL.origin.y + rayL.direction.y * t;
                    const off = Math.hypot(Math.max(Math.abs(hx) - HW, 0), Math.max(Math.abs(hy) - HH, 0));
                    target = strength * (1 - smooth(0, 0.45, off));
                }
            }
            const follow = hover.z < 0.02 ? 1 : 1 - Math.exp(-dt * POOL_FOLLOW);
            if (target > 0) {
                at.x += (hx - at.x) * follow;
                at.y += (hy - at.y) * follow;
            }
            hover.z += (target - hover.z) * (1 - Math.exp(-dt * POOL_RATE));
            hover.x = at.x / UVW + 0.5;
            hover.y = at.y / UVH + 0.5;
            mesh.localToWorld(lamp.set(at.x, at.y, FACE_Z + POOL_LIFT));
        },
        focus(out) {
            return mesh.getWorldPosition(out);
        },
        dispose() {
            geo.dispose();
            mat.dispose();
            tex.data.dispose();
            tex.color.dispose();
        },
    };
}
