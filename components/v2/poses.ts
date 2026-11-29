// components/v2/poses.ts
// Where the camera and the trident are at every point of the timeline, and how each beat
// is lit.
//
// The rule: anything worth watching happens inside a beat's HOLD, slowly, scrubbed by the
// scroll (the gold climbing the flutes, the crack sealing). The TRAVEL between beats is
// only travel: the camera and the trident move together, smoothly; nothing turns over.
//
// u = beat index + progress through that beat's section; each section is a hold followed
// by a travel, split per beat (HOLDS, measured from the page by Stage).
// World units are the trident model's own (19.55 tall); the water's surface is y = 0.
import * as THREE from "three";
import { ARENA, bell, clamp01 as unit, clock, ease as rise, easeIn, HEAL, NAMES, REEL, STRIKE, WARD, CAREER } from "./beats/timing";

export const BEAT_COUNT = 9;

export type Pose = {
    cam: THREE.Vector3;
    look: THREE.Vector3;
    /** The trident's origin (the middle of its shaft) and its lean in the picture plane. */
    pos: THREE.Vector3;
    roll: number;
    fill: number; // how far up the shaft the gold has climbed: 0 none → 1 all
    glow: number; // the flutes' gold, emissive strength
    lamp: number; // the light at the head (three.js intensity)
    key: number; // the light from above
    soft: number; // a soft cool light from the camera's side, to show a beat's object
    exposure: number;
    fov: number;
    /** Each beat's own change, 0–1 (0 before its hold, 1 once past it). */
    prog: number[];
    /** How present each beat's object should be (0: not drawn). */
    near: number[];
    /** In a move between beats: how far along (0 in a hold). */
    travel: number;
    /** The camera's bank (radians) and its widening (degrees) while travelling. */
    bank: number;
    fovPush: number;
    /** God rays from the surface (shallow water only). */
    rays: number;
};

/** Each beat's hold as a fraction of its section (set by Stage from the page). */
export const HOLDS: number[] = [0.3, 0.5, 0.55, 0.5, 0.5, 0.5, 0.5, 0.5, 0.45];

/** How long each beat's change plays by itself once you arrive (seconds). The tablet's
 *  gold now waits for the trident's bow and its seal is held, so it has more time, to run
 *  no faster than it did. The reel's has the most to do (the stream bends, the light laps
 *  the frame, 455 fish swim to their places, the picture develops, the bar plays): 8 s
 *  lets every fish swim, not dart. The arena's twelve join a beat apart, then the ring
 *  ignites under the trident's strike. */
export const AUTO = [0, 4.3, 5.6, 8.0, 6.4, 5.7, 5.0, 6.2, 3.8];

type V3 = [number, number, number];
type Shot = { cam: V3; look: V3; pos: V3; roll: number };
type Light = { key: number; soft: number; exposure: number; lamp: number };

/** Where each beat's object hangs (native units). */
export const AT = {
    tablet: [7, -62, -3] as V3,
    reel: [8, -98, -4] as V3,
    arena: [7, -136, -6] as V3,
    warden: [6, -172, -4] as V3,
    career: [7, -206, -5] as V3,
    proof: [6, -240, -8] as V3,
    seabed: [8, -276, -6] as V3,
};

/** Each beat: where its hold starts and ends, and how it is lit. (Exported for review
 *  tooling: the scene hangs it on window in ?still mode so shots can be tuned live.) */
