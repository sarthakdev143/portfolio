// components/v2/fx/school.ts
// A school of small dark fish far behind the action (19-26 units out in the murk by
// default, or just past the live action depth given to keepBehind()): mostly
// just off the frame's edges, now and then crossing it high up, never over the text
// (the lower-left of the frame). It keeps to wherever the camera is, so it is always
// "around" the current beat. One instanced draw.
//
// How it moves:
//  - on the CPU, ONE point (the school's centre) swims: it steers, with a limited turn,
//    toward a waypoint chosen relative to the camera. Most legs go from one off-frame
//    point to another on the same side (unseen); once at least `crossGap` seconds have
//    passed since the last crossing, a leg may (`crossChance`) cross the top of the frame
//    to the other side, at a purposeful speed, so a crossing reads as a pass. The first
//    leg after the school (re)appears is a crossing, so a new beat soon gets one. It
//    hurries only while the camera travels. If the camera leaves it far behind (a fast
//    scroll), it fades into the murk
//    and comes back around the new beat, entering from off-frame. The centre's recent
//    path is kept as a short time-stamped history (32 samples, 0.1 s apart);
//  - on the GPU, each fish follows the centre's path some way BEHIND it (its own lag,
//    up to ~1.8 s), plus its place in the school and a slow wander of its own. So when
//    the school turns, the turn runs back through it fish by fish, as in a real school,
//    and the school stretches out along its path when it moves fast. Each fish heads
//    along its own velocity (from two points on that path).
// Each fish is a short strip turned to show its side, bent by its tail beat, and shaped
// in the fragment shader (spindle body, forked tail, a dorsal fin that only shows side
// on). It is dark, normal-blended, and fogged toward the water's own colour, so at
// distance it dissolves into the backdrop instead of dimming to black.
//
// "Never over the text" is a guarantee, not a hope: the steering keeps the school high,
// and each fish is also faded out inside the avoid rectangle (in screen space).
import * as THREE from "three";
import { WATER_GLSL, withDefaults, type WaterUniforms } from "@/components/stage/water";
import { clamp01, cyclesPerPeriod, damp, FX_PERIOD, glf, mulberry32, safeDt, smoothstep } from "./common";

export type SchoolOptions = {
    /** How many fish (1-240). */
    count: number;
    /** Fish length range, world units (the trident is 6). */
    length: readonly [number, number];
    /** How far from the camera the school keeps, world units. */
    distance: readonly [number, number];
    /** The school's radii about its centre, world units (flatter than it is wide). */
    spread: THREE.Vector3Like;
    /** Cruising speed of the school off-frame (and on its slow deep passes), units/s. */
    cruise: number;
    /** Its speed crossing the frame (purposeful, so a crossing is a pass, not a loiter). */
    crossSpeed: number;
    /** Its fastest, when catching up with a camera that has moved on. */
    chase: number;
    /** Once crossGap has passed, the chance that the next leg crosses the frame (the
     *  rest loiter just off it; loiter legs last ~3-9 s). */
    crossChance: number;
    /** The least time between one crossing ending and the next beginning, seconds. */
    crossGap: number;
    /** How hard it can turn: the most its velocity changes per second, units/s². */
    agility: number;
    /** A rectangle of the screen (NDC: x0, y0, x1, y1, -1..1, y up) no fish is ever drawn
     *  in. Default: the lower-left of the frame, where the text sits. */
    avoid: readonly [number, number, number, number];
    /** View depth over which fish fade in: never close to the lens or the action. */
    nearFade: readonly [number, number];
    /** Fish colour, scene-linear (darker than the water's deep colour). */
    color: readonly [number, number, number];
    seed: number;
};

export const SCHOOL_DEFAULTS: Readonly<SchoolOptions> = {
    count: 120,
    length: [0.3, 0.5],
    // Behind the action at every beat as posed: beats 3-8 hold the trident and their
    // objects 13-16 units from the camera, so no fish is drawn nearer than 16 (nearFade)
    // and the school keeps 19-26 out. keepBehind() adapts both to the live action depth.
    distance: [19, 26],
    spread: { x: 1.8, y: 0.7, z: 1.8 },
    cruise: 1,
    // A crossing at 19-28 units is ~35 units long: at 2.6 u/s it is ~10 s in frame.
    crossSpeed: 2.6,
    chase: 3.2,
    crossChance: 0.5,
    crossGap: 40,
    agility: 0.9,
    avoid: [-1.2, -1.2, -0.25, 0.2],
    nearFade: [16, 18],
    color: [0.0016, 0.0042, 0.0055],
    seed: 41,
};

