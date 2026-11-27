// components/stage/shafts.ts
// Shafts of light hanging down from the surface. Fake volumetrics, the cheap way: each
// shaft is a ribbon that turns about its own axis to face the camera (so it reads as a
// beam from any angle), drawn additively with soft edges and a slow noise of streaks
// drifting down it. All shafts are one merged geometry: one draw call.
//
// Cost is overdraw, not triangles (count x segments x 2 tris, ~150 by default), so every
// fade (along the length, with distance through the water, near the camera, edge-on)
// is computed per vertex; the fragment does one soft falloff and one noise tap. No scene
// depth is read: where a shaft passes through solid geometry the depth test cuts it, so
// keep shafts mostly behind or beside the hero.
import * as THREE from "three";
import { createWaterUniforms, WATER_GLSL, withDefaults, type WaterUniforms } from "./water";

export type ShaftOptions = {
    /** How many shafts. */
    count: number;
    /** Where the light comes down from (local to the mesh): the fan's apex region. */
    origin: THREE.Vector3Like;
    /** Shaft length range, world units. */
    length: readonly [number, number];
    /** Tops are scattered within this radius of the origin. */
    topSpread: number;
    /** Bottoms fan out within this radius (below the origin by the length). */
    bottomSpread: number;
    /** Half-width range at the top. */
    radiusTop: readonly [number, number];
    /** Half-width range at the bottom. */
    radiusBottom: readonly [number, number];
    /** Core colour (pale cyan). */
    color: THREE.ColorRepresentation;
    /** Colour toward the soft edges. */
    edgeColor: THREE.ColorRepresentation;
    /** Overall brightness (scene-linear, additive). */
    intensity: number;
    /** How far the bottom of a shaft wanders, as a fraction of its length. */
    sway: number;
    /** Sway speed (radians per second). */
    swaySpeed: number;
    /** Attenuation down the shaft: exp(-along * falloff), along in 0-1. */
    falloff: number;
    /** 0-1: how strongly the drifting streaks break up each shaft. */
    streaks: number;
    /** Shafts fade out within this distance of the camera (no bright wall when inside one). */
    near: number;
    /** Segments along each shaft (the per-vertex fades need ~8+). */
    segments: number;
    /** Seed for the layout. */
    seed: number;
    /** Shared water (for fading with distance); private defaults if omitted. */
    water?: WaterUniforms;
};

export const SHAFT_DEFAULTS: Readonly<Omit<ShaftOptions, "water">> = {
    count: 7,
    origin: { x: 0, y: 16, z: -8 },
    length: [28, 40],
    topSpread: 3.5,
    bottomSpread: 15,
    radiusTop: [0.35, 0.9],
    radiusBottom: [1.6, 3.6],
    color: "#bfe9f0",
    edgeColor: "#3f9fb0",
    intensity: 0.32,
    sway: 0.035,
    swaySpeed: 0.22,
    falloff: 1.3,
    streaks: 0.65,
    near: 2.5,
    segments: 10,
    seed: 7,
};

const VERT = /* glsl */ `
${WATER_GLSL}
attribute vec3 aTop;
attribute vec4 aAxis;   // xyz: unit direction down the shaft, w: length
attribute vec4 aShape;  // x: radius at top, y: radius at bottom, z: seed (0-1), w: gain
uniform float uTime;
uniform float uSway;
uniform float uSwaySpeed;
uniform float uFalloff;
uniform float uNear;
varying vec2 vUv;
varying float vFade;
varying float vSeed;
void main() {
  float side = position.x;
  float along = position.y;
  float seed = aShape.z;
  float ph = seed * 6.2831853;
  // The top is pinned at the surface; the rest swings, most at the bottom.
  float sw = (sin(uTime * uSwaySpeed + ph) + 0.4 * sin(uTime * uSwaySpeed * 2.3 + ph * 1.7)) * uSway * aAxis.w;
  vec3 c = aTop + aAxis.xyz * (along * aAxis.w) + vec3(cos(ph), 0.0, sin(ph)) * sw * along * along;
  vec3 wc = (modelMatrix * vec4(c, 1.0)).xyz;
  vec3 axis = normalize(mat3(modelMatrix) * aAxis.xyz);
  vec3 toCam = cameraPosition - wc;
  float dist = length(toCam);
  // Turn the ribbon about its axis to face the eye.
  vec3 across = cross(axis, toCam / max(dist, 1e-4));
  float edgeOn = length(across);
  across = edgeOn > 1e-4 ? across / edgeOn : vec3(1.0, 0.0, 0.0);
  float radius = mix(aShape.x, aShape.y, along) * length(modelMatrix[0].xyz);
  vec3 wp = wc + across * side * radius;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);

  float ends = smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.5, 1.0, along));
  float breathe = 0.72 + 0.28 * sin(uTime * (0.35 + seed * 0.4) + seed * 40.0);
  vFade = ends * exp(-along * uFalloff) * breathe
        * smoothstep(uNear, uNear * 3.0, dist)      // not in the camera's face
        * smoothstep(0.1, 0.4, edgeOn)              // seen end-on, a ribbon has no width
        * stageTransmittance(dist) * aShape.w;
  vUv = vec2(side, along);
  vSeed = seed;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uEdgeColor;
uniform float uIntensity;
uniform float uStreaks;
uniform float uTime;
varying vec2 vUv;
varying float vFade;
varying float vSeed;
float shHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float shNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shHash(i), shHash(i + vec2(1.0, 0.0)), f.x), mix(shHash(i + vec2(0.0, 1.0)), shHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float x = vUv.x;
  // Soft across the width, exactly zero at the rim (no visible ribbon edge).
  float core = exp(-x * x * 2.5) * (1.0 - x * x);
  // Streaks: noise stretched down the shaft, drifting slowly, as light through moving water.
  float n = shNoise(vec2(x * 2.2 + vSeed * 31.0, vUv.y * 3.0 - uTime * 0.07 + vSeed * 7.0));
  float a = core * mix(1.0, 0.35 + n, uStreaks) * vFade * uIntensity;
  gl_FragColor = vec4(mix(uEdgeColor, uColor, core) * a, 1.0);
}`;

