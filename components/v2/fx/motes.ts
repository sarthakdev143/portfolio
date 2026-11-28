// components/v2/fx/motes.ts
// Out-of-focus debris right in front of the lens: a few large, soft discs drifting with the
// water, like the blurred shards in the foreground of the opening film. They live in a small
// box of water around the camera (wrapped, so there are always a few), which is what gives
// the depth: when the camera glides down a beat they rush up past the lens, and at rest they
// drift across it slowly. Additive and faint, so they never darken the words behind them.
import * as THREE from "three";
import { withDefaults } from "@/components/stage/water";
import { clamp01, mulberry32 } from "./common";

export type MoteOptions = {
    count: number;
    /** The field around the camera, world units (a cube that wraps). */
    box: number;
    /** How far ahead of the camera the field is centred, as a fraction of `box`. */
    ahead: number;
    /** Diameter range of one mote, world units (its blur, not a hard size). */
    size: readonly [number, number];
    color: THREE.ColorRepresentation;
    /** Scene-linear brightness of one mote's disc at full strength. */
    intensity: number;
    /** The slow current the field drifts with, units/s. */
    drift: THREE.Vector3Like;
    seed: number;
};

export const MOTE_DEFAULTS: Readonly<MoteOptions> = {
    count: 18,
    box: 7,
    ahead: 0.3,
    size: [0.1, 0.36],
    color: "#d8f1f4",
    intensity: 0.07,
    drift: { x: 0.05, y: -0.025, z: 0.02 },
    seed: 61,
};

export type Motes = {
    readonly object: THREE.Points;
    /** Live, mutable (review tuning). */
    readonly options: MoteOptions;
    /** 0-1: the whole effect. 0 hides it. */
    strength: number;
    /** The drawing buffer's height in pixels (point sizes are in buffer pixels). */
    setSize(heightPx: number): void;
    update(time: number, camera: THREE.PerspectiveCamera): void;
    dispose(): void;
};

const VERT = /* glsl */ `
attribute vec4 aMote;   // xyz: seed position in the field (0-1), w: diameter (world units)
attribute float aGain;
uniform vec3 uCenter;
uniform vec3 uDrift;
uniform float uBox;
uniform float uScale;   // buffer pixels per world unit at distance 1
uniform float uTime;
varying float vGain;
void main() {
  vec3 wob = vec3(sin(uTime * 0.13 + aMote.x * 40.0), cos(uTime * 0.11 + aMote.y * 30.0), sin(uTime * 0.09 + aMote.z * 20.0)) * 0.12;
  vec3 p = aMote.xyz * uBox + uDrift + wob;
  vec3 q = fract((p - uCenter) / uBox + 0.5) - 0.5;
  vec3 e = abs(q) * 2.0;
  // Faded toward the field's faces, where it wraps, so none ever pops in or out.
  float wrapFade = 1.0 - smoothstep(0.5, 1.0, max(e.x, max(e.y, e.z)));
  vec3 wp = uCenter + q * uBox;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float dist = -mv.z;
  // Gone before it would fill the lens.
  float nearFade = smoothstep(0.35, 1.1, dist);
  vGain = aGain * wrapFade * nearFade;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = dist > 0.05 ? min(aMote.w * uScale / dist, 260.0) : 0.0;
  if (vGain < 0.002 || dist <= 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;   // colour x intensity x strength
varying float vGain;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  // A defocused disc: a soft edge, a faintly brighter rim, a slightly quieter heart.
  float a = (1.0 - smoothstep(0.55, 1.0, r)) * (0.7 + 0.3 * smoothstep(0.25, 0.85, r));
  gl_FragColor = vec4(uColor * a * vGain, 1.0);
}`;

export function createMotes(options: Partial<MoteOptions> = {}): Motes {
    const o = withDefaults<MoteOptions>(MOTE_DEFAULTS as MoteOptions, options);
    const n = Math.max(1, Math.floor(o.count));
    const rnd = mulberry32(o.seed);
    const A = new Float32Array(n * 4);
    const G = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        A.set([rnd(), rnd(), rnd(), o.size[0] + (o.size[1] - o.size[0]) * rnd() ** 1.6], i * 4);
        // A few bright ones and several faint ones.
        G[i] = 0.3 + 0.7 * rnd() ** 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("aMote", new THREE.BufferAttribute(A, 4));
    geo.setAttribute("aGain", new THREE.BufferAttribute(G, 1));

    const color = new THREE.Color(o.color);
    const uniforms = {
        uCenter: { value: new THREE.Vector3() },
        uDrift: { value: new THREE.Vector3() },
        uBox: { value: Math.max(0.5, o.box) },
        uScale: { value: 600 },
        uTime: { value: 0 },
        uColor: { value: new THREE.Color() },
    };
    const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false; // placed in the shader around the camera
    points.name = "fx-motes";
    points.renderOrder = 10;

    let strength = 1;
    let heightPx = 720;
    let last = -1;
    const fwd = new THREE.Vector3();
    const api: Motes = {
        object: points,
        options: o,
        get strength() {
            return strength;
        },
        set strength(v: number) {
            strength = Number.isFinite(v) ? clamp01(v) : 0;
            points.visible = strength > 1e-3;
        },
        setSize(h) {
            heightPx = Math.max(1, h);
        },
        update(time, camera) {
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            const u = uniforms;
            u.uTime.value = time % 1000;
            const box = Math.max(0.5, o.box);
            u.uBox.value = box;
            const d = u.uDrift.value;
            d.x = (((d.x + o.drift.x * dt) % box) + box) % box;
            d.y = (((d.y + o.drift.y * dt) % box) + box) % box;
            d.z = (((d.z + o.drift.z * dt) % box) + box) % box;
            camera.getWorldPosition(u.uCenter.value);
            camera.getWorldDirection(fwd);
            u.uCenter.value.addScaledVector(fwd, box * o.ahead);
            u.uScale.value = heightPx / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
            u.uColor.value.copy(color).multiplyScalar(Math.max(0, o.intensity) * strength);
        },
        dispose() {
            geo.dispose();
            material.dispose();
        },
    };
    return api;
}
