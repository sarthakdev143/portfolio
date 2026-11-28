// components/v2/fx/trail.ts
// A gold light trail behind a moving point (the trident's head): a long exposure of its
// lamp. One ribbon, one draw.
//
// The point's recent path is kept as time-stamped samples. Each frame the ribbon is
// resampled from it at fixed AGES (0 at the head, `window` seconds at the tail), so its
// length is the distance covered in that window: it grows with speed by itself, and a
// point that stops leaves a trail that shrinks away as its tail ages out. Brightness and
// width also follow the speed the point had when it passed each spot, so a still point
// draws nothing (and the mesh is hidden).
//
// The ribbon is built on the CPU (a few dozen points; cheaper and sturdier than doing it
// in the shader) and turned about its own line to face the camera. Its brightness falls
// to exactly zero, with zero slope, at both long edges and at the tail, and ramps in
// over its first stretch at the head: no edge of the strip can ever show. A faint
// unevenness along it is keyed to distance travelled, so it stays put in the water
// instead of crawling along the trail.
import * as THREE from "three";
import { WATER_GLSL, withDefaults, type WaterUniforms } from "@/components/stage/water";
import { clamp01, damp, glf, safeDt, smoothstep } from "./common";

export type TrailOptions = {
    /** Seconds of the point's path the trail covers (its length is speed x window). */
    window: number;
    /** The longest the trail gets, world units (very fast moves shorten the window). */
    maxLength: number;
    /** Ribbon resolution: points along it (8-64). */
    points: number;
    /** Half-width at the head at full speed, world units. */
    width: number;
    /** Below this speed (units/s) there is no trail. */
    speedMin: number;
    /** At this speed the trail is at full brightness and width. */
    speedFull: number;
    color: THREE.ColorRepresentation;
    /** Scene-linear brightness of the core at full speed (above ~0.9 it blooms). */
    intensity: number;
    /** It fades out within this distance of the lens. */
    near: number;
    /** A move longer than this in one frame is a jump (a scroll seek): the trail resets. */
    teleport: number;
};

export const TRAIL_DEFAULTS: Readonly<TrailOptions> = {
    // The head travels at ~10-30 units/s between beats (one section scrolled in 1.5 s),
    // so a short window keeps the length telling the speed before maxLength caps it.
    window: 0.25,
    maxLength: 4,
    points: 40,
    width: 0.14,
    speedMin: 0.8,
    speedFull: 10,
    color: "#ffc476",
    intensity: 1.1,
    near: 0.8,
    teleport: 6,
};

export type Trail = {
    readonly object: THREE.Mesh;
    /** 0-1 overall brightness (0 hides it). Tie it to the gold existing at all. */
    strength: number;
    /** Once per frame: the point's world position now, the frame time, the camera. */
    update(point: THREE.Vector3Like, dt: number, camera: THREE.Camera): void;
    /** Forget the path (e.g. after a scroll jump you detect yourself). */
    reset(): void;
    dispose(): void;
};

/** History length: enough for the window at any frame rate (samples are spaced by at
 *  least window / (HISTORY * 0.6)). */
const HISTORY = 160;
/** Stride of a history sample: time, x, y, z, speed, odometer. */
const HS = 6;
/** The odometer is rebased past this (the noise along the trail repeats every ODO). */
const ODO = 1000;
// Filament frequencies along the trail: whole cycles per ODO, so the rebase is seamless.
const F1 = (2 * Math.PI * 493) / ODO;
const F2 = (2 * Math.PI * 1201) / ODO;

const VERT = /* glsl */ `
${WATER_GLSL}
attribute vec4 aTrail;  // x: side (-1 | 1), y: along (0 head -> 1 tail), z: brightness, w: distance travelled
uniform float uNear;
varying vec4 vTrail;
varying vec3 vFog;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float dist = length(wp.xyz - cameraPosition);
  // Seen through the water (it only adds light, so it only dims), and never in the lens.
  // The ribbon's segments are short, so these per-vertex fades interpolate cleanly.
  vFog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist) * smoothstep(uNear, uNear * 3.0, dist);
  vTrail = aTrail;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;  // gold x intensity x strength
varying vec4 vTrail;
varying vec3 vFog;
void main() {
  float x = clamp(vTrail.x, -1.0, 1.0);
  float x2 = x * x;
  // Soft across: zero, with zero slope, at both edges; a hotter thin core.
  float body = 1.0 - x2;
  body *= body;
  float core = exp(-x2 * 16.0) * body;
  // Filaments: a slow unevenness fixed in the water (keyed to distance travelled).
  float o = vTrail.w;
  float fil = 0.72 + 0.18 * sin(o * ${glf(F1)} + x * 1.7) + 0.1 * sin(o * ${glf(F2)} - x * 2.3);
  float a = (core * 0.9 + body * 0.3) * fil * max(vTrail.z, 0.0);
  gl_FragColor = vec4(uColor * vFog * a, 1.0);
}`;