export type School = {
    readonly object: THREE.Mesh;
    /** 0-1 overall presence (0 hides it). */
    strength: number;
    /** Once per frame: dt and time in seconds, and the camera. */
    update(dt: number, time: number, camera: THREE.Camera): void;
    /** The screen rectangle (NDC) the fish keep out of, e.g. a different one in portrait. */
    setAvoid(x0: number, y0: number, x1: number, y1: number): void;
    /** Keep every fish behind this view depth (the camera's distance to the action, e.g.
     *  to the trident's head or the beat's object): none is drawn nearer, and the school's
     *  band moves to start 3 units past it (never nearer than 13). Null restores the
     *  options' fixed band. Cheap: call it every frame. */
    keepBehind(depth: number | null): void;
    dispose(): void;
};

/** History samples of the school's centre, and their spacing (seconds). */
const HN = 32;
const STEP = 0.1;
/** Seconds between the two path points a fish's heading is taken from. */
const HEAD = 0.3;
/** The farthest a fish swims behind the centre (seconds), and its surge about that. */
const MAXLAG = 1.6;
const SURGE = 0.18;
/** A fish's own wander about its place, world units. */
const WANDER = 0.3;
/** Strip resolution along a fish, and its half-width as a fraction of its length. */
const SEGS = 6;
const HALF = 0.16;

const W = `(6.2831853 / ${FX_PERIOD.toFixed(1)})`;