export const BEATS: { a: Shot; b: Shot; light: Light }[] = [
    // 1 · Under the surface, looking up at the trident reaching for the light.
    {
        a: { cam: [-6.6, -11.4, 13.5], look: [-3.5, -4.6, 0], pos: [0, -11, 0], roll: -0.1 },
        b: { cam: [-6.3, -11.6, 12.4], look: [-3.3, -4.9, 0], pos: [0, -10.6, 0], roll: -0.1 },
        light: { key: 3, soft: 0, exposure: 1, lamp: 0 },
    },
    // 2 · Deep water, level with the trident's head: the gold climbs its flutes.
    {
        a: { cam: [-5, -24, 17], look: [-1.9, -24.2, 0], pos: [0.5, -30, 0], roll: -0.16 },
        b: { cam: [-4.6, -24.5, 16], look: [-1.7, -24.4, 0], pos: [0.5, -30.4, 0], roll: -0.16 },
        light: { key: 0.5, soft: 0, exposure: 0.95, lamp: 30 },
    },
    // 3 · OSS-Scout: the tablet upper right, the trident beside it as its lamp.
    {
        a: { cam: [-8, -64.5, 40], look: [-1, -64, -2], pos: [15.5, -64, -6], roll: -0.04 },
        b: { cam: [-7, -64.3, 36], look: [-0.6, -64, -2], pos: [15.5, -64.3, -6], roll: -0.04 },
        light: { key: 1.6, soft: 1, exposure: 1.05, lamp: 36 },
    },
    // 4 · Doomscroller: the stream of fish pours into a vertical frame; the trident to its right.
    {
        a: { cam: [0.5, -97.35, 36.4], look: [0.5, -99, -4], pos: [15.7, -102, -6], roll: 0.04 },
        b: { cam: [0.8, -97.5, 33.5], look: [0.6, -99, -4], pos: [15.7, -102.3, -6], roll: 0.04 },
        light: { key: 0.8, soft: 0.6, exposure: 1.05, lamp: 30 },
    },
    // 5 · Unkneel: looking down at the arena forming; the trident stands behind its right
    // rim (in frame on a 16:9 screen: the camera sits a sixth further back than it did, so
    // the disc leaves it room), to strike as the ring ignites.
    {
        a: { cam: [-0.2, -112.5, 34.5], look: [-0.2, -137.8, -6], pos: [18.4, -140, -13], roll: 0.03 },
        b: { cam: [0, -114, 31.5], look: [0, -137.8, -6], pos: [18.4, -140.3, -13], roll: 0.03 },
        light: { key: 0.8, soft: 0.5, exposure: 1.05, lamp: 30 },
    },
    // 6 · Toolwarden: the gate forms at the trident's head; the eel comes from the right.
    {
        a: { cam: [-9, -173, 40], look: [-0.5, -172.5, -2], pos: [6, -179.5, -8], roll: 0 },
        b: { cam: [-8, -172.8, 36.5], look: [0, -172.5, -2], pos: [6, -179.8, -8], roll: 0 },
        light: { key: 0.6, soft: 0.6, exposure: 1.05, lamp: 34 },
    },
    // 7 · Where I've worked: a gold thread comes toward us through three marks; the
    //     trident stands to the right of the newest.
    {
        a: { cam: [-6, -206.5, 38], look: [1.5, -206, -4], pos: [21.4, -209, -6], roll: 0.02 },
        b: { cam: [-5.4, -206.4, 35], look: [1.7, -206, -4], pos: [21.1, -209.3, -6], roll: 0.02 },
        light: { key: 1.0, soft: 0.8, exposure: 1.05, lamp: 30 },
    },
    // 8 · Proof: the names in the rock light up; the trident to the right.
    {
        a: { cam: [-6, -241.5, 38], look: [1, -241, -4], pos: [16.6, -243, -4], roll: 0.03 },
        b: { cam: [-5.2, -241.3, 34.5], look: [1.3, -241, -4], pos: [15.8, -243.3, -4], roll: 0.03 },
        light: { key: 1.2, soft: 1, exposure: 1.05, lamp: 32 },
    },
    // 9 · The seabed: the trident is planted in the sand; light rises from it.
    {
        a: { cam: [-12, -264.5, 44], look: [1.5, -268.5, -5], pos: [8, -263, -6], roll: 0 },
        b: { cam: [-11, -265, 41], look: [1.8, -268.5, -5], pos: [8, -268.3, -6], roll: 0 },
        light: { key: 0.7, soft: 0.8, exposure: 1.05, lamp: 40 },
    },
];

/** Each beat's hold ends closer to its subject: the camera and its aim move together toward
 *  it (so it grows where it is, and the words stay clear), like the film's push-in. */
