// components/v2/fx/bubbles.ts
// Rising air: bursts (the trident striking, a click) and wakes (bubbles shed by a moving
// point). One THREE.Points draw for the whole pool.
//
// Each bubble is written once, when it is born (where, when, its push, its size); its
// whole life is then a closed-form function of its age in the vertex shader: the push
// bleeds off through drag, buoyancy accelerates it toward its terminal speed (bigger
// bubbles rise faster and keep gaining as they grow), larger ones zigzag and spiral,
// and near the surface they shrink and are gone. So the CPU does nothing per frame but
// advance a clock, and uploads the pool (a few KB) only on a frame that spawned bubbles.
//
// Drawn as a sprite of a bubble seen through water: a bright rim (light reflected at
// grazing angles) around a nearly clear middle, a highlight toward the light above and a
// faint focused spot opposite. Pale cyan by default; near the trident's lamp they take
// at most 35% of its gold. Below ~3 px a bubble has no visible structure, so it fades by
// its coverage rather than becoming a bright dot.
//
// Sizes are set at birth against the screen as well as the world: `radius` is the world
// range seen close up (beats 1-2, ~5 units away), and `minPx` scales the whole range up
// for a birth farther out so its smallest bubble is still `minPx` across. Real bubbles
// would be far under a pixel at this scale; this keeps them reading as bubbles (a rim, a
// highlight) at 13 units instead of thinning into soft dots. Sizes within one burst stay
// consistent, and each bubble keeps its world size as it rises.
import * as THREE from "three";
import { WATER_GLSL, withDefaults, type WaterUniforms } from "@/components/stage/water";
import { mulberry32, safeDt } from "./common";

/** The pool's hard ceiling (the budget the whole effects layer was sized for). */
const MAX_POOL = 400;
/** The bubble clock is rebased before it grows past this, so float32 stays exact. */
const REBASE = 1800;
/** A slot that has never been used, or has been retired, is born at this time. */
const UNBORN = -1e5;

export type BubbleOptions = {
    /** Pool size (clamped to 1-400); a new bubble reuses the oldest slot. */
    max: number;
    /** World-space radius range as seen close up: mostly small, a few large. */
    radius: readonly [number, number];
    /** A birth's smallest bubble is at least this many drawing-buffer pixels across (the
     *  range scales up for births far from the camera). 0: world sizes only. */
    minPx: number;
    /** Terminal rise speed of the largest bubbles, units/s (the smallest rise at ~45%). */
    rise: number;
    /** Seconds a bubble lives if it never reaches the surface (it fades over the last one). */
    life: number;
    color: THREE.ColorRepresentation;
    /** Rim brightness, scene-linear (the highlight peaks a little above it). */
    intensity: number;
    /** Bubbles fade out closer to the lens than this. */
    near: number;
    /** Largest sprite, drawing-buffer pixels. */
    maxPointSize: number;
    /** Spawns farther than this from the camera are skipped (the fog has them anyway). */
    cull: number;
    /** Share of the emitter's velocity a wake bubble inherits. */
    inherit: number;
    /** How far a lamp's light reaches, world units. */
    lampRadius: number;
    /** A bubble right at the lamp is (1 + lampGain) times as bright. */
    lampGain: number;
    /** Largest share of the lamp's colour in a bubble (hard-clamped to 0.35). */
    lampTint: number;
    seed: number;
};

export const BUBBLE_DEFAULTS: Readonly<BubbleOptions> = {
    max: 360,
    radius: [0.012, 0.07],
    minPx: 5,
    rise: 1.5,
    life: 6,
    color: "#bfe9f0",
    intensity: 0.32,
    near: 0.5,
    maxPointSize: 64,
    cull: 40,
    inherit: 0.18,
    lampRadius: 4,
    lampGain: 0.9,
    lampTint: 0.35,
    seed: 19,
};

