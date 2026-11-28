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
import { AT, poseAt, type Pose } from "./poses";
import { createTablet, type BeatObject } from "./beats/tablet";
import { createSeabed } from "./beats/seabed";
import { createReel } from "./beats/reel";
import { createArena } from "./beats/arena";
import { createWarden } from "./beats/warden";
import { createProof } from "./beats/proof";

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
    dispose(): void;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

export function createScene(canvas: HTMLCanvasElement, opts: { reduce: boolean }): SceneApi {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    let renderScale = 0.75;
    const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5) * renderScale;
    renderer.setPixelRatio(dpr());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80);

    // The water: darker the deeper the eye goes; the surface at y = 0.
    // (Gentle: how dark each beat is comes from its exposure, not from the depth alone.)
    const water = createWaterUniforms({ surfaceY: 0, depthDim: 0.025 });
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

    const snow = new MarineSnow({ water });
    scene.add(snow.points);

    const post = new PostPipeline(renderer, { samples: 4, exposure: 0, bloomStrength: 0.55, vignette: 0.42, grain: 0.022, aberration: 0, toneMapping: "aces" });

    // The trident: placed on a pivot so the timeline can roll it in the picture plane.
    const pivot = new THREE.Group();
    scene.add(pivot);
    let trident: Awaited<ReturnType<typeof loadTrident>> | null = null;
    const headLocal = new THREE.Vector3(); // the middle of the prongs, in the mesh's own space
    const env = createUnderwaterEnvironment(renderer);
    // Each beat's object, where it hangs, and how big its click target is.
    const envTex = env?.texture ?? null;
    const objects: { k: number; obj: BeatObject; size: number }[] = [];
    const place = (k: number, obj: BeatObject, at: [number, number, number], size: number) => {
        obj.group.position.set(...at).multiplyScalar(K);
        scene.add(obj.group);
        objects.push({ k, obj, size });
    };
    place(2, createTablet(water, envTex), AT.tablet, 2.2);
    place(3, createReel(water, envTex), AT.reel, 2.0);
    place(4, createArena(water, envTex), AT.arena, 2.3);
    place(5, createWarden(water, envTex), AT.warden, 1.4);
    place(6, createProof(water, envTex), AT.proof, 2.2);
    place(7, createSeabed(water, envTex), AT.seabed, 1.5);

    let markReady: () => void = () => {};
    const ready = new Promise<void>((r) => (markReady = r));
    void loadTrident({ water, envMap: env?.texture ?? null, rim: 0.5, color: "#a8743f", patina: 0.18, patinaColor: "#24493f", roughness: 0.26 }).then((t) => {
        trident = t;
        pivot.add(t.mesh);
        const bb = t.mesh.geometry.boundingBox!;
        headLocal.set(0, bb.max.y - 2.6, 0);
        // Prepare every beat's object now, in the dark, so none of them hitches the dive when
        // it first comes into view: draw one unexposed frame with all of them shown and
        // nothing culled (programs compile, textures upload).
        const culled: THREE.Object3D[] = [];
        for (const { obj } of objects) {
            obj.group.visible = true;
            obj.update(0.5, 0);
        }
        scene.traverse((o) => {
            if (o.frustumCulled) {
                culled.push(o);
                o.frustumCulled = false;
            }
        });
        renderer.compile(scene, camera);
        post.set({ exposure: 0 });
        post.render(scene, camera);
        for (const o of culled) o.frustumCulled = true;
        window.setTimeout(() => markReady(), 700);
    }).catch(() => markReady());

    const pose: Pose = poseAt(0);
    // Review mode (?still): the slowest update each beat's object has taken, for profiling.
    const probe: number[] | null = typeof window !== "undefined" && window.location.search.includes("still") ? [] : null;
    if (probe) (window as unknown as { __probe: number[] }).__probe = probe;
    const look = new THREE.Vector3();
    const par = new THREE.Vector2(); // pointer parallax, damped
    let flareAt = -10;
    let stir = 0;
    const head = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const size = new THREE.Vector2(1, 1);
    // Adaptive resolution: hold the frame rate on a weak GPU.
    let acc = 0, frames = 0;

    const api: SceneApi = {
        ready,
        update(u, time, dt, pointer, intro) {
            // Adaptive render scale: drop on a weak GPU, recover on a strong one (before
            // this frame is drawn, so a change never shows a blank frame).
            acc += dt;
            frames++;
            if (acc > 2) {
                const ms = (acc / frames) * 1000;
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
                frames = 0;
            }
            poseAt(u, pose);

            // The opening: the dark lifts, then the trident thrusts up through the surface.
            const it = intro * 2.6; // seconds
            const lift = opts.reduce ? 1 : expoOut(clamp01(it / 1.8));
            const thrust = opts.reduce ? 1 : expoOut(clamp01((it - 0.9) / 1.1));

            // Camera, with a little pointer parallax and an idle breath.
            par.x = damp(par.x, pointer.active ? pointer.x : 0, 1 / 1.2, dt);
            par.y = damp(par.y, pointer.active ? pointer.y : 0, 1 / 1.2, dt);
            const breathe = opts.reduce ? 0 : 1;
            camera.position.copy(pose.cam).multiplyScalar(K);
            camera.position.x += breathe * Math.sin(time * 0.37) * 0.015;
            camera.position.y += breathe * Math.sin(time * 0.57) * 0.012;
            look.copy(pose.look).multiplyScalar(K);
            let fov = pose.fov;
            if (camera.aspect < 0.8) {
                const hfov = THREE.MathUtils.degToRad(pose.fov + 4);
                fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
                // A narrow screen can't hold the object and the trident apart: aim between
                // them (or at the head where a beat has no object), blending beat to beat.
                const hx = trident ? head.x : pose.pos.x * K;
                let sum = 0, wsum = 0;
                for (let k = 0; k < 8; k++) {
                    const w = Math.exp(-Math.pow((u - (k + 0.15)) / 0.5, 2));
                    if (w < 1e-3) continue;
                    const o = objects.find((x) => x.k === k);
                    const x = o ? o.obj.group.position.x * 0.62 + hx * 0.38 : hx;
                    sum += x * w;
                    wsum += w;
                }
                const aim = wsum > 0 ? sum / wsum : hx;
                look.x = THREE.MathUtils.lerp(look.x, aim - 0.2, 0.85);
                look.y -= 0.9;
            }
            look.x += par.x * 0.28;
            look.y += par.y * 0.16;
            camera.lookAt(look);
            if (Math.abs(camera.fov - fov) > 0.01) {
                camera.fov = fov;
                camera.updateProjectionMatrix();
            }

            // The trident: on the path, rolling, with a slow bob and a turn on its shaft.
            pivot.position.copy(pose.pos).multiplyScalar(K);
            pivot.position.y += (thrust - 1) * 0.95 + breathe * Math.sin(time * 1.85) * 0.02;
            pivot.rotation.set(0, 0, pose.roll);
            if (trident) {
                trident.mesh.rotation.y = breathe * (0.14 * Math.sin(time * 0.35) + 0.3 * pose.fill * Math.sin(time * 0.22));
                trident.mesh.updateMatrixWorld();
                head.copy(headLocal);
                trident.mesh.localToWorld(head);
                const f = clamp01(1 - (time - flareAt) / 0.6);
                trident.bronze.setFillProgress(pose.fill);
                trident.bronze.glow = pose.glow + 2.2 * f;
                trident.bronze.uniforms.uBzRim.value = THREE.MathUtils.lerp(0.35, 0.8, clamp01(pose.key / 3));
                trident.bronze.material.envMapIntensity = THREE.MathUtils.lerp(0.2, 0.55, clamp01(pose.key / 3));
                lamp.position.copy(head);
                lamp.intensity = pose.lamp + 60 * f;
            }

            // The tablet only exists near its beat.
            // Each beat's object only exists near its beat; its change follows the scroll.
            for (const { k, obj } of objects) {
                obj.group.visible = pose.near[k] > 0;
                if (!obj.group.visible) continue;
                const t0 = performance.now();
                obj.update(pose.prog[k], time);
                if (probe) probe[k] = Math.max(probe[k] ?? 0, performance.now() - t0);
            }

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
            snow.update(time, camera);

            post.set({ exposure: pose.exposure * lift });
            post.render(scene, camera);
        },
        resize(w, h) {
            renderer.setSize(w, h, false);
            renderer.getDrawingBufferSize(size);
            post.setSize(size.x, size.y);
            snow.setSize(size.y);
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
        },
        dispose() {
            trident?.dispose();
            for (const { obj } of objects) obj.dispose();
            env?.dispose();
            surface.dispose();
            snow.dispose();
            backdrop.dispose();
            post.dispose();
            renderer.dispose();
        },
    };
    setWater(water, {});
    return api;
}
