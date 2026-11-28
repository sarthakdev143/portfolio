// components/v2/fx/rays.ts
// God rays from the surface for the shallow beats, built to have no edge from any angle:
// looking up from below (beat 1), level, or travelling down through them.
//
// Why the old shafts (components/stage/shafts.ts) showed dark V shapes and blobs, and
// what is different here:
//  - they fanned out from one apex and tapered: seen from below, neighbouring beams made
//    Vs. Here every ray is parallel (sunlight is), with a near-constant width;
//  - their fades were per vertex, interpolated along long segments, and each segment was
//    twisted toward the eye separately. Here each ray is ONE flat quad, turned about its
//    own axis to face the eye once (from its middle), and every fade is either computed
//    per fragment (depth below the surface, distance, the soft profile) or is the same
//    at all four corners (nearness of the eye, viewing angle, wrap, breathing), so no
//    gradient can kink;
//  - their tops reached above the surface, which writes depth: they were cut there.
//    These start just under it and fade in over a fixed depth (under a unit, in world
//    units: beat 1 looks up at only the first 2-3 units of each ray, which must not be
//    all fade);
//  - they were depth-tested, so any solid crossing a beam's plane cut a hard line into it.
//    These are not (see `depthTest`): they are faint and only on in the shallow beats,
//    where the trident is the only solid in view, and light scattered in front of it
//    reads as haze over it, while a cut through it reads as a mistake.
// All rays are one instanced draw (two triangles each). Their tops wrap in x and z
// around a point ahead of the camera, like the snow, so they are always about.
//
// Cost is fill, not vertices: each visible ray covers a band of the screen. `strength` 0
// hides the mesh, so deep beats pay nothing.
import * as THREE from "three";
import { WATER_GLSL, withDefaults, type WaterUniforms } from "@/components/stage/water";
import { clamp01, cyclesPerPeriod, FX_NOISE_GLSL, FX_PERIOD, mulberry32 } from "./common";

export type RayOptions = {
    /** How many rays in the field. */
    count: number;
    /** The field repeats every `box` units in x and z, centred ahead of the camera. */
    box: number;
    /** How far ahead of the camera the field is centred, as a fraction of `box`. */
    ahead: number;
    /** Ray length range, world units (they fade out well before their ends). */
    length: readonly [number, number];
    /** Half-width range, world units. */
    width: readonly [number, number];
    /** Pale cyan. */
    color: THREE.ColorRepresentation;
    /** Scene-linear brightness of one ray's core at full strength. */
    intensity: number;
    /** Light used up on the way down: exp(-depth below the surface * falloff). */
    falloff: number;
    /** Depth below the surface over which a ray fades in, world units. */
    topFade: number;
    /** Rays fade out as the eye comes close to one: gone within about
     *  0.8 x half-width + near / 2 of its line, whole beyond 1.5 x (half-width + near). */
    near: number;
    /** A slow current the whole field drifts with, units/s (x and z). */
    drift: THREE.Vector3Like;
    /** How far a ray's foot sways, world units. */
    sway: number;
    /** Toward the light. Omitted: the shared water's light direction, followed live. */
    direction?: THREE.Vector3Like;
    /** Depth-test against solids. Off by default (see the file comment). */
    depthTest: boolean;
    seed: number;
    /** Deep down, the rays start this far above the camera instead of at the surface, so
     *  they reach every depth (0: always from the surface). */
    follow: number;
    /** The least light a ray keeps however deep (0-1 of its strength at the surface). */
    floor: number;
};

export const RAY_DEFAULTS: Readonly<Omit<RayOptions, "direction">> = {
    count: 24,
    box: 24,
    ahead: 0.4,
    length: [16, 28],
    width: [0.5, 1.8],
    color: "#bfe9f0",
    // Measured at beat 1's pose: one ray's core is then ~35% over the water behind it
    // (median), up to ~100% at the brightest; far under the bloom threshold.
    intensity: 0.15,
    falloff: 0.07,
    topFade: 0.9,
    near: 1,
    drift: { x: 0.06, y: 0, z: 0.025 },
    sway: 0.6,
    depthTest: false,
    seed: 23,
    follow: 0,
    floor: 0,
};

export type Rays = {
    readonly object: THREE.Mesh;
    /** Live, mutable (review tuning). */
    readonly options: RayOptions;
    /** 0-1: the whole effect's brightness. 0 in the deep (the mesh is hidden). */
    strength: number;
    /** Once per frame: seconds (any monotonic clock) and the camera. */
    update(time: number, camera: THREE.Camera): void;
    dispose(): void;
};

const W = `(6.2831853 / ${FX_PERIOD.toFixed(1)})`;

