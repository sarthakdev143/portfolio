// components/stage/snow.ts
// Marine snow: specks of drifting matter, lit by the water. One THREE.Points draw call;
// every speck's motion is computed in the vertex shader from its seed and a clock, so the
// CPU only moves a few uniforms per frame.
//
// The specks live in a cube that wraps around a point just ahead of the camera, so the
// snow never runs out however far the camera travels. Specks stay still in the world
// (the camera moves through them, which is what sells depth) and only jump across the
// cube's far faces, where they are already faded out.
//
// Motion repeats exactly every PERIOD seconds (all its frequencies are multiples of
// 1/PERIOD), so the shader clock wraps without a seam and never loses float precision.
import * as THREE from "three";
import { createWaterUniforms, WATER_GLSL, withDefaults, type WaterUniforms } from "./water";

const PERIOD = 240;

export type SnowOptions = {
    count: number;
    /** Edge of the wrap-around cube, world units. */
    box: number;
    /** World-space diameter range of a speck. */
    size: readonly [number, number];
    /** Sinking speed, world units per second. */
    fall: number;
    /** A slow sideways current, world units per second. */
    current: THREE.Vector3Like;
    /** How far each speck wanders on its own slow loop. */
    turbulence: number;
    color: THREE.ColorRepresentation;
    /** Overall brightness (scene-linear, additive). */
    intensity: number;
    /** Specks fade out closer than this (no out-of-focus blobs filling the lens). */
    near: number;
    /** Largest sprite, in drawing-buffer pixels. */
    maxPointSize: number;
    /** How far ahead of the camera the cube is centred, as a fraction of its edge
     *  (specks behind the camera are wasted). */
    ahead: number;
    seed: number;
    /** Shared water (for fading with distance); private defaults if omitted. */
    water?: WaterUniforms;
};

export const SNOW_DEFAULTS: Readonly<Omit<SnowOptions, "water">> = {
    count: 1800,
    box: 22,
    size: [0.02, 0.065],
    fall: 0.1,
    current: { x: 0.035, y: 0, z: 0.012 },
    turbulence: 0.35,
    color: "#cfe8ec",
    intensity: 0.6,
    near: 0.6,
    maxPointSize: 40,
    ahead: 0.3,
    seed: 3,
};

const VERT = /* glsl */ `
${WATER_GLSL}
attribute vec4 aParams; // x: size (world), y: brightness, z: seed (0-1), w: twinkle depth
uniform float uTime;
uniform vec3 uDrift;
uniform vec3 uCenter;
uniform float uBox;
uniform float uTurb;
uniform float uViewportHeight;
uniform float uMaxSize;
uniform float uNear;
uniform vec4 uStir;         // xyz: world point, w: strength (0 = off)
uniform float uStirRadius;
varying float vAlpha;
varying float vSoft;
const float W = 6.2831853 / ${PERIOD.toFixed(1)};
void main() {
  float s = aParams.z * 6.2831853;
  vec3 p = position * uBox + uDrift;
  p += uTurb * vec3(sin(uTime * W * 7.0 + s * 3.0), 0.6 * sin(uTime * W * 11.0 + s * 5.0), cos(uTime * W * 5.0 + s * 7.0));
  vec3 q = fract((p - uCenter) / uBox + 0.5) - 0.5;
  vec3 wp = uCenter + q * uBox;
  // Stirred: pushed out of, and swirled around, a soft sphere about the pointer.
  vec3 sd = wp - uStir.xyz;
  float sl = length(sd);
  vec3 sn = sd / max(sl, 1e-3);
  float push = uStir.w * exp(-sl * sl / (uStirRadius * uStirRadius));
  wp += (sn * 0.6 + cross(vec3(0.0, 1.0, 0.0), sn) * 0.4) * (push * uStirRadius);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  float px = aParams.x * uViewportHeight * 0.5 * projectionMatrix[1][1] / max(depth, 1e-3);
  // Under ~1.5 px a point crawls between pixels and shimmers: hold the sprite at 1.5 px
  // and fade it by its true coverage instead.
  float cover = clamp(px / 1.5, 0.0, 1.0);
  gl_PointSize = clamp(px, 1.5, uMaxSize);
  vec3 e = abs(q) * 2.0;
  float edge = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)));
  float twinkle = 1.0 - aParams.w * (0.5 + 0.5 * sin(uTime * W * 60.0 + s * 11.0));
  vAlpha = aParams.y * edge * cover * cover * twinkle * smoothstep(uNear, uNear * 2.5, depth) * stageTransmittance(depth);
  // Close specks are out of focus: softer.
  vSoft = 1.0 - smoothstep(uNear * 2.0, uNear * 8.0, depth);
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying float vAlpha;
varying float vSoft;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  // A round, soft sprite that reaches exactly zero at its square's inscribed circle.
  float a = exp(-r2 * mix(4.0, 2.0, vSoft)) * max(1.0 - r2, 0.0);
  gl_FragColor = vec4(uColor * (a * vAlpha * uIntensity), 1.0);
}`;

