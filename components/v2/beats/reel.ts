// components/v2/beats/reel.ts
// Beat 4, Doomscroller: "A Shorts channel that edits and posts itself."
//
// A tall 9:16 frame (the shape of a vertical video) holding a picture made of small
// luminous fish: a gold sun over a dark sea, its glitter path made of fish catching the
// light, with a fine stream of fish running round its edges and a slim gold bar along the
// bottom, a video's playback line: it posts itself.
//
// How it forms (the card comes first, then lives). On the way in, a loose school is
// already milling round the spot: every fish swims a small loop about its own place in
// it, and the loops' phases run as a slow wave through the school, so neighbours swim
// together and waves of turning pass through it. On arrival, light draws the frame (two
// lights leave the top's middle and run down either side to meet at the bottom's) while
// the school gathers into it: each picture fish leaves the school in its turn and glides
// into its slot on a short eased curve of its own, rising a hair past it and settling
// back, the brightest first, so the picture comes up like a photograph developing rather
// than row by row. The stream on the edges condenses out of the school just behind the
// light. Then the picture's contrast keeps coming up and the playback line plays. The
// phases are on the beat's own clock (timing.ts REEL: even in time, 7 s).
//
// Two draws:
//  - every fish is one instance of a five-quad ribbon, shaped in the fragment shader and
//    bent by its tail beat in the vertex shader; the school, the glides and the stream
//    are all worked out there, per vertex;
//  - the frame's hairline and the gold bar, one strip.
// The stream's way (in from the upper left, round three sides of the frame, the plume
// where it peels off and dissolves) is built once, resampled to even arc length into a
// 256-texel float texture that the fish read with texelFetch. Everything else is
// uniforms; nothing is built or allocated per frame.
//
// Progress decides where everything is in its formation (how far the light has run,
// which fish have left the school, how far each has glided, how far the bar has played),
// so scrolling back plays it backwards exactly. Time only keeps it alive: the school's
// milling, the stream's flow, tails beating, glints, the sea moving in the picture.
import * as THREE from "three";
import { WATER_GLSL, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { clock, cruise, REEL } from "./timing";

// ── Shape ────────────────────────────────────────────────────────────────────────────

/** The frame: 9:16, its corners slightly rounded (a phone's screen, not a box). */
const FW = 2.1;
const FH = (FW * 16) / 9;
const FR = 0.13;
const SX = FW - 2 * FR; // the straight runs of the edges
const SY = FH - 2 * FR;
const ARC = (Math.PI / 2) * FR;
const EDGES = [SX, ARC, SY, ARC, SX, ARC, SY, ARC];
/** Once round the frame, anticlockwise, from where the stream meets it (the left end of
 *  the bottom edge): along the bottom, up the right, back along the top, down the left. */
const PERIM = 2 * SX + 2 * SY + 4 * ARC;
/** How far round the river runs before it peels off: bottom, right, top, and half the
 *  top-left corner. */
const LAP_MAX = 2 * SX + SY + 2.5 * ARC;
const ENTRY: readonly [number, number, number] = [-FW / 2 + FR, -FH / 2, 0];
/** The top's middle, along the edge from the entry corner: where the light that draws the
 *  frame starts (two lights, one down either side, meeting at the bottom's middle). */
const S_TOP = SX + ARC + SY + ARC + SX / 2;

/** The picture: a staggered grid of slots (odd rows shifted half a step, so it reads as
 *  a school holding station, not a spreadsheet), every fish heading up. */
const ROWS = 26;
const COLS = 18;
const NH = Math.ceil(ROWS / 2) * COLS + Math.floor(ROWS / 2) * (COLS - 1); // 455
const SLOT_X0 = -FW / 2 + 0.12;
const SLOT_DX = (FW - 0.24) / (COLS - 1);
const SLOT_Y0 = -FH / 2 + 0.22 + 0.135; // the bottom row's noses (room below for the bar)
const SLOT_DY = (FH / 2 - 0.12 - SLOT_Y0) / (ROWS - 1);
/** River fish never settle: they are the stream at the start and the frame's moving
 *  edge at the end. */
const NR = 345;
const NF = NH + NR;

const FISH_LEN = 0.135;
/** The ribbon's half-width; the body inside it is narrower (the rest is its glow). */
const FISH_HW = 0.05;
const SEGS = 5;

/** The route texture's samples, and how fast the river runs (route lengths a second). */
const RES = 256;
const FLOW = 1 / 45;
/** The stream's half-width on the frame's edge: a fine line of fish, not a crowd. */
const LANE_EDGE = 0.03;

/** The frame's hairline, as a ribbon this wide either side of the edge (the line itself
 *  is a soft core inside it). */
const LINE_HW = 0.04;
const BAR_LEN = FW - 2 * FR;

// ── The visitor's cursor ─────────────────────────────────────────────────────────────
// Fish part round the cursor's ray: each is pushed out along its offset from the ray by
// CUR_PUSH * exp(-d²/CUR_R²) of that offset (most at d ≈ 0.35, ~0.1 at d = 0.8, nothing
// on the ray). CUR_PUSH must stay under 2.24 or the field folds (fish would cross).
const CUR_R = 0.5;
const CUR_PUSH = 1.9;
/** The wake: a twist about a ray that trails the cursor, up to WAKE_SWIRL radians at its
 *  core, only while the cursor sweeps (a twist never folds, whatever its strength). */
const WAKE_R = 0.6;
const WAKE_SWIRL = 0.9;
/** How much brighter the fish right by the cursor are. */
const CUR_GLOW = 0.5;
/** How fast the two rays follow the cursor (per second; 1/rate is the lag), how fast the
 *  response eases in and out, and the sweep speed (radians a second) that stirs fully. */
const CUR_FOLLOW = 9;
const WAKE_FOLLOW = 2.2;
const CUR_EASE = 5;
const SWEEP_FULL = 0.25;

// ── Timeline (the beat's own clock, 0-1: timing.ts REEL) ─────────────────────────────

const TRACE = REEL.trace; // the light draws the frame
const GATHER = REEL.gather; // the first picture fish leaves the school; the last is in place
const GLIDE = REEL.glide; // how long a picture fish's glide takes (a little more for a longer way)
const DEVELOP = REEL.develop; // the picture's contrast comes up
const QUIET = REEL.quiet; // the stream on the edges quietens
const BAR = REEL.bar; // the playback line

// ── The school ───────────────────────────────────────────────────────────────────────

type V3 = readonly [number, number, number];
const normalize3 = (v: V3): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
};
/** Where each picture fish swims in the school, from its slot: a loose cloud about the
 *  frame, reaching out more to the right, up and back than down and left (toward the
 *  words). Per axis [low, high], denser in the middle. */