const VERT = /* glsl */ `
attribute vec4 aRayA;   // xy: seed position in the field (0-1), z: length, w: half-width
attribute vec4 aRayB;   // x: gain, y: seed (0-1), z: sway phase (0-1), w: breathing rate (cycles per period)
uniform float uTime;
uniform vec3 uCenter;
uniform vec2 uDrift;
uniform float uBox;
uniform float uTop;
uniform float uSway;
uniform float uNear;
uniform vec3 uDir;
varying vec2 vUv;
varying vec3 vWorld;
varying float vGain;
varying float vSeed;
const float TAU = 6.2831853;
void main() {
  float seed = aRayB.y;
  float ph = aRayB.z * TAU;
  // Where the ray leaves the surface: its seed spot carried by the current, wrapped into
  // the field around the camera (and faded toward the field's edges, where it wraps).
  vec2 p = aRayA.xy * uBox + uDrift;
  vec2 q = fract((p - uCenter.xz) / uBox + 0.5) - 0.5;
  vec2 e = abs(q) * 2.0;
  float wrapFade = 1.0 - smoothstep(0.6, 1.0, max(e.x, e.y));
  vec3 top = vec3(uCenter.x + q.x * uBox, uTop, uCenter.z + q.y * uBox);
  // Down the light, its foot swaying slowly (the surface above is moving).
  vec3 swayV = uSway * vec3(sin(uTime * ${W} * 5.0 + ph), 0.0, cos(uTime * ${W} * 4.0 + ph * 1.3));
  vec3 axisV = -uDir * aRayA.z + swayV;
  float alen = max(length(axisV), 1e-3);
  vec3 axis = axisV / alen;
  // Turned about its axis to face the eye, once for the whole quad (from its middle).
  vec3 toCam = cameraPosition - (top + axisV * 0.5);
  vec3 across = cross(axis, toCam);
  float al = length(across);
  float edgeOn = al / max(length(toCam), 1e-4); // sine of the angle between ray and sight line
  across = al > 1e-5 ? across / al : vec3(1.0, 0.0, 0.0);
  float hw = aRayA.w;
  float along = position.y;
  vec3 wp = top + axisV * along + across * (position.x * hw * mix(1.0, 1.15, along));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  // The same at all four corners: how near the eye is to the ray's line (inside one, it
  // would fill the lens), whether it is seen end-on, the wrap, and a slow breathing.
  float tc = clamp(dot(cameraPosition - top, axis), 0.0, alen);
  float dPerp = length(cameraPosition - (top + axis * tc));
  float nearFade = smoothstep(0.8 * hw + 0.5 * uNear, 1.5 * (hw + uNear), dPerp);
  float viewFade = smoothstep(0.12, 0.4, edgeOn);
  float breathe = 0.62 + 0.38 * sin(uTime * ${W} * aRayB.w + ph * 2.0);
  vGain = aRayB.x * wrapFade * nearFade * viewFade * breathe;
  // A ray faded to nothing must not cost fill either (one beside the eye spans the whole
  // frame): the gain is the same at all four corners, so the whole quad is dropped.
  if (vGain < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vUv = vec2(position.x, along);
  vWorld = wp;
  vSeed = seed;
}`;

const FRAG = /* glsl */ `
${WATER_GLSL}
${FX_NOISE_GLSL}
uniform vec3 uColor;   // colour x intensity x strength
uniform float uTop;
uniform float uFloor;
uniform float uFalloff;
uniform float uTopFade;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
varying float vGain;
varying float vSeed;
void main() {
  float x = clamp(vUv.x, -1.0, 1.0);
  float v = clamp(vUv.y, 0.0, 1.0);
  // Soft on all four edges: zero, with zero slope, at both sides; a soft start just
  // under the surface (over a fixed depth, in world units) and a long tail.
  float across = 1.0 - x * x;
  across *= across;
  float below = max(uStageSurfaceY - vWorld.y, 0.0);
  float ends = smoothstep(0.1, 0.1 + uTopFade, max(uTop - vWorld.y, 0.0)) * (1.0 - smoothstep(0.35, 1.0, v));
  // Light is used up on the way down; what reaches the eye crosses the water too.
  vec3 d = vWorld - cameraPosition;
  float dist = length(d);
  float lightF = max(exp(-below * uFalloff), uFloor);
  vec3 fog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  float nearF = smoothstep(0.5, 2.5, dist);
  // Slow streaks inside the beam, drifting down (light through moving water). The noise
  // repeats every 10 along its scroll, which the clock covers exactly once per period.
  float n = fxNoiseY(vec2(x * 1.6 + vSeed * 37.0, v * 3.0 - uTime * ${(10 / FX_PERIOD).toFixed(8)} + vSeed * 11.0), 10.0);
  float a = across * ends * lightF * nearF * max(vGain, 0.0) * (0.55 + 0.45 * n);
  gl_FragColor = vec4(uColor * fog * a, 1.0);
}`;

