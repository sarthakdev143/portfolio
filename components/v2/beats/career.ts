// components/v2/beats/career.ts
// The Experience beat: a tunnel through the rock. The dive swings round behind its upper
// mouth and glides in; the passage runs down toward open water, and five holes in its roof,
// one for each startup (oldest nearest), let the sun in. Through the hold the light breaks
// through them one after another, going deeper, each beam reaching down to a pool of
// caustics on the floor, and the page's row for that startup lights with it. The camera
// drifts on down the passage meanwhile; moving on flies it through the five beams and out
// of the lower mouth, where the Proof rock waits (the tunnel's axis is the line from this
// beat's camera to the Proof shot's, so the move out is the swim through it).
//
// Built at load, in native units along that line (the group is scaled down to the scene's):
// the passage (displaced by noise, with a flatter floor and flared mouths), a thick outer
// shell, and lips joining them at both mouths, all one mesh and one draw. The holes are cut
// in the fragment shader, which also lights the rock: dim water light, the beams' pools
// (caustics where they land), and the glow of the open water at the lower mouth. Each beam
// is an open cone of additive light. Nothing is allocated per frame.
import * as THREE from "three";
import { WATER_GLSL, type WaterUniforms } from "@/components/stage/water";
import { AT, AUTO, BEATS } from "../poses";
import type { BeatObject } from "./tablet";
import { CAREER, clock } from "./timing";

// ── The passage ──────────────────────────────────────────────────────────────────────

/** The passage's radius, the outer shell's (× R0), the holes' (native units). */
const R0 = 11;
const SHELL = 2.1;
const HOLE_R = 2.1;
/** Where the holes are, along the axis from the hold's first camera (oldest first). */
const HOLES = [12, 19, 26, 33, 40];
/** The sun's direction through them (down, leaning a little back toward the camera). */
const SUN = new THREE.Vector3(0.15, -1, 0.12).normalize();

const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const ORIGIN = v3(AT.career);
/** The axis: from the hold's first camera down toward the Proof shot's camera. */
const PA = v3(BEATS[5].a.cam).sub(ORIGIN);
const DIR = v3(BEATS[6].a.cam).sub(v3(BEATS[5].b.cam)).normalize();
const UP = new THREE.Vector3(0, 1, 0).addScaledVector(DIR, -DIR.y).normalize();
const SIDE = new THREE.Vector3().crossVectors(DIR, UP).normalize();
/** It begins a little behind the hold's camera; its lower mouth is short of the Proof shot. */
const S0 = -10;
const S1 = v3(BEATS[6].a.cam).sub(ORIGIN).distanceTo(PA) - 10;

function axisAt(s: number, out: THREE.Vector3): THREE.Vector3 {
    // A gentle wander, none at the camera's start (the camera's line stays well inside).
    const w = 2.2 * (Math.sin(s * 0.06 + 0.8) - Math.sin(0.8));
    return out.copy(PA).addScaledVector(DIR, s).addScaledVector(SIDE, w);
}

// Value noise (seeded hash), for the rock.
function hash(x: number, y: number, z: number): number {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, z: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const f = (t: number) => t * t * (3 - 2 * t);
    const u = f(x - xi), v = f(y - yi), w = f(z - zi);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
    return l(
        l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
        l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
        w,
    );
}
function fbm(p: THREE.Vector3, f: number, seed: number): number {
    return (
        noise(p.x * f + seed, p.y * f, p.z * f) * 0.55 +
        noise(p.x * f * 2.03, p.y * f * 2.03 + seed, p.z * f * 2.03) * 0.28 +
        noise(p.x * f * 4.1, p.y * f * 4.1, p.z * f * 4.1 + seed) * 0.17
    );
}
const smooth01 = (x: number) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

const NS = 120; // rings along
const NT = 72; // around