export function createTrail(water: WaterUniforms, options: Partial<TrailOptions> = {}): Trail {
    const o = withDefaults<TrailOptions>(TRAIL_DEFAULTS, options);
    const M = Math.max(8, Math.min(64, Math.floor(o.points)));
    const windowS = Math.max(0.05, o.window);
    const minInterval = windowS / (HISTORY * 0.6);

    // The ribbon: M pairs of vertices; rewritten each frame it is visible.
    const pos = new Float32Array(M * 2 * 3);
    const data = new Float32Array(M * 2 * 4);
    const index: number[] = [];
    for (let j = 0; j < M - 1; j++) {
        const a = j * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    const aData = new THREE.BufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", aPos);
    geo.setAttribute("aTrail", aData);
    geo.setIndex(index);

    const gold = new THREE.Color(o.color);
    const uniforms = {
        uColor: { value: new THREE.Color() },
        uNear: { value: Math.max(1e-3, o.near) },
    };
    const material = new THREE.ShaderMaterial({
        uniforms: { ...water, ...uniforms },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    // Rebuilt in world space each frame: its bounds are never right for culling.
    mesh.frustumCulled = false;
    mesh.name = "fx-gold-trail";
    mesh.visible = true; // until the first update(): a warm-up compile before then includes it (after it, force .visible = true for the compile)

    // History ring (Float64: times and distances must not lose precision with uptime).
    const hist = new Float64Array(HISTORY * HS);
    let head = -1; // newest sample's slot
    let count = 0;
    let clock = 0;
    let odo = 0;
    let speed = 0; // smoothed
    let win = windowS; // the window actually used (shortened by maxLength at speed)
    const last = new THREE.Vector3();
    let primed = false;
    let strength = 1;

    // Resampled points (scratch, reused).
    const rx = new Float64Array(M), ry = new Float64Array(M), rz = new Float64Array(M);
    const rs = new Float64Array(M), ro = new Float64Array(M);
    const tan = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const across = new THREE.Vector3();
    const prev = new THREE.Vector3();
    const cam = new THREE.Vector3();

    const reset = () => {
        head = -1;
        count = 0;
        speed = 0;
        primed = false;
        mesh.visible = false;
    };

    const push = (px: number, py: number, pz: number) => {
        // Close together in time: refresh the newest sample instead of adding one, so
        // the history always reaches back over the whole window at any frame rate.
        if (count === 0 || clock - hist[head * HS] >= minInterval) {
            head = (head + 1) % HISTORY;
            count = Math.min(count + 1, HISTORY);
        }
        const b = head * HS;
        hist[b] = clock;
        hist[b + 1] = px;
        hist[b + 2] = py;
        hist[b + 3] = pz;
        hist[b + 4] = speed;
        hist[b + 5] = odo;
    };

    const api: Trail = {
        object: mesh,
        get strength() {
            return strength;
        },
        set strength(v: number) {
            strength = Number.isFinite(v) ? clamp01(v) : 0;
            if (strength <= 0) mesh.visible = false;
        },
        update(point, dt, camera) {
            dt = safeDt(dt);
            const { x, y, z } = point;
            if (!Number.isFinite(x + y + z)) return;
            if (!primed) {
                last.set(x, y, z);
                primed = true;
                clock += dt;
                push(x, y, z);
                mesh.visible = false;
                return;
            }
            const dx = x - last.x, dy = y - last.y, dz = z - last.z;
            const step = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (step > o.teleport) {
                // A jump, not motion: start a fresh trail here.
                reset();
                last.set(x, y, z);
                primed = true;
                push(x, y, z);
                return;
            }
            last.set(x, y, z);
            if (dt <= 0) return;
            clock += dt;
            odo += step;
            if (odo > ODO) {
                // Rebase the distance travelled, everywhere at once (the filaments repeat
                // every ODO, so nothing visibly changes).
                odo -= ODO;
                for (let k = 0; k < HISTORY; k++) hist[k * HS + 5] -= ODO;
            }
            speed = damp(speed, step / dt, 12, dt);
            push(x, y, z);

            // Very fast moves shorten the window so the trail never outgrows maxLength.
            win = damp(win, Math.min(windowS, o.maxLength / Math.max(speed, 1e-3)), 8, dt);
            if (strength <= 0) {
                mesh.visible = false;
                return;
            }

            // Resample at fixed ages, walking the history from the newest sample back.
            let k = 0; // index into the history, 0 = newest
            let peak = 0;
            for (let j = 0; j < M; j++) {
                const age = (j / (M - 1)) * win;
                const t = clock - age;
                while (k < count - 1 && hist[(((head - k - 1) % HISTORY) + HISTORY) % HISTORY * HS] > t) k++;
                const a = (((head - k) % HISTORY) + HISTORY) % HISTORY * HS;
                if (k >= count - 1) {
                    // Older than the history: hold the oldest sample (it fades to nothing).
                    rx[j] = hist[a + 1];
                    ry[j] = hist[a + 2];
                    rz[j] = hist[a + 3];
                    rs[j] = 0;
                    ro[j] = hist[a + 5];
                    continue;
                }
                const b = (((head - k - 1) % HISTORY) + HISTORY) % HISTORY * HS;
                const ta = hist[a], tb = hist[b];
                const f = ta - tb > 1e-9 ? clamp01((ta - t) / (ta - tb)) : 0;
                rx[j] = hist[a + 1] + (hist[b + 1] - hist[a + 1]) * f;
                ry[j] = hist[a + 2] + (hist[b + 2] - hist[a + 2]) * f;
                rz[j] = hist[a + 3] + (hist[b + 3] - hist[a + 3]) * f;
                rs[j] = hist[a + 4] + (hist[b + 4] - hist[a + 4]) * f;
                ro[j] = hist[a + 5] + (hist[b + 5] - hist[a + 5]) * f;
                peak = Math.max(peak, rs[j]);
            }
            if (peak < o.speedMin) {
                mesh.visible = false;
                return;
            }

            camera.getWorldPosition(cam);
            const halfW = Math.max(1e-3, o.width);
            for (let j = 0; j < M; j++) {
                const s = j / (M - 1); // 0 head -> 1 tail
                const sp = smoothstep(o.speedMin, o.speedFull, rs[j]);
                const tail = 1 - s;
                // Fades in over the first stretch (no butt end at the head), out to the tail.
                const bright = sp * Math.pow(tail, 1.6) * smoothstep(0, 0.06, s);
                const w = halfW * (0.4 + 0.6 * sp) * Math.pow(tail, 0.6) + 0.004;
                // Tangent from the neighbours (toward the head), and the camera-facing side.
                const ja = Math.max(0, j - 1), jb = Math.min(M - 1, j + 1);
                tan.set(rx[ja] - rx[jb], ry[ja] - ry[jb], rz[ja] - rz[jb]);
                toCam.set(cam.x - rx[j], cam.y - ry[j], cam.z - rz[j]);
                across.crossVectors(tan, toCam);
                const al = across.length();
                const denom = tan.length() * toCam.length();
                let edgeOn = 0;
                if (al > 1e-7 && denom > 1e-9) {
                    across.multiplyScalar(1 / al);
                    edgeOn = al / denom;
                    // Keep one handedness along the strip (a flip would pinch it into a bow-tie).
                    if (j > 0 && across.dot(prev) < 0) across.negate();
                } else if (j > 0) {
                    across.copy(prev); // degenerate here (no motion, or seen end-on): carry on
                } else {
                    across.set(0, 1, 0);
                }
                prev.copy(across);
                // Seen end-on, a ribbon has no width: let it go dark rather than pinch.
                const lit = bright * smoothstep(0.05, 0.25, edgeOn);
                const v0 = j * 2, v1 = v0 + 1;
                pos[v0 * 3] = rx[j] - across.x * w;
                pos[v0 * 3 + 1] = ry[j] - across.y * w;
                pos[v0 * 3 + 2] = rz[j] - across.z * w;
                pos[v1 * 3] = rx[j] + across.x * w;
                pos[v1 * 3 + 1] = ry[j] + across.y * w;
                pos[v1 * 3 + 2] = rz[j] + across.z * w;
                data[v0 * 4] = -1;
                data[v1 * 4] = 1;
                data[v0 * 4 + 1] = data[v1 * 4 + 1] = s;
                data[v0 * 4 + 2] = data[v1 * 4 + 2] = lit;
                data[v0 * 4 + 3] = data[v1 * 4 + 3] = ro[j];
            }
            aPos.needsUpdate = true;
            aData.needsUpdate = true;
            uniforms.uColor.value.copy(gold).multiplyScalar(Math.max(0, o.intensity) * strength);
            mesh.visible = true;
        },
        reset,
        dispose() {
            geo.dispose();
            material.dispose();
        },
    };
    return api;
}