export function createRays(water: WaterUniforms, options: Partial<RayOptions> = {}): Rays {
    const o = withDefaults<RayOptions>(RAY_DEFAULTS as RayOptions, options);
    const n = Math.max(1, Math.floor(o.count));
    const rnd = mulberry32(o.seed);
    const lerp = (r: readonly [number, number], t: number) => r[0] + (r[1] - r[0]) * t;

    // One quad: x across (-1..1), y along (0 at the surface, 1 at the foot).
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    geo.setIndex([0, 2, 1, 1, 2, 3]);
    const A = new Float32Array(n * 4);
    const B = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        // A few strong rays and several faint ones read as light, not as a pattern.
        A.set([rnd(), rnd(), lerp(o.length, rnd()), lerp(o.width, rnd() ** 1.4)], i * 4);
        B.set([0.35 + 0.65 * rnd() ** 1.5, rnd(), rnd(), cyclesPerPeriod(0.11 + 0.1 * rnd())], i * 4);
    }
    geo.setAttribute("aRayA", new THREE.InstancedBufferAttribute(A, 4));
    geo.setAttribute("aRayB", new THREE.InstancedBufferAttribute(B, 4));
    geo.instanceCount = n;

    const color = new THREE.Color(o.color);
    const fixedDir = o.direction ? new THREE.Vector3(o.direction.x, o.direction.y, o.direction.z) : null;
    if (fixedDir && fixedDir.lengthSq() < 1e-8) fixedDir.set(0, 1, 0);
    fixedDir?.normalize();
    const box = Math.max(1, o.box);
    const uniforms = {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uDrift: { value: new THREE.Vector2() },
        uBox: { value: box },
        uTop: { value: -0.3 },
        uSway: { value: Math.max(0, o.sway) },
        uNear: { value: Math.max(0, o.near) },
        uDir: { value: new THREE.Vector3(0, 1, 0) },
        uColor: { value: new THREE.Color() },
        uFalloff: { value: Math.max(0, o.falloff) },
        uTopFade: { value: Math.max(0.05, o.topFade) },
        uFloor: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
        uniforms: { ...water, ...uniforms },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: o.depthTest,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    // Placed in the shader around the camera: never cull.
    mesh.frustumCulled = false;
    mesh.name = "fx-light-rays";
    mesh.visible = true; // until strength is set: a warm-up compile includes it (otherwise force .visible = true for the compile)

    const fwd = new THREE.Vector3();
    let strength = 1;
    let last = -1;
    const applyColor = () => uniforms.uColor.value.copy(color).multiplyScalar(Math.max(0, o.intensity) * strength);

    const api: Rays = {
        object: mesh,
        options: o,
        get strength() {
            return strength;
        },
        set strength(v: number) {
            strength = Number.isFinite(v) ? clamp01(v) : 0;
            mesh.visible = strength > 1e-3;
            applyColor();
        },
        update(time, camera) {
            const dt = last < 0 || !Number.isFinite(time) ? 0 : Math.min(0.1, Math.max(0, time - last));
            if (Number.isFinite(time)) last = time;
            const u = uniforms;
            u.uTime.value = Number.isFinite(time) ? ((time % FX_PERIOD) + FX_PERIOD) % FX_PERIOD : 0;
            // The current carries the whole field; wrapped so it stays small.
            const d = u.uDrift.value;
            d.x = (((d.x + o.drift.x * dt) % box) + box) % box;
            d.y = (((d.y + o.drift.z * dt) % box) + box) % box;
            // The field is centred ahead of the camera, along its view projected flat.
            camera.getWorldPosition(u.uCenter.value);
            camera.getWorldDirection(fwd);
            fwd.y = 0;
            const fl = fwd.length();
            if (fl > 1e-3) u.uCenter.value.addScaledVector(fwd, (box * o.ahead) / fl);
            const surf = water.uStageSurfaceY.value - 0.1;
            u.uTop.value = o.follow > 0 ? Math.min(surf, u.uCenter.value.y + o.follow) : surf;
            u.uFloor.value = clamp01(o.floor);
            u.uDir.value.copy(fixedDir ?? water.uStageLightDir.value);
            applyColor();
        },
        dispose() {
            geo.dispose();
            material.dispose();
        },
    };
    return api;
}