/** A point of a shell (scale × R0) at (s, ring index j), and how recessed it is (0-1). */
function shellPoint(s: number, j: number, scale: number, amp: number, seed: number, out: THREE.Vector3, A: THREE.Vector3, q: THREE.Vector3): number {
    axisAt(s, A);
    const th = (j / NT) * Math.PI * 2;
    const c = Math.cos(th), sn = Math.sin(th);
    // Wider than tall, its floor flatter; the mouths flare.
    const rx = 1.2, ry = sn >= 0 ? 0.98 : 0.7;
    const flare = 1 + 0.32 * smooth01((s - (S1 - 7)) / 7) + 0.25 * smooth01((S0 + 6 - s) / 6);
    q.copy(SIDE).multiplyScalar(c * rx).addScaledVector(UP, sn * ry).multiplyScalar(R0 * scale * flare);
    out.copy(A).add(q);
    const n = fbm(out, 0.085, seed) - 0.5;
    const n2 = fbm(out, 0.27, seed * 2 + 7) - 0.5;
    const rib = scale === 1 ? 0.06 * Math.sin(s * 0.78 + n * 5) * (0.6 + 0.4 * Math.abs(c)) : 0;
    const k = 1 + amp * 2 * n + amp * 0.7 * n2 + rib;
    out.copy(A).addScaledVector(q, k);
    return Math.min(1, Math.max(0, 0.5 + (k - 1) * 2.4));
}

