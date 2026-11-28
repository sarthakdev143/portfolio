// components/v2/poses.ts
// Where the camera and the trident are at every point of the timeline.
//
// The rule: anything worth watching happens inside a beat's HOLD, slowly, scrubbed by the
// scroll (the gold climbing the flutes). The TRAVEL between beats is only travel: the
// camera and the trident move together, smoothly, and nothing turns over.
//
// u = beat index + progress through that beat's section; each section is a hold followed
// by a travel, and the split is set per beat (HOLDS, measured from the page by Stage).
// World units are the trident model's own (19.55 tall); the water's surface is y = 0.
import * as THREE from "three";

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
    exposure: number;
    shafts: number; // light shafts from the surface
    fov: number;
    heal: number; // beat 3: the tablet's crack sealed in gold, 0–1
    soft: number; // a soft cool light from the camera's side, to show a beat's object
};

/** Each beat's hold as a fraction of its section (set by Stage from the page). */
export const HOLDS: number[] = [0.3, 0.5, 0.55];

/** Where each beat's object hangs (native units). */
export const TABLET_AT: [number, number, number] = [7, -62, -3];

type Shot = { cam: [number, number, number]; look: [number, number, number]; pos: [number, number, number]; roll: number };

// Beat 1: under the surface, looking up at the trident reaching for the light.
const B1: Shot = { cam: [-6.6, -11.4, 13.5], look: [-3.5, -4.6, 0], pos: [0, -11, 0], roll: -0.1 };
// Beat 1's hold ends a little closer, the trident a little higher.
const B1_END: Shot = { cam: [-6.3, -11.6, 12.4], look: [-3.3, -4.9, 0], pos: [0, -10.6, 0], roll: -0.1 };
// Beat 2: deep water, level with the trident's head; it stands upright, the lamp.
const B2: Shot = { cam: [-4.6, -25.4, 15], look: [-1.7, -25.2, 0], pos: [0.5, -30, 0], roll: -0.16 };
const B2_END: Shot = { cam: [-4.2, -26.2, 14.2], look: [-1.5, -25.8, 0], pos: [0.5, -30.4, 0], roll: -0.16 };
// Beat 3: the tablet, the trident hanging beside it as its lamp.
// The tablet hangs upper right; the trident stands behind its top corner, a gold lamp
// edging the stone, while light from above grazes the carved face.
const B3: Shot = { cam: [-8, -64.5, 40], look: [-1, -64, -2], pos: [15.5, -64, -6], roll: -0.04 };
const B3_END: Shot = { cam: [-7, -64.3, 36], look: [-0.6, -64, -2], pos: [15.5, -64.3, -6], roll: -0.04 };
// On down (until the next beats are built): the camera sinks into the dark below.
const DEEP: Shot = { cam: [-6, -78, 30], look: [2, -82, -2], pos: [17, -90, 1], roll: -0.05 };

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
        exposure: 1,
        shafts: 0,
        fov: 32,
        heal: 0,
        soft: 0,
    };
}

export function poseAt(u: number, out: Pose = newPose()): Pose {
    const p = out;
    const k = Math.max(0, Math.floor(u));
    const f = u - k;
    const hold = HOLDS[k] ?? 0.4;
    const inHold = f < hold;
    const h = inHold ? f / hold : 1; // hold progress
    const t = inHold ? 0 : ease((f - hold) / (1 - hold)); // travel progress
    // Defaults each frame (the pose object is reused): beats set what they use.
    p.soft = 0;
    p.heal = 0;

    if (k === 0) {
        if (inHold) mixShot(p, B1, B1_END, ease(h));
        else mixShot(p, B1_END, B2, t, 1.2);
        p.fill = 0;
        p.glow = 0;
        // The gold only stirs as it arrives.
        p.lamp = 6 * smooth(0.7, 1, t);
        p.key = lerp(3, 0.5, smooth(0.1, 0.8, t));
        p.exposure = lerp(1, 0.62, smooth(0.2, 0.95, t));
        p.shafts = smooth(0.15, 0.45, t) * (1 - 0.5 * smooth(0.6, 1, t));
        p.fov = lerp(32, 30, t);
        return p;
    }
    if (k === 1) {
        if (inHold) {
            mixShot(p, B2, B2_END, ease(h));
            // The transformation, scrubbed: gold climbs the flutes from the pommel up and
            // the head becomes a lamp.
            p.fill = smooth(0.05, 0.8, h);
            p.glow = 3.5 * smooth(0.0, 0.5, h);
            p.lamp = lerp(6, 30, smooth(0.1, 0.85, h));
        } else {
            // The trident leads the way down and aside; the camera follows.
            mixShot(p, B2_END, B3, t, 2.5);
            p.soft = smooth(0.5, 1, t);
            p.fill = 1;
            p.glow = 3.5;
            p.lamp = 30;
        }
        p.key = 0.5 * (1 - (inHold ? 0 : t));
        p.exposure = lerp(0.62, 0.5, inHold ? 0 : t);
        p.shafts = 0;
        p.fov = 30;
        p.heal = 0;
        return p;
    }
    if (k === 2) {
        if (inHold) {
            mixShot(p, B3, B3_END, ease(h));
            // The fix, scrubbed: gold runs down the crack and seals it.
            p.heal = smooth(0.08, 0.85, h);
            // The lamp swells as the seam closes.
            p.lamp = lerp(30, 42, smooth(0.2, 0.9, h));
        } else {
            mixShot(p, B3_END, DEEP, t, 1.5);
            p.heal = 1;
            p.lamp = 42 - 12 * t;
        }
        p.fill = 1;
        p.glow = 3.5;
        p.key = 1.6;
        p.exposure = 0.7;
        p.soft = inHold ? 1 : 1 - t;
        p.shafts = 0;
        p.fov = 30;
        return p;
    }
    // Past the last built beat: hold the deep pose.
    mixShot(p, DEEP, DEEP, 0);
    p.fill = 1;
    p.glow = 3.5;
    p.lamp = 15;
    p.key = 0;
    p.exposure = 0.45;
    p.shafts = 0;
    p.fov = 30;
    p.heal = 1;
    return p;
}
