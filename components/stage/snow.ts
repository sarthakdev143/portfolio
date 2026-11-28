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
//
// Speed: given the camera's velocity (setMotion), each speck smears into a short soft
// streak along the way it crosses the screen, like motion blur over a film shutter. The
// streak is drawn inside the point sprite (a capsule, oriented by the projected motion),
// so it costs no extra geometry; its brightness is spread over its length so each speck
// keeps its energy (a long streak is a faint one, as in a real exposure). With no motion
// the maths reduces exactly to the round speck.
//
// Lamp: specks within a few units of a point light (the trident's gold lamp) catch it,
// brighter and at most 35% tinted toward the lamp's colour: lit matter, not new dots.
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
    /** Speed streaks: the virtual shutter, seconds. A speck smears over the screen
     *  distance the camera's motion carries it in this time. Short, because the film's
     *  travels run at 8-45 units/s: a longer shutter saturates every streak. */
    shutter: number;
    /** Longest streak (a soft cap, approached, not clipped), as a fraction of the
     *  viewport height, so it holds when the adaptive render scale changes. */
    streakMax: number;
    /** Screen motion (drawing-buffer pixels per shutter) a speck absorbs before it
     *  starts to streak: the camera's idle breath must leave the snow round. */
    streakMin: number;
    /** 1 keeps a streaking speck's energy exactly; above 1 lets streaks read a little
     *  brighter than the physics (only ever applied to specks that are streaking). */
    streakGain: number;
    /** How far a lamp's light reaches into the snow, world units. */
    lampRadius: number;
    /** A speck right at the lamp is (1 + lampGain) times as bright. Kept low: the bloom
     *  starts feeding near 0.3-0.5 scene-linear, and lit specks must not bloom into dots. */
    lampGain: number;
    /** Largest share of the lamp's colour in a speck (hard-clamped to 0.35). */
    lampTint: number;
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
    shutter: 0.01,
    streakMax: 0.08,
    streakMin: 1.5,
    streakGain: 1,
    lampRadius: 3.5,
    lampGain: 1,
    lampTint: 0.35,
};

/** The capsule's extra energy per unit of (streak length / speck diameter), for this
 *  sprite's profile at its sharpest (in focus) and softest (out of focus). Integrals of
 *  exp(-k r²)(1 - r²) over a disk and across a line, for k = 4 and k = 2. */
const ENERGY_SHARP = 2.62;
const ENERGY_SOFT = 2.16;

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
uniform vec3 uMotion;       // the camera's world velocity, units/s
uniform float uShutter;
uniform float uStreakMax;   // fraction of the viewport height
uniform float uStreakMin;   // pixels
uniform float uStreakGain;
uniform vec4 uLamp;         // xyz: world position, w: strength 0-1 (0 = off)
uniform vec3 uLampColor;    // the lamp's hue at the snow's own luminance
uniform float uLampRadius;
uniform float uLampGain;
uniform float uLampTint;
uniform vec3 uColor;
varying float vAlpha;
varying float vSoft;
varying vec3 vColor;
varying vec3 vStreak;       // xy: streak direction in sprite space (y down), z: half-length / sprite half-size
varying float vDot;         // the round speck's radius / sprite half-size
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
  float dotPx = clamp(px, 1.5, uMaxSize);

  // Speed streaks. The speck is still and the eye moves: a shutter-time ago the camera
  // was uMotion * uShutter behind, so in view space the speck was that much further
  // along (rotated into view space). The streak runs from there to here, on screen.
  vec3 mv0 = mv.xyz + mat3(viewMatrix) * (uMotion * uShutter);
  float slen = 0.0;
  vec2 sdir = vec2(1.0, 0.0);
  if (depth > 0.05 && -mv0.z > 0.05) {
    vec4 c0 = projectionMatrix * vec4(mv0, 1.0);
    // NDC to drawing-buffer pixels: x needs the aspect, which the projection carries.
    vec2 toPx = 0.5 * uViewportHeight * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0);
    vec2 d = (gl_Position.xy / gl_Position.w - c0.xy / c0.w) * toPx;
    float raw = length(d);
    // The first uStreakMin pixels are absorbed (the idle breath stays round). Then a soft
    // cap: linear while short, easing toward the longest, so fast travel never turns
    // every speck into the same line (nearer specks still streak longer: a depth cue).
    float cap = uStreakMax * uViewportHeight;
    slen = cap * (1.0 - exp(-max(raw - uStreakMin, 0.0) / max(cap, 1e-3)));
    sdir = raw > 1e-4 ? d / raw : vec2(1.0, 0.0);
    // Centre the sprite on the middle of the streak (a blur spans then -> now).
    gl_Position.xy -= sdir * (0.5 * slen) / toPx * gl_Position.w;
  }
  float size = dotPx + slen;
  gl_PointSize = size;
  // gl_PointCoord runs y-down, screen space runs y-up.
  vStreak = vec3(sdir.x, -sdir.y, slen / size);
  vDot = dotPx / size;

  vec3 e = abs(q) * 2.0;
  float edge = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)));
  float twinkle = 1.0 - aParams.w * (0.5 + 0.5 * sin(uTime * W * 60.0 + s * 11.0));
  vAlpha = aParams.y * edge * cover * cover * twinkle * smoothstep(uNear, uNear * 2.5, depth) * stageTransmittance(depth);
  // Close specks are out of focus: softer.
  vSoft = 1.0 - smoothstep(uNear * 2.0, uNear * 8.0, depth);
  // Spread the speck's light over its streak (exactly 1 when it isn't streaking).
  float energy = 1.0 / (1.0 + mix(${ENERGY_SHARP.toFixed(3)}, ${ENERGY_SOFT.toFixed(3)}, vSoft) * slen / dotPx);
  vAlpha *= energy * mix(1.0, uStreakGain, smoothstep(0.0, 6.0, slen));

  // The lamp: a soft inverse-square-like pool that reaches exactly zero at uLampRadius.
  float lx = clamp(length(wp - uLamp.xyz) / max(uLampRadius, 1e-3), 0.0, 1.0);
  float lf = 1.0 - lx * lx;
  float lit = clamp(uLamp.w, 0.0, 1.0) * lf * lf * (0.35 + 0.65 / (1.0 + 9.0 * lx * lx));
  vColor = mix(uColor, uLampColor, min(uLampTint, 0.35) * lit);
  vAlpha *= 1.0 + max(uLampGain, 0.0) * lit;
}`;

const FRAG = /* glsl */ `
uniform float uIntensity;
varying float vAlpha;
varying float vSoft;
varying vec3 vColor;
varying vec3 vStreak;
varying float vDot;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  // Distance to the streak's centre line (a segment of half-length vStreak.z), in units
  // of the speck's radius. Not streaking, this is exactly length(q).
  float t = clamp(dot(q, vStreak.xy), -vStreak.z, vStreak.z);
  vec2 e = (q - vStreak.xy * t) / max(vDot, 1e-3);
  float r2 = dot(e, e);
  // A round, soft sprite that reaches exactly zero at its square's inscribed circle.
  float a = exp(-r2 * mix(4.0, 2.0, vSoft)) * max(1.0 - r2, 0.0);
  gl_FragColor = vec4(vColor * (a * max(vAlpha, 0.0) * uIntensity), 1.0);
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
    uMotion: { value: THREE.Vector3 };
    uShutter: { value: number };
    uStreakMax: { value: number };
    uStreakMin: { value: number };
    uStreakGain: { value: number };
    uLamp: { value: THREE.Vector4 };
    uLampColor: { value: THREE.Color };
    uLampRadius: { value: number };
    uLampGain: { value: number };
    uLampTint: { value: number };
};

