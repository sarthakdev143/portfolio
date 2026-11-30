// components/v2/scene.ts
// The one world: dark water, the surface seen from below, light coming down through it,
// marine snow, and the trident. Nothing else. Everything is placed by the timeline
// (poses.ts); this file only builds the world and draws it.
import * as THREE from "three";
import { createWaterUniforms, setWater, WaterBackdrop } from "@/components/stage/water";
import { PostPipeline } from "@/components/stage/post";
import { MarineSnow } from "@/components/stage/snow";
import { createUnderwaterEnvironment, loadTrident } from "@/components/stage/bronze";
import { createSurface } from "./surface";
import { actAt, AT, AUTO, BEAT_COUNT, BEATS, newAct, plantY, poseAt, type Pose } from "./poses";
import { clock, ease } from "./beats/timing";
import { createTablet, type BeatObject } from "./beats/tablet";
import { createSeabed, STRIKE } from "./beats/seabed";
import { soundChime, soundDepth, soundStrike } from "./sound";
import { createBubbles } from "./fx/bubbles";
import { createTrail } from "./fx/trail";
import { createRays } from "./fx/rays";
import { createSchool } from "./fx/school";
import { createMotes } from "./fx/motes";
import { VelocityTracker } from "./fx/common";
import { createReel } from "./beats/reel";
import { createArena } from "./beats/arena";
import { createProof } from "./beats/proof";
import { createCareer } from "./beats/career";

/** The timeline is authored at the trident's own size (19.55 tall); the stage modules are
 *  tuned for a 6-unit hero. One factor maps one onto the other. */
const K = 6 / 19.55;

export type Pointer = { x: number; y: number; active: boolean };