export type Bubbles = {
    readonly object: THREE.Points;
    /** A cloud of `count` bubbles in a sphere of radius `spread` about `at`, pushed outward. */
    burst(at: THREE.Vector3Like, count: number, spread?: number): void;
    /** Sheds `rate` bubbles a second along the path of a moving point. Call every frame
     *  the point should leave a wake; skip a frame (or pass rate 0) and the wake ends. */
    trail(at: THREE.Vector3Like, rate: number): void;
    /** A point light the bubbles catch (strength 0-1; null: off). */
    setLamp(position: THREE.Vector3Like | null, color?: THREE.ColorRepresentation, strength?: number): void;
    /** Drawing-buffer height, on resize and whenever the render scale changes. */
    setSize(drawingBufferHeight: number): void;
    /** Once per frame: dt and time in seconds (time any monotonic clock). */
    update(dt: number, time: number, camera: THREE.Camera): void;
    /** Kills every bubble. */
    clear(): void;
    dispose(): void;
};

const VERT = /* glsl */ `
${WATER_GLSL}
attribute vec4 aVel;    // xyz: the push at birth (units/s), w: birth time (bubble clock)
attribute vec3 aShape;  // x: radius (0: unused slot), y: seed (0-1), z: size class (0 smallest - 1 largest of its range)
uniform float uTime;
uniform float uLife;
uniform float uRise;
uniform float uViewportHeight;
uniform float uMaxSize;
uniform float uNear;
uniform vec3 uColor;
uniform vec4 uLamp;
uniform vec3 uLampColor;
uniform float uLampRadius;
uniform float uLampGain;
uniform float uLampTint;
varying vec3 vColor;
varying float vPx;
varying vec2 vLight;
varying vec2 vSquash;
const float TAU = 6.2831853;
const float DRAG = 0.35;  // s: how fast the birth push bleeds off
const float LIFT = 0.45;  // s: how fast buoyancy brings it up to speed
void hide() {
  // Outside the clip volume: the point is dropped before rasterising.
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
}
void main() {
  vColor = vec3(0.0);
  vPx = 1.0;
  vLight = vec2(0.0, -1.0);
  vSquash = vec2(1.0);
  float age = uTime - aVel.w;
  float r = aShape.x;
  float seed = aShape.y;
  if (r <= 0.0 || age < 0.0 || age > uLife) { hide(); return; }
  // How big it is within its range (not its world radius, which minPx may have scaled):
  // big bubbles rise faster and wobble more.
  float big = clamp(aShape.z, 0.0, 1.0);
  vec3 p = position + aVel.xyz * (DRAG * (1.0 - exp(-age / DRAG)));
  // Buoyancy: from rest toward its terminal speed, then still gaining a little.
  float vt = uRise * mix(0.45, 1.0, big);
  float rise = vt * (age - LIFT * (1.0 - exp(-age / LIFT))) + 0.06 * vt * age * age;
  p.y += rise;
  // Big bubbles zigzag and spiral; small ones go nearly straight.
  float amp = r * mix(0.6, 2.2, big) * smoothstep(0.0, 0.4, age);
  float w = mix(9.0, 6.0, big) + 2.0 * seed;
  float ph = seed * TAU;
  p.x += amp * sin(age * w + ph);
  p.z += amp * cos(age * w * 0.83 + ph * 1.7);
  // At the surface it is gone; just below, it shrinks into it.
  float below = uStageSurfaceY - p.y;
  if (below <= 0.0) { hide(); return; }
  float pop = smoothstep(0.0, 0.3, below);
  // Born small, swelling a touch as it rises (less pressure).
  float rad = r * smoothstep(-0.05, 0.12, age) * (1.0 + 0.04 * min(rise, 5.0)) * sqrt(pop);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float depth = -mv.z;
  if (depth < 0.05) { hide(); return; }
  gl_Position = projectionMatrix * mv;
  float px = 2.0 * rad * uViewportHeight * 0.5 * projectionMatrix[1][1] / depth;
  gl_PointSize = clamp(px, 1.0, uMaxSize);
  vPx = gl_PointSize;
  // Under ~3 px a bubble has no visible structure: fade by coverage, never a hot dot.
  float cover = clamp(px / 3.0, 0.0, 1.0);
  float fade = cover * cover
             * smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(uLife - 1.0, uLife, age))
             * smoothstep(uNear, uNear * 2.5, depth);
  float dist = length(p - cameraPosition);
  vec3 fog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  // The lamp: brighter, and a little of its colour, within uLampRadius.
  float lx = clamp(length(p - uLamp.xyz) / max(uLampRadius, 1e-3), 0.0, 1.0);
  float lf = 1.0 - lx * lx;
  float lit = clamp(uLamp.w, 0.0, 1.0) * lf * lf * (0.35 + 0.65 / (1.0 + 9.0 * lx * lx));
  vColor = mix(uColor, uLampColor, min(uLampTint, 0.35) * lit) * (1.0 + max(uLampGain, 0.0) * lit) * fog * fade;
  // The light from above, as a direction across the sprite (gl_PointCoord is y-down).
  vec3 lv = mat3(viewMatrix) * uStageLightDir;
  vec2 l2 = vec2(lv.x, -lv.y);
  float ll = length(l2);
  vLight = ll > 1e-3 ? l2 / ll : vec2(0.0, -1.0);
  // Big ones breathe out of round as they wobble.
  float sq = 0.12 * big * sin(age * w * 2.0 + ph);
  vSquash = vec2(1.0 + sq, 1.0 - sq);
}`;