const SPREAD: readonly (readonly [number, number])[] = [
    [-0.35, 0.7],
    [-0.25, 0.5],
    [-0.8, 0.5],
];
/** River fish wait this much as loosely about their places in the stream. */
const RIVER_SCATTER = 0.85;
/** Each fish mills on a loop up to this wide (units), going round at SCHOOL_W radians a
 *  second (a third of a unit a second at most: unhurried); the loops' phases change across
 *  the school along SCHOOL_K, so waves of turning run through it. */
const SCHOOL_LOOP = 0.38;
const SCHOOL_W = 0.8;
const SCHOOL_K: V3 = [0.9, 0.55, 0.4];
/** The loops' plane: mostly in depth and up, little across (they never sweep out toward
 *  the words). */
const LOOP_A = normalize3([0.45, 0.1, 1.0]);
const LOOP_B = normalize3([-0.3, 0.8, 0.25]);
/** Glints run through the school as waves along this. */
const GLINT_K: V3 = [1.4, 0.8, 0.5];
/** How bright a fish in the school is, against one in its place. */
const SCHOOL_ALPHA = 0.85;
/** A picture fish's glide: how far it carries on the way it was swimming before it turns,
 *  how far below its slot it turns up into it, and its overshoot (6.5: it rises about 3%
 *  of its way past its place, then settles back). */
const GLIDE_OUT = 0.35;
const GLIDE_IN = 0.3;
const OVERSHOOT = 6.5;
/** River fish: how much earlier or later each joins the stream than the light says. */
const JOIN_JITTER = 0.05;
/** How long a picture fish's colour takes to come up once it is in its place (clock):
 *  each develops on its own, so the brightest, which settle first, develop first. */
const DEV_LEN = 0.22;

// ── The stream's way in: down from the upper left into the frame's corner ──────────
// Catmull-Rom control points (group space; the frame is centred on the origin, facing +z).
// The last point is the corner, with a phantom beyond it so the stream arrives level,
// heading along the bottom edge (the lap carries on from there with the same heading).

const BENT: readonly V3[] = [
    [-5.2, 3.1, -3.2],
    [-3.7, 2.5, -2.0],
    [-2.35, 1.2, -1.0],
    [-1.5, -0.45, -0.4],
    [ENTRY[0] - 0.42, ENTRY[1], 0],
    [ENTRY[0], ENTRY[1], 0],
];
const BENT_END: V3 = [ENTRY[0] + 0.5, ENTRY[1], 0];
const APPROACH_SUB = 40; // samples per span
/** The plume turns with the edge averaged over this much of the lap behind its head. */
const PLUME_TURN = 0.6;
const EXIT_SUB = 40;
const MAXRAW = 5 * APPROACH_SUB + 1 + Math.ceil(PERIM / 0.04) + EXIT_SUB + 8;

// ── Small helpers ────────────────────────────────────────────────────────────────────