function tunnelGeometry(): THREE.BufferGeometry {
    const pos: number[] = [], rec: number[] = [], idx: number[] = [];
    const P = new THREE.Vector3(), A = new THREE.Vector3(), q = new THREE.Vector3();
    const ring = (scale: number, amp: number, seed: number, flip: boolean) => {
        const base = pos.length / 3;
        for (let i = 0; i <= NS; i++) {
            const s = S0 + ((S1 - S0) * i) / NS;
            for (let j = 0; j < NT; j++) {
                rec.push(shellPoint(s, j, scale, amp, seed, P, A, q));
                pos.push(P.x, P.y, P.z);
            }
        }
        for (let i = 0; i < NS; i++)
            for (let j = 0; j < NT; j++) {
                const a = base + i * NT + j, b = base + i * NT + ((j + 1) % NT);
                const c = a + NT, d = b + NT;
                if (flip) idx.push(a, c, b, b, c, d);
                else idx.push(a, b, c, b, d, c);
            }
    };
    ring(1, 0.22, 3.1, false); // the passage (faces inward)
    ring(SHELL, 0.3, 9.7, true); // the shell (faces outward)
    // The lips: the rock between them at each mouth, rough.
    const NR = 5;
    for (const [s, sign] of [
        [S0, -1],
        [S1, 1],
    ] as const) {
        const base = pos.length / 3;
        const innerP = new THREE.Vector3(), outerP = new THREE.Vector3();
        for (let r = 0; r <= NR; r++) {
            const b = r / NR;
            for (let j = 0; j < NT; j++) {
                shellPoint(s, j, 1, 0.22, 3.1, innerP, A, q);
                shellPoint(s, j, SHELL, 0.3, 9.7, outerP, A, q);
                P.lerpVectors(innerP, outerP, b);
                const bump = (fbm(P, 0.2, 5.5) - 0.5) * 6 * Math.sin(Math.PI * b);
                P.addScaledVector(DIR, sign * bump);
                pos.push(P.x, P.y, P.z);
                rec.push(0.35 + 0.3 * Math.sin(Math.PI * b));
            }
        }
        for (let r = 0; r < NR; r++)
            for (let j = 0; j < NT; j++) {
                const a = base + r * NT + j, b = base + r * NT + ((j + 1) % NT);
                const c = a + NT, d = b + NT;
                if (sign > 0) idx.push(a, b, c, b, d, c);
                else idx.push(a, c, b, b, c, d);
            }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aRec", new THREE.Float32BufferAttribute(rec, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
}

// ── Shaders ───────────────────────────────────────────────────────────────────────────

// The rock's light, mostly worked out per vertex (the mesh is dense enough), so the pixel
// does one caustic and one noise: where the beams land (vPool), whether a hole is near (the
// pixel cuts the ragged hole only there), and whether it's the outer shell (sunlit on top).
const ROCK_VERT = /* glsl */ `
attribute float aRec;
uniform vec3 uHole[5];
uniform float uBeam[5];
uniform vec3 uSun;
uniform float uHoleR;
uniform vec3 uPA;
uniform vec3 uAxis;
uniform float uShellR;
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vWorld;
varying float vRec;
varying float vPool;
varying float vHole;
varying float vOuter;
void main() {
  vLocal = position;
  vRec = aRec;
  vec3 n = normalize(normal);
  float pool = 0.0, hole = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 q = position - uHole[i];
    float al = dot(q, uSun);
    float r = length(q - uSun * al);
    if (al < -7.0 && r < uHoleR * 2.2) hole = 1.0;
    float spread = uHoleR * (1.0 + max(al + 12.0, 0.0) * 0.045);
    float inB = (1.0 - smoothstep(spread * 0.5, spread * 1.25, r)) * smoothstep(-13.0, -9.0, al);
    // Inside, a face toward the sun (the floor) takes it; the far side of a wall doesn't.
    pool += uBeam[i] * inB * (0.15 + 0.85 * clamp(-dot(n, uSun), 0.0, 1.0));
  }
  vPool = pool;
  vHole = hole;
  vec3 q = position - uPA;
  float rad = length(q - uAxis * dot(q, uAxis));
  vOuter = smoothstep(uShellR * 0.7, uShellR * 0.9, rad);
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const ROCK_FRAG = /* glsl */ `
${WATER_GLSL}
uniform vec3 uHole[5];
uniform vec3 uSun;
uniform float uHoleR;
uniform vec3 uSunCol;
uniform vec3 uAmb;
uniform vec3 uFill;
uniform vec3 uMouth;
uniform vec3 uAxis;
uniform vec3 uMouthCol;
uniform float uInside;
uniform float uTime;
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vWorld;
varying float vRec;
varying float vPool;
varying float vHole;
varying float vOuter;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Sunlight through moving water: a net of bright lines.
float caustic(vec2 p, float t) {
  float a = sin(p.x * 1.7 + t * 0.9 + sin(p.y * 1.3 - t * 0.7) * 1.4);
  float b = sin(p.y * 1.9 - t * 0.8 + sin(p.x * 1.1 + t * 0.6) * 1.4);
  return pow(1.0 - abs(a * b), 7.0);
}

void main() {
  // The holes in the roof (ragged), cut only where one is near.
  if (vHole > 0.001) {
    for (int i = 0; i < 5; i++) {
      vec3 q = vLocal - uHole[i];
      float al = dot(q, uSun);
      vec3 pp = q - uSun * al;
      float ang = atan(pp.x, pp.z);
      float rr = uHoleR * (1.0 + 0.22 * sin(ang * 3.0 + float(i) * 2.1) + 0.1 * sin(ang * 7.0 + float(i)));
      if (al < -9.5 && length(pp) < rr) discard;
    }
  }
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  float n1 = vnoise(vLocal * 0.42);
  float n2 = vnoise(vLocal * 1.7 + 3.0);
  // Strata: faint bands through the rock, and a grain.
  float band = 0.5 + 0.5 * sin(dot(vLocal, vec3(0.05, 0.9, 0.12)) * 1.3 + n1 * 3.0);
  // Relief: the grain and strata as a height, bent into the normal through screen-space
  // derivatives (the surface-gradient method; no extra lookups).
  {
    float h = n1 * 0.55 + n2 * 0.3 + band * 0.15;
    vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
    float dhx = dFdx(h), dhy = dFdy(h);
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    N = normalize(abs(det) * N - grad * 0.35);
  }
  vec3 alb = mix(vec3(0.08, 0.085, 0.09), vec3(0.27, 0.24, 0.2), n1 * 0.55 + band * 0.25 + n2 * 0.2) * (0.75 + 0.5 * n2);
  // A green film where faces look up.
  alb = mix(alb, vec3(0.06, 0.12, 0.09), smoothstep(0.35, 0.95, N.y) * 0.6 * n1);
  float open = 1.0 - 0.6 * vRec; // recesses darker
  vec3 toCam = cameraPosition - vWorld;
  float dc = length(toCam);
  toCam /= dc;
  // The water's own light (from above), and a soft light from where we are, so the near
  // rock shows its shape.
  vec3 light = uAmb * (0.35 + 0.65 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0)) * open;
  light += uFill * exp(-dc * 0.2) * (0.2 + 0.8 * clamp(dot(N, toCam), 0.0, 1.0)) * open;
  // The beams' pools, with caustics.
  light += uSunCol * vPool * (0.45 + 1.2 * caustic(vLocal.xz * 0.42, uTime));
  light += uSunCol * vPool * 0.06 * open;
  // The open water at the lower mouth lights the rock near it.
  float toM = dot(vLocal - uMouth, uAxis);
  float m = exp(min(toM, 0.0) * 0.22);
  light += uMouthCol * m * (0.3 + 0.7 * clamp(dot(N, -uAxis) * 0.5 + 0.5, 0.0, 1.0));
  // Outside, the shell's top is in the sun.
  light += uSunCol * vOuter * clamp(N.y, 0.0, 1.0) * (0.25 + 0.6 * caustic(vLocal.xz * 0.3, uTime));
  vec3 col = alb * light;
  // The water between: inside the passage it's dim (no sky in it), so far rock darkens
  // rather than fading to the open water's brightness; outside, the usual water.
  vec3 d = vWorld - cameraPosition;
  float dist = length(d);
  vec3 tint = stageWaterTint(d / max(dist, 1e-4), cameraPosition.y) * mix(uInside, 1.0, vOuter);
  col *= exp(-dist * uStageDensity * uStageAbsorb);
  gl_FragColor = vec4(mix(tint, col, stageTransmittance(dist)), 1.0);
}`;

// What reaches the eye of additive light through the water.
const FOG = /* glsl */ `
uniform float uStageDensity;
uniform vec3 uStageAbsorb;
vec3 lightThrough(vec3 wp) {
  float dist = length(wp - cameraPosition);
  return exp(-dist * uStageDensity * uStageAbsorb) * exp(-dist * uStageDensity);
}`;

const BEAM_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying float vH;
varying float vAng;
varying vec3 vFog;
varying float vNear;
${FOG}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  vNear = smoothstep(1.2, 4.5, length(mv.xyz));
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vH = 1.0 - uv.y;
  vAng = uv.x;
  vFog = lightThrough(wp.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uBeam;
uniform float uTime;
uniform float uSeed;
varying vec3 vN;
varying vec3 vV;
varying float vH;
varying float vAng;
varying vec3 vFog;
varying float vNear;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float core = pow(facing, 3.0);
  float fade = smoothstep(0.0, 0.12, vH) * (1.0 - smoothstep(0.5, 1.0, vH));
  float a = vAng * 6.2831853;
  float streak = 0.55 + 0.45 * sin(a * 9.0 + uTime * 0.25 + uSeed) * sin(a * 4.0 - uTime * 0.18 + uSeed * 2.0);
  gl_FragColor = vec4(uColor * uBeam * core * fade * streak * 0.1 * vNear * vFog, 1.0);
}`;