/** Faster than any camera move in the film; anything above is a bad input, not motion. */
const MAX_MOTION = 80;

export class MarineSnow {
    readonly points: THREE.Points;
    readonly uniforms: SnowUniforms;
    private readonly material: THREE.ShaderMaterial;
    private readonly velocity: THREE.Vector3;
    private readonly ahead: number;
    private readonly fwd = new THREE.Vector3();
    /** The motion setMotion asked for; the uniform eases toward it (frame jitter in the
     *  caller's velocity would otherwise flicker every streak's length). */
    private readonly motionTarget = new THREE.Vector3();
    /** The lamp's colour as given; re-matched to the snow's luminance each update. */
    private readonly lampColor = new THREE.Color(1, 1, 1);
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
            uMotion: { value: new THREE.Vector3() },
            uShutter: { value: Math.max(0, o.shutter) },
            uStreakMax: { value: Math.max(0, o.streakMax) },
            uStreakMin: { value: Math.max(0, o.streakMin) },
            uStreakGain: { value: Math.max(0, o.streakGain) },
            uLamp: { value: new THREE.Vector4(0, 0, 0, 0) },
            uLampColor: { value: new THREE.Color(1, 1, 1) },
            uLampRadius: { value: Math.max(1e-3, o.lampRadius) },
            uLampGain: { value: Math.max(0, o.lampGain) },
            uLampTint: { value: Math.min(0.35, Math.max(0, o.lampTint)) },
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

    /**
     * The camera's world velocity, units per second, once per frame: specks streak along
     * their screen motion when it is fast. Pass a smoothed velocity (e.g. VelocityTracker
     * in components/v2/fx/common.ts), and zero on a jump; the snow eases toward it over
     * ~70 ms either way. Camera rotation is not included: only travel streaks.
     */
    setMotion(velocity: THREE.Vector3Like) {
        const { x, y, z } = velocity;
        if (!Number.isFinite(x + y + z)) {
            this.motionTarget.set(0, 0, 0);
            return;
        }
        this.motionTarget.set(x, y, z).clampLength(0, MAX_MOTION);
    }

    /**
     * A point light whose glow the specks near it catch (the trident's gold lamp).
     * `strength` is 0-1 (clamped): 1 is the lamp at full beat brightness, e.g. pass
     * clamp(lamp.intensity / 40, 0, 1). Pass a THREE.Color (e.g. `lamp.color`) to avoid
     * parsing a string every frame. Null turns it off.
     */
    setLamp(position: THREE.Vector3Like | null, color: THREE.ColorRepresentation = 0xffc476, strength = 1) {
        const l = this.uniforms.uLamp.value;
        if (!position || !Number.isFinite(position.x + position.y + position.z)) {
            l.w = 0;
            return;
        }
        this.lampColor.set(color);
        l.set(position.x, position.y, position.z, Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0);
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
        // Streak motion eases toward what setMotion asked for.
        u.uMotion.value.lerp(this.motionTarget, 1 - Math.exp(-14 * dt));
        // The lamp tints hue, not brightness: its colour at the snow's own luminance.
        const c = u.uColor.value;
        const lc = this.lampColor;
        const ref = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
        const own = 0.2126 * lc.r + 0.7152 * lc.g + 0.0722 * lc.b;
        u.uLampColor.value.copy(lc).multiplyScalar(own > 1e-5 ? ref / own : 0);
    }

    dispose() {
        this.points.geometry.dispose();
        this.material.dispose();
    }
}