export type SceneApi = {
    /** Resolves once the trident is loaded and the world is drawn: the opening starts then. */
    ready: Promise<void>;
    update(u: number, time: number, dt: number, pointer: Pointer, intro: number): void;
    resize(w: number, h: number): void;
    /** Where beat k's object is on screen (CSS pixels), for the button over it. */
    focusRect(k: number): { x: number; y: number; w: number; h: number } | null;
    /** The trident answers a click: its gold flares. */
    flare(): void;
    /** The visitor's pointer is over the current beat's object (it brightens). */
    hover(on: boolean): void;
    /** Show beat k's change as already played (coming back to it from its case study). */
    finish(k: number): void;
    /** A press at a point on screen (client px): true if the current beat's object took it. */
    pick(x: number, y: number): boolean;
    /** Pick part i of the current beat's object (null: none), from the page. */
    select(i: number | null): void;
    dispose(): void;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

/** On a phone, how much higher a beat sits in the frame (scene units of aim), where the
 *  trident's foot would otherwise run into the words (beat 6). */
const PHONE_LIFT = [0, 0, 0, 0, 0, 0, 0, 0];

export function createScene(canvas: HTMLCanvasElement, opts: { reduce: boolean }): SceneApi {
    // Review: how long each step of the boot takes (?probe), to keep the main thread free.
    const bootLog: [string, number][] | null =
        typeof window !== "undefined" && (window.location.search.includes("probe") || sessionStorage.getItem("v2-probe") === "1") ? [] : null;
    if (bootLog) (window as unknown as { __boot: typeof bootLog }).__boot = bootLog;
    // The loader counts the world's build (data-v2-world, 0-1) along with the film's download.
    const STEPS: Record<string, number> = { start: 0.05, "before-env": 0.1, env: 0.22, objects: 0.36, "compile-called": 0.45, compiled: 0.62, "warm-done": 0.97 };
    let built = 0;
    const progress = (f: number) => {
        if (f <= built || typeof document === "undefined") return;
        built = f;
        document.documentElement.setAttribute("data-v2-world", f.toFixed(2));
    };
    const mark = (label: string) => {
        bootLog?.push([label, Math.round(performance.now())]);
        const f = STEPS[label];
        if (f !== undefined) progress(f);
    };
    mark("start");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    // Full resolution: measured to hold the frame rate; the adaptive step-down below still
    // protects weaker GPUs.
    let renderScale = 1;
    const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5) * renderScale;
    renderer.setPixelRatio(dpr());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80);

    // The water: darker the deeper the eye goes; the surface at y = 0.
    // Lit teal water, as in the film he loved (not a black void): lighter toward the
    // surface, darker below, where the words sit; barely dimmer with depth.
    const water = createWaterUniforms({
        surfaceY: 0,
        depthDim: 0.006,
        density: 0.028,
        deep: [0.006, 0.02, 0.026],
        body: [0.026, 0.085, 0.1],
        up: [0.06, 0.19, 0.21],
    });
    const backdrop = new WaterBackdrop(water);
    scene.add(backdrop.mesh);

    const surface = createSurface();
    scene.add(surface.mesh);

    // The light from above, cool and directional; a gold lamp at the trident's head once it glows.
    const key = new THREE.DirectionalLight("#d2f4ef", 3);
    key.position.set(-0.3, 1, 0.2);
    scene.add(key, key.target);
    const lamp = new THREE.PointLight("#ffc476", 0, 22, 2);
    scene.add(lamp);
    // A soft cool light from the camera's side, above and to the left: it shows a beat's
    // object (the tablet's carving) without flattening it.
    const soft = new THREE.DirectionalLight("#a9d2d8", 0);
    soft.position.set(-0.55, 0.65, 1);
    scene.add(soft, soft.target);

    const snow = new MarineSnow({ water, shutter: 0.035, streakGain: 1.8, intensity: 0.8 });
    scene.add(snow.points);
    // The water's life: rays from the surface in the shallows, a school far off, bubbles,
    // and a gold trail behind the trident when it moves.
    const rays = createRays(water, { intensity: 0.42, width: [0.8, 2.4] });
    const school = createSchool(water, { distance: [15, 21], nearFade: [12.5, 14.5], crossChance: 0.85, crossGap: 16, color: [0.014, 0.034, 0.04] });
    const bubbles = createBubbles(water);
    const trail = createTrail(water, { width: 0.24, intensity: 2.6, speedFull: 6 });
    // Out-of-focus debris just in front of the lens: depth, and speed when the camera moves.
    const motes = createMotes({ intensity: 0.1, count: 12 });
    // The god rays' brightness at full strength (the post pass draws them; tunable in review).
    const shaftTune = { base: 0.1 };
    const fx = [rays.object, school.object, bubbles.object, trail.object, motes.object];
    scene.add(...fx);
    const camTrack = new VelocityTracker();
    const headTrack = new VelocityTracker();
    const ZERO = new THREE.Vector3();
    let burstDone = false;

    const post = new PostPipeline(renderer, { samples: 4, exposure: 0, bloomStrength: 0.55, vignette: 0.5, topLight: 0.85, grain: 0.022, aberration: 0, toneMapping: "aces" });

    // The trident: placed on a pivot so the timeline can roll it in the picture plane.
    const pivot = new THREE.Group();
    scene.add(pivot);
    let trident: Awaited<ReturnType<typeof loadTrident>> | null = null;
    const headLocal = new THREE.Vector3(); // the middle of the prongs, in the mesh's own space
    mark("before-env");
    const env = createUnderwaterEnvironment(renderer);
    mark("env");
    // Each beat's object, where it hangs, and how big its click target is.
    const envTex = env?.texture ?? null;
    // The trident (its mesh and detail maps) starts loading now, while the beats' objects
    // are being built, instead of after them.
    const tridentLoad = loadTrident({ water, envMap: envTex, rim: 0.5, color: "#a8743f", patina: 0.07, patinaColor: "#1c3a33", roughness: 0.26 });
    const objects: { k: number; obj: BeatObject; size: number; baseY: number }[] = [];
    const place = (k: number, obj: BeatObject, at: [number, number, number], size: number) => {
        obj.group.position.set(...at).multiplyScalar(K);
        scene.add(obj.group);
        objects.push({ k, obj, size, baseY: obj.group.position.y });
        mark(`made:${obj.group.name || k}`); // (each object's build, for the boot profile)
    };
    place(2, createTablet(water, envTex), AT.tablet, 2.2);
    place(3, createReel(water, envTex), AT.reel, 2.0);
    place(4, createArena(water, envTex), AT.arena, 2.3);
    place(5, createCareer(water), AT.career, 2.0);
    place(6, createProof(water, envTex), AT.proof, 2.2);
    place(7, createSeabed(water, envTex), AT.seabed, 1.5);

    mark("objects");
    let markReady: () => void = () => {};
    const ready = new Promise<void>((r) => (markReady = r));
    void tridentLoad.then((t) => {
        trident = t;
        pivot.add(t.mesh);
        const bb = t.mesh.geometry.boundingBox!;
        headLocal.set(0, bb.max.y - 2.6, 0);
        // Prepare every beat's object now, so none of them hitches the dive when it first
        // comes into view. Programs compile in parallel where the GPU allows
        // (KHR_parallel_shader_compile); then each object's first draw (where the driver
        // finishes its shaders and textures upload, 0.3-0.8 s each on a weak GPU) happens
        // one object per frame, off screen, so the page never freezes for long and the
        // opening keeps drawing in between.
        const culled: THREE.Object3D[] = [];
        for (const { obj } of objects) {
            obj.group.visible = true;
            obj.update(0.5, 0);
        }
        for (const o of fx) o.visible = true;
        scene.traverse((o) => {
            if (o.frustumCulled) {
                culled.push(o);
                o.frustumCulled = false;
            }
        });
        const kids = scene.children.filter((c) => !(c as THREE.Light).isLight);
        // Everything gets its first draw here (the trident, the water and surface too), so
        // nothing is first drawn at the hand-off from the film (the world isn't drawn while
        // the film plays).
        const parts: THREE.Object3D[] = [...objects.map((o) => o.obj.group), ...fx, ...kids.filter((c) => !(fx as THREE.Object3D[]).includes(c) && !objects.some((o) => o.obj.group === c))];
        const shown = new Map<THREE.Object3D, boolean>();
        // Each warm draw goes to the real target (the same framebuffer and formats, so the
        // driver has nothing left to do for it later) but scissored to one pixel: what it's
        // for is the compile and the uploads, not filling the screen with an object nobody
        // sees (which costs the most where there's no GPU and the drawing is in software).
        const rt = post.target;
        const drawAlone = (part: THREE.Object3D) => {
            for (const x of kids) shown.set(x, x.visible);
            for (const x of kids) x.visible = x === part || x === part.parent;
            part.visible = true;
            rt.scissor.set(0, 0, 1, 1);
            rt.scissorTest = true;
            renderer.setRenderTarget(rt);
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            rt.scissorTest = false;
            rt.scissor.set(0, 0, rt.width, rt.height);
            for (const x of kids) x.visible = shown.get(x) ?? x.visible;
        };
        let next = 0;
        const step = () => {
            if (next < parts.length) {
                const part = parts[next++];
                drawAlone(part);
                mark("warm:" + (part.name || part.type));
                progress(0.62 + 0.35 * (next / parts.length));
                window.setTimeout(step, 0);
                return;
            }
            for (const o of culled) o.frustumCulled = true;
            mark("warm-done");
            mark(`programs-after-warm:${renderer.info.programs?.length ?? 0}`);
            window.setTimeout(() => markReady(), 250);
        };
        const begin = () => {
            mark("compiled");
            mark(`programs-compiled:${renderer.info.programs?.length ?? 0}`);
            step();
        };
        // Compile for where the world is drawn: the post pipeline's target. three keys each
        // program on its target's output (the screen is sRGB, the target linear), so compiled
        // with no target set it built variants nothing draws with, and every warm draw then
        // compiled the real ones on the main thread.
        renderer.setRenderTarget(post.target);
        const compiling = renderer.compileAsync?.(scene, camera);
        if (!compiling) renderer.compile(scene, camera);
        renderer.setRenderTarget(null);
        mark("compile-called");
        if (compiling) compiling.then(begin, begin);
        else begin();
    }).catch(() => markReady());

    const pose: Pose = poseAt(0);
    // Each beat's change plays by itself once you arrive (AUTO seconds), and what's shown
    // follows its target smoothly, so arriving, scrolling and leaving never pop.
    const arrived = new Array(BEAT_COUNT).fill(-1);
    const auto = new Array(BEAT_COUNT).fill(0);
    const shown = new Array(BEAT_COUNT).fill(0);
    let finishK = -1;
    let lastU = 0;
    const pickRay = new THREE.Ray();
    let hovering = 0;
    let hoverWant = 0;
    let struck = false;
    const prevCam = new THREE.Vector3();
    const camVel = new THREE.Vector3();
    // The visitor's light: a soft cool light where the pointer points, in the scene.
    const torch = new THREE.PointLight("#cfe8ec", 0, 6, 2);
    scene.add(torch);
    const torchAt = new THREE.Vector3();
    // The camera and its aim follow the timeline through a soft spring: any step in the
    // path (leaving a beat before its push-in finished) becomes a curve, and moves have weight.
    const camS = new THREE.Vector3();
    const lookS = new THREE.Vector3();
    let camInit = false;
    // Review mode (?still): the slowest update each beat's object has taken, for profiling.
    const probe: number[] | null = typeof window !== "undefined" && window.location.search.includes("still") ? [] : null;
    if (probe) (window as unknown as { __probe: number[] }).__probe = probe;
    // Review mode: live handles on the shots, the water and the finish (tune without a rebuild).
    if (typeof window !== "undefined" && /still|probe/.test(window.location.search)) {
        const w = window as unknown as Record<string, unknown>;
        w.__shots = BEATS;
        w.__water = water;
        w.__post = post;
        w.__fx = { rays, motes, snow, school, shafts: shaftTune };
        w.__render = { setScale: (s: number) => { renderScale = s; renderer.setPixelRatio(dpr()); api.resize(window.innerWidth, window.innerHeight); } };
    }
    // ?probe: log the camera each frame (time, position, timeline) to read the motion's curve.
    const camLog: number[][] | null = typeof window !== "undefined" && window.location.search.includes("probe") ? [] : null;
    if (camLog) (window as unknown as { __cam: number[][] }).__cam = camLog;
    const look = new THREE.Vector3();
    const par = new THREE.Vector2(); // pointer parallax, damped
    let flareAt = -10;
    let stir = 0;
    const head = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    // The pointer as a ray into the scene, handed to the beat's objects (they answer it).
    const ptrRay = new THREE.Ray();
    let ptrPower = 0;
    const size = new THREE.Vector2(1, 1);
    // Adaptive resolution: hold the frame rate on a weak GPU.
    let acc = 0;
    const win: number[] = [];
    // The trident's act in each beat (poses.ts actAt), on the beat's own clock. Once the
    // visitor moves on (either way), that beat's progress stops where it was and the act is
    // let go over the start of the move (never played out at speed, or backwards); once let
    // go, it counts as done.
    const act = newAct();
    const actShown = new Array(BEAT_COUNT).fill(0);
    let actK = 0;
    /** How long the act's spring takes to catch up (s): its mass. Short, as the act itself
     *  is already slow; it keeps a jump (a beat left mid-act, a scroll back) from snapping. */
    const ACT_LAG = 0.16;
    /** On a tall screen the words sit just below the trident's foot: its dips go a third
     *  as deep there. */
    const PHONE_DIP = 0.35;
    // The act through its spring: x, y, z, lean, nod, glow, lamp (value and velocity).
    const actS = new Float64Array(7);
    const actV = new Float64Array(7);
    const spring = (i: number, target: number, dt: number) => {
        // A critically damped spring, exact for any time step.
        const w = 2 / ACT_LAG;
        const x = w * dt;
        const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
        const change = actS[i] - target;
        const step = (actV[i] + w * change) * dt;
        actV[i] = (actV[i] - w * step) * e;
        actS[i] = target + (change + step) * e;
    };

    const api: SceneApi = {
        ready,
        update(u, time, dt, pointer, intro) {
            lastU = u;
            // Adaptive render scale: drop on a weak GPU, recover on a strong one (before
            // this frame is drawn, so a change never shows a blank frame).
            acc += dt;
            if (win.length < 240) win.push(dt);
            if (acc > 2) {
                // The window's median frame: one hitch (a first draw, a collection) must not
                // cost resolution for the rest of the visit.
                win.sort((a, b) => a - b);
                const ms = win[win.length >> 1] * 1000;
                // Browsers here cap near 40 fps (25 ms), which is fine: only drop when frames
                // are really slow.
                const next = ms > 31 ? Math.max(0.55, renderScale - 0.1) : ms < 19 ? Math.min(1, renderScale + 0.1) : renderScale;
                if (next !== renderScale) {
                    renderScale = next;
                    renderer.setPixelRatio(dpr());
                    api.resize(window.innerWidth, window.innerHeight);
                }
                canvas.dataset.scale = renderScale.toFixed(2);
                acc = 0;
                win.length = 0;
            }
            if (finishK >= 0) {
                arrived[finishK] = time - 1000;
                shown[finishK] = 1;
                finishK = -1;
            }
            // Arrival: the first moment inside a beat's section starts its change playing.
            const kNow = Math.floor(u);
            for (let k = 0; k < BEAT_COUNT; k++) {
                if (u < k - 0.02) arrived[k] = -1;
                else if (k === kNow && arrived[k] < 0) {
                    arrived[k] = time;
                    // A soft bell as a beat's change begins (rising a step each beat).
                    if (k > 0) soundChime([0, 2, 4, 7, 9, 12, 14][(k - 1) % 7]);
                }
                const a = AUTO[k] > 0 && arrived[k] >= 0 ? clamp01((time - arrived[k]) / AUTO[k]) : 0;
                auto[k] = a * a * (3 - 2 * a);
            }
            poseAt(u, pose, auto);

            // The opening: the dark lifts, then the trident thrusts up through the surface.
            const it = intro * 2.6; // seconds
            const lift = opts.reduce ? 1 : expoOut(clamp01(it / 1.8));
            const thrust = opts.reduce ? 1 : expoOut(clamp01((it - 0.9) / 1.1));

            // Camera, with a little pointer parallax and an idle breath.
            par.x = damp(par.x, pointer.active ? pointer.x : 0, 1 / 1.2, dt);
            par.y = damp(par.y, pointer.active ? pointer.y : 0, 1 / 1.2, dt);
            const breathe = opts.reduce ? 0 : 1;
            tmp.copy(pose.cam).multiplyScalar(K);
            if (!camInit || opts.reduce) camS.copy(tmp);
            else camS.lerp(tmp, 1 - Math.exp(-dt * 7));
            camera.position.copy(camS);
            camera.position.x += breathe * Math.sin(time * 0.37) * 0.015;
            camera.position.y += breathe * Math.sin(time * 0.57) * 0.012;
            tmp.copy(pose.look).multiplyScalar(K);
            if (!camInit || opts.reduce) lookS.copy(tmp);
            else lookS.lerp(tmp, 1 - Math.exp(-dt * 7));
            camInit = true;
            look.copy(lookS);
            let fov = pose.fov;
            if (camera.aspect < 0.8) {
                // (A wide beat, the tunnel, is held narrower here: tall frames widen a lot.)
                const hfov = THREE.MathUtils.degToRad(Math.min(pose.fov, 40) + 4);
                fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
                // A narrow screen can't hold the object and the trident apart: aim between
                // them (or at the head where a beat has no object), blending beat to beat.
                const hx = trident ? head.x : pose.pos.x * K;
                let sum = 0, wsum = 0, lift = 0;
                for (let k = 0; k < BEAT_COUNT; k++) {
                    const w = Math.exp(-Math.pow((u - (k + 0.15)) / 0.5, 2));
                    if (w < 1e-3) continue;
                    const o = objects.find((x) => x.k === k);
                    const x = o ? o.obj.group.position.x * 0.62 + hx * 0.38 : hx;
                    sum += x * w;
                    lift += PHONE_LIFT[k] * w;
                    wsum += w;
                }
                const aim = wsum > 0 ? sum / wsum : hx;
                look.x = THREE.MathUtils.lerp(look.x, aim - 0.2, 0.85);
                look.y -= 0.9 + (wsum > 0 ? lift / wsum : 0);
            }
            look.x += par.x * 0.28;
            look.y += par.y * 0.16;
            camera.lookAt(look);
            // Leaning into a move.
            if (!opts.reduce) camera.rotateZ(pose.bank);
            if (Math.abs(camera.fov - fov) > 0.01) {
                camera.fov = fov;
                camera.updateProjectionMatrix();
            }

            // The trident: on the path, rolling, with a slow bob and a turn on its shaft.
            // In a beat with an object it acts: a slow gesture in time with the object's
            // change (poses.ts actAt).
            // The beat acting is the last one whose hold we were in; its act is whole through
            // the hold and let go over the first stretch of a move away from it, either way.
            const kU = Math.min(BEAT_COUNT - 1, Math.max(0, kNow));
            if (pose.travel <= 0) actK = kU;
            const away = u < actK ? actK - u : kU === actK ? pose.travel : 1;
            const actW = 1 - ease(0, 0.3, away);
            if (pose.travel <= 0) actShown[actK] = shown[actK];
            else if (actW <= 0) actShown[actK] = 1;
            actAt(actK, clock(actShown[actK]), act);
            {
                const still = opts.reduce ? 0 : actW;
                const ay = camera.aspect < 0.8 && act.y < 0 ? act.y * PHONE_DIP : act.y;
                // The lean is about a point on the shaft: move the middle so that point stays.
                const h = act.hinge, r0 = pose.roll, r1 = pose.roll + act.lean;
                const hx = h * (Math.sin(r1) - Math.sin(r0));
                const hy = h * (Math.cos(r0) - Math.cos(r1) * Math.cos(act.nod));
                const hz = -h * Math.cos(r1) * Math.sin(act.nod);
                spring(0, (act.x + hx) * still, dt);
                spring(1, (ay + hy) * still, dt);
                spring(2, (act.z + hz) * still, dt);
                spring(3, act.lean * still, dt);
                spring(4, act.nod * still, dt);
                spring(5, act.glow * actW, dt);
                spring(6, act.lamp * actW, dt);
            }
            pivot.position.copy(pose.pos).multiplyScalar(K);
            pivot.position.x += actS[0];
            pivot.position.y += actS[1] + (thrust - 1) * 0.95 + breathe * Math.sin(time * 1.85) * 0.02;
            pivot.position.z += actS[2];
            // The seabed: the planting runs on the object's own progress (as the ring and the
            // thump do), not the timeline's, so the blow lands with them.
            // (Leaving either way it hands back to the path: going back up, the timeline's own
            // progress there is 0, so the trident lifts out of the sand instead of popping.)
            if (actK === BEAT_COUNT - 1) pivot.position.y += (plantY(actShown[actK]) - plantY(pose.prog[actK])) * K * actW;
            // It leans a little toward the pointer, as if it noticed you.
            pivot.rotation.set(actS[4] - par.y * 0.05 * breathe, 0, pose.roll + actS[3] - par.x * 0.04 * breathe);
            if (trident) {
                trident.mesh.rotation.y = breathe * (0.14 * Math.sin(time * 0.35) + 0.3 * pose.fill * Math.sin(time * 0.22) + par.x * 0.18);
                trident.mesh.updateMatrixWorld();
                head.copy(headLocal);
                trident.mesh.localToWorld(head);
                const f = clamp01(1 - (time - flareAt) / 0.6);
                trident.bronze.setFillProgress(pose.fill);
                trident.bronze.glow = pose.glow + Math.max(0, actS[5]) + 2.2 * f + 1.6 * hovering;
                trident.bronze.uniforms.uBzRim.value = THREE.MathUtils.lerp(0.35, 0.8, clamp01(pose.key / 3));
                // Caustics on the metal while it's near the surface.
                trident.bronze.uniforms.uBzCaustic.value = 2.2 * clamp01((pose.key - 0.8) / 2.2) * lift;
                trident.bronze.uniforms.uBzTime.value = time;
                trident.bronze.material.envMapIntensity = THREE.MathUtils.lerp(0.2, 0.55, clamp01(pose.key / 3));
                lamp.position.copy(head);
                lamp.intensity = (pose.lamp + Math.max(0, actS[6]) + 60 * f) * (1 + 0.35 * hovering);
            }

            // The tablet only exists near its beat.
            // Each beat's object only exists near its beat; its change follows the scroll.
            ptrPower = damp(ptrPower, pointer.active && !opts.reduce ? 1 : 0, 3, dt);
            const ptrLive = ptrPower > 0.001;
            if (ptrLive) {
                camera.updateMatrixWorld();
                ptrRay.origin.copy(camera.position);
                ptrRay.direction.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
            }
            for (const { k, obj, baseY } of objects) {
                obj.group.visible = pose.near[k] > 0;
                if (!obj.group.visible) continue;
                // Once passed, it drifts up and out over the end of the travel, so that even a
                // phone's tall frame no longer holds it when it is let go (no pop).
                const away = obj.fixed ? 0 : clamp01((u - k - 0.6) / 0.4);
                obj.group.position.y = baseY + away * away * (3 - 2 * away) * 20 * K;
                const t0 = performance.now();
                obj.pointer?.(ptrLive ? ptrRay : null, ptrPower * clamp01(pose.near[k]));
                shown[k] = damp(shown[k], pose.prog[k], 3.2, dt);
                obj.update(shown[k], time);
                if (probe) probe[k] = Math.max(probe[k] ?? 0, performance.now() - t0);
            }

            hovering = damp(hovering, hoverWant, 6, dt);
            // How fast the camera is moving (for the water's sense of speed).
            if (dt > 0) camVel.subVectors(camera.position, prevCam).divideScalar(dt);
            prevCam.copy(camera.position);
            // (camVel feeds the sound; the snow has its own smoothed tracker.)
            // The visitor's light: where the pointer points, a little in front of the action.
            if (pointer.active && !opts.reduce) {
                tmp.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
                // Just in front of what's under the pointer: the trident (or the beat's object).
                const reach = Math.max(3, (trident ? camera.position.distanceTo(head) : camera.position.distanceTo(look)) - 0.7);
                torchAt.copy(camera.position).addScaledVector(tmp, reach);
                torch.position.lerp(torchAt, 1 - Math.exp(-dt * 10));
            }
            torch.intensity = damp(torch.intensity, pointer.active && !opts.reduce ? (22 + 14 * hovering) * lift : 0, 4, dt);
            // The water's sound: muffled with depth, swelling with speed; a thump at the strike.
            soundDepth(clamp01(-camera.position.y / 72), clamp01(camVel.length() / 6));
            if (shown[7] > STRIKE && !struck) {
                struck = true;
                soundStrike();
            } else if (shown[7] < STRIKE - 0.05) struck = false;
            key.intensity = pose.key * 0.5 * lift;
            soft.intensity = pose.soft * 1.6 * lift;
            surface.update(time, lift, par.x, camera.position.y);

            // The pointer stirs the snow where it points, at the trident's distance.
            stir = damp(stir, pointer.active ? 1 : 0, 3, dt);
            if (stir > 0.01) {
                tmp.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
                const d = camera.position.distanceTo(pivot.position);
                snow.setStir(tmp.multiplyScalar(d).add(camera.position), stir, 1.2);
            } else snow.setStir(null);
            // The water's sense of speed and light: streaks in the snow when the camera
            // moves, specks catching the lamp; bubbles and a gold trail off the trident.
            snow.setMotion(opts.reduce ? ZERO : camTrack.update(camera.position, dt));
            snow.setLamp(trident ? head : null, lamp.color, clamp01(lamp.intensity / 40));
            snow.update(time, camera);
            rays.strength = lift * pose.rays;
            rays.update(time, camera);
            school.strength = lift * (pose.near[3] > 0 ? 0.35 : 1);
            const objDist = objects.reduce((m, o) => (o.obj.group.visible ? Math.max(m, camera.position.distanceTo(o.obj.group.position)) : m), 0);
            school.keepBehind(trident ? Math.max(camera.position.distanceTo(head), objDist) + 1.5 : null);
            school.setAvoid(camera.aspect < 0.8 ? -1.2 : -1.2, -1.2, camera.aspect < 0.8 ? 1.2 : -0.25, camera.aspect < 0.8 ? -0.15 : 0.2);
            school.update(dt, time, camera);
            if (trident) {
                const hs = headTrack.update(head, dt).length();
                trail.strength = opts.reduce ? 0 : clamp01(pose.glow / 3.5) * lift;
                trail.update(head, dt, camera);
                if (!opts.reduce) bubbles.trail(head, 28 * clamp01((hs - 1.5) / 6.5));
                bubbles.setLamp(head, lamp.color, clamp01(lamp.intensity / 40));
                // The opening: as the trident thrusts up, a burst of bubbles from below its head.
                if (!burstDone && !opts.reduce && intro * 2.6 > 0.95) {
                    burstDone = true;
                    bubbles.burst(tmp.copy(head).add(new THREE.Vector3(0, -0.6, 0)), 60, 0.5);
                }
            }
            bubbles.update(dt, time, camera);
            motes.strength = opts.reduce ? 0 : lift;
            motes.update(time, camera);

            if (camLog && camLog.length < 20000) camLog.push([time, camera.position.x, camera.position.y, camera.position.z, u]);
            // (The screen's light shafts would cross the tunnel's rock: none inside it.)
            const inTunnel = clamp01(1 - Math.abs(u - 5.2) / 0.75);
            post.set({ exposure: pose.exposure * lift, shafts: shaftTune.base * Math.max(pose.rays, 0.8) * (1 - inTunnel) });
            post.render(scene, camera);
        },
        resize(w, h) {
            renderer.setSize(w, h, false);
            renderer.getDrawingBufferSize(size);
            post.setSize(size.x, size.y);
            snow.setSize(size.y);
            bubbles.setSize(size.y);
            motes.setSize(size.y);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
        },
        focusRect(k) {
            // A beat's object if it has one, otherwise the trident's head.
            let size = 0.9;
            const o = objects.find((x) => x.k === k);
            if (o) {
                o.obj.focus(tmp);
                size = o.size;
            } else if (trident) tmp.copy(head);
            else return null;
            const dist = camera.position.distanceTo(tmp);
            tmp.project(camera);
            if (tmp.z > 1) return null;
            const x = (tmp.x * 0.5 + 0.5) * window.innerWidth;
            const y = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
            const r = Math.max(48, (size / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / dist) * window.innerHeight * 0.5);
            return { x: x - r, y: y - r, w: r * 2, h: r * 2 };
        },
        flare() {
            flareAt = performance.now() / 1000;
            if (trident) bubbles.burst(head, 40, 0.35);
        },
        finish(k) {
            finishK = k;
        },
        pick(x, y) {
            const k = Math.round(lastU);
            const o = objects.find((e) => e.k === k);
            if (!o || !o.obj.pick || !o.obj.group.visible) return false;
            camera.updateMatrixWorld();
            pickRay.origin.copy(camera.position);
            pickRay.direction.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
            return o.obj.pick(pickRay);
        },
        select(i) {
            const k = Math.round(lastU);
            objects.find((e) => e.k === k)?.obj.select?.(i);
        },
        hover(on) {
            hoverWant = on ? 1 : 0;
        },
        dispose() {
            trident?.dispose();
            for (const { obj } of objects) obj.dispose();
            env?.dispose();
            surface.dispose();
            snow.dispose();
            rays.dispose();
            school.dispose();
            bubbles.dispose();
            trail.dispose();
            motes.dispose();
            backdrop.dispose();
            post.dispose();
            renderer.dispose();
        },
    };
    setWater(water, {});
    return api;
}
