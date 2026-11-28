// components/v2/beats/arena.ts
// Beat 5, Unkneel: "A 12-player shooter you join from a link."
//
// Twelve lights (the players) come in out of the dark from every side on curved paths,
// each trailing a fading ribbon. Through the beat's hold they race in one after another
// and fall into orbit round a ring on a smooth stone disc; each lights a tick on the dial
// as it joins (the lobby filling: 1/12 ... 12/12) and draws the ring behind it as it
// circles. When the twelfth closes the circle the ring comes alive in gold, and the
// players drop inside and play: circling, crossing, and where two of opposite sides meet,
// a brief gold flash.
//
// Three draws: the trails and the players' heads (one ribbon strip each plus a billboard
// per head); the ring, its twelve ticks and up to four flashes; the stone disc. The
// players' paths are computed on the CPU (12 x 40 samples per frame, a few microseconds)
// into a small float texture the trail shader reads, so the same positions feed the
// flashes and the light the players cast on the stone. Nothing is allocated per frame.
//
// Progress decides where every player is on its way in, how much of the ring is drawn and
// how far the play has taken over; scrolling back plays it backwards exactly. Time only
// keeps it alive: the game itself once they are playing, a small hover, the ring's shimmer.
import * as THREE from "three";
import { injectAt, injectWaterFog, WATER_GLSL, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { ARENA, clock, ease, progressAt } from "./timing";

// ── Shape and timing ─────────────────────────────────────────────────────────────────

/** Twelve, exactly. */
const N = 12;
/** The ring the players draw, and the disc it lies on (its top at y = 0). */
const R = 1.85;
/** How high above the stone the players run. */
const Y_RUN = 0.15;
/** How far the orbiting formation turns per unit of progress (radians). */
const OMEGA = Math.PI * 2 * 0.7;
/** A trail is the last DP of progress (while arriving) or DT seconds (while playing). */
const DP = 0.07;
const DT = 0.55;
/** Samples per trail. */
const S = 40;
/** Players join one after another (in order of how far they came), a beat apart in time:
 *  the n-th at the progress where the beat's clock reads ARENA.join + n * ARENA.step
 *  (timing.ts), so the lobby fills at an even count, not in a rush in its middle. The ring
 *  turns gold once it is closed; then the players drop in and play (both on the clock). */
const joinAt = (rank: number) => progressAt(ARENA.join + rank * ARENA.step);
const JOIN_FIRST = joinAt(0);
const JOIN_LAST = joinAt(N - 1);
const GOLD_AT = ARENA.gold;
const PLAY = ARENA.play;
/** How brief the flare is as a player joins (its head) and lights its tick (progress). */
const JOIN_FLARE = 0.022;
/** The ring ribbon's half-width (its glow; the line is a fine core inside it). */
const RING_HW = 0.16;
const RING_Y = 0.006;
const HEAD_R = 0.13;
const FLASHES = 4;

// ── The visitor's cursor ─────────────────────────────────────────────────────────────
// Where the cursor's ray meets the plane the players run on, players veer round it: each
// point of a trail is pushed out from the (damped) hit point by VEER_PUSH * exp(-d²/VEER_R²)
// of its offset (most at d ≈ 0.4, nothing at the point itself), fading with height above
// the floor (VEER_H² is the variance), so the ones still flying in overhead are left alone.
// VEER_PUSH must stay under 2.24 or the field folds (trails would cross themselves).
const VEER_R = 0.55;
const VEER_PUSH = 1.5;
const VEER_H2 = 0.35;
/** Pushed players are held on the stone: inside the ring while they play, on the disc
 *  while they orbit; the hold is soft (it eases in over KEEP_SOFT before the limit). */
const KEEP_RING = 1.72;
const KEEP_DISC = 2.05;
const KEEP_SOFT = 0.18;
/** How fast the hit point follows the cursor (per second; 1/rate is the lag), and how
 *  fast the response eases in and out. */
const HIT_FOLLOW = 8;
const CUR_EASE = 5;
/** The ring's answer: waves per radian, their speed (radians of phase a second), how fast
 *  they fade with distance round the ring, how much brighter a crest is, and how far the
 *  line wavers (world units). */
const RIPPLE_K = 7;
const RIPPLE_SPEED = 4.5;
const RIPPLE_DECAY = 0.8;
const RIPPLE_GAIN = 2.6;
const RIPPLE_WOBBLE = 0.014;

/** Where each player starts (group space; the disc's centre is the origin). Solved from
 *  where they should sit in the picture at the start, seen from the recommended camera:
 *  at (-2.2, 6.1, 10.6) looking at (-2.2, -0.55, 0), 30 degree fov, 16:9, which puts the
 *  disc right of centre and leaves the bottom-left (where the beat's words are) dark.
 *  (The beat's camera now sits a sixth further back, to leave the trident room at the
 *  right: they all stay in the picture, a little nearer its middle, clear of the words.)
 *  All twelve are on screen, round every other edge of the picture and through the
 *  depth, from a mid-distance glow to a faint one deep behind the arena. */
const STARTS: readonly (readonly [number, number, number])[] = [
    [-7.2, 0.41, -2.35],
    [-5.49, -0.44, -0.14],
    [-3.82, 1.28, -2.44],
    [-1.37, 0.21, -6.39],
    [1.21, 0.93, -3.06],
    [3.07, 0.73, -1.21],
    [2.92, -0.38, 0.56],
    [1.6, -0.6, 2.75],
    [-0.28, -0.71, 3.53],
    [-0.13, -3.23, -9.21],
    [-6.61, 2.42, 0.06],
    [-4.98, -1.45, -4.38],
];

// ── Small helpers ────────────────────────────────────────────────────────────────────

function rng(seed: number) {
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
const glslColor = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
const f = (x: number) => x.toFixed(5);
const TAU = Math.PI * 2;

const GOLD = glslColor(new THREE.Color("#ffc476"));
const PALE = glslColor(new THREE.Color("#bfe9f0"));
/** The players: nearly white, the faintest cool tint. Their trails cool as they fade. */
const HEAD = glslColor(new THREE.Color("#bfe9f0").lerp(new THREE.Color(1, 1, 1), 0.65));
const TAIL = glslColor(new THREE.Color("#3f9fb0"));
/** A flash: gold, white-hot at its heart. */
const FLASH = glslColor(new THREE.Color("#ffc476").lerp(new THREE.Color(1, 1, 1), 0.4));

// ── A player's ways: in (a curve, then the orbit) and the game ───────────────────────

const ARC_N = 96;

type Player = {
    /** The way in, resampled to even arc length (ARC_N points, xyz). */
    path: Float64Array;
    len: number;
    /** The start and the heading it leaves at (for the trail before it sets off). */
    sx: number; sy: number; sz: number;
    dx: number; dy: number; dz: number;
    /** When it joins, its slot in the turning formation, its speeds in and on the ring. */
    join: number;
    slot: number;
    v0: number;
    v1: number;
    /** The game: a circle about a centre that wanders a slow Lissajous. */
    ax: number; az: number; fx: number; fz: number; px: number; pz: number;
    r: number; w: number; pw: number;
    hover: number;
};

function bezier(a: number, b: number, c: number, d: number, t: number) {
    const s = 1 - t;
    return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
}

function makePlayers(): Player[] {
    const r = rng(97);
    const ring = (th: number): [number, number, number] => [R * Math.cos(th), Y_RUN, R * Math.sin(th)];
    // Where each would like to join: a little further round the orbit than its bearing,
    // so it swings in and merges rather than turning hard.
    const want = STARTS.map(([x, , z]) => Math.atan2(z, x) + 1.0);
    // Join order: the shortest ways in first.
    const dist = STARTS.map((s, i) => {
        const e = ring(want[i]);
        return Math.hypot(s[0] - e[0], s[1] - e[1], s[2] - e[2]);
    });
    const order = dist.map((_, i) => i).sort((a, b) => dist[a] - dist[b]);
    const join = new Array<number>(N);
    order.forEach((i, rank) => {
        join[i] = joinAt(rank);
    });
    // Slots in the turning formation (30 degrees apart): sort by where each would join
    // in the formation's own frame, then turn the whole formation to suit them best.
    const sigma = want.map((a, i) => (((a - OMEGA * join[i]) % TAU) + TAU) % TAU);
    const bySigma = sigma.map((_, i) => i).sort((a, b) => sigma[a] - sigma[b]);
    const k = new Array<number>(N);
    bySigma.forEach((i, idx) => {
        k[i] = idx;
    });
    let cx = 0, cz = 0;
    for (let i = 0; i < N; i++) {
        const d = sigma[i] - (k[i] * TAU) / N;
        cx += Math.cos(d);
        cz += Math.sin(d);
    }
    const theta0 = Math.atan2(cz, cx);

    return STARTS.map((s, i) => {
        const slot = theta0 + (k[i] * TAU) / N;
        const th = slot + OMEGA * join[i];
        const e = ring(th);
        const tx = -Math.sin(th), tz = Math.cos(th);
        const span = Math.hypot(s[0] - e[0], s[1] - e[1], s[2] - e[2]);
        // Arrive along the ring's tangent, level, from far enough out to clear the rim;
        // leave the start curving (alternately one way and the other, so the twelve paths
        // don't look stamped). Those starting below the stone rise over it first.
        const c2 = Math.min(2.6, Math.max(1.7, 0.4 * span));
        const p2 = [e[0] - tx * c2, Y_RUN, e[2] - tz * c2];
        let ux = p2[0] - s[0], uz = p2[2] - s[2];
        const ul = Math.hypot(ux, uz) || 1;
        ux /= ul;
        uz /= ul;
        const swirl = (i % 2 ? 1 : -1) * (0.35 + 0.25 * r());
        const rx = ux * Math.cos(swirl) - uz * Math.sin(swirl);
        const rz = ux * Math.sin(swirl) + uz * Math.cos(swirl);
        const c1 = 0.38 * span;
        const p1y = s[1] * 0.55 + Y_RUN * 0.45;
        const p1 = [s[0] + rx * c1, s[1] < 0.3 ? Math.max(p1y, 0.75) : p1y, s[2] + rz * c1];
        // Resample the curve to even arc length.
        const M = 240;
        const raw = new Float64Array((M + 1) * 3);
        const cum = new Float64Array(M + 1);
        for (let m = 0; m <= M; m++) {
            const t = m / M;
            for (let c = 0; c < 3; c++) raw[m * 3 + c] = bezier(s[c], p1[c], p2[c], e[c], t);
            if (m) cum[m] = cum[m - 1] + Math.hypot(raw[m * 3] - raw[m * 3 - 3], raw[m * 3 + 1] - raw[m * 3 - 2], raw[m * 3 + 2] - raw[m * 3 - 1]);
        }
        const len = cum[M];
        const path = new Float64Array(ARC_N * 3);
        let q = 0;
        for (let m = 0; m < ARC_N; m++) {
            const target = (len * m) / (ARC_N - 1);
            while (q < M - 1 && cum[q + 1] < target) q++;
            const t = clamp01((target - cum[q]) / Math.max(cum[q + 1] - cum[q], 1e-9));
            for (let c = 0; c < 3; c++) path[m * 3 + c] = raw[q * 3 + c] + (raw[q * 3 + 3 + c] - raw[q * 3 + c]) * t;
        }
        let dx = p1[0] - s[0], dy = p1[1] - s[1], dz = p1[2] - s[2];
        const dl = Math.hypot(dx, dy, dz) || 1;
        dx /= dl;
        dy /= dl;
        dz /= dl;
        // The game: kept inside the ring, always moving (the circling outruns the
        // wander, so no one stalls and no trail collapses to a point).
        const rad = 0.35 + 0.2 * r();
        const w = (i % 2 ? 1 : -1) * (2.0 + 0.6 * r());
        let ax = 0.35 + 0.5 * r(), az = 0.35 + 0.5 * r();
        const reach = Math.hypot(ax, az) + rad;
        if (reach > 1.55) {
            ax *= (1.55 - rad) / (reach - rad);
            az *= (1.55 - rad) / (reach - rad);
        }
        return {
            path,
            len,
            sx: s[0], sy: s[1], sz: s[2],
            dx, dy, dz,
            join: join[i],
            slot,
            // Racing in, easing to the orbit's own speed as it merges.
            v0: (0.85 * len) / join[i],
            v1: OMEGA * R,
            ax, az,
            fx: 0.25 + 0.25 * r(),
            fz: 0.25 + 0.25 * r(),
            px: r() * TAU,
            pz: r() * TAU,
            r: rad,
            w,
            pw: r() * TAU,
            hover: r() * TAU,
        };
    });
}

/** Where player `pl` is at progress `pp` on its way in and round the ring. */
function formationAt(pl: Player, pp: number, time: number, out: Float64Array) {
    // Idle life: a slow hover on the way in, a small bob and sway once on the ring.
    const onRing = smooth(pl.join, pl.join + 0.04, pp);
    const hoverY = 0.03 * Math.sin(time * 0.9 + pl.hover) * (1 - onRing) + 0.015 * Math.sin(time * 1.7 + pl.hover) * onRing;
    if (pp <= 0) {
        // Before it set off: back along the way it came.
        const s = pl.v0 * pp;
        out[0] = pl.sx + pl.dx * s;
        out[1] = pl.sy + pl.dy * s + hoverY;
        out[2] = pl.sz + pl.dz * s;
    } else if (pp < pl.join) {
        // On its way in: arc length by a Hermite ease from its starting speed to the
        // orbit's, so it arrives on the ring at exactly the formation's pace.
        const h = pl.join, t = pp / h, t2 = t * t, t3 = t2 * t;
        const s = Math.min(pl.len, Math.max(0, (t3 - 2 * t2 + t) * h * pl.v0 + (-2 * t3 + 3 * t2) * pl.len + (t3 - t2) * h * pl.v1));
        const fi = (s / pl.len) * (ARC_N - 1);
        const i = Math.min(ARC_N - 2, Math.floor(fi));
        const u = fi - i;
        for (let c = 0; c < 3; c++) out[c] = pl.path[i * 3 + c] + (pl.path[i * 3 + 3 + c] - pl.path[i * 3 + c]) * u;
        out[1] += hoverY;
    } else {
        const th = pl.slot + OMEGA * pp + 0.02 * Math.sin(time * 0.5 + pl.hover) * onRing;
        out[0] = R * Math.cos(th);
        out[1] = Y_RUN + hoverY;
        out[2] = R * Math.sin(th);
    }
    return out;
}

/** A radius that runs on unchanged, then bends smoothly (no kink) toward `lim` over the
 *  last KEEP_SOFT before it and never passes it. */
function softLimit(r: number, lim: number) {
    const knee = lim - KEEP_SOFT;
    return r < knee ? r : lim - KEEP_SOFT * Math.exp(-(r - knee) / KEEP_SOFT);
}

/** Where player `pl` is at time `tt` in the game. */
function playAt(pl: Player, tt: number, out: Float64Array) {
    const a = pl.w * tt + pl.pw;
    out[0] = pl.ax * Math.sin(pl.fx * tt + pl.px) + pl.r * Math.cos(a);
    out[1] = Y_RUN + 0.02 * Math.sin(1.9 * tt + pl.hover);
    out[2] = pl.az * Math.sin(pl.fz * tt + pl.pz) + pl.r * Math.sin(a);
    return out;
}

// ── Shaders ──────────────────────────────────────────────────────────────────────────

const TRAIL_VERT = /* glsl */ `
${WATER_GLSL}
uniform sampler2D uTrail;  // S x 12: xyz a point on a trail (0 = the head), w the head's intensity
attribute vec4 aTrail;     // x: sample along the trail, y: player, z: side (-1..1), w: 0 ribbon / 1 head
varying vec2 vUv;
varying vec3 vCol;
varying float vHead;
const int S = ${S};
const vec3 HEAD = ${HEAD};
const vec3 TAIL = ${TAIL};
void main() {
  int j = int(aTrail.x + 0.5);
  int i = int(aTrail.y + 0.5);
  vec4 h = texelFetch(uTrail, ivec2(j, i), 0);
  vec3 wp = (modelMatrix * vec4(h.xyz, 1.0)).xyz;
  vec3 toCam = cameraPosition - wp;
  float dist = length(toCam);
  vec3 fog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  vHead = aTrail.w;
  if (aTrail.w < 0.5) {
    // The ribbon: turned about its own line to face the eye, thinning and cooling as it fades.
    vec3 a = texelFetch(uTrail, ivec2(max(j - 1, 0), i), 0).xyz;
    vec3 b = texelFetch(uTrail, ivec2(min(j + 1, S - 1), i), 0).xyz;
    vec3 t = mat3(modelMatrix) * (a - b);
    float tl = length(t);
    t = tl > 1e-6 ? t / tl : vec3(1.0, 0.0, 0.0);
    vec3 across = cross(t, toCam / max(dist, 1e-4));
    float eo = length(across);
    across = eo > 1e-4 ? across / eo : vec3(0.0, 1.0, 0.0);
    float lam = float(j) / float(S - 1);
    wp += across * (aTrail.z * mix(0.03, 0.007, lam));
    vCol = mix(HEAD, TAIL, smoothstep(0.0, 0.8, lam)) * (pow(1.0 - lam, 1.7) * 1.9) * fog;
    vUv = vec2(aTrail.z, lam);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  } else {
    // The head: a soft billboard.
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    mv.xy += position.xy * ${f(HEAD_R)};
    vCol = HEAD * fog * h.w;
    vUv = position.xy;
    gl_Position = projectionMatrix * mv;
  }
}`;

const TRAIL_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying float vHead;
void main() {
  vec3 c;
  if (vHead < 0.5) {
    float x = vUv.x;
    c = vCol * (exp(-x * x * 3.0) * (1.0 - x * x));
  } else {
    float r2 = dot(vUv, vUv);
    c = vCol * ((exp(-r2 * 18.0) * 5.0 + exp(-r2 * 4.5) * 0.5) * max(1.0 - r2, 0.0));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const RING_VERT = /* glsl */ `
${WATER_GLSL}
uniform float uProgress;
uniform float uTime;
uniform vec4 uJoin[${N}];       // x: player k's slot angle, y: the progress it joins at; z: when the k-th to join does (its tick)
uniform vec4 uFlash[${FLASHES}]; // xyz: where (group space), w: strength
uniform vec2 uRipple;           // the visitor's cursor: x the ring's angle nearest it, y how strongly the ring answers
attribute vec4 aRing;           // x: angle / along / corner x, y: side / corner y, z: kind (0 ring, 1 tick, 2 flash), w: tick or flash index
varying vec4 vRing;             // x: across (-1..1), y: along / corner, z: kind, w: angle (ring)
varying float vLit;
varying float vFlare;
varying float vRipple;
varying vec3 vFog;
const float OMEGA = ${f(OMEGA)};
const float TAU = 6.2831853;
const float PI = 3.14159265;
void main() {
  float kind = aRing.z;
  vLit = 0.0;
  vFlare = 0.0;
  vRipple = 0.0;
  vRing = vec4(aRing.y, aRing.x, kind, aRing.x);
  vec4 mv;
  if (kind < 0.5) {
    // The ring is drawn behind each player from where it joined to where it is now.
    float th = aRing.x;
    for (int k = 0; k < ${N}; k++) {
      float swept = OMEGA * max(uProgress - uJoin[k].y, 0.0);
      float behind = mod(uJoin[k].x + OMEGA * uProgress - th, TAU);
      vLit = max(vLit, (1.0 - smoothstep(swept - 0.06, swept + 0.001, behind)) * step(1e-4, swept));
    }
    // The ring answers the cursor: a swell at the point nearest it, and ripples running
    // away round the ring both ways, fading as they go; the line itself wavers a little.
    vec3 lp = position;
    if (uRipple.y > 0.001) {
      float dth = abs(mod(th - uRipple.x + PI, TAU) - PI);
      float phase = dth * ${f(RIPPLE_K)} - uTime * ${f(RIPPLE_SPEED)};
      float fade = exp(-dth * ${f(RIPPLE_DECAY)});
      vRipple = uRipple.y * (fade * (0.5 + 0.5 * cos(phase)) + 0.7 * exp(-dth * dth / 0.06));
      lp.xz += normalize(lp.xz) * (${f(RIPPLE_WOBBLE)} * uRipple.y * fade * sin(phase));
    }
    mv = viewMatrix * modelMatrix * vec4(lp, 1.0);
  } else if (kind < 1.5) {
    // A tick on the dial: the k-th lights as the k-th player joins, with a brief flare.
    float pj = uJoin[int(aRing.w + 0.5)].z;
    vLit = smoothstep(pj - 0.004, pj + 0.008, uProgress);
    float g = (uProgress - pj) / ${f(JOIN_FLARE)};
    vFlare = exp(-g * g);
    vRing = vec4(aRing.y, aRing.x, kind, 0.0);
    mv = viewMatrix * modelMatrix * vec4(position, 1.0);
  } else {
    // A flash: a billboard where two players met (collapsed when there is none).
    vec4 fl = uFlash[int(aRing.w + 0.5)];
    vLit = fl.w;
    mv = viewMatrix * modelMatrix * vec4(fl.xyz, 1.0);
    mv.xy += aRing.xy * ((0.08 + 0.1 * fl.w) * step(0.002, fl.w));
    vRing = vec4(aRing.xy, kind, 0.0);
  }
  float dist = length(mv.xyz);
  vFog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  gl_Position = projectionMatrix * mv;
}`;

const RING_FRAG = /* glsl */ `
uniform float uGold;     // 0 pale (being drawn) -> 1 gold (closed, alive)
uniform float uGlimmer;  // the faint light the groove holds before anyone arrives
uniform float uTime;
varying vec4 vRing;
varying float vLit;
varying float vFlare;
varying float vRipple;
varying vec3 vFog;
const vec3 GOLD = ${GOLD};
const vec3 PALE = ${PALE};
const vec3 FLASH = ${FLASH};
const float RING_HW = ${f(RING_HW)};
void main() {
  vec3 c;
  if (vRing.z < 0.5) {
    float x = vRing.x;
    float d = abs(x) * RING_HW;
    float core = exp(-d * d / (0.0085 * 0.0085));
    float mid = exp(-d * d / (0.03 * 0.03));
    float halo = exp(-d * d / (0.1 * 0.1)) * (1.0 - x * x);
    float shimmer = 1.0 + 0.12 * uGold * sin(vRing.w * 5.0 - uTime * 0.8);
    vec3 col = mix(PALE * 0.9, GOLD * 2.4, uGold);
    c = col * (core + mid * 0.18 + halo * 0.05) * (vLit * (shimmer + ${f(RIPPLE_GAIN)} * vRipple) + uGlimmer * (1.0 + vRipple));
  } else if (vRing.z < 1.5) {
    // A fine radial mark, tapered at both ends.
    float x = vRing.x;
    float core = exp(-x * x * 9.0) * (1.0 - x * x);
    float along = smoothstep(0.0, 0.25, vRing.y) * (1.0 - smoothstep(0.55, 1.0, vRing.y));
    c = (GOLD * (1.5 * vLit + 0.04) + FLASH * (4.0 * vFlare)) * core * along;
  } else {
    float r2 = dot(vRing.xy, vRing.xy);
    c = FLASH * vLit * ((exp(-r2 * 16.0) * 7.0 + exp(-r2 * 4.0) * 0.9) * max(1.0 - r2, 0.0));
  }
  gl_FragColor = vec4(c * vFog, 1.0);
}`;

// ── Geometry ─────────────────────────────────────────────────────────────────────────

function trailGeometry(): THREE.BufferGeometry {
    const pos: number[] = [];
    const attr: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < N; i++) {
        const base = pos.length / 3;
        for (let j = 0; j < S; j++) {
            for (const side of [-1, 1]) {
                pos.push(0, 0, 0);
                attr.push(j, i, side, 0);
            }
            if (j < S - 1) {
                const a = base + j * 2;
                index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            }
        }
    }
    for (let i = 0; i < N; i++) {
        const base = pos.length / 3;
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            pos.push(x, y, 0);
            attr.push(0, i, 0, 1);
        }
        index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aTrail", new THREE.Float32BufferAttribute(attr, 4));
    g.setIndex(index);
    return g;
}

/** The ticks start at the front of the ring (toward the camera) and run the way the
 *  players turn, like the hand of a clock. */
const TICK0 = Math.PI / 2;

function ringGeometry(): THREE.BufferGeometry {
    const pos: number[] = [];
    const attr: number[] = [];
    const index: number[] = [];
    const SEG = 160;
    for (let k = 0; k <= SEG; k++) {
        const th = (k / SEG) * TAU;
        for (const side of [-1, 1]) {
            const rr = R + side * RING_HW;
            pos.push(rr * Math.cos(th), RING_Y, rr * Math.sin(th));
            attr.push(th, side, 0, 0);
        }
        if (k < SEG) {
            const a = k * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    // Ticks: radial marks just outside the ring.
    for (let m = 0; m < N; m++) {
        const th = TICK0 + (m * TAU) / N;
        const cx = Math.cos(th), cz = Math.sin(th);
        const tx = -cz, tz = cx; // tangent: the mark's width
        const base = pos.length / 3;
        for (const along of [0, 1])
            for (const side of [-1, 1]) {
                const rr = R + 0.1 + along * 0.14;
                pos.push(rr * cx + tx * side * 0.014, RING_Y, rr * cz + tz * side * 0.014);
                attr.push(along, side, 1, m);
            }
        index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    // Flash billboards: placed in the shader.
    for (let k = 0; k < FLASHES; k++) {
        const base = pos.length / 3;
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            pos.push(0, 0, 0);
            attr.push(x, y, 2, k);
        }
        index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aRing", new THREE.Float32BufferAttribute(attr, 4));
    g.setIndex(index);
    return g;
}

/** The disc's profile, (radius, height), from the middle of the underside out round the
 *  rolled rim and back in across the top: a shallow dish, and a soft groove where the
 *  ring lies. LatheGeometry turns it. */
function discGeometry(): THREE.LatheGeometry {
    const g = 0.07; // the groove's half-width
    const pts: [number, number][] = [
        [0, -0.15],
        [1.2, -0.15],
        [2.02, -0.145],
        [2.12, -0.13],
        [2.18, -0.105],
        [2.208, -0.075],
        [2.215, -0.05],
        [2.205, -0.028],
        [2.18, -0.011],
        [2.14, -0.002],
        [2.08, 0],
        [R + g, 0],
        [R + g * 0.7, -0.004],
        [R + g * 0.4, -0.01],
        [R, -0.0125],
        [R - g * 0.4, -0.01],
        [R - g * 0.7, -0.004],
        [R - g, 0],
        [1.2, -0.006],
        [0.6, -0.012],
        [0, -0.014],
    ];
    const geo = new THREE.LatheGeometry(
        pts.map(([x, y]) => new THREE.Vector2(x, y)),
        128,
    );
    // Planar texture coordinates from above, so the stone's grain lies flat across it.
    const p = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4.6 + 0.5, p.getZ(i) / 4.6 + 0.5);
    return geo;
}

/** Dark polished basalt: a value-noise field for the colour and the bump. */
function stoneTextures() {
    const W = 256;
    const r = rng(23);
    const G = 32;
    const grid = new Float32Array(G * G).map(() => r());
    const at = (x: number, y: number) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const g = (a: number, b: number) => grid[(((b % G) + G) % G) * G + (((a % G) + G) % G)];
        const top = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * u;
        const bot = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * u;
        return top + (bot - top) * v;
    };
    const col = new Uint8Array(W * W * 4);
    const bump = new Uint8Array(W * W * 4);
    for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
            let n = 0, amp = 0.5, fr = 4 / W;
            for (let o = 0; o < 4; o++) {
                n += amp * at(x * fr * 2, y * fr * 2);
                amp *= 0.5;
                fr *= 2.1;
            }
            const i = (y * W + x) * 4;
            const c = 0.17 + n * 0.12;
            col[i] = c * 0.9 * 255;
            col[i + 1] = c * 1.0 * 255;
            col[i + 2] = c * 1.04 * 255;
            col[i + 3] = 255;
            bump[i] = bump[i + 1] = bump[i + 2] = Math.min(255, n * 255);
            bump[i + 3] = 255;
        }
    const tex = (data: Uint8Array, srgb: boolean) => {
        const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 4;
        t.needsUpdate = true;
        return t;
    };
    return { color: tex(col, true), bump: tex(bump, false) };
}

// ── The beat object ──────────────────────────────────────────────────────────────────

export function createArena(
    water: WaterUniforms,
    envMap: THREE.Texture | null,
): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void } {
    const group = new THREE.Group();
    const inner = new THREE.Group();
    group.add(inner);
    const players = makePlayers();

    // Shared by reference: the trail shader reads the trails, the disc the heads (the
    // light they cast on the stone), the ring and the disc the flashes.
    const trail = new Float32Array(S * N * 4);
    const trailTex = new THREE.DataTexture(trail, S, N, THREE.RGBAFormat, THREE.FloatType);
    trailTex.magFilter = THREE.NearestFilter;
    trailTex.minFilter = THREE.NearestFilter;
    trailTex.generateMipmaps = false;
    trailTex.needsUpdate = true;
    const heads = new Float32Array(N * 4);
    const flashes = new Float32Array(FLASHES * 4);
    const joins = new Float32Array(N * 4);
    players.forEach((pl, i) => {
        joins[i * 4] = pl.slot;
        joins[i * 4 + 1] = pl.join;
        joins[i * 4 + 2] = joinAt(i);
    });

    // ── Trails and heads ──
    const trailGeo = trailGeometry();
    const trailMat = new THREE.ShaderMaterial({
        uniforms: { ...water, uTrail: { value: trailTex } },
        vertexShader: TRAIL_VERT,
        fragmentShader: TRAIL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const trails = new THREE.Mesh(trailGeo, trailMat);
    trails.frustumCulled = false; // placed by the shader
    trails.name = "v2-arena-trails";

    // ── The ring, its ticks and the flashes ──
    const ringU = {
        uProgress: { value: 0 },
        uJoin: { value: joins },
        uFlash: { value: flashes },
        uGold: { value: 0 },
        uGlimmer: { value: 0 },
        uTime: { value: 0 },
        uRipple: { value: new THREE.Vector2() },
    };
    const ringGeo = ringGeometry();
    const ringMat = new THREE.ShaderMaterial({
        uniforms: { ...water, ...ringU },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.frustumCulled = false; // the flashes go wherever the play does
    ring.name = "v2-arena-ring";

    // ── The stone ──
    const stone = stoneTextures();
    const discGeo = discGeometry();
    const discU = {
        uHeads: { value: heads },
        uFlash: { value: flashes },
        uRingLit: { value: 0 },
        uRingGold: { value: 0 },
    };
    const discMat = new THREE.MeshStandardMaterial({
        map: stone.color,
        bumpMap: stone.bump,
        bumpScale: 0.9,
        roughness: 0.48,
        metalness: 0,
        envMap,
        envMapIntensity: 0.55,
    });
    discMat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, discU);
        injectWaterFog(shader, water);
        shader.vertexShader = injectAt(shader.vertexShader, "#include <common>", "varying vec3 vArenaLocal;");
        shader.vertexShader = injectAt(shader.vertexShader, "#include <begin_vertex>", "vArenaLocal = transformed;");
        shader.fragmentShader = injectAt(
            shader.fragmentShader,
            "#include <common>",
            `varying vec3 vArenaLocal;
uniform vec4 uHeads[${N}];
uniform vec4 uFlash[${FLASHES}];
uniform float uRingLit;
uniform float uRingGold;`,
        );
        shader.fragmentShader = injectAt(
            shader.fragmentShader,
            "#include <emissivemap_fragment>",
            /* glsl */ `{
  // Light that falls on the stone (so it takes the stone's colour): the ring either side
  // of it, and each player and flash as a small lamp just above the floor (a point
  // light's falloff on a plane: h / d^3). Only the top face, where they are.
  vec3 ap = vArenaLocal;
  float top = smoothstep(-0.04, -0.016, ap.y);
  float dR = length(ap.xz) - ${f(R)};
  vec3 light = mix(${PALE}, ${GOLD} * 1.6, uRingGold) * uRingLit * (7.0 * exp(-dR * dR / 0.0022) + 1.1 * exp(-dR * dR / 0.1));
  for (int k = 0; k < ${N}; k++) {
    vec4 h = uHeads[k];
    vec3 dv = h.xyz - ap;
    float hy = max(dv.y, 0.04);
    float q = dot(dv.xz, dv.xz) + hy * hy;
    light += ${HEAD} * (h.w * hy / (q * sqrt(q)));
  }
  for (int k = 0; k < ${FLASHES}; k++) {
    vec4 fl = uFlash[k];
    vec3 dv = fl.xyz - ap;
    float hy = max(dv.y, 0.04);
    float q = dot(dv.xz, dv.xz) + hy * hy;
    light += ${FLASH} * (fl.w * 1.3 * hy / (q * sqrt(q)));
  }
  totalEmissiveRadiance += diffuseColor.rgb * light * top;
}`,
        );
    };
    discMat.customProgramCacheKey = () => "v2-arena-disc";
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.name = "v2-arena-disc";

    inner.add(disc, ring, trails);

    // ── Per-frame scratch ──
    const F = new Float64Array(3);
    const G = new Float64Array(3);
    // The game positions a few moments back, for the flashes' afterglow.
    const LAGS = 6, LAG_DT = 0.06;
    const past = new Float64Array(N * LAGS * 3);
    // Pairs that can flash: each player has two rivals, the ones either side of it by
    // number (so always of the other side: even against odd), each pair with its own slow
    // wave deciding when it is a fight. Every opposing pair would flash several times a
    // second; twelve rivalries give one every few seconds.
    const NP = N;
    const pairA = new Uint8Array(NP), pairB = new Uint8Array(NP), pairPh = new Float64Array(NP);
    const pr = rng(5);
    for (let i = 0; i < NP; i++) {
        pairA[i] = i;
        pairB[i] = (i + 1) % N;
        pairPh[i] = pr() * TAU;
    }
    const best = new Float64Array(FLASHES * 4); // xyz, strength, kept strongest-first

    // ── The visitor's cursor: the latest ray, and where it meets the players' plane ──
    const rayWorld = new THREE.Ray();
    const rayLocal = new THREE.Ray();
    const toLocal = new THREE.Matrix4();
    const V = new Float64Array(3);
    let hasRay = false;
    let wanted = 0; // the strength asked for
    let strength = 0; // eased
    let primed = false; // the hit point has been put on the cursor once
    let hitX = 0, hitZ = 0; // damped
    let lastTime = -1;

    /** Eases the response and moves the damped hit point (in update, after the sway, so
     *  the ray is taken into the group as it is drawn this frame). Only a hit over the
     *  arena or just round it counts; anywhere else the response fades out. */
    function followCursor(time: number) {
        const dt = lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
        lastTime = time;
        let target = 0;
        if (hasRay) {
            inner.updateWorldMatrix(true, false);
            toLocal.copy(inner.matrixWorld).invert();
            rayLocal.copy(rayWorld).applyMatrix4(toLocal);
            const o = rayLocal.origin, d = rayLocal.direction;
            if (d.y < -1e-3) {
                const t = (Y_RUN - o.y) / d.y;
                if (t > 0) {
                    const x = o.x + d.x * t, z = o.z + d.z * t;
                    target = wanted * (1 - smooth(R + 0.6, R + 2.0, Math.hypot(x, z)));
                    if (!primed) {
                        hitX = x;
                        hitZ = z;
                        primed = true;
                    }
                    const k = 1 - Math.exp(-dt * HIT_FOLLOW);
                    hitX += (x - hitX) * k;
                    hitZ += (z - hitZ) * k;
                }
            }
        }
        strength += (target - strength) * (1 - Math.exp(-dt * CUR_EASE));
        // Once it has faded out, let go: the next cursor starts from where it is.
        if (target === 0 && strength < 1e-3) {
            strength = 0;
            primed = false;
        }
    }

    /** A point of a trail, veered round the cursor's hit point and held on the stone.
     *  `w` is how far the game has taken over (inside the ring while playing, on the disc
     *  while orbiting). Continuous everywhere: at no push it returns the point exactly. */
    function veer(x: number, y: number, z: number, w: number, out: Float64Array) {
        out[0] = x;
        out[1] = y;
        out[2] = z;
        if (strength <= 0) return out;
        const dx = x - hitX, dz = z - hitZ, dy = y - Y_RUN;
        const k = VEER_PUSH * strength * Math.exp(-(dx * dx + dz * dz) / (VEER_R * VEER_R) - (dy * dy) / VEER_H2);
        if (k < 1e-6) return out;
        let nx = x + dx * k, nz = z + dz * k;
        // The hold: only the outward part of the push is limited, as the difference of a
        // soft clamp before and after it, so a point that isn't pushed never moves.
        const lim = KEEP_RING + (KEEP_DISC - KEEP_RING) * (1 - w);
        const r0 = Math.hypot(x, z), r1 = Math.hypot(nx, nz);
        if (r1 > 1e-6) {
            const rf = Math.max(0, r0 + softLimit(r1, lim) - softLimit(r0, lim));
            nx *= rf / r1;
            nz *= rf / r1;
        }
        out[0] = nx;
        out[2] = nz;
        return out;
    }

    return {
        group,
        pointer(ray, s) {
            hasRay = ray !== null;
            if (ray) rayWorld.copy(ray);
            wanted = clamp01(s);
        },
        update(progress, time) {
            // The players' ways in run on the progress itself (eased from rest by the
            // scene); the ring's gold and the game take over on the beat's own clock.
            const p = clamp01(progress);
            const tc = clock(p);
            const w = ease(PLAY[0], PLAY[1], tc);

            // The disc hangs level in the water, breathing a little (first, so the
            // cursor's ray is taken into the group as it is drawn this frame).
            inner.position.y = Math.sin(time * 0.29) * 0.03;
            inner.rotation.x = Math.sin(time * 0.17) * 0.008;
            inner.rotation.z = Math.sin(time * 0.13) * 0.008;
            followCursor(time);

            // The trails: each point is the formation a little earlier in the progress,
            // blended toward the game a little earlier in time, then veered round the
            // cursor (the whole trail bends round it as it passes).
            for (let i = 0; i < N; i++) {
                const pl = players[i];
                for (let j = 0; j < S; j++) {
                    const lam = j / (S - 1);
                    formationAt(pl, p - lam * DP, time, F);
                    playAt(pl, time - lam * DT, G);
                    veer(F[0] + (G[0] - F[0]) * w, F[1] + (G[1] - F[1]) * w, F[2] + (G[2] - F[2]) * w, w, V);
                    const o = (i * S + j) * 4;
                    trail[o] = V[0];
                    trail[o + 1] = V[1];
                    trail[o + 2] = V[2];
                    trail[o + 3] = 1;
                }
                // The head flares as it joins the ring.
                const g = (p - pl.join) / JOIN_FLARE;
                const glow = 1 + 1.6 * Math.exp(-g * g);
                const o = i * S * 4;
                trail[o + 3] = glow;
                heads[i * 4] = trail[o];
                heads[i * 4 + 1] = trail[o + 1];
                heads[i * 4 + 2] = trail[o + 2];
                heads[i * 4 + 3] = 0.18 * glow;
            }
            trailTex.needsUpdate = true;

            // Flashes: where two opposing players pass close, a brief burst that fades
            // over a quarter of a second at the spot they met. Only once they play.
            best.fill(0);
            if (w > 0.001) {
                for (let i = 0; i < N; i++)
                    for (let l = 0; l < LAGS; l++) {
                        playAt(players[i], time - l * LAG_DT, G);
                        past.set(G, (i * LAGS + l) * 3);
                    }
                for (let pi = 0; pi < NP; pi++) {
                    const a = pairA[pi], b = pairB[pi];
                    const gate = smooth(0.78, 0.96, 0.5 + 0.5 * Math.sin(time * 0.31 + pairPh[pi]));
                    if (gate <= 0) continue;
                    let s = 0, at = 0;
                    for (let l = 0; l < LAGS; l++) {
                        const ia = (a * LAGS + l) * 3, ib = (b * LAGS + l) * 3;
                        const d2 = (past[ia] - past[ib]) ** 2 + (past[ia + 1] - past[ib + 1]) ** 2 + (past[ia + 2] - past[ib + 2]) ** 2;
                        const v = Math.exp(-d2 / 0.014) * Math.exp(-(l * LAG_DT) / 0.11);
                        if (v > s) {
                            s = v;
                            at = l;
                        }
                    }
                    s *= gate * w;
                    if (s <= best[(FLASHES - 1) * 4 + 3]) continue;
                    // Keep the strongest few, strongest first.
                    let k = FLASHES - 1;
                    while (k > 0 && best[(k - 1) * 4 + 3] < s) {
                        best.copyWithin(k * 4, (k - 1) * 4, k * 4);
                        k--;
                    }
                    const ia = (a * LAGS + at) * 3, ib = (b * LAGS + at) * 3;
                    // Where they met, veered like the players themselves.
                    veer((past[ia] + past[ib]) * 0.5, (past[ia + 1] + past[ib + 1]) * 0.5, (past[ia + 2] + past[ib + 2]) * 0.5, w, V);
                    best[k * 4] = V[0];
                    // A little above the pair, so the billboard's glow never dips into the
                    // stone (no soft-particle depth fade here: it would show a hard cut).
                    best[k * 4 + 1] = V[1] + 0.08;
                    best[k * 4 + 2] = V[2];
                    best[k * 4 + 3] = s;
                }
            }
            flashes.set(best);

            // The ring: drawn behind each player since it joined; how much of it is lit
            // (for the light it casts on the stone); gold once closed.
            let lit = 0;
            for (let i = 0; i < N; i++) lit += clamp01((OMEGA * (p - players[i].join)) / (TAU / N));
            const gold = ease(GOLD_AT[0], GOLD_AT[1], tc);
            ringU.uProgress.value = p;
            ringU.uGold.value = gold;
            ringU.uGlimmer.value = 0.04 + 0.08 * smooth(JOIN_FIRST, JOIN_LAST, p);
            ringU.uTime.value = time;
            discU.uRingLit.value = (lit / N) * (1 + 1.4 * gold);
            discU.uRingGold.value = gold;
            // The ring answers the cursor from its nearest point, strongest when the
            // cursor is near the ring itself (at the very middle no point is nearest).
            const hr = Math.hypot(hitX, hitZ);
            ringU.uRipple.value.set(Math.atan2(hitZ, hitX), strength * (1 - smooth(0.25, 2.2, Math.abs(hr - R))));
        },
        focus(out) {
            return disc.getWorldPosition(out);
        },
        dispose() {
            trailGeo.dispose();
            trailMat.dispose();
            ringGeo.dispose();
            ringMat.dispose();
            discGeo.dispose();
            discMat.dispose();
            stone.color.dispose();
            stone.bump.dispose();
            trailTex.dispose();
        },
    };
}