const SUBJECT: (V3 | null)[] = [null, null, AT.tablet, AT.reel, AT.arena, AT.warden, AT.career, AT.proof, null];
/** How far toward its subject each beat's camera closes (beat 5 less: the trident stands
 *  near the right edge there and must stay in frame as the camera closes). */
const PUSH = [0, 0, 0.13, 0.13, 0.1, 0.13, 0.1, 0.13, 0];
/** How far the aim drifts left as it closes (the subject moves away from the words), per
 *  beat: none where the trident already sits at the right edge (beats 4, 5 and 7). */
const DRIFT = [0, 0, -1.2, 0, 0, -1.2, 0, 0, 0];
for (let k = 0; k < BEATS.length; k++) {
    const at = SUBJECT[k];
    if (!at) continue;
    const a = BEATS[k].a;
    const push = PUSH[k];
    const d: V3 = [(at[0] - a.cam[0]) * push, (at[1] - a.cam[1]) * push, (at[2] - a.cam[2]) * push];
    BEATS[k].b = {
        cam: [a.cam[0] + d[0], a.cam[1] + d[1], a.cam[2] + d[2]],
        // (the aim drifts a little left as it closes, so the subject moves away from the words)
        look: [a.look[0] + d[0] + DRIFT[k], a.look[1] + d[1], a.look[2] + d[2]],
        pos: BEATS[k].b.pos,
        roll: BEATS[k].b.roll,
    };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
/** A gentle in-and-out: slow to leave, slow to arrive, never a snap. */
const ease = (t: number) => {
    t = clamp01(t);
    return t * t * t * (t * (t * 6 - 15) + 10);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const A = new THREE.Vector3();
const B = new THREE.Vector3();
function mixShot(p: Pose, a: Shot, b: Shot, t: number, arc = 0) {
    p.cam.lerpVectors(A.set(...a.cam), B.set(...b.cam), t);
    // A travelling camera arcs out a little, so the move has a shape, not a slide.
    p.cam.z += arc * Math.sin(Math.PI * t);
    p.look.lerpVectors(A.set(...a.look), B.set(...b.look), t);
    p.pos.lerpVectors(A.set(...a.pos), B.set(...b.pos), t);
    p.roll = lerp(a.roll, b.roll, t);
}
function mixLight(p: Pose, a: Light, b: Light, t: number) {
    p.key = lerp(a.key, b.key, t);
    p.soft = lerp(a.soft, b.soft, t);
    p.exposure = lerp(a.exposure, b.exposure, t);
    p.lamp = lerp(a.lamp, b.lamp, t);
}

export function newPose(): Pose {
    return {
        cam: new THREE.Vector3(),
        look: new THREE.Vector3(),
        pos: new THREE.Vector3(),
        roll: 0,
        fill: 0,
        glow: 0,
        lamp: 0,
        key: 3,
        soft: 0,
        exposure: 1,
        fov: 32,
        prog: new Array(BEAT_COUNT).fill(0),
        near: new Array(BEAT_COUNT).fill(0),
        travel: 0,
        bank: 0,
        fovPush: 0,
        rays: 0,
    };
}

/**
 * @param auto each beat's change as played by itself since arrival (0–1); the change shown
 *   is the further of that and the scroll's own progress through the hold.
 */
export function poseAt(u: number, out: Pose = newPose(), auto?: readonly number[]): Pose {
    const p = out;
    const k = Math.min(BEAT_COUNT - 1, Math.max(0, Math.floor(u)));
    const f = Math.min(1, u - k);
    const hold = HOLDS[k] ?? 0.5;
    const inHold = f < hold;
    const h = inHold ? f / hold : 1; // hold progress (the camera's)
    const last = k === BEAT_COUNT - 1;
    const raw = inHold ? 0 : (f - hold) / (1 - hold);
    const t = ease(raw); // travel progress
    // The change: played by itself on arrival, or pushed along by the scroll.
    const hc = inHold ? Math.max(h, auto?.[k] ?? 0) : 1;

    const cur = BEATS[k];
    // After the last beat the dive rises back to the surface, ending on beat 1's opening
    // shot (the page then starts again from the top).
    const next = last ? BEATS[0] : BEATS[k + 1];
    if (inHold) {
        // The push-in runs the whole change at an even pace (the change's own smoothstep is
        // its ease in and out): a slow push, not a lunge in its middle.
        mixShot(p, cur.a, cur.b, hc);
        mixLight(p, cur.light, cur.light, 0);
    } else {
        mixShot(p, cur.b, next.a, t, k === 0 ? 1.2 : last ? 1 : 2.5);
        mixLight(p, cur.light, next.light, smooth(0.1, 0.9, t));
    }
    p.travel = inHold ? 0 : raw;
    // The camera leans into a move and widens a touch at its fastest: the feel of speed.
    const pace = inHold ? 0 : Math.sin(Math.PI * raw);
    const dx = next.a.cam[0] - cur.b.cam[0];
    p.bank = pace * 0.05 * Math.sign(dx || 1) * (last ? 0.5 : 1);
    p.fovPush = pace * (last ? 7 : 4);

    // Each beat's own change: 0 before its hold, played through it, 1 after.
    for (let i = 0; i < BEAT_COUNT; i++) p.prog[i] = i < k ? 1 : i > k ? 0 : hc;
    // How present each object is: its own section, and the travel into it.
    for (let i = 0; i < BEAT_COUNT; i++) {
        const d = u - i;
        p.near[i] = d > -1 && d < 1.35 && !(last && !inHold && i < k) ? 1 : 0;
    }

    // The trident's gold: none at the surface; it climbs during beat 2; then it stays (and
    // dims away as the dive rises back into the light).
    if (k === 0) {
        p.fill = 0;
        p.glow = 0;
        p.lamp = inHold ? 0 : 6 * smooth(0.7, 1, t);
    } else if (k === 1 && inHold) {
        p.fill = smooth(0.05, 0.8, hc);
        p.glow = 3.5 * smooth(0.0, 0.5, hc);
        p.lamp = lerp(6, 30, smooth(0.1, 0.85, hc));
    } else {
        p.fill = 1;
        p.glow = 3.5;
    }
    // Beat 3's lamp swells as the crack seals.
    if (k === 2 && inHold) p.lamp = lerp(30, 42, smooth(0.2, 0.9, hc));
    if (last) {
        if (inHold) {
            // The trident is planted (the scene runs this on the object's own progress, so
            // the strike lands with the ring and the thump).
            p.pos.y = plantY(hc);
            p.lamp = lerp(30, 46, smooth(0.3, 0.6, hc));
        } else {
            // Rising: the gold dims as the light from above takes over.
            const dim = 1 - smooth(0.55, 0.95, t);
            p.fill = dim;
            p.glow = 3.5 * dim;
            p.lamp = 46 * dim;
        }
    }
    // Light from the surface dies away as we go down (and returns on the way back up).
    if (k === 0) p.key = lerp(3, 0.5, smooth(0.1, 0.8, t));
    if (k === 0 && !inHold) p.exposure = lerp(1, 0.95, smooth(0.2, 0.95, t));
p.rays = k === 0 ? (inHold ? 1 : 1 - smooth(0.2, 0.7, t)) : last && !inHold ? smooth(0.6, 1, t) : 0;
    p.fov = (k === 0 ? lerp(32, 30, t) : last && !inHold ? lerp(30, 32, t) : 30) + p.fovPush;
    return p;
}

// ── Beat 8: the planting ──────────────────────────────────────────────────────────────

/** How far it rises before the blow, and where its foot meets the sand (native units). */
const PLANT_LIFT = 0.7;
const SAND_CONTACT = AT.seabed[1] + 19.55 / 2;
const T_STRIKE = clock(STRIKE);
/** The trident's height (native y) as it is planted, by the last beat's progress: it rises
 *  a little (the breath before the blow), drives down gathering speed, meets the sand at
 *  STRIKE (where the ring and the thump start) and the sand takes it the rest of the way,
 *  slowing to rest at the shot's planted depth. */
export function plantY(p: number): number {
    const a = BEATS[8].a.pos[1], b = BEATS[8].b.pos[1];
    const t = clock(p);
    const sink = 1 - (1 - unit((t - T_STRIKE) / 0.2)) ** 2;
    return a + PLANT_LIFT * rise(0, 0.19, t) + (SAND_CONTACT - a - PLANT_LIFT) * easeIn(0.19, T_STRIKE, t) + (b - SAND_CONTACT) * sink;
}

// ── The trident's act ─────────────────────────────────────────────────────────────────
// In every beat with an object the trident does the work: a slow gesture in time with the
// object's change, on the change's own clock (beats/timing.ts), shaped as anticipation, the
// act, and a settle. The scene plays it through a spring (its mass), lets it go when the
// visitor moves on, and keeps its dips away from the words on a phone.

/** What the trident does, as offsets from its place in the shot. lean: in the picture
 *  plane (radians, + turns its head to the left), about the point `hinge` stage units up
 *  the shaft from its middle (-3 its foot, 2.2 its head); nod: its head toward the camera
 *  (radians); x, y, z: a move (stage units); glow, lamp: added to its gold and its lamp. All
 *  are 0 on arrival and again when the change is done, so the move on starts from the shot. */
export type Act = { lean: number; hinge: number; nod: number; x: number; y: number; z: number; glow: number; lamp: number };

export function newAct(): Act {
    return { lean: 0, hinge: 0, nod: 0, x: 0, y: 0, z: 0, glow: 0, lamp: 0 };
}

/** Beat k's act at t, its own clock (0-1). Allocation-free. */
export function actAt(k: number, t: number, out: Act): Act {
    out.lean = out.hinge = out.nod = out.x = out.y = out.z = out.glow = out.lamp = 0;
    if (k === 2) {
        // OSS-Scout: a breath in, then it bows toward the crack (its head toward the
        // tablet and down, its tines tipped toward the stone) as the gold starts at the
        // top, and its head follows the gold down. As the crack seals its gold flares;
        // then it straightens. (A small lean: more and its left tine slips behind the
        // tablet's corner.)
        const [h0, h1] = HEAL;
        const breath = bell(t, 0, 0.09, 0.09, h0 + 0.14);
        const bow = bell(t, 0.05, h0 + 0.2, h1 - 0.04, 0.98);
        const follow = rise(h0 + 0.02, h1, t) * (1 - rise(h1 - 0.04, 0.98, t));
        const flare = bell(t, h1 - 0.08, h1 + 0.02, h1 + 0.02, 1);
        out.hinge = -1.5;
        out.lean = -0.03 * breath + 0.06 * bow;
        out.nod = 0.12 * bow;
        out.y = 0.1 * breath - 0.12 * bow - 0.2 * follow;
        out.z = 0.25 * bow;
        out.glow = 0.5 * bow + 1.4 * flare;
        out.lamp = 6 * bow + 16 * flare;
    } else if (k === 3) {
        // Doomscroller: a breath in, then it leans toward the frame and rises a little as
        // if drawing the stream in; its gold beats slowly, three times, as the rows of fish
        // take their places, and flares as the playback line runs; then it straightens.
        const [a0, a1] = REEL.arrive;
        const breath = bell(t, 0, 0.07, 0.07, 0.22);
        const call = bell(t, 0.04, REEL.trace[0] + 0.12, a1, 0.99);
        const fill = rise(a0 - 0.06, a1, t) * (1 - rise(a1, 0.99, t));
        const pulse = 0.5 - 0.5 * Math.cos(unit((t - a0) / (a1 - a0)) * Math.PI * 6);
        const post = bell(t, REEL.bar[0], REEL.bar[0] + 0.06, REEL.bar[0] + 0.06, 1);
        out.hinge = -1.2;
        out.lean = -0.025 * breath + 0.09 * call;
        out.nod = 0.05 * call;
        out.y = 0.08 * breath + 0.12 * fill;
        out.glow = 0.4 * call + 0.9 * pulse + 1.2 * post;
        out.lamp = 4 * call + 12 * pulse + 14 * post;
    } else if (k === 4) {
        // Unkneel: it turns toward the arena as the players come in; as the last of them
        // closes the ring it gathers (rising, drawing back, its gold swelling), then drives
        // down gathering speed and lands the blow as the ring ignites: its gold flashes
        // and dies away slowly while it rises back and straightens. It leans about its
        // foot, so its head goes toward the arena.
        const ig = ARENA.gold[0];
        const watch = rise(0.06, 0.42, t) * (1 - rise(ig + 0.04, 0.97, t));
        const gather = rise(ig - 0.22, ig - 0.08, t);
        const drive = easeIn(ig - 0.08, ig, t);
        const settle = rise(ig + 0.03, 0.98, t);
        const flash = bell(t, ig - 0.01, ig + 0.01, ig + 0.01, ig + 0.24);
        out.hinge = -2.5;
        out.y = 0.32 * gather - 0.8 * drive + 0.48 * settle;
        out.lean = 0.06 * watch - 0.04 * gather * (1 - drive) + 0.06 * drive * (1 - settle);
        out.nod = 0.08 * drive * (1 - settle);
        out.glow = 0.8 * gather * (1 - drive) + 2.2 * flash;
        out.lamp = 8 * gather * (1 - drive) + 34 * flash;
    } else if (k === 5) {
        // Toolwarden: the ward grows from its head, and it rises a little, holding it up,
        // its gold swelling; as the rim closes it draws back, and when the ward fires it
        // pushes its head toward the eel (about its foot, so the shaft never swings toward
        // the words) with a flash; then it eases back as the eel flees.
        const f = WARD.fire;
        const hold = rise(WARD.grow[0], WARD.grow[1], t) * (1 - rise(f + 0.08, 1, t));
        const brace = bell(t, WARD.rim[0], f - 0.02, f - 0.02, f + 0.03);
        const push = bell(t, f - 0.02, f + 0.06, f + 0.08, 0.98);
        const fire = bell(t, f - 0.01, f + 0.02, f + 0.02, f + 0.22);
        out.hinge = -3;
        out.y = 0.12 * hold;
        out.lean = 0.025 * brace - 0.045 * push;
        out.nod = 0.05 * push;
        out.glow = 0.6 * hold + 2 * fire;
        out.lamp = 6 * hold + 26 * fire;
    } else if (k === 6) {
        // Where I've worked: it watches the thread light, its gold swelling a little as each
        // mark ignites, and leans a touch toward the newest as the bead reaches it.
        const run = rise(CAREER.run[0], CAREER.run[1], t);
        const near = bell(t, CAREER.run[1] - 0.2, CAREER.run[1] - 0.02, CAREER.run[1] + 0.05, 0.99);
        out.hinge = -2;
        out.lean = 0.04 * near;
        out.y = 0.08 * run * (1 - rise(0.85, 1, t));
        out.glow = 0.5 * run + 0.9 * near;
        out.lamp = 6 * run + 14 * near;
    } else if (k === 7) {
        // Proof: a breath in, then it bows its head toward the rock (away from the camera)
        // and lowers it down the names as they light, so its lamp passes over them; as the
        // last completes it rises back with a last swell of light.
        const last = NAMES.t0 + 4 * NAMES.step + NAMES.dur;
        const breath = bell(t, 0, 0.07, 0.07, 0.2);
        const bow = bell(t, 0.04, NAMES.t0 + 0.1, last - 0.04, 0.99);
        const sweep = rise(NAMES.t0, 0.8, t) * (1 - rise(0.8, 1, t));
        const done = bell(t, last - 0.05, last + 0.02, last + 0.02, 1);
        out.hinge = -1.5;
        out.lean = -0.02 * breath + 0.06 * bow;
        out.nod = -0.12 * bow;
        out.y = 0.08 * breath - 0.6 * sweep;
        out.glow = 0.4 * bow + 1.2 * done;
        out.lamp = 8 * bow + 14 * done;
    } else if (k === 8) {
        // The seabed: the planting itself is in the trident's path (plantY); here only the
        // flash of gold as it meets the sand.
        const flash = bell(t, T_STRIKE - 0.01, T_STRIKE + 0.02, T_STRIKE + 0.02, T_STRIKE + 0.4);
        out.glow = 2 * flash;
        out.lamp = 16 * flash;
    }
    return out;
}