export type ShaftUniforms = {
    uTime: { value: number };
    uColor: { value: THREE.Color };
    uEdgeColor: { value: THREE.Color };
    uIntensity: { value: number };
    uSway: { value: number };
    uSwaySpeed: { value: number };
    uFalloff: { value: number };
    uStreaks: { value: number };
    uNear: { value: number };
};

/** A small seeded generator, so a layout is the same on every load. */
function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shaftGeometry(o: Omit<ShaftOptions, "water">): THREE.BufferGeometry {
    const rnd = mulberry32(o.seed);
    const seg = Math.max(2, Math.floor(o.segments));
    const per = (seg + 1) * 2;
    const n = o.count * per;
    const pos = new Float32Array(n * 3);
    const top = new Float32Array(n * 3);
    const axis = new Float32Array(n * 4);
    const shape = new Float32Array(n * 4);
    const index: number[] = [];
    const lerp = (r: readonly [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
    const disk = (radius: number): [number, number] => {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
        return [Math.cos(a) * r, Math.sin(a) * r];
    };
    for (let s = 0; s < o.count; s++) {
        const [tx, tz] = disk(o.topSpread);
        const [bx, bz] = disk(o.bottomSpread);
        const len = lerp(o.length, rnd());
        const t = { x: o.origin.x + tx, y: o.origin.y + (rnd() - 0.5) * 1.5, z: o.origin.z + tz };
        const dir = new THREE.Vector3(o.origin.x + bx - t.x, -len, o.origin.z + bz - t.z).normalize();
        const rTop = lerp(o.radiusTop, rnd()), rBot = lerp(o.radiusBottom, rnd());
        // A few strong shafts and several faint ones reads as light, not as a pattern.
        const gain = 0.45 + 0.55 * rnd() ** 1.5;
        const seed = rnd();
        for (let j = 0; j <= seg; j++) {
            for (let k = 0; k < 2; k++) {
                const v = s * per + j * 2 + k;
                pos.set([k === 0 ? -1 : 1, j / seg, 0], v * 3);
                top.set([t.x, t.y, t.z], v * 3);
                axis.set([dir.x, dir.y, dir.z, len], v * 4);
                shape.set([rTop, rBot, seed, gain], v * 4);
            }
            if (j < seg) {
                const a = s * per + j * 2;
                index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aTop", new THREE.BufferAttribute(top, 3));
    g.setAttribute("aAxis", new THREE.BufferAttribute(axis, 4));
    g.setAttribute("aShape", new THREE.BufferAttribute(shape, 4));
    g.setIndex(index);
    return g;
}

export class LightShafts {
    readonly mesh: THREE.Mesh;
    readonly uniforms: ShaftUniforms;
    private readonly material: THREE.ShaderMaterial;

    constructor(options: Partial<ShaftOptions> = {}) {
        const o = withDefaults<ShaftOptions>(SHAFT_DEFAULTS, options);
        this.uniforms = {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(o.color) },
            uEdgeColor: { value: new THREE.Color(o.edgeColor) },
            uIntensity: { value: o.intensity },
            uSway: { value: o.sway },
            uSwaySpeed: { value: o.swaySpeed },
            uFalloff: { value: o.falloff },
            uStreaks: { value: o.streaks },
            uNear: { value: o.near },
        };
        this.material = new THREE.ShaderMaterial({
            uniforms: { ...(o.water ?? createWaterUniforms()), ...this.uniforms },
            vertexShader: VERT,
            fragmentShader: FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
        });
        this.mesh = new THREE.Mesh(shaftGeometry(o), this.material);
        // The vertex shader places everything; the geometry's own bounds mean nothing.
        this.mesh.frustumCulled = false;
        this.mesh.name = "stage-light-shafts";
    }

    /** Seconds; drives sway, breathing and the drifting streaks. */
    update(time: number) {
        this.uniforms.uTime.value = time;
    }

    set intensity(v: number) {
        this.uniforms.uIntensity.value = v;
    }

    get intensity() {
        return this.uniforms.uIntensity.value;
    }

    dispose() {
        this.mesh.geometry.dispose();
        this.material.dispose();
    }
}
