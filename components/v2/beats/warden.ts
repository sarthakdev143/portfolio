// components/v2/beats/warden.ts
// Beat 6, Toolwarden: "A firewall that stops AI tools turning on you."
//
// A dark eel glides in from the right, out of the black, making for the middle. As the
// visitor scrolls, a ward of gold light draws itself outward from the centre: a fine
// hexagonal lattice on a shallow dome, its lines growing out of one point, closed at the
// end by a rim that sweeps round it. When the rim closes the ward fires (a ripple of light
// runs out across it) and the eel flinches, whips round and flees back into the dark.
//
// Two draw calls, both driven only by uniforms (nothing is rebuilt per frame):
//   the eel:  one tube, built straight along +x at load; the vertex shader lays it along a
//             swimming path (in, a U-turn, back out) with a travelling wave on top, so it
//             undulates with no CPU work. Its position is a pure function of progress
//             (scrubbable both ways); time only drives the wave.
//   the ward: one shallow disc, drawn additively; the lattice, its growth, the rim and the
//             ripple are all computed per pixel from the disc's own flat coordinates.
//
// The group's origin is the ward's centre. The trident is not part of this module: the
// scene stands it beside the ward as its lamp.
import * as THREE from "three";
import { injectAt, injectWaterFog, WATER_GLSL, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { clock, ease, WARD } from "./timing";

// ── Tunables ─────────────────────────────────────────────────────────────────────────

/** Snout to tail tip, stage units. */
const EEL_LEN = 4.4;
/** Cross-sections along the body (dense enough for the U-turn's 0.5 radius). */
const EEL_RINGS = 136;
/** Around the body: a multiple of 4, so the back's and belly's ridge crests are sampled. */
const EEL_SIDES = 24;

/** The ward's radius (2.6 across) and how far its dome bows out toward the eel. */
const WARD_R = 1.3;
const WARD_SAG = 0.16;
/** The ward turns its face about 26 degrees toward the eel (+x): square-on to the eel it
 *  would be edge-on to the camera. What the camera sees is this plus the camera's own
 *  angle round to -x (beat 6's shot sits ~19 degrees left, so ~45 degrees all told: an
 *  oval that still reads as a disc). Keep the sum under ~50 degrees. */
const WARD_YAW = 0.45;
/** Hex lattice: centre-to-centre spacing (= across the flats), and half a line's width. */
const CELL = 0.3;
const HALF_LINE = 0.0065;

/** The eel's path (group space). In along a straight line, a U-turn up and toward the
 *  camera, then back out above its way in. Arc length is exact on every piece, so the
 *  body never stretches. */
const TURN_AT = new THREE.Vector3(1.25, 0.0, 0.55); // where the turn begins: ~1.2 in front of the ward's face
const TURN_R = 0.5;
const APPROACH = 7.0; // path length before the turn (the path starts off to the right, in the dark)
const DIR_IN = new THREE.Vector3(-1, -0.04, -0.2).normalize();
// The turn's plane: mostly toward the camera, a little up, so the eel yaws round (its
// back stays up) and the hairpin reads from the front.
const TURN_W = (() => {
    const w = new THREE.Vector3(0, 0.5, 1);
    return w.addScaledVector(DIR_IN, -w.dot(DIR_IN)).normalize();
})();
/** Where the snout is on the path at progress 0, and how far it travels in each phase. */
const HEAD_START = APPROACH - 3.0; // the snout at x ≈ 4.2: just inside the right of beat 6's frame
const HESITATE = 0.15; // it stops this short of the turn while the ward closes
const FLEE = 6.6;

/** The visitor (pointer()). While the ward is still forming the eel is curious: its snout
 *  swings up to LOOK_MAX toward the cursor (all of that once the cursor is ~LOOK_REACH
 *  away from it), turning lazily (LOOK_RATE per second); the body stays on its route.
 *  Over the ward, rings of light run out across the lattice from the cursor; the touch
 *  eases in and out at HOVER_RATE per second and its centre follows at FOLLOW_RATE. */
const LOOK_MAX = 0.16;
const LOOK_REACH = 1.0;
const LOOK_RATE = 2.5;
const HOVER_RATE = 4;
const FOLLOW_RATE = 10;

// ── Helpers ──────────────────────────────────────────────────────────────────────────

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
const glslVec3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;
const glslFloat = (x: number) => x.toFixed(5);

// Seeded randomness (as tablet.ts), so the skin is the same on every visit.
function rng(seed: number) {
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
}

/** Value noise on a gx × gy lattice that wraps, so a texture made from it tiles. Sample
 *  with x in [0, gx), y in [0, gy). */
function tileNoise(r: () => number, gx: number, gy: number) {
    const grid = new Float32Array(gx * gy);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    const at = (a: number, b: number) => grid[(((b % gy) + gy) % gy) * gx + (((a % gx) + gx) % gx)];
    return (x: number, y: number) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
}

// ── The eel's body ───────────────────────────────────────────────────────────────────

/** The body's cross-section at s (distance from the snout): half-height, half-width, and
 *  the soft dorsal and anal fin ridges. A moray-like build: a blunt rounded snout, a heavy
 *  neck behind the head, a long taper into a tall, thin, leaf-shaped tail. */
function eelSection(s: number) {
    const snout = Math.sqrt(smooth(0, 0.34, s));
    const tail = 1 - smooth(1.0, EEL_LEN, s);
    const tip = Math.sqrt(1 - smooth(EEL_LEN - 0.14, EEL_LEN, s));
    const neck = 1 + 0.1 * Math.exp(-(((s - 0.6) / 0.32) ** 2));
    const r = 0.15 * snout * neck * (0.16 + 0.84 * Math.pow(tail, 0.9)) * tip;
    return {
        hy: r * (1.0 + 0.5 * (1 - tail)), // the tail is taller than it is wide
        hz: r * (0.86 - 0.5 * (1 - tail)),
        dorsal: 0.05 * smooth(0.45, 1.3, s) * tip,
        ventral: 0.04 * smooth(1.9, 2.7, s) * tip,
    };
}

/** A point on the straight body: x along it, y up (the back), z the flank. phi = 0 is the
 *  +z flank, +pi/2 the back. */
function eelSurface(s: number, phi: number, out: THREE.Vector3) {
    const c = eelSection(s);
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const up = Math.max(sp, 0), dn = Math.max(-sp, 0);
    return out.set(s, c.hy * sp + c.dorsal * up ** 8 - c.ventral * dn ** 8, c.hz * cp);
}

/** The straight tube. Normals come from the surface's own derivatives (no seam crease, and
 *  correct at the two poles); uv = (along, around), with the seam on the belly. */
function buildEel(): THREE.BufferGeometry {
    const cols = EEL_SIDES + 1;
    const count = (EEL_RINGS + 1) * cols;
    const pos = new Float32Array(count * 3);
    const nrm = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    const ds = new THREE.Vector3(), dp = new THREE.Vector3(), n = new THREE.Vector3();
    const eps = 1e-3;
    for (let i = 0; i <= EEL_RINGS; i++) {
        // Rings crowd toward the head, where the profile turns fastest (snout, eye).
        const s = EEL_LEN * Math.pow(i / EEL_RINGS, 1.2);
        for (let j = 0; j <= EEL_SIDES; j++) {
            const phi = -Math.PI / 2 + (2 * Math.PI * j) / EEL_SIDES;
            const k = i * cols + j;
            eelSurface(s, phi, p);
            ds.subVectors(eelSurface(s + eps, phi, a), eelSurface(s - eps, phi, b));
            dp.subVectors(eelSurface(s, phi + eps, a), eelSurface(s, phi - eps, b));
            n.crossVectors(ds, dp);
            // The snout and tail tips are true poles (zero radius): point straight out along
            // the body. (Test the ring, not the cross product's length: that is tiny on the
            // thin rings next to the poles too, but still a good direction there.)
            if (i === 0 || i === EEL_RINGS) n.set(i === 0 ? -1 : 1, 0, 0);
            else {
                n.normalize();
                if (n.y * p.y + n.z * p.z < 0) n.negate();
            }
            pos.set([p.x, p.y, p.z], k * 3);
            nrm.set([n.x, n.y, n.z], k * 3);
            uv.set([s / EEL_LEN, j / EEL_SIDES], k * 2);
        }
    }
    const index: number[] = [];
    for (let i = 0; i < EEL_RINGS; i++)
        for (let j = 0; j < EEL_SIDES; j++) {
            const q = i * cols + j, r = q + cols;
            index.push(q, r, q + 1, q + 1, r, r + 1);
        }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    return geo;
}

/** Skin: R a fine net of creases between plump cells (a moray's wrinkled hide) for the
 *  bump, G a broad mottling for the albedo. 512 along × 64 around; tiles around the body. */
function bakeSkin(): THREE.DataTexture {
    const W = 512, H = 64;
    const r = rng(41);
    const net = tileNoise(r, 64, 12), fine = tileNoise(r, 128, 24);
    const mot = tileNoise(r, 20, 4), mot2 = tileNoise(r, 44, 8);
    const ridge = (v: number) => 1 - Math.abs(2 * v - 1);
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const fx = x / W, fy = y / H;
            const a = ridge(net(fx * 64, fy * 12)) ** 4;
            const b = ridge(fine(fx * 128, fy * 24)) ** 4;
            const h = 0.62 - 0.3 * a - 0.14 * b;
            const m = 0.5 + 0.9 * (mot(fx * 20, fy * 4) * 0.65 + mot2(fx * 44, fy * 8) * 0.35 - 0.5);
            const i = (y * W + x) * 4;
            data[i] = clamp01(h) * 255;
            data[i + 1] = clamp01(m) * 255;
            data[i + 2] = 0;
            data[i + 3] = 255;
        }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

/** The CPU's copy of the shader's eelPath() (less the small S in height): where the snout
 *  is and which way the route runs there, so the head can be turned toward the visitor. */
function routeAt(sg: number, pos: THREE.Vector3, tng: THREE.Vector3) {
    const a = sg - APPROACH;
    const arc = Math.PI * TURN_R;
    if (a < 0) {
        tng.copy(DIR_IN);
        return pos.copy(TURN_AT).addScaledVector(DIR_IN, a);
    }
    if (a < arc) {
        const t = a / TURN_R;
        tng.copy(TURN_W).multiplyScalar(Math.sin(t)).addScaledVector(DIR_IN, Math.cos(t));
        return pos.copy(TURN_AT).addScaledVector(TURN_W, TURN_R * (1 - Math.cos(t))).addScaledVector(DIR_IN, TURN_R * Math.sin(t));
    }
    tng.copy(DIR_IN).negate();
    return pos.copy(TURN_AT).addScaledVector(TURN_W, 2 * TURN_R).addScaledVector(DIR_IN, -(a - arc));
}

// The swimming spine, in the vertex shader. eelPath() is the route by arc length (a line,
// a half circle, a line), with its tangent; eelSpine() is the body's centre at distance s
// behind the snout: on the route, plus the travelling wave across it.
const EEL_VERT_DECLS = /* glsl */ `
uniform float uEelHead;     // arc length along the route where the snout is
uniform float uEelFlinch;   // 0-1: the startle (a harder, faster-looking thrash)
uniform float uEelTime;
uniform float uEelPresence; // 0-1: how much of the eel is out of the dark overall
uniform vec3 uEelLook;      // where the snout leans (toward the visitor), group space, eased on the CPU
varying vec3 vEel;        // x: distance from the snout, y: around the body (0-1), z: presence
varying vec3 vEelToWard;    // view space: from the skin to the ward's centre

const vec3 EEL_TURN_AT = ${glslVec3(TURN_AT)};
const vec3 EEL_IN = ${glslVec3(DIR_IN)};
const vec3 EEL_W = ${glslVec3(TURN_W)};
const float EEL_TURN_R = ${glslFloat(TURN_R)};
const float EEL_APPROACH = ${glslFloat(APPROACH)};
const float EEL_LEN = ${glslFloat(EEL_LEN)};

vec3 eelPath(float sg, out vec3 tng) {
  float a = sg - EEL_APPROACH;
  if (a < 0.0) {
    // The way in, with a slow S in height that dies away before the turn (value and slope
    // both reach zero there, so the join is smooth).
    tng = EEL_IN;
    vec3 p = EEL_TURN_AT + EEL_IN * a;
    p.y += 0.14 * sin(a * 1.9 + 0.5) * smoothstep(0.0, 1.4, -a);
    return p;
  }
  float arc = 3.14159265 * EEL_TURN_R;
  if (a < arc) {
    float t = a / EEL_TURN_R;
    tng = EEL_W * sin(t) + EEL_IN * cos(t);
    return EEL_TURN_AT + EEL_W * (EEL_TURN_R * (1.0 - cos(t))) + EEL_IN * (EEL_TURN_R * sin(t));
  }
  float c = a - arc;
  tng = -EEL_IN;
  vec3 p = EEL_TURN_AT + EEL_W * (2.0 * EEL_TURN_R) - EEL_IN * c;
  p.y += 0.1 * sin(c * 1.6) * smoothstep(0.0, 1.4, c);
  return p;
}

vec3 eelSpine(float s) {
  vec3 tng;
  vec3 c = eelPath(uEelHead - s, tng);
  // The route never runs vertical (the turn is tilted at most ~27 degrees), so this side
  // vector is always well defined.
  vec3 side = normalize(cross(tng, vec3(0.0, 1.0, 0.0)));
  // Anguilliform swimming: a wave runs down the body, small at the head, wide at the tail.
  // (s dips just below 0 at the snout, where the frame is sampled ahead of it: pow() of
  // a negative is undefined in GLSL.)
  float u = max(s, 0.0) / EEL_LEN;
  float amp = (0.02 + 0.11 * pow(u, 1.4)) * (1.0 + 1.5 * uEelFlinch);
  float ph = 2.73 * s - uEelTime * 2.1;
  c += side * (amp * sin(ph));
  c.y += 0.45 * amp * sin(ph - 1.2);
  // Curiosity: the head leans toward the visitor, the neck bending to it and the body
  // behind staying on the route. The frame is taken from this spine, so the head turns.
  c += uEelLook * (1.0 - smoothstep(0.0, 1.0, s));
  return c;
}`;

// Run right after beginnormal_vertex (which is before begin_vertex): the spine's frame
// both bends the normal and places the vertex, so the lighting follows the swimming body.
const EEL_VERT_BEND = /* glsl */ `
float eelS = position.x;
vec3 eelC = eelSpine(eelS);
vec3 eelT = normalize(eelSpine(eelS + 0.03) - eelSpine(eelS - 0.03)); // toward the tail
vec3 eelB = normalize(cross(eelT, vec3(0.0, 1.0, 0.0)));                // the flank
vec3 eelN = cross(eelB, eelT);                                          // the back (stays up)
vec3 eelP = eelC + eelN * position.y + eelB * position.z;
objectNormal = normalize(eelT * objectNormal.x + eelN * objectNormal.y + eelB * objectNormal.z);
// Out of the black: far to the right the body dissolves into the water.
vEel = vec3(eelS, uv.y, uEelPresence * (1.0 - smoothstep(3.2, 7.0, eelC.x)));`;

const EEL_FRAG_DECLS = /* glsl */ `
uniform float uEelWard;   // how strongly the ward's light falls on the eel
uniform vec3 uEelGold;
uniform vec3 uEelRim;
varying vec3 vEel;
varying vec3 vEelToWard;`;

const EEL_FRAG_COLOR = /* glsl */ `
float eelPhi = 6.2831853 * vEel.y - 1.5707963; // 0: the +z flank, pi/2: the back
float eelUp = sin(eelPhi);
float eelFlank = abs(cos(eelPhi));              // either flank: whichever faces the camera
// Mottled, a little paler on the belly (countershading).
float eelMottle = texture2D(bumpMap, vBumpMapUv).g;
diffuseColor.rgb *= (0.7 + 0.6 * eelMottle) * (1.0 + 1.3 * smoothstep(0.2, 0.9, -eelUp));
// The mouth: a dark seam along the snout, on both flanks.
float eelMq = (eelUp + 0.2) / 0.05;
float eelMouth = exp(-eelMq * eelMq) * smoothstep(0.4, 0.7, eelFlank)
               * smoothstep(0.015, 0.05, vEel.x) * (1.0 - smoothstep(0.22, 0.34, vEel.x));
diffuseColor.rgb *= 1.0 - 0.9 * eelMouth;`;

const EEL_FRAG_EMISSIVE = /* glsl */ `
vec3 eelV = normalize(vViewPosition);
float eelNV = clamp(dot(normal, eelV), 0.0, 1.0);
// A thin cool rim along the back (kept low: it should read, not bloom).
totalEmissiveRadiance += uEelRim * (pow(1.0 - eelNV, 2.0) * smoothstep(0.15, 0.95, eelUp));
// One faint eye, on the flank that faces us.
float eelEs = (vEel.x - 0.17) / 0.022;
float eelEa = (eelUp - 0.41) / 0.15;
totalEmissiveRadiance += vec3(0.55, 0.82, 0.88) * (4.0 * exp(-(eelEs * eelEs + eelEa * eelEa)) * smoothstep(0.5, 0.8, eelFlank));
// The ward's gold on whatever faces it: a warm wash and a wet sheen, falling off with
// distance from its centre. This is what shows the black eel at the key moment.
float eelWd = length(vEelToWard);
vec3 eelL = vEelToWard / max(eelWd, 1e-3);
float eelAtt = uEelWard / (1.0 + 0.8 * eelWd * eelWd);
float eelLam = max(dot(normal, eelL), 0.0);
float eelSpec = pow(max(dot(reflect(-eelV, normal), eelL), 0.0), 16.0);
totalEmissiveRadiance += uEelGold * (eelAtt * (1.0 - 0.8 * eelMouth) * (eelLam * (diffuseColor.rgb * 4.0 + 0.012) + eelSpec * 0.4));`;

// After the water fog, before the (no-op here) tone mapping: away from the ward the eel
// becomes exactly the open water behind it, so it emerges and leaves with no edge.
const EEL_FRAG_FADE = /* glsl */ `
gl_FragColor.rgb = mix(stageWaterTint(normalize(vStageWorld - cameraPosition), cameraPosition.y), gl_FragColor.rgb, vEel.z);`;

// ── The ward ─────────────────────────────────────────────────────────────────────────

/** A disc bowed into a shallow dome toward its front (+z, toward the eel), carrying its
 *  flat coordinates (aDisc) for the pattern. It reaches a little past the rim so the rim
 *  line has room. */
function buildWard(): THREE.BufferGeometry {
    const rings = 14, seg = 72, rMax = WARD_R + 0.12;
    const pos: number[] = [0, 0, WARD_SAG];
    const disc: number[] = [0, 0];
    for (let i = 1; i <= rings; i++) {
        const r = (i / rings) * rMax;
        const z = WARD_SAG * (1 - (r / rMax) ** 2);
        for (let j = 0; j < seg; j++) {
            const a = (j / seg) * Math.PI * 2;
            const x = Math.cos(a) * r, y = Math.sin(a) * r;
            pos.push(x, y, z);
            disc.push(x, y);
        }
    }
    const index: number[] = [];
    for (let j = 0; j < seg; j++) index.push(0, 1 + j, 1 + ((j + 1) % seg));
    for (let i = 1; i < rings; i++) {
        const a0 = 1 + (i - 1) * seg, b0 = 1 + i * seg;
        for (let j = 0; j < seg; j++) {
            const j1 = (j + 1) % seg;
            index.push(a0 + j, b0 + j, a0 + j1, a0 + j1, b0 + j, b0 + j1);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aDisc", new THREE.Float32BufferAttribute(disc, 2));
    geo.setIndex(index);
    return geo;
}

const WARD_VERT = /* glsl */ `
${WATER_GLSL}
attribute vec2 aDisc;
varying vec2 vDisc;
varying vec3 vAtten;
void main() {
  vDisc = aDisc;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float dist = length(wp.xyz - cameraPosition);
  // Its light reaches the eye through the water: dimmed with distance, red first (the
  // same loss stageWaterFog applies to a lit surface).
  vAtten = stageTransmittance(dist) * exp(-dist * uStageDensity * uStageAbsorb);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WARD_FRAG = /* glsl */ `
uniform vec3 uGold;
uniform float uGrow;   // world radius the light has run out to along the lines
uniform float uRing;   // 0-1: how far the rim has swept round (from the eel's side)
uniform float uPulseR; // radius of the ripple when the ward fires
uniform float uPulseA; // its strength
uniform float uGlow;
uniform float uTime;
uniform vec3 uHover;   // xy: where the visitor's ray meets the ward (disc space), z: how much
varying vec2 vDisc;
varying vec3 vAtten;

const float CELL = ${glslFloat(CELL)};
const float HALF_LINE = ${glslFloat(HALF_LINE)};
const float RIM = ${glslFloat(WARD_R)};
const float HALF_EDGE = 0.28867513;          // half a hex edge, lattice units (inradius 0.5)
const vec2 VERTEX = vec2(0.0, 0.57735027);   // the lattice vertex placed at the centre
const vec2 HEX = vec2(1.0, 1.7320508);

float wardHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// A line of half-width hw about d = 0, antialiased and never thinner than about a pixel:
// a line that would be thinner widens and dims to match, so it holds steady at a low
// render scale instead of breaking up.
float wardLine(float d, float hw) {
  float fw = max(fwidth(d), 1e-5);
  float w = max(hw, 0.75 * fw);
  return (1.0 - smoothstep(w, w + fw, d)) * (hw / w);
}

void main() {
  vec2 p = vDisc;
  float r = length(p);

  // The lattice (pointy-top hexagons, a vertex at the centre so the first three lines grow
  // out of one point): find the nearest cell, then the nearest of its six edges.
  vec2 q = p / CELL + VERTEX;
  vec4 hc = floor(vec4(q, q - vec2(0.5, 1.0)) / HEX.xyxy) + 0.5;
  vec2 la = q - hc.xy * HEX;
  vec2 lb = q - (hc.zw + 0.5) * HEX;
  bool inA = dot(la, la) < dot(lb, lb);
  vec2 l = inA ? la : lb;
  vec2 c = inA ? hc.xy * HEX : (hc.zw + 0.5) * HEX;
  // (atan(0, 0) is undefined, and one NaN here would smear through the bloom: nudge x.)
  float th = floor(atan(l.y, l.x + 1e-6) / 1.0471976 + 0.5) * 1.0471976;
  vec2 n = vec2(cos(th), sin(th));
  vec2 t = vec2(-n.y, n.x);
  float dEdge = 0.5 - dot(l, n);
  float along = dot(l, t);
  vec2 mid = c + 0.5 * n; // the edge's midpoint: the same point from either cell

  // Light runs out from the centre along the lines. A point on an edge lights when the
  // front, coming in through the nearer of the edge's two ends, reaches it, so each line
  // draws itself outward. A small per-edge delay keeps the front from being a circle.
  float r1 = length(mid + t * HALF_EDGE - VERTEX);
  float r2 = length(mid - t * HALF_EDGE - VERTEX);
  float delay = wardHash(floor(mid * 4.0 + 0.5)) * 0.12;
  float arrive = min(r1 + HALF_EDGE - along, r2 + HALF_EDGE + along) * CELL + delay;
  float since = uGrow - arrive;
  float drawn = smoothstep(0.0, 0.03, since);
  float fresh = drawn * exp(-max(since, 0.0) / 0.1); // just-drawn line runs hotter, then settles
  float lat = wardLine(dEdge, HALF_LINE / CELL) * (1.0 - smoothstep(RIM - 0.075, RIM - 0.04, r));

  // The rim: sweeps round from the eel's side (+x) both ways and closes on the far side.
  float side = abs(atan(p.y, p.x + 1e-6)) / 3.14159265;
  float ringSince = uRing - side;
  float ringDrawn = smoothstep(0.0, 0.02, ringSince);
  float ringFresh = ringDrawn * exp(-max(ringSince, 0.0) / 0.06) * (1.0 - smoothstep(0.9, 1.0, uRing));
  float rim = wardLine(abs(r - RIM), 0.011) + 0.35 * wardLine(abs(r - RIM - 0.055), 0.005);

  // A faint film of light inside what has formed; the ripple when it fires; a slow hum.
  float film = 0.02 * (1.0 - smoothstep(uGrow - 0.45, uGrow, r)) * (1.0 - smoothstep(RIM - 0.03, RIM + 0.01, r));
  float pq = (r - uPulseR) / 0.16;
  float pulse = uPulseA * exp(-pq * pq);
  float hum = 0.84 + 0.16 * sin(r * 8.0 - uTime * 1.7);

  // The visitor's touch: soft rings of light run out across what has formed from where
  // the pointer meets it, for as long as it stays: a steady travelling wave (~0.25 units a
  // second, ~0.5 apart), never a flash. It only brightens lines already drawn.
  float hd = length(p - uHover.xy);
  float hRing = 0.5 + 0.5 * sin(hd * 13.0 - uTime * 3.2);
  float touch = uHover.z * exp(-hd * 1.8) * (0.45 + 1.8 * hRing * hRing * hRing);

  vec3 hot = vec3(1.0, 0.86, 0.64);
  vec3 col = uGold * (lat * drawn * hum * (2.2 + 5.0 * pulse) * (1.0 + 3.2 * touch)
                      + rim * ringDrawn * (3.0 + 4.0 * pulse) * (1.0 + 1.8 * touch)
                      + film * (1.0 + 10.0 * pulse + 14.0 * touch))
           + hot * (lat * fresh * 3.5 + rim * ringFresh * 4.0);
  gl_FragColor = vec4(col * (uGlow * vAtten), 1.0);
}`;

// ── The beat object ──────────────────────────────────────────────────────────────────

export function createWarden(water: WaterUniforms, envMap: THREE.Texture | null): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void } {
    const group = new THREE.Group();
    const gold = new THREE.Color("#ffc476");

    // The eel.
    const eelGeo = buildEel();
    const skin = bakeSkin();
    const eelU = {
        uEelHead: { value: HEAD_START },
        uEelFlinch: { value: 0 },
        uEelTime: { value: 0 },
        uEelPresence: { value: 1 },
        uEelLook: { value: new THREE.Vector3() },
        uEelWard: { value: 0 },
        uEelGold: { value: gold },
        // Pale teal, scene-linear, ~0.4: a thin line on the back that stays under the bloom.
        uEelRim: { value: new THREE.Color().setRGB(0.55, 1.25, 1.4, THREE.LinearSRGBColorSpace) },
    };
    // Near-black, wet (lowish roughness), a little of the environment in its sheen.
    const eelMat = new THREE.MeshStandardMaterial({ color: "#1a2a2e", roughness: 0.32, metalness: 0, envMap, envMapIntensity: 0.9, bumpMap: skin, bumpScale: 0.8 });
    eelMat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, eelU);
        injectWaterFog(shader, water);
        let v = shader.vertexShader;
        v = injectAt(v, "#include <common>", EEL_VERT_DECLS);
        v = injectAt(v, "#include <beginnormal_vertex>", EEL_VERT_BEND);
        v = injectAt(v, "#include <begin_vertex>", "transformed = eelP;");
        v = injectAt(v, "#include <project_vertex>", "vEelToWard = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz - mvPosition.xyz;");
        shader.vertexShader = v;
        let f = shader.fragmentShader;
        f = injectAt(f, "#include <common>", EEL_FRAG_DECLS);
        f = injectAt(f, "#include <color_fragment>", EEL_FRAG_COLOR);
        f = injectAt(f, "#include <emissivemap_fragment>", EEL_FRAG_EMISSIVE);
        f = injectAt(f, "#include <tonemapping_fragment>", EEL_FRAG_FADE, "before");
        shader.fragmentShader = f;
    };
    eelMat.customProgramCacheKey = () => "v2-warden-eel";
    const eel = new THREE.Mesh(eelGeo, eelMat);
    // The shader moves every vertex: the geometry's own bounds mean nothing.
    eel.frustumCulled = false;
    group.add(eel);

    // The ward.
    const wardGeo = buildWard();
    const wardU = {
        uGold: { value: gold },
        uGrow: { value: 0 },
        uRing: { value: 0 },
        uPulseR: { value: -1 },
        uPulseA: { value: 0 },
        uGlow: { value: 1 },
        uTime: { value: 0 },
        uHover: { value: new THREE.Vector3() },
    };
    const wardMat = new THREE.ShaderMaterial({
        uniforms: { ...water, ...wardU },
        vertexShader: WARD_VERT,
        fragmentShader: WARD_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        // three draws a transparent double-sided material twice (back faces, then front)
        // to sort them; added light doesn't care about order, so one pass, one draw call.
        forceSinglePass: true,
    });
    const ward = new THREE.Mesh(wardGeo, wardMat);
    ward.rotation.y = WARD_YAW;
    group.add(ward);

    const turnLen = HESITATE + Math.PI * TURN_R + 0.6; // past the turn, a little way out

    // The visitor: pointer() only records the ray; update() eases toward it (it knows the
    // time step and where the eel is). All scratch objects are made once, here.
    const rayW = new THREE.Ray();
    const rayL = new THREE.Ray();
    const inv = new THREE.Matrix4();
    const head = new THREE.Vector3(), route = new THREE.Vector3(), aim = new THREE.Vector3();
    const look = eelU.uEelLook.value;
    const hover = wardU.uHover.value;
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
            // The beat's own clock (timing.ts WARD: even in time), each phase eased on it.
            const p = clock(clamp01(progress));
            // A time step for the easing (clamped: the beat may have been off screen).
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;

            // The ward: the lattice draws out from the trident's head to the rim, the rim
            // sweeps round and closes, then it fires: a ripple runs out and it brightens.
            const fire = WARD.fire;
            const grow = ease(WARD.grow[0], WARD.grow[1], p);
            const pulse = ease(fire, fire + 0.04, p) * (1 - ease(fire + 0.12, fire + 0.24, p));
            const glow = 1 + 0.3 * ease(fire + 0.01, fire + 0.16, p);
            wardU.uGrow.value = (WARD_R + 0.45) * grow;
            wardU.uRing.value = ease(WARD.rim[0], WARD.rim[1], p);
            wardU.uPulseR.value = -0.3 + (WARD_R + 0.9) * ease(fire + 0.01, fire + 0.2, p);
            wardU.uPulseA.value = pulse;
            wardU.uGlow.value = glow;
            wardU.uTime.value = time;

            // The eel: glides in from rest, slowing as the ward forms, waits, then as the
            // ward fires whips round the U-turn and flees out to the right. A sum of eased
            // steps: continuous, and the same both ways.
            const approach = 1 - Math.pow(1 - ease(0, fire - 0.02, p), 1.6);
            const turn = ease(WARD.turn[0], WARD.turn[1], p);
            const flee = ease(WARD.flee[0], WARD.flee[1], p);
            eelU.uEelHead.value = HEAD_START + (APPROACH - HESITATE - HEAD_START) * approach + turnLen * turn + FLEE * flee;
            eelU.uEelFlinch.value = ease(fire - 0.01, fire + 0.05, p) * (1 - ease(fire + 0.1, fire + 0.25, p));
            eelU.uEelPresence.value = 1 - 0.6 * flee;
            eelU.uEelWard.value = 0.9 * grow * glow * (1 + 1.5 * pulse);
            eelU.uEelTime.value = time;

            // Curiosity, until the ward is nearly closed: the snout leans toward the nearest
            // point of the visitor's ray, across the route only (it turns, it doesn't lunge).
            // Group space: the eel mesh sits at the group's origin, unrotated.
            const curious = hasRay ? strength * (1 - ease(WARD.rim[0] + 0.1, fire, p)) : 0;
            aim.set(0, 0, 0);
            if (curious > 0) {
                routeAt(eelU.uEelHead.value, head, route);
                rayL.copy(rayW).applyMatrix4(inv.copy(group.matrixWorld).invert());
                rayL.closestPointToPoint(head, aim).sub(head);
                aim.addScaledVector(route, -aim.dot(route));
                const d = aim.length();
                if (d > 1e-4) aim.multiplyScalar((LOOK_MAX * (1 - Math.exp(-d / LOOK_REACH)) * curious) / d);
                else aim.set(0, 0, 0);
            }
            look.lerp(aim, 1 - Math.exp(-dt * LOOK_RATE));

            // The touch on the ward: where the ray crosses the dome's middle depth, in the
            // ward's own (disc) space. Off the ward, or with no pointer, it eases away.
            let target = 0, hx = hover.x, hy = hover.y;
            if (hasRay) {
                rayL.copy(rayW).applyMatrix4(inv.copy(ward.matrixWorld).invert());
                const dz = rayL.direction.z;
                const t = Math.abs(dz) > 1e-4 ? (WARD_SAG * 0.5 - rayL.origin.z) / dz : -1;
                if (t > 0) {
                    hx = rayL.origin.x + rayL.direction.x * t;
                    hy = rayL.origin.y + rayL.direction.y * t;
                    target = strength * (1 - smooth(WARD_R, WARD_R + 0.35, Math.hypot(hx, hy)));
                }
            }
            // Fresh touches start where they land; a held one follows the cursor closely.
            const follow = hover.z < 0.02 ? 1 : 1 - Math.exp(-dt * FOLLOW_RATE);
            if (target > 0) {
                hover.x += (hx - hover.x) * follow;
                hover.y += (hy - hover.y) * follow;
            }
            hover.z += (target - hover.z) * (1 - Math.exp(-dt * HOVER_RATE));
        },
        focus(out) {
            return group.getWorldPosition(out);
        },
        dispose() {
            eelGeo.dispose();
            eelMat.dispose();
            skin.dispose();
            wardGeo.dispose();
            wardMat.dispose();
        },
    };
}