// ── The fish ─────────────────────────────────────────────────────────────────────────

const FISH = 42;
/** A small fish, nose along +x: a spindle body and a forked tail (native units). */
function fishGeometry(): THREE.BufferGeometry {
    const L = 0.95;
    const nose = [0.55 * L, 0, 0], top = [0.05 * L, 0.16 * L, 0], bottom = [0.05 * L, -0.12 * L, 0];
    const left = [0.05 * L, 0.01 * L, 0.07 * L], right = [0.05 * L, 0.01 * L, -0.07 * L];
    const root = [-0.38 * L, 0, 0], tailUp = [-0.62 * L, 0.17 * L, 0], tailDown = [-0.62 * L, -0.15 * L, 0];
    const tris = [
        [nose, top, left], [nose, left, bottom], [nose, right, top], [nose, bottom, right],
        [root, left, top], [root, bottom, left], [root, top, right], [root, right, bottom],
        [root, tailUp, tailDown],
    ];
    const pos: number[] = [];
    for (const t of tris) for (const v of t) pos.push(v[0], v[1], v[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

const FISH_VERT = /* glsl */ `
attribute float aPhase;
attribute float aLit;
uniform float uTime;
varying vec3 vN;
varying vec3 vWorld;
varying float vLit;
varying float vSide;
void main() {
  // The tail sweeps, more toward the back.
  vec3 p = position;
  float back = clamp(-p.x / 0.8, 0.0, 1.0);
  p.z += sin(uTime * 9.0 + aPhase - p.x * 3.0) * 0.16 * back * back;
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vLit = aLit;
  vSide = position.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FISH_FRAG = /* glsl */ `
${WATER_GLSL}
uniform vec3 uSunCol;
uniform float uInside;
varying vec3 vN;
varying vec3 vWorld;
varying float vLit;
varying float vSide;
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorld);
  // Dark back, a paler belly, a silver sheen; a flash where a beam catches it.
  vec3 body = mix(vec3(0.09, 0.12, 0.13), vec3(0.03, 0.045, 0.05), smoothstep(-0.05, 0.12, vSide));
  float sheen = pow(1.0 - abs(dot(N, V)), 2.0);
  vec3 col = body * (0.6 + 0.4 * max(N.y, 0.0)) + vec3(0.35, 0.45, 0.48) * sheen * 0.25;
  col += uSunCol * vLit * (0.06 + 1.2 * pow(max(dot(N, normalize(V + vec3(0.0, 1.0, 0.0))), 0.0), 12.0));
  // The passage's own dim haze (as the rock's), not the open water's brightness.
  vec3 d = vWorld - cameraPosition;
  float dist = length(d);
  vec3 tint = stageWaterTint(d / max(dist, 1e-4), cameraPosition.y) * uInside;
  col *= exp(-dist * uStageDensity * uStageAbsorb);
  gl_FragColor = vec4(mix(tint, col, stageTransmittance(dist)), 1.0);
}`;

function glowTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.4, "rgba(255,255,255,0.4)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

// ── The beat ──────────────────────────────────────────────────────────────────────────

/** Which startup is lit changed: the page's list follows (ui/Jobs.tsx). Chronological
 *  index (0 the oldest … 4 the newest), or -1 for none. */
function announce(i: number) {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("v2:job", { detail: { i } }));
}

export function createCareer(water: WaterUniforms): BeatObject & { pick(ray: THREE.Ray): boolean; select(i: number | null): void } {
    const group = new THREE.Group();
    group.name = "career";
    // Authored in native units relative to AT.career; the scene places the group at
    // AT.career scaled, so this inner group scales the same way about that point.
    const inner = new THREE.Group();
    const K = 6 / 19.55;
    inner.scale.setScalar(K);
    group.add(inner);

    const geo = tunnelGeometry();
    const holes = HOLES.map((s) => axisAt(s, new THREE.Vector3()));
    const mouth = axisAt(S1, new THREE.Vector3());
    const beamLevels = HOLES.map(() => 0);
    const rockU = {
        ...water,
        uHole: { value: holes },
        uBeam: { value: beamLevels },
        uSun: { value: SUN.clone() },
        uHoleR: { value: HOLE_R },
        uSunCol: { value: new THREE.Color(0.85, 1.0, 1.0).multiplyScalar(2.2) },
        uAmb: { value: new THREE.Color(0.1, 0.17, 0.19).multiplyScalar(0.7) },
        uFill: { value: new THREE.Color(0.35, 0.5, 0.52).multiplyScalar(2.6) },
        uInside: { value: 0.28 },
        uPA: { value: axisAt(0, new THREE.Vector3()) },
        uShellR: { value: R0 * SHELL },
        uMouth: { value: mouth },
        uAxis: { value: DIR.clone() },
        uMouthCol: { value: new THREE.Color(0.18, 0.42, 0.52).multiplyScalar(1.3) },
        uTime: { value: 0 },
    };
    const rockMat = new THREE.ShaderMaterial({ uniforms: rockU, vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, side: THREE.DoubleSide });
    const rock = new THREE.Mesh(geo, rockMat);
    inner.add(rock);

    // The beams: open cones from each hole to the floor.
    const beamGeo = new THREE.CylinderGeometry(HOLE_R * 0.95, HOLE_R * 1.7, 24, 28, 1, true);
    const beams = holes.map((h, i) => {
        const u = {
            uColor: { value: new THREE.Color(0.8, 1.0, 1.05) },
            uBeam: { value: 0 },
            uTime: { value: 0 },
            uSeed: { value: i * 1.7 },
            uStageDensity: water.uStageDensity,
            uStageAbsorb: water.uStageAbsorb,
        };
        const mat = new THREE.ShaderMaterial({
            uniforms: u,
            vertexShader: BEAM_VERT,
            fragmentShader: BEAM_FRAG,
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        mat.side = THREE.FrontSide;
        const mesh = new THREE.Mesh(beamGeo, mat);
        // Its axis along the sun, from the roof (12 above the passage's axis) to the floor.
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN.clone().negate());
        mesh.position.copy(h).addScaledVector(SUN, -1);
        mesh.frustumCulled = false;
        inner.add(mesh);
        return { mesh, u, mat };
    });

    // The fish: three loose shoals milling round the middle beams, level in the water, so
    // they're seen side-on as they turn and flash as they cross the light.
    const fishGeo = fishGeometry();
    const phase = new Float32Array(FISH);
    const lit = new Float32Array(FISH);
    const fishGeoI = fishGeo;
    fishGeoI.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    const litAttr = new THREE.InstancedBufferAttribute(lit, 1);
    litAttr.setUsage(THREE.DynamicDrawUsage);
    fishGeoI.setAttribute("aLit", litAttr);
    const fishU = { ...water, uTime: { value: 0 }, uSunCol: rockU.uSunCol, uInside: rockU.uInside };
    const fishMat = new THREE.ShaderMaterial({ uniforms: fishU, vertexShader: FISH_VERT, fragmentShader: FISH_FRAG, side: THREE.DoubleSide });
    const fish = new THREE.InstancedMesh(fishGeoI, fishMat, FISH);
    fish.frustumCulled = false;
    inner.add(fish);
    const ALONG = new THREE.Vector3(DIR.x, 0, DIR.z).normalize(); // level, down the passage
    const school = Array.from({ length: FISH }, (_, i) => {
        const shoal = i % 3;
        const r = (k: number) => {
            const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
            return x - Math.floor(x);
        };
        phase[i] = r(1) * 6.28;
        return {
            hole: [1, 2, 3][shoal],
            th: r(2) * 1.6 + shoal * 2.1, // a shoal bunched on part of its circle
            rad: 2.6 + r(3) * 2.6,
            h: (r(4) - 0.5) * 3 + [1.5, -1, 0.5][shoal],
            spin: (shoal === 1 ? -1 : 1) * (0.28 + r(5) * 0.06),
            wob: r(6) * 6.28,
        };
    });
    const fp = new THREE.Vector3(), fq = new THREE.Vector3(), fdir = new THREE.Vector3();
    const fm = new THREE.Matrix4(), fquat = new THREE.Quaternion(), fscale = new THREE.Vector3(), fx = new THREE.Vector3(1, 0, 0);

    // The open water beyond the lower mouth: a soft glow filling it.
    const glow = glowTexture();
    const mouthMat = new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(0.25, 0.55, 0.65).multiplyScalar(0.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mouthGlow = new THREE.Sprite(mouthMat);
    mouthGlow.position.copy(mouth).addScaledVector(DIR, 6);
    mouthGlow.scale.setScalar(R0 * 1.8);
    inner.add(mouthGlow);

    const seconds = AUTO[5];
    let picked = -1;
    let pickedAt = 0;
    let nowT = 0;
    let announced = -2;
    const choose = (i: number | null) => {
        picked = i ?? -1;
        pickedAt = nowT;
    };

    // Picking a beam: the ray's nearest pass to each beam's axis.
    const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), onRay = new THREE.Vector3(), onSeg = new THREE.Vector3();
    const center = axisAt(26, new THREE.Vector3());
    const tmp = new THREE.Vector3();
    return {
        group,
        fixed: true,
        pick(r) {
            let best = -1;
            let bestD = Infinity;
            group.updateWorldMatrix(true, true);
            holes.forEach((h, i) => {
                if (beamLevels[i] < 0.3) return;
                inner.localToWorld(a0.copy(h).addScaledVector(SUN, -12));
                inner.localToWorld(a1.copy(h).addScaledVector(SUN, 10));
                const d2 = r.distanceSqToSegment(a0, a1, onRay, onSeg);
                const reach = HOLE_R * K * 1.5;
                const along = onRay.sub(r.origin).length();
                if (d2 < reach * reach && along < bestD) {
                    bestD = along;
                    best = i;
                }
            });
            if (best < 0) return false;
            choose(best);
            return true;
        },
        select(i) {
            choose(i);
        },
        update(progress, time) {
            nowT = time;
            const t = clock(progress);
            if (t < 0.04) picked = -1;
            let seq = -1;
            for (let i = 0; i < CAREER.light.length; i++) if (t >= CAREER.light[i]) seq = i;
            const shown = picked >= 0 ? picked : seq;
            if (shown !== announced) {
                announced = shown;
                announce(shown);
            }
            rockU.uTime.value = time;
            fishU.uTime.value = time;
            school.forEach((f, i) => {
                // Round its beam, level, breathing in and out a little.
                const a = f.th + time * f.spin;
                const rad = f.rad * (1 + 0.15 * Math.sin(time * 0.5 + f.wob));
                fp.copy(holes[f.hole]) // (on the passage's axis, under its hole)
                    .addScaledVector(SIDE, Math.cos(a) * rad)
                    .addScaledVector(ALONG, Math.sin(a) * rad);
                fp.y += f.h + Math.sin(time * 0.8 + f.wob) * 0.35;
                // Facing along its circle, weaving a little.
                const turn = Math.sign(f.spin);
                fdir.copy(SIDE).multiplyScalar(-Math.sin(a) * turn).addScaledVector(ALONG, Math.cos(a) * turn);
                fdir.addScaledVector(SIDE, Math.sin(time * 1.7 + f.wob) * 0.12).normalize();
                fquat.setFromUnitVectors(fx, fdir);
                fscale.setScalar(1);
                fm.compose(fp, fquat, fscale);
                fish.setMatrixAt(i, fm);
                // A beam's light where it crosses one.
                let l = 0;
                for (let k = 0; k < holes.length; k++) {
                    fq.copy(fp).sub(holes[k]);
                    const along = fq.dot(SUN);
                    const perp = fq.addScaledVector(SUN, -along).length();
                    l = Math.max(l, beamLevels[k] * Math.exp(-(perp * perp) / (HOLE_R * HOLE_R * 0.7)));
                }
                lit[i] = l;
            });
            fish.instanceMatrix.needsUpdate = true;
            litAttr.needsUpdate = true;
            for (let i = 0; i < HOLES.length; i++) {
                // The sun breaks through: a quick bloom over half a second, then it holds.
                const since = (t - CAREER.light[i]) * seconds;
                let b = since <= 0 ? 0 : smooth01(since / 0.5) * (1 + 0.6 * Math.exp(-Math.pow((since - 0.45) / 0.3, 2)));
                // Picked (or its row): it flares again.
                if (picked === i) b += 0.9 * Math.exp(-Math.pow((time - pickedAt - 0.35) / 0.45, 2));
                // And a slow shimmer, as the surface far above moves.
                b *= 0.92 + 0.08 * Math.sin(time * 0.7 + i * 1.9);
                beamLevels[i] = b;
                beams[i].u.uBeam.value = b;
                beams[i].u.uTime.value = time;
            }
        },
        focus(out) {
            return inner.localToWorld((out ?? tmp).copy(center));
        },
        dispose() {
            geo.dispose();
            rockMat.dispose();
            beamGeo.dispose();
            for (const b of beams) b.mat.dispose();
            glow.dispose();
            mouthMat.dispose();
            fishGeo.dispose();
            fishMat.dispose();
        },
    };
}
