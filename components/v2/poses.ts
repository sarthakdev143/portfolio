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

export const BEAT_COUNT = 8;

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
export const HOLDS: number[] = [0.3, 0.5, 0.55, 0.5, 0.5, 0.5, 0.5, 0.45];

/** How long each beat's change plays by itself once you arrive (seconds). */
export const AUTO = [0, 3.2, 3.6, 4.6, 4.2, 4.2, 4.6, 2.8];

type V3 = [number, number, number];
type Shot = { cam: V3; look: V3; pos: V3; roll: number };
type Light = { key: number; soft: number; exposure: number; lamp: number };

/** Where each beat's object hangs (native units). */
export const AT = {
    tablet: [7, -62, -3] as V3,
    reel: [8, -98, -4] as V3,
    arena: [7, -136, -6] as V3,
    warden: [6, -172, -4] as V3,
    proof: [6, -206, -8] as V3,
    seabed: [8, -242, -6] as V3,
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
    // 5 · Unkneel: looking down at the arena forming; the trident stands behind it.
    {
        a: { cam: [-0.2, -116.1, 28.5], look: [-0.2, -137.8, -6], pos: [22, -141, -10], roll: 0.03 },
        b: { cam: [0, -117.5, 26], look: [0, -137.8, -6], pos: [22, -141.3, -10], roll: 0.03 },
        light: { key: 0.8, soft: 0.5, exposure: 1.05, lamp: 30 },
    },
    // 6 · Toolwarden: the gate forms at the trident's head; the eel comes from the right.
    {
        a: { cam: [-9, -173, 40], look: [-0.5, -172.5, -2], pos: [6, -179.5, -8], roll: 0 },
        b: { cam: [-8, -172.8, 36.5], look: [0, -172.5, -2], pos: [6, -179.8, -8], roll: 0 },
        light: { key: 0.6, soft: 0.6, exposure: 1.05, lamp: 34 },
    },
    // 7 · Proof: the names in the rock light up; the trident to the right.
    {
        a: { cam: [-6, -207.5, 38], look: [1, -207, -4], pos: [16.6, -209, -4], roll: 0.03 },
        b: { cam: [-5.2, -207.3, 34.5], look: [1.3, -207, -4], pos: [15.8, -209.3, -4], roll: 0.03 },
        light: { key: 1.2, soft: 1, exposure: 1.05, lamp: 32 },
    },
    // 8 · The seabed: the trident is planted in the sand; light rises from it.
    {
        a: { cam: [-12, -230.5, 44], look: [1.5, -234.5, -5], pos: [8, -229, -6], roll: 0 },
        b: { cam: [-11, -231, 41], look: [1.8, -234.5, -5], pos: [8, -234.3, -6], roll: 0 },
        light: { key: 0.7, soft: 0.8, exposure: 1.05, lamp: 40 },
    },
];

/** Each beat's hold ends closer to its subject: the camera and its aim move together toward
 *  it (so it grows where it is, and the words stay clear), like the film's push-in. */
const SUBJECT: (V3 | null)[] = [null, null, AT.tablet, AT.reel, AT.arena, AT.warden, AT.proof, null];
const PUSH = 0.13;
/** How far the aim drifts left as it closes (the subject moves away from the words), per
 *  beat: none where the trident already sits at the right edge (beats 4 and 7). */
const DRIFT = [0, 0, -1.2, 0, -1.2, -1.2, 0, 0];
for (let k = 0; k < BEATS.length; k++) {
    const at = SUBJECT[k];
    if (!at) continue;
    const a = BEATS[k].a;
    const d: V3 = [(at[0] - a.cam[0]) * PUSH, (at[1] - a.cam[1]) * PUSH, (at[2] - a.cam[2]) * PUSH];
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
        mixShot(p, cur.a, cur.b, ease(hc));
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
            // The trident drops and is planted (by the strike, a third of the way in).
            const drop = smooth(0, 0.34, hc);
            p.pos.y = lerp(cur.a.pos[1], cur.b.pos[1], drop * drop);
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