function rng(seed: number) {
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
/** A hex colour as a GLSL scene-linear vec3 (three decodes sRGB hex to linear). */
const glslColor = (hex: string) => {
    const c = new THREE.Color(hex);
    return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const f = (x: number) => x.toFixed(5);
const v3 = (v: V3) => `vec3(${f(v[0])}, ${f(v[1])}, ${f(v[2])})`;

/** The frame's edge as eight pieces, anticlockwise from the entry corner. A straight is
 *  [start x, start y, dir x, dir y]; a corner arc is [centre x, centre y, start angle, 0]. */
const PIECES: readonly (readonly [number, number, number, number])[] = [
    [-FW / 2 + FR, -FH / 2, 1, 0],
    [FW / 2 - FR, -FH / 2 + FR, -Math.PI / 2, 0],
    [FW / 2, -FH / 2 + FR, 0, 1],
    [FW / 2 - FR, FH / 2 - FR, 0, 0],
    [FW / 2 - FR, FH / 2, -1, 0],
    [-FW / 2 + FR, FH / 2 - FR, Math.PI / 2, 0],
    [-FW / 2, FH / 2 - FR, 0, -1],
    [-FW / 2 + FR, -FH / 2 + FR, Math.PI, 0],
];

/** A point on the frame's edge, `s` along it from the entry corner: [x, y, tx, ty].
 *  Called a few hundred times per rebuild, so it allocates nothing. */
function edgeAt(s: number, out: Float64Array) {
    s = Math.min(PERIM, Math.max(0, s));
    let k = 0;
    while (k < 7 && s > EDGES[k]) {
        s -= EDGES[k];
        k++;
    }
    const q = PIECES[k];
    if (k % 2 === 0) {
        out[0] = q[0] + q[2] * s;
        out[1] = q[1] + q[3] * s;
        out[2] = q[2];
        out[3] = q[3];
    } else {
        const a = q[2] + s / FR;
        out[0] = q[0] + FR * Math.cos(a);
        out[1] = q[1] + FR * Math.sin(a);
        out[2] = -Math.sin(a);
        out[3] = Math.cos(a);
    }
    return out;
}

/** How bright the picture is at a slot (a CPU copy of picture()'s still parts, below):
 *  the fish glide in brightest first, so the picture comes up like a photograph. */
function brightness(x: number, y: number) {
    const HY = -0.25;
    const sd = Math.hypot(x, y - 0.62);
    const above = y >= HY ? 1 : 0;
    const up = Math.max(y - HY, 0), down = Math.max(HY - y, 0);
    let c = above * (0.8 * (0.16 + 0.3 * Math.exp(-up * 1.4)) + 0.85 * Math.exp(-Math.max(sd - 0.3, 0) * 3.4));
    c += 3.4 * (1 - smooth(0.29, 0.36, sd));
    const hz = (y - HY) / 0.04;
    c += 1.3 * Math.exp(-hz * hz);
    const pw = 0.06 + down * 0.24;
    const path = 1 - smooth(pw * 0.55, pw, Math.abs(x));
    c += (1 - above) * (0.1 * (1 - 0.45 * down) + 1.4 * path * Math.exp(-down * 0.55));
    return c;
}

// ── Shaders ──────────────────────────────────────────────────────────────────────────

const GOLD = glslColor("#ffc476");
const PALE = glslColor("#bfe9f0");
/** The fish in the stream: pale, nearly white (the cyan only tints them). */
const STREAM = (() => {
    const c = new THREE.Color("#bfe9f0").lerp(new THREE.Color(1, 1, 1), 0.55);
    return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
})();

/** The picture the fish make, by slot (frame-plane position): a gold sun over a dark
 *  sea, its glitter path in gold. Shared by nothing else; lives in the fish shader. */
const PICTURE_GLSL = /* glsl */ `
vec3 picture(vec2 q, float seed) {
  const float HY = -0.25;               // the horizon
  const vec2 SUN = vec2(0.0, 0.62);
  float sd = length(q - SUN);
  float above = step(HY, q.y);
  float up = max(q.y - HY, 0.0);
  float down = max(HY - q.y, 0.0);
  // Sky: dark at the top, paler toward the horizon, warm round the sun.
  vec3 c = above * (PALE * (0.16 + 0.3 * exp(-up * 1.4)) + GOLD * 0.85 * exp(-max(sd - 0.3, 0.0) * 3.4));
  // The sun's disc.
  c += GOLD * 3.4 * (1.0 - smoothstep(0.29, 0.36, sd));
  // The horizon: a fine bright line.
  float hz = (q.y - HY) / 0.04;
  c += mix(PALE, GOLD, 0.55) * 1.3 * exp(-hz * hz);
  // Sea: slow swell bands, and the sun's path across it in glints (the video is playing).
  float sea = 1.0 - above;
  float swell = 0.5 + 0.5 * sin(q.y * 31.0 + uTime * 0.8 + 1.3 * sin(q.x * 2.7 + uTime * 0.31));
  c += sea * PALE * (0.06 + 0.1 * swell) * (1.0 - 0.45 * down);
  float pw = 0.06 + down * 0.24;
  float path = 1.0 - smoothstep(pw * 0.55, pw, abs(q.x));
  float spark = pow(0.5 + 0.5 * sin(uTime * (2.2 + 2.8 * seed) + seed * 61.0), 6.0);
  c += sea * GOLD * path * (0.35 + 2.4 * spark * swell) * exp(-down * 0.55);
  // Now and then a soft band of light sweeps up the frame: the feed scrolling.
  float band = (q.y - (fract(uTime * 0.09) * 5.2 - 2.6)) / 0.22;
  return c * (1.0 + 0.3 * exp(-band * band));
}`;

const FISH_VERT = /* glsl */ `
${WATER_GLSL}
uniform sampler2D uRoute;   // RES x 1: xyz the stream's centre, w its half-width
uniform float uRouteLen;
uniform float uApproachLen; // where the way in meets the frame (arc length)
uniform float uFlow;        // the river's offset along the route, 0-1 (wrapped on the CPU)
uniform float uTime;
uniform float uProgress;    // the beat's own clock
uniform float uDevelop;
uniform float uEndDim;
uniform vec4 uJoin;         // x, y: the light's run round the frame; z: how long a river fish takes to join the stream; w: how much later the far end of the way in joins
// The visitor's cursor, as rays in this group's space: one following it closely (the fish
// part round it) and one trailing it (its wake, where they swirl). x: strength, y: how
// fast the cursor is sweeping (the swirl only stirs when it moves).
uniform vec3 uCurO;
uniform vec3 uCurD;
uniform vec3 uWakeO;
uniform vec3 uWakeD;
uniform vec2 uCur;
attribute vec4 aFishA;      // x: kind (0 river, 1 picture), y: seed, z: size, w: a river fish's phase along the route (0-1)
attribute vec4 aFishB;      // xy: lane across the stream (about -1..1), zw: picture slot
attribute vec2 aFishC;      // picture fish: when it leaves the school, and when it is in its place; river fish: x, a lateness of its own (0-1)
attribute vec3 aFishD;      // where it swims in the school, from its place (its slot, or its place in the stream)
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vGlint;
varying float vSettle;

const int RES = ${RES};
const float FISH_LEN = ${f(FISH_LEN)};
const float FISH_HW = ${f(FISH_HW)};
const vec3 GOLD = ${GOLD};
const vec3 PALE = ${PALE};
const vec3 STREAM = ${STREAM};
const float CUR_R = ${f(CUR_R)};
const float CUR_PUSH = ${f(CUR_PUSH)};
const float WAKE_R = ${f(WAKE_R)};
const float WAKE_SWIRL = ${f(WAKE_SWIRL)};
const float CUR_GLOW = ${f(CUR_GLOW)};
const float PERIM = ${f(PERIM)};
const float LAP_LEN = ${f(LAP_MAX)};
const float S_TOP = ${f(S_TOP)};
const float SCHOOL_LOOP = ${f(SCHOOL_LOOP)};
const float SCHOOL_W = ${f(SCHOOL_W)};
const vec3 SCHOOL_K = ${v3(SCHOOL_K)};
const vec3 LOOP_A = ${v3(LOOP_A)};
const vec3 LOOP_B = ${v3(LOOP_B)};
const vec3 GLINT_K = ${v3(GLINT_K)};
const float SCHOOL_ALPHA = ${f(SCHOOL_ALPHA)};
const float GLIDE_OUT = ${f(GLIDE_OUT)};
const float GLIDE_IN = ${f(GLIDE_IN)};
const float OVERSHOOT = ${f(OVERSHOOT)};
const float JOIN_JITTER = ${f(JOIN_JITTER)};
const float DEV_LEN = ${f(DEV_LEN)};
const vec3 UP = vec3(0.0, 1.0, 0.0);

${PICTURE_GLSL}

vec4 routePoint(int i) {
  return texelFetch(uRoute, ivec2(clamp(i, 0, RES - 1), 0), 0);
}

// The route at arc length a (Catmull-Rom through the even-arc samples): the centre and
// the half-width there, and the unit heading in dir. Off either end it carries straight on.
vec4 routeAt(float a, out vec3 dir) {
  float fi = clamp(a / uRouteLen, 0.0, 1.0) * float(RES - 1);
  int i = int(min(floor(fi), float(RES - 2)));
  float t = fi - float(i);
  vec4 p0 = routePoint(i - 1);
  vec4 p1 = routePoint(i);
  vec4 p2 = routePoint(i + 1);
  vec4 p3 = routePoint(i + 2);
  vec4 c1 = p2 - p0;
  vec4 c2 = 2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3;
  vec4 c3 = 3.0 * (p1 - p2) + p3 - p0;
  float t2 = t * t;
  vec4 pos = p1 + 0.5 * (c1 * t + c2 * t2 + c3 * t2 * t);
  vec3 d = 0.5 * (c1.xyz + 2.0 * c2.xyz * t + 3.0 * c3.xyz * t2);
  float dl = length(d);
  dir = dl > 1e-6 ? d / dl : vec3(1.0, 0.0, 0.0);
  pos.xyz += dir * (a - clamp(a, 0.0, uRouteLen));
  return pos;
}

vec3 bezierAt(vec3 a, vec3 b, vec3 c, vec3 d, float t, out vec3 dir) {
  float s = 1.0 - t;
  vec3 dv = 3.0 * s * s * (b - a) + 6.0 * s * t * (c - b) + 3.0 * t * t * (d - c);
  float dl = length(dv);
  dir = dl > 1e-6 ? dv / dl : vec3(0.0, 1.0, 0.0);
  return s * s * s * a + 3.0 * s * s * t * b + 3.0 * s * t * t * c + t * t * t * d;
}

// A river fish's lane: spread across the stream and a little in depth, weaving slowly.
vec3 laned(vec3 p, vec3 t, float w, float seed, float arc) {
  vec3 N = cross(vec3(0.0, 0.0, 1.0), t);
  float nl = length(N);
  N = nl > 1e-4 ? N / nl : vec3(0.0, 1.0, 0.0);
  vec3 B = cross(t, N);
  vec2 off = aFishB.xy + 0.18 * vec2(sin(uTime * 0.37 + seed * 21.0 + arc * 0.6), cos(uTime * 0.29 + seed * 13.0));
  return p + (N * off.x + B * (off.y * 0.6)) * w;
}

// The school: a fish mills on a small loop about its place in it (home). The loops'
// phases run as a slow wave through the school (along SCHOOL_K), so neighbours swim
// together and waves of turning pass through it, and the whole school breathes a little
// about the frame. Returns the nose, and the heading in tng.
vec3 schoolAt(vec3 home, float seed, out vec3 tng) {
  float r = SCHOOL_LOOP * (0.5 + 0.5 * fract(seed * 7.31));
  float ph = uTime * SCHOOL_W + dot(home, SCHOOL_K) + seed * 2.1;
  float c = cos(ph), s = sin(ph);
  tng = normalize(LOOP_B * c - LOOP_A * s);
  return home + r * (LOOP_A * c + LOOP_B * s) + home * (0.04 * sin(uTime * 0.23 + 0.4 * home.y));
}

// How far round the frame's edge two points are, the shorter way.
float circ(float a, float b) {
  float d = abs(a - b);
  return min(d, PERIM - d);
}

// When the river fish at arc length a starts to join the stream (the beat's clock): on
// the frame's edge just behind the light drawing it; on the way in, from the corner
// upstream; in the plume (it peels off at the top-left corner, which the light reaches
// early) just after that corner. own: a lateness of its own (0-1).
float joinStart(float a, float own) {
  float s = a - uApproachLen;
  float d = circ(clamp(s, 0.0, LAP_LEN), S_TOP) / (0.5 * PERIM);
  float late = s < 0.0 ? uJoin.w * clamp(-s / uApproachLen, 0.0, 1.0) : 0.0;
  return mix(uJoin.x, uJoin.y, d) + 0.02 + late + (own - 0.5) * 2.0 * JOIN_JITTER;
}

void main() {
  float u = position.x;           // 0 at the nose, 1 at the tail's tip
  float side = position.y;        // -1..1 across the ribbon
  float seed = aFishA.y;
  float len = FISH_LEN * aFishA.z;
  float back = u * len;           // how far behind the nose this vertex is
  vec3 P;
  vec3 T;
  float alpha;
  float arcHead;                  // a phase for the glints (along the stream, or across the school)
  float settle = 0.0;             // 1 once settled in the picture
  float flare = 0.0;
  if (aFishA.x < 0.5) {
    // A river fish: once it has joined, carried round the route by the flow with a
    // little surge of its own; before that, loose in the school about the place in the
    // stream it will take, drifting on with it.
    float a = fract(aFishA.w + uFlow) * uRouteLen + 0.06 * sin(uTime * (0.6 + 0.5 * seed) + seed * 40.0);
    vec3 Tr;
    vec4 rr = routeAt(a - back, Tr);
    vec3 Pr = laned(rr.xyz, Tr, rr.w, seed, a);
    vec3 Tn;
    vec3 home = routeAt(a, Tn).xyz + aFishD;
    vec3 Ts;
    vec3 Sn = schoolAt(home, seed, Ts);
    float j = clamp((uProgress - joinStart(a, aFishC.x)) / uJoin.z, 0.0, 1.0);
    j = j * j * (3.0 - 2.0 * j);
    P = mix(Sn - Ts * back, Pr, j);
    vec3 tm = mix(Ts, Tr, j);
    T = length(tm) > 1e-4 ? normalize(tm) : Tr;
    arcHead = mix(dot(home, GLINT_K), a, j);
    float lapEnd = uApproachLen + LAP_LEN;
    float exitLen = max(uRouteLen - lapEnd, 0.01);
    // Out of the dark upstream; dissolving in the plume where the stream peels away.
    alpha = smoothstep(0.0, 1.6, a) * (1.0 - smoothstep(0.0, 0.9, (a - lapEnd) / exitLen));
    // Once the picture has formed, the fish on the frame's edge quieten.
    float onEdge = smoothstep(uApproachLen - 0.4, uApproachLen + 0.2, a) * (1.0 - smoothstep(lapEnd - 0.2, lapEnd + 0.3, a));
    alpha *= mix(SCHOOL_ALPHA, 1.0, j) * (1.0 - 0.55 * uEndDim * onEdge);
  } else {
    // A picture fish: mills in the school until its turn, then glides into its slot on
    // a short curve of its own (on the way it was swimming, then turning up into its
    // place), eased in and out, rising a hair past its place and settling back.
    vec3 S = vec3(aFishB.zw, 0.0);
    vec3 Ts;
    vec3 A = schoolAt(S + aFishD, seed, Ts);
    float e = clamp((uProgress - aFishC.x) / max(aFishC.y - aFishC.x, 1e-3), 0.0, 1.0);
    float ee = e * e * (3.0 - 2.0 * e) + OVERSHOOT * e * e * e * (1.0 - e) * (1.0 - e);
    vec3 b1 = A + Ts * GLIDE_OUT;
    vec3 b2 = S - UP * GLIDE_IN;
    float LB = 0.5 * (distance(A, b1) + distance(b1, b2) + distance(b2, S) + distance(A, S));
    float d = ee * LB - back;
    if (d < 0.0) {
      P = A + Ts * d;
      T = Ts;
    } else if (d < LB) {
      P = bezierAt(A, b1, b2, S, d / LB, T);
    } else {
      P = S + UP * (d - LB);
      T = UP;
    }
    arcHead = dot(S + aFishD, GLINT_K) + ee * LB;
    settle = smoothstep(0.8, 1.0, e);
    alpha = mix(SCHOOL_ALPHA, 1.0, settle);
    // Settled: holding in the picture, drifting a little about the slot.
    P += vec3(0.007 * sin(uTime * 0.9 + seed * 17.0), 0.01 * sin(uTime * 1.3 + seed * 23.0), 0.02 * sin(uTime * 0.7 + seed * 5.0)) * settle;
    // A glint of gold as it comes to rest.
    float g = (uProgress - aFishC.y) / 0.02;
    flare = exp(-g * g);
  }

  // The visitor: fish near the cursor's ray dart aside, and swirl in its wake as it moves
  // on. Both are displacement fields that vanish on the ray itself and never fold (a fish
  // nearer the ray always stays nearer), so nothing pops and the picture re-forms exactly
  // once the cursor has gone: positions are recomputed every frame, nothing accumulates.
  float curNear = 0.0;
  if (uCur.x > 0.001) {
    vec3 rel = P - uCurO;
    vec3 off3 = rel - uCurD * max(dot(rel, uCurD), 0.0);
    float gCur = exp(-dot(off3, off3) / (CUR_R * CUR_R));
    vec3 relW = P - uWakeO;
    vec3 offW = relW - uWakeD * max(dot(relW, uWakeD), 0.0);
    float gWake = exp(-dot(offW, offW) / (WAKE_R * WAKE_R));
    P += (off3 * (CUR_PUSH * gCur) + cross(uWakeD, offW) * (WAKE_SWIRL * gWake * uCur.y)) * uCur.x;
    curNear = gCur * uCur.x;
  }

  // The ribbon turns about the body's line to face the eye.
  vec3 wp = (modelMatrix * vec4(P, 1.0)).xyz;
  vec3 wt = normalize(mat3(modelMatrix) * T);
  vec3 toCam = cameraPosition - wp;
  float dist = length(toCam);
  vec3 across = cross(wt, toCam / max(dist, 1e-4));
  float edgeOn = length(across);
  across = edgeOn > 1e-4 ? across / edgeOn : vec3(1.0, 0.0, 0.0);
  // The tail beats: a wave running down the body, biggest at the tail (the nose yaws a
  // touch the other way). Calmer once settled.
  float hz = mix(2.3, 1.2, settle) * (0.8 + 0.45 * seed);
  float amp = len * mix(0.2, 0.11, settle);
  float flick = amp * (u * u - 0.06) * sin(uTime * hz * 6.2831853 - u * 4.6 + seed * 31.0);
  wp += across * (flick + side * FISH_HW * aFishA.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);

  // Seen through the water (additive light: it only dims, the backdrop is already there).
  vec3 fog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  float k = alpha * smoothstep(0.1, 0.35, edgeOn); // nose-on, a ribbon has no width: fade
  // Its colour in the picture comes up from just before it settles (its own develop),
  // under the picture's contrast as a whole (uDevelop).
  float dev = smoothstep(aFishC.y - 0.06, aFishC.y + DEV_LEN, uProgress) * mix(0.55, 1.0, uDevelop);
  vec3 col = mix(STREAM, mix(PALE * 0.3, picture(aFishB.zw, seed), dev), settle);
  col += GOLD * (flare * 1.8);
  // A faint brightening round the cursor, as if they caught its light.
  col *= 1.0 + CUR_GLOW * curNear;
  vCol = col * fog * k;
  // Glints: waves of gold running down the stream, a school turning and catching the
  // light together. Only some fish carry them; none once settled (the picture has its own).
  float gw = max(sin(arcHead * 1.9 - uTime * 1.4 + seed * 2.5), 0.0);
  vGlint = GOLD * fog * (pow(gw, 22.0) * step(0.42, fract(seed * 13.7)) * (1.0 - settle) * k);
  vUv = vec2(u, side);
  vSettle = settle;
}`;

const FISH_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vGlint;
varying float vSettle;
void main() {
  float u = vUv.x;
  float v = abs(vUv.y);
  float aa = fwidth(vUv.y) * 1.2 + 0.03;
  // Body: a blunt nose, widest a third of the way back, narrowing into the tail.
  float x = clamp(u / 0.8, 0.0, 1.0);
  float prof = 0.34 * pow(max(sin(3.14159265 * pow(x, 0.75)), 0.0), 0.6);
  float body = 1.0 - smoothstep(prof - aa, prof + aa, v);
  // The tail: a forked fan.
  float fin = mix(0.08, 0.56, smoothstep(0.74, 1.0, u));
  float notch = 0.3 * smoothstep(0.85, 1.0, u);
  float tail = (1.0 - smoothstep(fin - aa, fin + aa, v)) * smoothstep(notch - aa, notch + aa, v)
             * smoothstep(0.72, 0.8, u) * (1.0 - smoothstep(0.97, 1.0, u));
  // A brighter line down the spine, and a soft glow round the whole fish (more of it once
  // settled, so the picture reads as one surface rather than as separate dashes).
  float spine = exp(-v * v / (prof * prof * 0.2 + 0.0015)) * (1.0 - smoothstep(0.6, 0.85, u));
  float halo = exp(-v * v * 5.0) * smoothstep(0.0, 0.2, u) * (1.0 - smoothstep(0.65, 1.0, u));
  float shape = body * 0.7 + tail * 0.4 + spine * 0.55 + halo * mix(0.07, 0.2, vSettle);
  vec3 c = vCol * shape + vGlint * ((body + spine) * 3.0);
  gl_FragColor = vec4(c, 1.0);
}`;

const LINE_VERT = /* glsl */ `
${WATER_GLSL}
attribute vec3 aLine;  // x: distance along (frame: arc from the entry corner; bar: 0-1), y: side (-1..1), z: kind (0 frame, 1 bar)
varying vec3 vLine;
varying vec3 vFog;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float dist = length(wp.xyz - cameraPosition);
  vFog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  vLine = aLine;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const LINE_FRAG = /* glsl */ `
uniform float uHead;    // how far each of the two lights has run from the top's middle
uniform float uHeadOn;  // the running heads' heat (only while they run)
uniform float uBar;     // the playback line, 0-1
varying vec3 vLine;
varying vec3 vFog;
const vec3 GOLD = ${GOLD};
const vec3 PALE = ${PALE};
const float HW = ${f(LINE_HW)};
const float BAR_LEN = ${f(BAR_LEN)};
const float PERIM = ${f(PERIM)};
const float S_TOP = ${f(S_TOP)};
void main() {
  float d = abs(vLine.y) * HW;
  vec3 c;
  if (vLine.z < 0.5) {
    // The frame's hairline: drawn on by two lights that leave the top's middle and run
    // down either side to meet at the bottom's; gold where it is fresh, settling to a
    // fine pale line. s: how far round from the top's middle, either way.
    float s = abs(vLine.x - S_TOP);
    s = min(s, PERIM - s);
    float drawn = (1.0 - smoothstep(uHead - 0.015, uHead + 0.015, s)) * smoothstep(0.0, 0.03, uHead);
    float cd = d / 0.0062;
    float hd = d / 0.022;
    float core = exp(-cd * cd);
    float halo = exp(-hd * hd);
    float warm = exp(-max(uHead - s, 0.0) / 0.7) * uHeadOn;
    c = mix(PALE * 0.9, GOLD * 1.8, warm) * (core + halo * 0.14) * drawn;
    float h = (s - uHead) / 0.12;
    c += mix(GOLD, vec3(1.0), 0.35) * (exp(-h * h) * uHeadOn) * (core * 7.0 + halo * 1.5);
  } else {
    // The playback line along the bottom edge, with a hot lead while it plays.
    float x = vLine.x;
    float on = (1.0 - smoothstep(uBar - 0.003, uBar + 0.003, x)) * smoothstep(0.0, 0.015, uBar);
    float cd = d / 0.011;
    float hd = d / 0.03;
    float core = exp(-cd * cd);
    float halo = exp(-hd * hd);
    c = GOLD * (core * 4.2 + halo * 0.5) * on;
    float l = (x - uBar) * BAR_LEN / 0.045;
    float lead = exp(-l * l) * smoothstep(0.0, 0.02, uBar) * (1.0 - smoothstep(0.97, 1.0, uBar));
    c += mix(GOLD, vec3(1.0), 0.4) * lead * (core * 9.0 + halo * 2.0);
  }
  gl_FragColor = vec4(c * vFog, 1.0);
}`;

// ── Geometry ─────────────────────────────────────────────────────────────────────────

/** One fish: a strip of SEGS quads, u along (0 nose → 1 tail), side across. */
function fishStrip(): { position: Float32Array; index: number[] } {
    const position = new Float32Array((SEGS + 1) * 2 * 3);
    const index: number[] = [];
    for (let k = 0; k <= SEGS; k++) {
        position.set([k / SEGS, -1, 0, k / SEGS, 1, 0], k * 6);
        if (k < SEGS) {
            const a = k * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    return { position, index };
}

/** The frame's hairline (a ribbon round the edge) and the bar's strip, in one geometry. */
function lineGeometry(): THREE.BufferGeometry {
    const pos: number[] = [];
    const line: number[] = [];
    const index: number[] = [];
    const e = new Float64Array(4);
    // Arc positions to sample: a straight needs only its ends, a corner a dozen steps.
    const stops: number[] = [0];
    let s0 = 0;
    for (const len of EDGES) {
        const steps = len === ARC ? 12 : 1;
        for (let i = 1; i <= steps; i++) stops.push(s0 + (len * i) / steps);
        s0 += len;
    }
    stops.forEach((s, i) => {
        edgeAt(s, e);
        // Outward normal (anticlockwise round the frame, the outside is on the right).
        const nx = e[3], ny = -e[2];
        for (const side of [-1, 1]) {
            pos.push(e[0] + nx * side * LINE_HW, e[1] + ny * side * LINE_HW, 0);
            line.push(s, side, 0);
        }
        if (i < stops.length - 1) {
            const a = i * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    });
    // The bar: along the bottom edge between the corners, just in front of the hairline.
    const b = pos.length / 3;
    for (const x of [0, 1])
        for (const side of [-1, 1]) {
            pos.push(-FW / 2 + FR + x * BAR_LEN, -FH / 2 + side * LINE_HW, 0.004);
            line.push(x, side, 1);
        }
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aLine", new THREE.Float32BufferAttribute(line, 3));
    g.setIndex(index);
    return g;
}

// ── The beat object ──────────────────────────────────────────────────────────────────

export function createReel(
    water: WaterUniforms,
    envMap: THREE.Texture | null,
): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void } {
    // Nothing here is a lit surface: the reel is made only of light.
    void envMap;
    const group = new THREE.Group();
    // Everything hangs from an inner pivot that sways a little (the group is the scene's).
    const inner = new THREE.Group();
    group.add(inner);

    // ── The route, built once: the way in, round three sides of the frame, the plume ──
    const routeData = new Float32Array(RES * 4);
    const routeTex = new THREE.DataTexture(routeData, RES, 1, THREE.RGBAFormat, THREE.FloatType);
    routeTex.magFilter = THREE.NearestFilter;
    routeTex.minFilter = THREE.NearestFilter;
    routeTex.generateMipmaps = false;
    routeTex.needsUpdate = true;
    // Scratch: the raw polyline (approach, lap, plume) before resampling.
    const rx = new Float64Array(MAXRAW), ry = new Float64Array(MAXRAW), rz = new Float64Array(MAXRAW);
    const rw = new Float64Array(MAXRAW), rs = new Float64Array(MAXRAW);
    const ctrl = new Float64Array(8 * 3); // phantom, six points, phantom
    const edge = new Float64Array(4);
    let n = 0; // raw points so far
    const push = (x: number, y: number, z: number, w: number) => {
        rx[n] = x;
        ry[n] = y;
        rz[n] = z;
        rw[n] = w;
        rs[n] = n === 0 ? 0 : rs[n - 1] + Math.hypot(x - rx[n - 1], y - ry[n - 1], z - rz[n - 1]);
        n++;
    };
    /** Uniform Catmull-Rom, span k of the control points, one coordinate. */
    const spline = (k: number, c: number, t: number) => {
        const p0 = ctrl[k * 3 + c], p1 = ctrl[(k + 1) * 3 + c], p2 = ctrl[(k + 2) * 3 + c], p3 = ctrl[(k + 3) * 3 + c];
        const t2 = t * t;
        return p1 + 0.5 * ((p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * (p1 - p2) + p3 - p0) * t2 * t);
    };

    const fishU = {
        uRoute: { value: routeTex },
        uRouteLen: { value: 1 },
        uApproachLen: { value: 1 },
        uFlow: { value: 0 },
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uDevelop: { value: 0 },
        uEndDim: { value: 0 },
        uJoin: { value: new THREE.Vector4(TRACE[0], TRACE[1], REEL.join, REEL.upstream) },
        uCurO: { value: new THREE.Vector3() },
        uCurD: { value: new THREE.Vector3(0, 0, -1) },
        uWakeO: { value: new THREE.Vector3() },
        uWakeD: { value: new THREE.Vector3(0, 0, -1) },
        uCur: { value: new THREE.Vector2() },
    };

    /** The stream's width along the way in: a loose school, swelling and narrowing. */
    const approachWidth = (s: number) => 0.44 + 0.1 * Math.sin(s * 0.85 + 0.5);

    {
        for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) ctrl[(k + 1) * 3 + c] = BENT[k][c];
        for (let c = 0; c < 3; c++) {
            ctrl[21 + c] = BENT_END[c];
            ctrl[c] = 2 * ctrl[3 + c] - ctrl[6 + c];
        }
        // The way in: Catmull-Rom through the control points.
        for (let k = 0; k < 5; k++) {
            for (let m = k === 0 ? 0 : 1; m <= APPROACH_SUB; m++) {
                const t = m / APPROACH_SUB;
                push(spline(k, 0, t), spline(k, 1, t), spline(k, 2, t), 0);
            }
        }
        const nApp = n;
        const sE = rs[n - 1];
        // Wide upstream, funnelling into a fine line as it comes down beside the frame
        // (so it stays a slim line next to the edge, clear of the words).
        for (let i = 0; i < nApp; i++) rw[i] = lerp(approachWidth(rs[i]), LANE_EDGE, smooth(sE - 2.4, sE - 0.2, rs[i]));
        // The lap: three sides round, half way round the top-left corner, where it peels
        // off up and away (a plume at the bottom-left corner would drift down behind the
        // beat's words).
        const lap = LAP_MAX;
        const steps = Math.ceil(lap / 0.04);
        for (let m = 1; m <= steps; m++) {
            edgeAt((lap * m) / steps, edge);
            push(edge[0], edge[1], 0, LANE_EDGE);
        }
        // The plume's heading: the edge's, averaged over the last stretch of the lap.
        let tx = 0, ty = 0;
        for (let m = 0; m < 4; m++) {
            edgeAt(lap - (PLUME_TURN * m) / 3, edge);
            tx += edge[2];
            ty += edge[3];
        }
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        // The plume: from the head, the fish peel off outward (away from the frame) and
        // toward the eye, spreading and dissolving.
        const ox = ty, oy = -tx;
        const hx = rx[n - 1], hy = ry[n - 1], hz = rz[n - 1], w0 = rw[n - 1];
        const e1x = hx + tx * 0.7, e1y = hy + ty * 0.7, e1z = hz;
        const e2x = hx + tx * 1.1 + ox * 0.8, e2y = hy + ty * 1.1 + oy * 0.8, e2z = hz + 0.4;
        const e3x = hx + tx * 1.25 + ox * 1.9, e3y = hy + ty * 1.25 + oy * 1.9 - 0.15, e3z = hz + 1.0;
        for (let m = 1; m <= EXIT_SUB; m++) {
            const t = m / EXIT_SUB, u = 1 - t;
            const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
            push(a * hx + b * e1x + c * e2x + d * e3x, a * hy + b * e1y + c * e2y + d * e3y, a * hz + b * e1z + c * e2z + d * e3z, w0 + (0.85 - w0) * smooth(0, 1, t));
        }
        // Resample to even arc length.
        const L = rs[n - 1];
        let q = 0;
        for (let m = 0; m < RES; m++) {
            const target = (L * m) / (RES - 1);
            while (q < n - 2 && rs[q + 1] < target) q++;
            const seg = rs[q + 1] - rs[q];
            const t = seg > 1e-9 ? clamp01((target - rs[q]) / seg) : 0;
            routeData[m * 4] = lerp(rx[q], rx[q + 1], t);
            routeData[m * 4 + 1] = lerp(ry[q], ry[q + 1], t);
            routeData[m * 4 + 2] = lerp(rz[q], rz[q + 1], t);
            routeData[m * 4 + 3] = lerp(rw[q], rw[q + 1], t);
        }
        routeTex.needsUpdate = true;
        fishU.uRouteLen.value = L;
        fishU.uApproachLen.value = sE;
    }

    // ── The fish ──
    const r = rng(41);
    const lanePair = (out: Float32Array, o: number) => {
        // Bunched toward the middle of the stream, a few strays at its edges.
        out[o] = (r() + r() + r() - 1.5) * 0.9;
        out[o + 1] = (r() + r() + r() - 1.5) * 0.9;
    };
    const A = new Float32Array(NF * 4);
    const Bv = new Float32Array(NF * 4);
    const C = new Float32Array(NF * 2);
    const D = new Float32Array(NF * 3);
    /** A fish's place in the school, about its own place (denser toward the middle). */
    const scatter = (o: number, scale: number) => {
        for (let c = 0; c < 3; c++) D[o * 3 + c] = lerp(SPREAD[c][0], SPREAD[c][1], (r() + r()) / 2) * scale;
    };
    // Picture fish: their slots (a staggered grid), their places in the school, and how
    // bright the picture is at each (to order their glides).
    const keys = new Float64Array(NH);
    let o = 0;
    for (let row = ROWS - 1; row >= 0; row--) {
        const odd = row % 2 === 1;
        const cols = odd ? COLS - 1 : COLS;
        for (let c = cols - 1; c >= 0; c--) {
            const sx = SLOT_X0 + (c + (odd ? 0.5 : 0)) * SLOT_DX + (r() - 0.5) * 0.024;
            const sy = SLOT_Y0 + row * SLOT_DY + (r() - 0.5) * 0.03;
            A.set([1, r(), 0.85 + 0.3 * r(), 0], o * 4);
            lanePair(Bv, o * 4);
            Bv[o * 4 + 2] = sx;
            Bv[o * 4 + 3] = sy;
            scatter(o, 1);
            keys[o] = -Math.log(brightness(sx, sy) + 0.03) + (r() - 0.5) * 1.2;
            o++;
        }
    }
    // When each glides in: brightest first, with some chance in it (the sun and its path
    // on the sea, the horizon, then the sky, last the dark water), so the picture comes up
    // like a photograph developing, everywhere at once, not row by row. Starts are spread
    // evenly over the gathering; a fish further out in the school takes a little longer.
    const order = Array.from({ length: NH }, (_, i) => i).sort((a, b) => keys[a] - keys[b]);
    order.forEach((i, rank) => {
        const far = Math.min(1, Math.hypot(D[i * 3], D[i * 3 + 1], D[i * 3 + 2]) / 0.9);
        const glide = GLIDE * (0.8 + 0.4 * far);
        const start = GATHER[0] + (GATHER[1] - GLIDE * 1.2 - GATHER[0]) * (rank / (NH - 1));
        C[i * 2] = start;
        C[i * 2 + 1] = start + glide;
    });
    // River fish: evenly spread along the route, a little jitter; each joins a little
    // earlier or later than the light says, and waits loosely about its place.
    for (let i = 0; i < NR; i++) {
        const k = NH + i;
        A.set([0, r(), 0.8 + 0.4 * r(), (i + (r() - 0.5) * 0.6) / NR], k * 4);
        lanePair(Bv, k * 4);
        C[k * 2] = r();
        scatter(k, RIVER_SCATTER);
    }
    const strip = fishStrip();
    const fishGeo = new THREE.InstancedBufferGeometry();
    fishGeo.setAttribute("position", new THREE.BufferAttribute(strip.position, 3));
    fishGeo.setIndex(strip.index);
    fishGeo.setAttribute("aFishA", new THREE.InstancedBufferAttribute(A, 4));
    fishGeo.setAttribute("aFishB", new THREE.InstancedBufferAttribute(Bv, 4));
    fishGeo.setAttribute("aFishC", new THREE.InstancedBufferAttribute(C, 2));
    fishGeo.setAttribute("aFishD", new THREE.InstancedBufferAttribute(D, 3));
    fishGeo.instanceCount = NF;
    const fishMat = new THREE.ShaderMaterial({
        uniforms: { ...water, ...fishU },
        vertexShader: FISH_VERT,
        fragmentShader: FISH_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const fish = new THREE.Mesh(fishGeo, fishMat);
    // The vertex shader places every fish; the strip's own bounds mean nothing.
    fish.frustumCulled = false;
    fish.name = "v2-reel-fish";
    inner.add(fish);

    // ── The frame's light ──
    const lineU = {
        uHead: { value: 0 },
        uHeadOn: { value: 0 },
        uBar: { value: 0 },
    };
    const lineGeo = lineGeometry();
    const lineMat = new THREE.ShaderMaterial({
        uniforms: { ...water, ...lineU },
        vertexShader: LINE_VERT,
        fragmentShader: LINE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const lines = new THREE.Mesh(lineGeo, lineMat);
    lines.name = "v2-reel-frame";
    inner.add(lines);

    // ── The visitor's cursor: the latest ray, and two damped copies in this group's space ──
    const rayWorld = new THREE.Ray();
    const rayLocal = new THREE.Ray();
    const toLocal = new THREE.Matrix4();
    const lastDir = new THREE.Vector3();
    let hasRay = false;
    let wanted = 0; // the strength asked for
    let strength = 0; // eased
    let stir = 0; // eased sweep speed, 0-1
    let primed = false; // the followers have been put on the cursor once
    let lastTime = -1;
    const cur = fishU.uCur.value;
    const curO = fishU.uCurO.value, curD = fishU.uCurD.value;
    const wakeO = fishU.uWakeO.value, wakeD = fishU.uWakeD.value;

    /** Eases the cursor's response and moves the two followers (in update, after the sway,
     *  so the ray is taken into the group as it is drawn this frame). */
    function followCursor(time: number) {
        const dt = lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
        lastTime = time;
        strength += ((hasRay ? wanted : 0) - strength) * (1 - Math.exp(-dt * CUR_EASE));
        if (hasRay) {
            inner.updateWorldMatrix(true, false);
            toLocal.copy(inner.matrixWorld).invert();
            rayLocal.copy(rayWorld).applyMatrix4(toLocal);
            if (!primed) {
                curO.copy(rayLocal.origin);
                curD.copy(rayLocal.direction);
                wakeO.copy(rayLocal.origin);
                wakeD.copy(rayLocal.direction);
                primed = true;
            }
            lastDir.copy(curD);
            const kc = 1 - Math.exp(-dt * CUR_FOLLOW), kw = 1 - Math.exp(-dt * WAKE_FOLLOW);
            curO.lerp(rayLocal.origin, kc);
            curD.lerp(rayLocal.direction, kc).normalize();
            wakeO.lerp(rayLocal.origin, kw);
            wakeD.lerp(rayLocal.direction, kw).normalize();
            const sweep = dt > 0 ? curD.angleTo(lastDir) / dt : 0;
            stir += (clamp01(sweep / SWEEP_FULL) - stir) * (1 - Math.exp(-dt * 4));
        } else stir += (0 - stir) * (1 - Math.exp(-dt * 4));
        // Once it has faded out, let go: the next pointer starts from where it is.
        if (!hasRay && strength < 1e-3) primed = false;
        cur.set(primed ? strength : 0, stir);
    }

    return {
        group,
        pointer(ray, s) {
            hasRay = ray !== null;
            if (ray) rayWorld.copy(ray);
            wanted = clamp01(s);
        },
        update(progress, time) {
            // The formation runs on the beat's own clock; the school's milling, the flow
            // and the picture's sea run on time.
            const p = clock(clamp01(progress));
            fishU.uProgress.value = p;
            fishU.uTime.value = time;
            // Wrapped here in double precision, so the river never loses float precision.
            fishU.uFlow.value = (time * FLOW) % 1;
            fishU.uDevelop.value = smooth(DEVELOP[0], DEVELOP[1], p);
            fishU.uEndDim.value = smooth(QUIET[0], QUIET[1], p);
            // The two lights drawing the frame each run half way round, at a steady pace
            // (a hair past, so where they meet is drawn whole).
            lineU.uHead.value = (0.5 * PERIM + 0.03) * cruise(TRACE[0], TRACE[1], p);
            lineU.uHeadOn.value = smooth(TRACE[0] - 0.01, TRACE[0] + 0.03, p) * (1 - smooth(TRACE[1], TRACE[1] + 0.1, p));
            // The playback line plays steadily, like a video.
            lineU.uBar.value = cruise(BAR[0], BAR[1], p, 0.15);
            // It hangs in the water, turning very slowly.
            inner.rotation.y = Math.sin(time * 0.19) * 0.05;
            inner.rotation.x = Math.sin(time * 0.15) * 0.015;
            inner.position.y = Math.sin(time * 0.31) * 0.04;
            followCursor(time);
        },
        focus(out) {
            // The middle of the frame.
            return lines.getWorldPosition(out);
        },
        dispose() {
            fishGeo.dispose();
            fishMat.dispose();
            lineGeo.dispose();
            lineMat.dispose();
            routeTex.dispose();
        },
    };
}
