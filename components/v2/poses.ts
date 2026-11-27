// components/v2/poses.ts
// Where the camera and the trident are at every point of the timeline. u is beat index +
// progress through the beat: [k, k+0.25] is beat k's hold, (k+0.25, k+1) the move to the
// next. World units match the trident model (19.5 tall); the water's surface is y = 0.
//
// Beat 1: under the surface, looking up at the trident's head piercing the light.
// Move: it's pulled under and rolls head-down as the camera sinks with it; gold climbs
// its flutes; the light from above dies away.
// Beat 2: deep water, head-down, the trident is the lamp.
import * as THREE from "three";

export type Pose = {
    cam: THREE.Vector3;
    look: THREE.Vector3;
    /** The trident's origin (the middle of its shaft) and its roll in the picture plane. */
    pos: THREE.Vector3;
    roll: number;
    /** Light and glow, 0–1 or physical where noted. */
    fill: number; // how far up the shaft the gold has climbed: 0 none → 1 all
    glow: number; // the flutes' gold, emissive strength
    lamp: number; // the light at the head (three.js intensity)
    key: number; // the light from above
    exposure: number;
    shafts: number; // light shafts from the surface
    fov: number;
};

type Key = { t: number; cam: [number, number, number]; look: [number, number, number]; pos: [number, number, number]; roll: number };

// The move from beat 1 to beat 2, keyed on its own progress t (0–1).
const MOVE_1_2: Key[] = [
    { t: 0, cam: [-6.6, -11.4, 13.5], look: [-3.5, -4.6, 0], pos: [0, -11, 0], roll: -0.1 },
    { t: 0.3, cam: [-5.6, -15, 13.8], look: [-2.4, -9, 0], pos: [0.2, -14.5, 0], roll: -0.25 },
    { t: 0.55, cam: [-4.2, -21, 14.2], look: [-1.4, -20, 0], pos: [0.4, -19, 0], roll: -1.4 },
    { t: 0.85, cam: [-2.2, -30.5, 14.4], look: [-0.4, -33, 0], pos: [0.6, -28, 0], roll: -2.7 },
    { t: 1, cam: [-1.5, -33.5, 14.5], look: [-0.2, -36, 0], pos: [0.6, -30, 0], roll: -2.91 },
];

const v = (a: [number, number, number]) => new THREE.Vector3(...a);
const curve = (pick: (k: Key) => [number, number, number]) => new THREE.CatmullRomCurve3(MOVE_1_2.map((k) => v(pick(k))), false, "centripetal");
const camCurve = curve((k) => k.cam);
const lookCurve = curve((k) => k.look);
const posCurve = curve((k) => k.pos);

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The curve's parameter for a given key time (keys aren't evenly spaced along it). */
function along(t: number) {
    const ks = MOVE_1_2;
    for (let i = 0; i < ks.length - 1; i++) {
        if (t <= ks[i + 1].t) {
            const f = (t - ks[i].t) / (ks[i + 1].t - ks[i].t);
            return (i + f) / (ks.length - 1);
        }
    }
    return 1;
}
function rollAt(t: number) {
    const ks = MOVE_1_2;
    for (let i = 0; i < ks.length - 1; i++) {
        if (t <= ks[i + 1].t) {
            const f = (t - ks[i].t) / (ks[i + 1].t - ks[i].t);
            return lerp(ks[i].roll, ks[i + 1].roll, f * f * (3 - 2 * f));
        }
    }
    return ks[ks.length - 1].roll;
}

export function poseAt(u: number, out?: Pose): Pose {
    const p: Pose = out ?? {
        cam: new THREE.Vector3(),
        look: new THREE.Vector3(),
        pos: new THREE.Vector3(),
        roll: 0,
        fill: 0,
        glow: 0,
        lamp: 0,
        key: 0,
        exposure: 1,
        shafts: 1,
        fov: 32,
    };
    const HOLD = 0.25;
    if (u < HOLD) {
        // Beat 1's hold: the camera breathes in a little as you scroll.
        const h = u / HOLD;
        const a = MOVE_1_2[0];
        p.cam.set(...a.cam).add(new THREE.Vector3(0.25 * h, 0.15 * h, -0.6 * h));
        p.look.set(...a.look);
        p.pos.set(...a.pos);
        p.roll = a.roll;
        p.fill = 0;
        p.glow = 0;
        p.lamp = 0;
        p.key = 3;
        p.exposure = 1;
        p.shafts = 0; // looking up at the surface, its web of light is the light
        p.fov = 32;
        return p;
    }
    if (u < 1) {
        const t = io(clamp01((u - HOLD) / (1 - HOLD)));
        const s = along(t);
        camCurve.getPoint(s, p.cam);
        lookCurve.getPoint(s, p.look);
        posCurve.getPoint(s, p.pos);
        p.roll = rollAt(t);
        p.fill = smooth(0.45, 0.85, t);
        p.glow = 3.5 * smooth(0.4, 0.8, t);
        p.lamp = 30 * smooth(0.4, 0.7, t);
        p.key = lerp(3, 0.4, smooth(0.15, 0.7, t));
        p.exposure = lerp(1, 0.55, smooth(0.3, 0.9, t));
        p.shafts = smooth(0.3, 0.55, t) * (1 - 0.6 * smooth(0.6, 0.95, t));
        p.fov = lerp(32, 30, smooth(0.5, 1, t));
        return p;
    }
    // Beat 2's hold, then on down into the dark (the next beats come later).
    const last = MOVE_1_2[MOVE_1_2.length - 1];
    const h = clamp01((u - 1) / HOLD);
    const on = clamp01((u - 1 - HOLD) / (1 - HOLD));
    const go = io(on);
    p.cam.set(...last.cam).add(new THREE.Vector3(0, -0.8 * h - 7 * go, 0));
    p.look.set(...last.look).add(new THREE.Vector3(0, -0.8 * h - 9 * go, 0));
    p.pos.set(...last.pos).add(new THREE.Vector3(0, -0.8 * h - 16 * go, 0));
    p.roll = last.roll;
    p.fill = 1;
    p.glow = 3.5;
    p.lamp = 30 * (1 - 0.6 * go);
    p.key = 0.4 * (1 - go);
    p.exposure = lerp(0.55, 0.35, go);
    p.shafts = 0.3 * (1 - go);
    p.fov = 30;
    return p;
}