const FRAG = /* glsl */ `
uniform float uIntensity;
varying vec3 vColor;
varying float vPx;
varying vec2 vLight;
varying vec2 vSquash;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * vSquash;
  float r2 = dot(q, q);
  float r = sqrt(r2);
  // About one pixel, in sprite units: the rim is a crisp, antialiased hairline.
  float px = 2.0 / max(vPx, 1.0);
  float disk = 1.0 - smoothstep(1.0 - 1.5 * px, 1.0, r);
  float rim = smoothstep(0.45, 0.96, r) * disk;
  vec2 hp = q - vLight * 0.42;
  float spec = exp(-dot(hp, hp) * 30.0) * disk;
  vec2 cp = q + vLight * 0.55;
  float caust = exp(-dot(cp, cp) * 18.0) * disk * 0.3;
  float shape = rim * 0.75 + disk * 0.08 + spec * 0.9 + caust;
  // Small: a soft round point (sub-pixel structure would only shimmer).
  float soft = exp(-r2 * 3.0) * max(1.0 - r2, 0.0);
  shape = mix(soft * 0.6, shape, smoothstep(4.0, 9.0, vPx));
  gl_FragColor = vec4(vColor * (max(shape, 0.0) * uIntensity), 1.0);
}`;

export function createBubbles(water: WaterUniforms, options: Partial<BubbleOptions> = {}): Bubbles {
    const o = withDefaults<BubbleOptions>(BUBBLE_DEFAULTS, options);
    const n = Math.max(1, Math.min(MAX_POOL, Math.floor(o.max)));
    const r0 = Math.max(1e-4, Math.min(o.radius[0], o.radius[1]));
    const r1 = Math.max(r0 + 1e-4, Math.max(o.radius[0], o.radius[1]));
    const rnd = mulberry32(o.seed);

    // The pool: where each bubble was born (position), its push and birth time (aVel),
    // its radius and seed (aShape). A radius of 0 marks an empty slot.
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 4);
    const shape = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) vel[i * 4 + 3] = UNBORN;
    const geo = new THREE.BufferGeometry();
    const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    const aVel = new THREE.BufferAttribute(vel, 4).setUsage(THREE.DynamicDrawUsage);
    const aShape = new THREE.BufferAttribute(shape, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", aPos);
    geo.setAttribute("aVel", aVel);
    geo.setAttribute("aShape", aShape);

    const lampColor = new THREE.Color(0xffc476);
    const uniforms = {
        uTime: { value: 0 },
        uLife: { value: Math.max(0.5, o.life) },
        uRise: { value: Math.max(0, o.rise) },
        uViewportHeight: { value: 720 },
        uMaxSize: { value: Math.max(1, o.maxPointSize) },
        uNear: { value: Math.max(1e-3, o.near) },
        uColor: { value: new THREE.Color(o.color) },
        uIntensity: { value: Math.max(0, o.intensity) },
        uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
        uLampColor: { value: new THREE.Color(1, 1, 1) },
        uLampRadius: { value: Math.max(1e-3, o.lampRadius) },
        uLampGain: { value: Math.max(0, o.lampGain) },
        uLampTint: { value: Math.min(0.35, Math.max(0, o.lampTint)) },
    };
    const material = new THREE.ShaderMaterial({
        uniforms: { ...water, ...uniforms },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, material);
    // Positions are made in the shader: the geometry's bounds mean nothing.
    points.frustumCulled = false;
    points.name = "fx-bubbles";
    points.visible = true; // until the first update(): a warm-up compile before then includes it (after it, force .visible = true for the compile)

    const life = uniforms.uLife.value;
    const camPos = new THREE.Vector3(0, 0, 1e6); // unknown until the first update
    let clock = 0; // the bubble clock (seconds), what birth times are measured on
    let epoch = 0; // time - epoch = clock
    let started = false;
    let lastBirth = -1e9;
    let next = 0;
    let dirty = false;
    let lastDt = 0;
    let frame = 0;
    // The wake: where the trail point was the last time trail() was called, and when.
    const trailLast = new THREE.Vector3();
    let trailFrame = -10;
    let trailAcc = 0;

    // Drawing-buffer pixels per world unit of diameter at distance 1: H / 2 * projection[1][1]
    // (the shader's own sizing), from the last update.
    let pxPerUnit = 720 * 0.5 * 3.73;
    /** How much to scale the radius range for a birth at `at`, so that its smallest bubble
     *  is still minPx across. */
    const sizeScale = (at: THREE.Vector3Like) => {
        if (!(o.minPx > 0)) return 1;
        const dx = at.x - camPos.x, dy = at.y - camPos.y, dz = at.z - camPos.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        return Math.max(1, (o.minPx * d) / (2 * pxPerUnit) / r0);
    };
    /** Mostly small bubbles, a few large (a power law, like real entrained air). The class
     *  (0-1 within the range) is drawn with the bias; the radius follows it. */
    let cls = 0;
    const pickRadius = (bias: number, scale: number) => {
        cls = rnd() ** bias;
        return scale * (r0 + (r1 - r0) * cls);
    };

    const spawn = (x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number) => {
        // Above the surface there is no water to rise through.
        if (y >= water.uStageSurfaceY.value - 0.02) return;
        const i = next;
        next = (next + 1) % n;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        vel[i * 4] = vx;
        vel[i * 4 + 1] = vy;
        vel[i * 4 + 2] = vz;
        vel[i * 4 + 3] = clock;
        shape[i * 3] = radius;
        shape[i * 3 + 1] = rnd();
        shape[i * 3 + 2] = cls; // from the pickRadius call that made `radius`
        dirty = true;
        lastBirth = clock;
        points.visible = true;
    };

    const finite = (p: THREE.Vector3Like) => Number.isFinite(p.x + p.y + p.z);
    const tooFar = (p: THREE.Vector3Like) => {
        const dx = p.x - camPos.x, dy = p.y - camPos.y, dz = p.z - camPos.z;
        return dx * dx + dy * dy + dz * dz > o.cull * o.cull;
    };

    const api: Bubbles = {
        object: points,
        burst(at, count, spread = 0.4) {
            if (!finite(at) || tooFar(at)) return;
            const m = Math.min(n, Math.max(0, Math.floor(Number.isFinite(count) ? count : 0)));
            const s = Math.max(0, Number.isFinite(spread) ? spread : 0);
            const scale = sizeScale(at);
            for (let k = 0; k < m; k++) {
                // A direction on the sphere, a distance inside the ball.
                const cz = rnd() * 2 - 1;
                const a = rnd() * Math.PI * 2;
                const sz = Math.sqrt(1 - cz * cz);
                const dx = sz * Math.cos(a), dy = cz, dz = sz * Math.sin(a);
                const d = Math.cbrt(rnd()) * s;
                // Pushed outward (harder the farther out it starts), a little up.
                const push = (0.5 + 1.5 * rnd()) * (s * 2.5 + 0.2);
                spawn(at.x + dx * d, at.y + dy * d, at.z + dz * d, dx * push, dy * push + 0.15, dz * push, pickRadius(1.8, scale));
            }
        },
        trail(at, rate) {
            if (!finite(at)) return;
            // Continuous only if trail() was called on the previous frame (or this one).
            const continuous = frame - trailFrame <= 1;
            trailFrame = frame;
            const dx = at.x - trailLast.x, dy = at.y - trailLast.y, dz = at.z - trailLast.z;
            const jump = dx * dx + dy * dy + dz * dz > 16;
            if (!continuous || jump || !(rate > 0) || lastDt <= 0 || tooFar(at)) {
                // A new wake (or a jump, which is not motion): start from here.
                trailLast.set(at.x, at.y, at.z);
                trailAcc = 0;
                return;
            }
            trailAcc += Math.min(rate, 400) * lastDt;
            const m = Math.min(32, Math.floor(trailAcc));
            trailAcc -= m;
            // The wake inherits a little of the mover's velocity (capped).
            const inv = 1 / lastDt;
            let ix = dx * inv * o.inherit, iy = dy * inv * o.inherit, iz = dz * inv * o.inherit;
            const il = Math.sqrt(ix * ix + iy * iy + iz * iz);
            if (il > 1.5) {
                ix *= 1.5 / il;
                iy *= 1.5 / il;
                iz *= 1.5 / il;
            }
            const scale = sizeScale(at);
            for (let k = 0; k < m; k++) {
                // Spread evenly along this frame's path, so a fast mover leaves a line, not clumps.
                const t = (k + rnd()) / m;
                const j = 0.06;
                spawn(
                    trailLast.x + dx * t + (rnd() - 0.5) * j,
                    trailLast.y + dy * t + (rnd() - 0.5) * j,
                    trailLast.z + dz * t + (rnd() - 0.5) * j,
                    ix + (rnd() - 0.5) * 0.2,
                    iy + (rnd() - 0.5) * 0.2,
                    iz + (rnd() - 0.5) * 0.2,
                    pickRadius(2.6, scale),
                );
            }
            trailLast.set(at.x, at.y, at.z);
        },
        setLamp(position, color = 0xffc476, strength = 1) {
            const l = uniforms.uLamp.value;
            if (!position || !finite(position)) {
                l.w = 0;
                return;
            }
            lampColor.set(color);
            l.set(position.x, position.y, position.z, Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0);
        },
        setSize(h) {
            uniforms.uViewportHeight.value = Math.max(1, h);
        },
        update(dt, time, camera) {
            dt = safeDt(dt);
            lastDt = dt;
            frame++;
            // The bubble clock follows `time`, but never runs backward and never leaps (a
            // tab that slept for a minute resumes its bubbles, it doesn't kill them).
            if (!started && Number.isFinite(time)) {
                epoch = time;
                started = true;
            }
            const t = time - epoch;
            if (!Number.isFinite(t) || t < clock || t - clock > 1) epoch = time - (clock + dt);
            clock = Number.isFinite(time) ? time - epoch : clock + dt;
            if (clock > REBASE) {
                // Keep the clock small: shift it and every birth time together.
                clock -= REBASE;
                epoch += REBASE;
                lastBirth -= REBASE;
                for (let i = 0; i < n; i++) vel[i * 4 + 3] -= REBASE;
                dirty = true;
            }
            uniforms.uTime.value = clock;
            camera.getWorldPosition(camPos);
            const p11 = camera.projectionMatrix.elements[5];
            if (Number.isFinite(p11) && p11 > 1e-6) pxPerUnit = uniforms.uViewportHeight.value * 0.5 * p11;
            // The lamp tints hue, not brightness: its colour at the bubbles' own luminance.
            const c = uniforms.uColor.value;
            const ref = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
            const own = 0.2126 * lampColor.r + 0.7152 * lampColor.g + 0.0722 * lampColor.b;
            uniforms.uLampColor.value.copy(lampColor).multiplyScalar(own > 1e-5 ? ref / own : 0);
            if (dirty) {
                // The whole pool is a few KB: one upload beats tracking ranges (three's
                // addUpdateRange allocates per call).
                aPos.needsUpdate = true;
                aVel.needsUpdate = true;
                aShape.needsUpdate = true;
                dirty = false;
            }
            points.visible = clock - lastBirth < life + 0.25;
        },
        clear() {
            for (let i = 0; i < n; i++) {
                shape[i * 3] = 0;
                vel[i * 4 + 3] = UNBORN;
            }
            lastBirth = -1e9;
            dirty = true;
        },
        dispose() {
            geo.dispose();
            material.dispose();
        },
    };
    return api;
}