export type SnowUniforms = {
    uTime: { value: number };
    uDrift: { value: THREE.Vector3 };
    uCenter: { value: THREE.Vector3 };
    uBox: { value: number };
    uTurb: { value: number };
    uViewportHeight: { value: number };
    uMaxSize: { value: number };
    uNear: { value: number };
    uStir: { value: THREE.Vector4 };
    uStirRadius: { value: number };
    uColor: { value: THREE.Color };
    uIntensity: { value: number };
};

export class MarineSnow {
    readonly points: THREE.Points;
    readonly uniforms: SnowUniforms;
    private readonly material: THREE.ShaderMaterial;
    private readonly velocity: THREE.Vector3;
    private readonly ahead: number;
    private readonly fwd = new THREE.Vector3();
    private last = -1;

    constructor(options: Partial<SnowOptions> = {}) {
        const o = withDefaults<SnowOptions>(SNOW_DEFAULTS, options);
        this.ahead = o.ahead;
        this.velocity = new THREE.Vector3(o.current.x, o.current.y - o.fall, o.current.z);
        // xorshift has a fixed point at 0: never start there.
        let a = (Math.imul(o.seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1;
        const rnd = () => {
            // xorshift32: deterministic and plenty for scattering specks
            a ^= a << 13;
            a ^= a >>> 17;
            a ^= a << 5;
            return (a >>> 0) / 4294967296;
        };
        const n = Math.max(1, Math.floor(o.count));
        const pos = new Float32Array(n * 3);
        const params = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
            pos.set([rnd(), rnd(), rnd()], i * 3);
            // Mostly fine dust, a few larger flakes.
            const size = o.size[0] + (o.size[1] - o.size[0]) * rnd() ** 2.2;
            params.set([size, 0.35 + 0.65 * rnd(), rnd(), rnd() * 0.6], i * 4);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("aParams", new THREE.BufferAttribute(params, 4));
        this.uniforms = {
            uTime: { value: 0 },
            uDrift: { value: new THREE.Vector3() },
            uCenter: { value: new THREE.Vector3() },
            uBox: { value: o.box },
            uTurb: { value: o.turbulence },
            uViewportHeight: { value: 720 },
            uMaxSize: { value: o.maxPointSize },
            uNear: { value: o.near },
            uStir: { value: new THREE.Vector4(0, 0, 0, 0) },
            uStirRadius: { value: 2.5 },
            uColor: { value: new THREE.Color(o.color) },
            uIntensity: { value: o.intensity },
        };
        this.material = new THREE.ShaderMaterial({
            uniforms: { ...(o.water ?? createWaterUniforms()), ...this.uniforms },
            vertexShader: VERT,
            fragmentShader: FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.points = new THREE.Points(geo, this.material);
        // Positions are made in the shader around the camera: never cull.
        this.points.frustumCulled = false;
        this.points.name = "stage-marine-snow";
    }

    /** Drawing-buffer height in pixels (call on resize and whenever the render scale
     *  changes), so a speck keeps its world size. */
    setSize(drawingBufferHeight: number) {
        this.uniforms.uViewportHeight.value = Math.max(1, drawingBufferHeight);
    }

    /**
     * Pushes specks away from a world-space point. Stateless: the push lasts exactly as
     * long as the strength is held, so ease `strength` toward 0 yourself (e.g. multiply by
     * exp(-dt * 3) each frame) for a wake that settles. Pass null to stop.
     */
    setStir(point: THREE.Vector3Like | null, strength = 1, radius = 2.5) {
        if (!point) {
            this.uniforms.uStir.value.w = 0;
            return;
        }
        this.uniforms.uStir.value.set(point.x, point.y, point.z, strength);
        this.uniforms.uStirRadius.value = Math.max(1e-3, radius);
    }

    /** Seconds (any monotonic clock), and the camera the frame is drawn from. */
    update(time: number, camera: THREE.Camera) {
        const u = this.uniforms;
        const dt = this.last < 0 ? 0 : Math.min(0.1, Math.max(0, time - this.last));
        this.last = time;
        // Sinking and the current accumulate on the CPU, wrapped to the cube, so the
        // offset stays small whatever the uptime.
        const box = u.uBox.value;
        const d = u.uDrift.value.addScaledVector(this.velocity, dt);
        d.set(((d.x % box) + box) % box, ((d.y % box) + box) % box, ((d.z % box) + box) % box);
        u.uTime.value = time % PERIOD;
        camera.getWorldPosition(u.uCenter.value);
        camera.getWorldDirection(this.fwd);
        u.uCenter.value.addScaledVector(this.fwd, box * this.ahead);
    }

    dispose() {
        this.points.geometry.dispose();
        this.material.dispose();
    }
}
