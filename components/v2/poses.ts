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
};

/** Each beat's hold as a fraction of its section (set by Stage from the page). */
export const HOLDS: number[] = [0.3, 0.5, 0.55, 0.5, 0.5, 0.5, 0.5, 0.85];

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

/** Each beat: where its hold starts and ends, and how it is lit. */
const BEATS: { a: Shot; b: Shot; light: Light }[] = [
    // 1 · Under the surface, looking up at the trident reaching for the light.
    {
        a: { cam: [-6.6, -11.4, 13.5], look: [-3.5, -4.6, 0], pos: [0, -11, 0], roll: -0.1 },
        b: { cam: [-6.3, -11.6, 12.4], look: [-3.3, -4.9, 0], pos: [0, -10.6, 0], roll: -0.1 },
        light: { key: 3, soft: 0, exposure: 1, lamp: 0 },
    },
    // 2 · Deep water, level with the trident's head: the gold climbs its flutes.
    {
        a: { cam: [-4.6, -25.4, 15], look: [-1.7, -25.2, 0], pos: [0.5, -30, 0], roll: -0.16 },
        b: { cam: [-4.2, -26.2, 14.2], look: [-1.5, -25.8, 0], pos: [0.5, -30.4, 0], roll: -0.16 },
        light: { key: 0.5, soft: 0, exposure: 0.62, lamp: 30 },
    },
    // 3 · OSS-Scout: the tablet upper right, the trident beside it as its lamp.
    {
        a: { cam: [-8, -64.5, 40], look: [-1, -64, -2], pos: [15.5, -64, -6], roll: -0.04 },
        b: { cam: [-7, -64.3, 36], look: [-0.6, -64, -2], pos: [15.5, -64.3, -6], roll: -0.04 },
        light: { key: 1.6, soft: 1, exposure: 0.7, lamp: 36 },
    },
    // 4 · Doomscroller: the stream of fish pours into a vertical frame; the trident to its right.
    {
        a: { cam: [0.5, -97.35, 36.4], look: [0.5, -99, -4], pos: [15.7, -102, -6], roll: 0.04 },
        b: { cam: [0.8, -97.5, 33.5], look: [0.6, -99, -4], pos: [15.7, -102.3, -6], roll: 0.04 },
        light: { key: 0.8, soft: 0.6, exposure: 0.7, lamp: 30 },
    },
    // 5 · Unkneel: looking down at the arena forming; the trident stands behind it.
    {
        a: { cam: [-0.2, -116.1, 28.5], look: [-0.2, -137.8, -6], pos: [22, -141, -10], roll: 0.03 },
        b: { cam: [0, -117.5, 26], look: [0, -137.8, -6], pos: [22, -141.3, -10], roll: 0.03 },
        light: { key: 0.8, soft: 0.5, exposure: 0.7, lamp: 30 },
    },
    // 6 · Toolwarden: the gate forms at the trident's head; the eel comes from the right.
    {
        a: { cam: [-9, -173, 40], look: [-0.5, -172.5, -2], pos: [6, -179.5, -8], roll: 0 },
        b: { cam: [-8, -172.8, 36.5], look: [0, -172.5, -2], pos: [6, -179.8, -8], roll: 0 },
        light: { key: 0.6, soft: 0.6, exposure: 0.68, lamp: 34 },
    },
    // 7 · Proof: the names in the rock light up; the trident to the right.
    {
        a: { cam: [-6, -207.5, 38], look: [1, -207, -4], pos: [19, -209, -4], roll: 0.03 },
        b: { cam: [-5.2, -207.3, 34.5], look: [1.3, -207, -4], pos: [19, -209.3, -4], roll: 0.03 },
        light: { key: 1.2, soft: 1, exposure: 0.72, lamp: 32 },
    },
    // 8 · The seabed: the trident is planted in the sand; light rises from it.
    {
        a: { cam: [-12, -230.5, 44], look: [1.5, -234.5, -5], pos: [8, -229, -6], roll: 0 },
        b: { cam: [-11, -231, 41], look: [1.8, -234.5, -5], pos: [8, -234.3, -6], roll: 0 },
        light: { key: 0.7, soft: 0.8, exposure: 0.75, lamp: 40 },
    },
];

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
    };
}

export function poseAt(u: number, out: Pose = newPose()): Pose {
    const p = out;
    const k = Math.min(BEAT_COUNT - 1, Math.max(0, Math.floor(u)));
    const f = Math.min(1, u - k);
    const hold = HOLDS[k] ?? 0.5;
    const inHold = f < hold;
    const h = inHold ? f / hold : 1; // hold progress
    const last = k === BEAT_COUNT - 1;
    const t = inHold || last ? 0 : ease((f - hold) / (1 - hold)); // travel progress

    const cur = BEATS[k];
    if (inHold || last) {
        mixShot(p, cur.a, cur.b, ease(h));
        mixLight(p, cur.light, cur.light, 0);
    } else {
        const next = BEATS[k + 1];
        mixShot(p, cur.b, next.a, t, k === 0 ? 1.2 : 2.5);
        mixLight(p, cur.light, next.light, smooth(0.1, 0.9, t));
    }

    // Each beat's own change: 0 before its hold, scrubbed through it, 1 after.
    for (let i = 0; i < BEAT_COUNT; i++) p.prog[i] = i < k ? 1 : i > k ? 0 : h;
    // How present each object is: its own section, and the travel into it.
    for (let i = 0; i < BEAT_COUNT; i++) {
        const d = u - i;
        p.near[i] = d > -1 && d < 1.35 ? 1 : 0;
    }

    // The trident's gold: none at the surface; it climbs during beat 2's hold; then it stays.
    if (k === 0) {
        p.fill = 0;
        p.glow = 0;
        p.lamp = inHold ? 0 : 6 * smooth(0.7, 1, t);
    } else if (k === 1 && inHold) {
        p.fill = smooth(0.05, 0.8, h);
        p.glow = 3.5 * smooth(0.0, 0.5, h);
        p.lamp = lerp(6, 30, smooth(0.1, 0.85, h));
    } else {
        p.fill = 1;
        p.glow = 3.5;
    }
    // Beat 3's lamp swells as the crack seals.
    if (k === 2 && inHold) p.lamp = lerp(30, 42, smooth(0.2, 0.9, h));
    // Beat 8: the trident drops and is planted (by the strike, a third of the way in).
    if (last) {
        const drop = smooth(0, 0.34, h);
        p.pos.y = lerp(cur.a.pos[1], cur.b.pos[1], drop * drop);
        p.lamp = lerp(30, 46, smooth(0.3, 0.6, h));
    }
    // Light from the surface dies away as we go down.
    if (k === 0) p.key = lerp(3, 0.5, smooth(0.1, 0.8, t));
    if (k === 0 && !inHold) p.exposure = lerp(1, 0.62, smooth(0.2, 0.95, t));
    p.fov = k === 0 ? lerp(32, 30, t) : 30;
    return p;
}
