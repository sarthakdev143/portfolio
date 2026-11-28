// components/v2/fx/common.ts
// Small pieces the effects layer shares: the GPU clock's period, a seeded generator, a
// frame-rate-proof velocity tracker, and a little GLSL (hash and value noise).
//
// Conventions every fx module follows (so they behave alike in the scene loop):
//  - one draw call each, `object` is the thing to add to the scene;
//  - nothing is allocated per frame (scratch vectors and typed arrays are made once);
//  - dt is clamped, a zero dt is harmless, and a jump of the thing being followed is
//    treated as a reset, never as motion (a reload mid-page must not fire a streak);
//  - the GPU never sees raw uptime: it gets ages, or a clock wrapped at FX_PERIOD with
//    every frequency an integer multiple of 2π / FX_PERIOD, so the wrap has no seam;
//  - `object.visible` goes false whenever an effect has nothing to draw.
import * as THREE from "three";

/** Every effect's shader clock wraps at this many seconds (as the marine snow's does). */
export const FX_PERIOD = 240;

/** The whole number of cycles per FX_PERIOD closest to `hz` (at least one), so a
 *  frequency stays seamless across the clock's wrap. */
export function cyclesPerPeriod(hz: number): number {
    return Math.max(1, Math.round(hz * FX_PERIOD));
}

/** A JS number as a GLSL float literal (always has a decimal point). */
export function glf(x: number): string {
    return x.toFixed(6);
}

export const clamp01 = (x: number) => (x > 1 ? 1 : x > 0 ? x : 0);

export function smoothstep(a: number, b: number, x: number): number {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
}

/** Frame-rate-independent approach of a toward b. */
export function damp(a: number, b: number, rate: number, dt: number): number {
    return a + (b - a) * (1 - Math.exp(-rate * dt));
}

/** A clamped, finite frame time: a stalled tab or a NaN must not throw an effect. */
export function safeDt(dt: number): number {
    return Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
}

/** A small seeded generator (the one shafts.ts uses), so layouts repeat across loads. */
export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The smoothed world velocity of a point fed once per frame (the camera, the trident's
 * head). Raw frame differences jitter with the frame time; this damps them, and a move
 * longer than `teleport` in one frame (a scroll jump, a resize re-layout) zeroes the
 * velocity instead of reporting a burst of speed.
 */
export class VelocityTracker {
    readonly velocity = new THREE.Vector3();
    private readonly last = new THREE.Vector3();
    private primed = false;

    constructor(
        /** How quickly the estimate follows (1/s). */
        private readonly rate = 12,
        /** World units in one frame that count as a jump, not motion. */
        private readonly teleport = 6,
    ) {}

    /** Feed the point's current world position; returns the (shared) velocity vector. */
    update(p: THREE.Vector3Like, dt: number): THREE.Vector3 {
        dt = safeDt(dt);
        if (!this.primed || !Number.isFinite(p.x + p.y + p.z)) {
            if (Number.isFinite(p.x + p.y + p.z)) {
                this.last.set(p.x, p.y, p.z);
                this.primed = true;
            }
            return this.velocity;
        }
        const dx = p.x - this.last.x, dy = p.y - this.last.y, dz = p.z - this.last.z;
        this.last.set(p.x, p.y, p.z);
        if (dx * dx + dy * dy + dz * dz > this.teleport * this.teleport) {
            this.velocity.set(0, 0, 0);
            return this.velocity;
        }
        if (dt <= 0) return this.velocity;
        const k = 1 - Math.exp(-this.rate * dt);
        this.velocity.x += (dx / dt - this.velocity.x) * k;
        this.velocity.y += (dy / dt - this.velocity.y) * k;
        this.velocity.z += (dz / dt - this.velocity.z) * k;
        return this.velocity;
    }

    /** Speed in world units per second. */
    get speed(): number {
        return this.velocity.length();
    }

    /** Forget the history (the next update primes it again). */
    reset() {
        this.primed = false;
        this.velocity.set(0, 0, 0);
    }
}

/**
 * GLSL: `fxHash(vec2)` (0-1) and `fxNoiseY(vec2 p, float period)`, a value noise that
 * repeats every `period` along y, so a scroll driven by the wrapped clock never jumps.
 */
export const FX_NOISE_GLSL = /* glsl */ `
float fxHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float fxNoiseY(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, period);
  float y1 = mod(i.y + 1.0, period);
  float a = fxHash(vec2(i.x, y0));
  float b = fxHash(vec2(i.x + 1.0, y0));
  float c = fxHash(vec2(i.x, y1));
  float d = fxHash(vec2(i.x + 1.0, y1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

/** Rec. 709 luminance of a linear colour. */
export function luma(c: THREE.Color): number {
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}