const VERT = /* glsl */ `
${WATER_GLSL}
attribute vec4 aOff;    // xyz: its place in the school (unit ball), w: how far behind the centre it swims (s)
attribute vec4 aFish;   // x: length, y: seed (0-1), z: tail beat (cycles per period), w: wander (cycles per period)
uniform vec3 uHist[${HN}];
uniform float uSince;   // seconds since uHist[1] was recorded (uHist[0] is now)
uniform float uTime;
uniform vec3 uSpread;
uniform float uFade;
uniform vec4 uAvoid;
uniform vec2 uNearFade;
uniform vec3 uColor;
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vFin;
const float TAU = 6.2831853;
// Where the school's centre was lag seconds ago (piecewise linear through the history).
vec3 schoolAt(float lag) {
  if (lag <= uSince) return mix(uHist[0], uHist[1], lag / max(uSince, 1e-4));
  float f = (lag - uSince) / ${glf(STEP)};
  float fi = min(floor(f), ${(HN - 3).toFixed(1)});
  int i = int(fi);
  return mix(uHist[i + 1], uHist[i + 2], clamp(f - fi, 0.0, 1.0));
}
void main() {
  float seed = aFish.y;
  float ph = seed * TAU;
  // Its place on the path: behind the centre by its lag, surging a little fore and aft.
  float lag = aOff.w + ${glf(SURGE)} * (0.5 + 0.5 * sin(uTime * ${W} * aFish.w + ph));
  vec3 c0 = schoolAt(lag);
  vec3 c1 = schoolAt(lag + ${glf(HEAD)});
  // Its own slow wander about its place, and that wander's velocity (for its heading).
  float k1 = aFish.w;
  float k2 = aFish.w + 3.0;
  float k3 = aFish.w + 7.0;
  float a1 = uTime * ${W} * k1 + ph * 3.0;
  float a2 = uTime * ${W} * k2 + ph * 5.0;
  float a3 = uTime * ${W} * k3 + ph * 7.0;
  vec3 wv = ${glf(WANDER)} * vec3(sin(a1), 0.5 * sin(a2), cos(a3));
  vec3 wd = ${glf(WANDER)} * ${W} * vec3(k1 * cos(a1), 0.5 * k2 * cos(a2), -k3 * sin(a3));
  // The whole school breathes, tightening and loosening slowly.
  float breathe = 0.9 + 0.1 * sin(uTime * ${W} * 7.0);
  vec3 P = c0 + aOff.xyz * uSpread * breathe + wv;
  vec3 vel = (c0 - c1) / ${glf(HEAD)} + wd;
  float sp = length(vel);
  vec3 T = sp > 1e-4 ? vel / sp : vec3(1.0, 0.0, 0.0);

  // The strip turns about the fish's line to show its side to the eye...
  vec3 toCam = cameraPosition - P;
  float dist = length(toCam);
  vec3 vd = toCam / max(dist, 1e-4);
  vec3 side = cross(T, vd);
  float edgeOn = length(side);
  side = edgeOn > 1e-4 ? side / edgeOn : vec3(0.0, 1.0, 0.0);
  // ...back up: of the two ways it can face, the one whose +side is nearer the fish's back.
  vec3 back = vec3(0.0, 1.0, 0.0) - T * T.y;
  float bu = dot(side, back) / max(length(back), 1e-4);
  side *= bu < 0.0 ? -1.0 : 1.0;
  vFin = abs(bu); // 1 seen side-on, 0 from straight above or below (no fin then)
  float len = aFish.x;
  float u = position.x; // 0 nose -> 1 tail
  float s = position.y; // -1 belly .. 1 back
  // The tail beat: a wave running down the body, largest at the tail.
  float beat = len * 0.07 * (u * u - 0.04) * sin(uTime * ${W} * aFish.z - u * 4.0 + ph);
  vec3 wp = P + T * ((0.45 - u) * len) + side * (s * ${glf(HALF)} * len + beat);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);

  // Per fish, the same at all its vertices: out of the avoid rectangle, away from the
  // lens, and dark when nose-on (a strip seen end-on has no width).
  vec4 cc = projectionMatrix * viewMatrix * vec4(P, 1.0);
  float vis = 0.0;
  if (cc.w > 0.05) {
    vec2 ndc = cc.xy / cc.w;
    float sd = max(max(uAvoid.x - ndc.x, ndc.x - uAvoid.z), max(uAvoid.y - ndc.y, ndc.y - uAvoid.w));
    // Gone before any of it can reach the rectangle: the margin starts at the fish's own
    // half-length on screen (nose 0.45, tail 0.55 of its length, plus the tail beat).
    float reach = 0.6 * aFish.x * max(projectionMatrix[0][0], projectionMatrix[1][1]) / cc.w;
    vis = smoothstep(reach, reach + 0.15, sd) * smoothstep(uNearFade.x, uNearFade.y, cc.w);
  }
  vAlpha = clamp(uFade, 0.0, 1.0) * vis * smoothstep(0.1, 0.35, edgeOn);
  // Dark, seen through the water: toward the water's own colour with distance.
  vCol = stageWaterFog(uColor, P);
  vUv = vec2(u, s);
}`;

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying float vAlpha;
varying float vFin;
void main() {
  float u = clamp(vUv.x, 0.0, 1.0);
  float y = vUv.y * ${glf(HALF)}; // across, in body lengths (+ toward the back)
  float ay = abs(y);
  float aa = max(fwidth(y), 1e-3);
  // The body: a blunt nose, deepest a third of the way back, narrowing into the stalk.
  float x = clamp(u / 0.8, 0.0, 1.0);
  float prof = 0.085 * pow(max(sin(3.14159265 * pow(x, 0.75)), 0.0), 0.7) + 0.008;
  float body = 1.0 - smoothstep(prof - aa, prof + aa, ay);
  // The tail: a forked fan.
  float tw = mix(0.015, 0.1, smoothstep(0.78, 1.0, u));
  float notch = 0.055 * smoothstep(0.86, 1.0, u);
  float tail = (1.0 - smoothstep(tw - aa, tw + aa, ay)) * smoothstep(notch - aa, notch + aa, ay)
             * smoothstep(0.74, 0.8, u) * (1.0 - smoothstep(0.96, 1.0, u));
  // A small swept dorsal fin, only when seen side-on.
  float fu = clamp((u - 0.28) / 0.22, 0.0, 1.0);
  float fh = prof + 0.05 * vFin * 6.75 * fu * (1.0 - fu) * (1.0 - fu);
  float fin = step(0.0, y) * (1.0 - smoothstep(fh - aa, fh + aa, y));
  float shape = clamp(max(max(body, tail), fin), 0.0, 1.0);
  gl_FragColor = vec4(vCol, shape * clamp(vAlpha, 0.0, 1.0));
}`;

export function createSchool(water: WaterUniforms, options: Partial<SchoolOptions> = {}): School {
    const o = withDefaults<SchoolOptions>(SCHOOL_DEFAULTS, options);
    const n = Math.max(1, Math.min(240, Math.floor(o.count)));
    const rnd = mulberry32(o.seed);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    // The band the school keeps (view depth); keepBehind() may move it.
    const d0Base = Math.max(1, Math.min(o.distance[0], o.distance[1]));
    const d1Base = Math.max(d0Base + 0.5, Math.max(o.distance[0], o.distance[1]));
    let d0 = d0Base;
    let d1 = d1Base;

    // One fish: a strip of SEGS quads, x along (0 nose -> 1 tail), y across (-1..1).
    const strip: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= SEGS; i++) {
        strip.push(i / SEGS, -1, 0, i / SEGS, 1, 0);
        if (i < SEGS) {
            const a = i * 2;
            index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3));
    geo.setIndex(index);
    const off = new Float32Array(n * 4);
    const fish = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        // A place in the unit ball (denser toward the middle), and a lag behind the centre.
        let x = 0, y = 0, z = 0;
        do {
            x = rnd() * 2 - 1;
            y = rnd() * 2 - 1;
            z = rnd() * 2 - 1;
        } while (x * x + y * y + z * z > 1);
        const pull = 0.55 + 0.45 * rnd();
        off.set([x * pull, y * pull, z * pull, MAXLAG * rnd() ** 1.3], i * 4);
        fish.set([lerp(o.length[0], o.length[1], rnd() ** 1.5), rnd(), cyclesPerPeriod(1.6 + rnd()), cyclesPerPeriod(0.045 + 0.03 * rnd())], i * 4);
    }
    geo.setAttribute("aOff", new THREE.InstancedBufferAttribute(off, 4));
    geo.setAttribute("aFish", new THREE.InstancedBufferAttribute(fish, 4));
    geo.instanceCount = n;

    const hist = new Float32Array(HN * 3);
    const uniforms = {
        uHist: { value: hist },
        uSince: { value: 0 },
        uTime: { value: 0 },
        uSpread: { value: new THREE.Vector3(o.spread.x, o.spread.y, o.spread.z) },
        uFade: { value: 0 },
        uAvoid: { value: new THREE.Vector4(o.avoid[0], o.avoid[1], o.avoid[2], o.avoid[3]) },
        uNearFade: { value: new THREE.Vector2(o.nearFade[0], Math.max(o.nearFade[0] + 0.01, o.nearFade[1])) },
        uColor: { value: new THREE.Vector3(o.color[0], o.color[1], o.color[2]) },
    };
    const material = new THREE.ShaderMaterial({
        uniforms: { ...water, ...uniforms },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    // Placed in the shader: the strip's bounds mean nothing.
    mesh.frustumCulled = false;
    // The only normal-blended layer: after the surface (-1), before the additive light
    // (snow, rays, bubbles, trail at 0), so that light lands on top of the fish.
    mesh.renderOrder = -0.5;
    mesh.name = "fx-fish-school";
    mesh.visible = true; // until the first update(): a warm-up compile before then includes it (after it, force .visible = true for the compile)

    // The school's centre and where it is going.
    const c = new THREE.Vector3();
    const cPrev = new THREE.Vector3();
    const v = new THREE.Vector3();
    const wpOff = new THREE.Vector3(); // the waypoint, relative to the camera (world axes)
    const target = new THREE.Vector3();
    const steer = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    // The camera.
    const camPos = new THREE.Vector3();
    const camPrev = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    let tanH = 0.5, tanV = 0.3;
    let camSpeed = 0;
    let primed = false;
    let spawned = false;
    let side = 1;
    let wpTimer = 0;
    let since = 0;
    let fade = 0;
    let strength = 1;
    let clock = 0;
    let legSpeed = o.cruise;
    let crossing = false; // is the current leg a crossing
    let sinceCross = 0; // seconds since the last crossing ended

    const surfaceCap = () => water.uStageSurfaceY.value - 2.5;
    /** A point at (ndcX, ndcY) on screen, `depth` along the view, relative to the camera. */
    const viewOffset = (out: THREE.Vector3, ndcX: number, ndcY: number, depth: number) =>
        out.copy(fwd).multiplyScalar(depth).addScaledVector(right, ndcX * depth * tanH).addScaledVector(up, ndcY * depth * tanV);
    /** The lowest a crossing may run on screen: clear of the avoid rectangle's top. */
    const high = () => Math.min(0.85, uniforms.uAvoid.value.w + 0.2);

    /** The next leg: a waypoint off one edge of the frame (far enough that the school's
     *  breadth stays out of it), either on the side it is on (loitering, unseen) or on the
     *  other side (a crossing: the only time it is in frame). */
    const pick = (cross: boolean) => {
        if (cross) side = -side;
        let depth = lerp(d0, d1, rnd());
        const nx = side * lerp(1.3, 1.9, rnd());
        // Crossings and the left side (where the text is) keep high; the right roams.
        const ny = cross || side < 0 ? lerp(high(), 0.9, rnd()) : lerp(-0.4, 0.85, rnd());
        legSpeed = cross ? o.crossSpeed : o.cruise;
        if (cross && rnd() < 0.15) {
            // Now and then the crossing is a slower pass across the back, deep in the murk.
            depth = d1 + 2;
            legSpeed = o.crossSpeed * 0.7;
        }
        viewOffset(wpOff, nx, ny, depth);
        wpTimer = 0;
        if (crossing && !cross) sinceCross = 0; // a crossing just ended
        crossing = cross;
    };

    const aim = () => {
        target.copy(camPos).add(wpOff);
        target.y = Math.min(target.y, surfaceCap());
    };

    const respawn = () => {
        // Enter from off one edge, deep, already swimming across.
        side = rnd() < 0.5 ? -1 : 1;
        viewOffset(tmp, side * 1.5, lerp(high(), 0.85, rnd()), d1);
        c.copy(camPos).add(tmp);
        c.y = Math.min(c.y, surfaceCap());
        cPrev.copy(c);
        pick(true);
        aim();
        v.copy(target).sub(c);
        if (v.lengthSq() < 1e-6) v.copy(fwd);
        v.setLength(o.cruise);
        // A history that has already been swimming along that line, so every fish has a
        // heading from the first frame.
        for (let k = 0; k < HN; k++) {
            const age = Math.max(0, k - 1) * STEP;
            hist[k * 3] = c.x - v.x * age;
            hist[k * 3 + 1] = c.y - v.y * age;
            hist[k * 3 + 2] = c.z - v.z * age;
        }
        since = 0;
        spawned = true;
    };

    const api: School = {
        object: mesh,
        get strength() {
            return strength;
        },
        set strength(s: number) {
            strength = Number.isFinite(s) ? clamp01(s) : 0;
            uniforms.uFade.value = fade * strength;
            mesh.visible = uniforms.uFade.value > 0.003;
        },
        setAvoid(x0, y0, x1, y1) {
            if (!Number.isFinite(x0 + y0 + x1 + y1)) return;
            uniforms.uAvoid.value.set(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
        },
        keepBehind(depth) {
            const nf = uniforms.uNearFade.value;
            if (depth === null || !Number.isFinite(depth)) {
                d0 = d0Base;
                d1 = d1Base;
                nf.set(o.nearFade[0], Math.max(o.nearFade[0] + 0.01, o.nearFade[1]));
                return;
            }
            // The guarantee is the fade (per fish, immediate); the band only steers, and
            // takes effect from the next waypoint.
            const k = Math.max(8, depth);
            nf.set(k, k + 2);
            d0 = Math.max(13, depth + 3);
            d1 = d0 + (d1Base - d0Base);
        },
        update(dt, time, camera) {
            dt = safeDt(dt);
            clock = Number.isFinite(time) ? ((time % FX_PERIOD) + FX_PERIOD) % FX_PERIOD : (clock + dt) % FX_PERIOD;
            uniforms.uTime.value = clock;

            // The camera's place, axes and field of view.
            camera.updateWorldMatrix(true, false);
            const e = camera.matrixWorld.elements;
            camPos.set(e[12], e[13], e[14]);
            right.set(e[0], e[1], e[2]).normalize();
            up.set(e[4], e[5], e[6]).normalize();
            fwd.set(-e[8], -e[9], -e[10]).normalize();
            const p = camera.projectionMatrix.elements;
            if (p[11] !== 0 && p[0] > 1e-6 && p[5] > 1e-6) {
                tanH = 1 / p[0];
                tanV = 1 / p[5];
            }
            if (!primed) {
                camPrev.copy(camPos);
                primed = true;
            }
            const moved = camPos.distanceTo(camPrev);
            camPrev.copy(camPos);
            // A jump of the camera is not speed (the school is simply lost, below).
            if (dt > 0) camSpeed = damp(camSpeed, moved > 6 ? 0 : moved / dt, 6, dt);
            if (!spawned) respawn();

            // Swim: steer toward the waypoint with a limited turn at the leg's own speed,
            // and hurry only when the camera has carried the school's whole band away (a
            // hurried leg would overshoot its turns into the frame).
            wpTimer += dt;
            if (!crossing) sinceCross += dt;
            aim();
            steer.copy(target).sub(c);
            const dist = steer.length();
            if (dist < 2.5 || wpTimer > 40) {
                pick(sinceCross >= o.crossGap && rnd() < o.crossChance);
                aim();
            }
            if (dt > 0) {
                // Hurry while the camera travels (its waypoint is running away); at the leg's
                // own speed otherwise. (Not by distance: an off-frame waypoint deep in the
                // band is 30+ units out, and a hurried school overshoots into the frame.)
                const want = lerp(legSpeed, o.chase, smoothstep(1.5, 5, camSpeed));
                steer.copy(target).sub(c);
                const sl = steer.length();
                if (sl > 1e-4) steer.multiplyScalar(want / sl);
                steer.sub(v).clampLength(0, Math.max(0, o.agility) * dt);
                v.add(steer).clampLength(o.cruise * 0.5, o.chase);
                cPrev.copy(c);
                c.addScaledVector(v, dt);
                c.y = Math.min(c.y, surfaceCap() + 0.5);

                // The history: hist[0] is always now; a sample is laid down at every STEP
                // boundary, at the exact point the centre passed it (interpolated within
                // the frame), so the fish's lags map onto true times.
                let s = since;
                let rest = dt;
                while (s + rest >= STEP) {
                    const tau = STEP - s;
                    const f = (dt - rest + tau) / dt;
                    hist.copyWithin(6, 3, (HN - 1) * 3);
                    hist[3] = cPrev.x + (c.x - cPrev.x) * f;
                    hist[4] = cPrev.y + (c.y - cPrev.y) * f;
                    hist[5] = cPrev.z + (c.z - cPrev.z) * f;
                    rest -= tau;
                    s = 0;
                }
                since = s + rest;
            }
            hist[0] = c.x;
            hist[1] = c.y;
            hist[2] = c.z;
            uniforms.uSince.value = since;

            // Lost (the camera has left it far behind, or turned or swept past it): fade
            // into the murk, then come back around the camera once it has slowed down.
            // (Not "far from its waypoint": a crossing starts ~30 units from it. And the
            // distance allows for its farthest waypoints, deep and well off a wide frame.)
            tmp.copy(c).sub(camPos);
            const ahead = tmp.dot(fwd);
            const lost = ahead < 5 || tmp.length() > d1 + 20;
            fade = damp(fade, lost ? 0 : 1, lost ? 1.8 : 0.9, dt);
            if (lost && fade < 0.02 && camSpeed < 3) respawn();
            uniforms.uFade.value = fade * strength;
            mesh.visible = uniforms.uFade.value > 0.003;
        },
        dispose() {
            geo.dispose();
            material.dispose();
        },
    };
    return api;
}
