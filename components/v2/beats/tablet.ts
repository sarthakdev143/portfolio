// components/v2/beats/tablet.ts
// Beat 3, OSS-Scout: a dark stone tablet hangs in the water, carved with rows of code and
// split by a crack. Through the beat's hold, gold runs along the crack and seals it (as
// kintsugi mends a break with gold): the agent finds the bug and fixes it.
//
// The crack is precomputed into a small texture (distance to the crack, and how far along
// it each point is), so healing is one texture read and a comparison per pixel.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { applyWaterFog, injectWaterFog, type WaterUniforms } from "@/components/stage/water";
import { clock, cruise, HEAL } from "./timing";

export type BeatObject = {
    group: THREE.Group;
    /** heal: 0 cracked → 1 sealed in gold. */
    update(heal: number, time: number): void;
    /** A point on the object for the camera and the click target (world space). */
    focus(out: THREE.Vector3): THREE.Vector3;
    /** The visitor's pointer, as a world-space ray from the camera (null: none), and how
     *  much to answer it (0-1, eased; 0 under reduced motion). Called every frame before
     *  update(); allocation-free. */
    pointer?(ray: THREE.Ray | null, strength: number): void;
    /** A press on the world (a click or a tap) as a ray: true if the object took it. */
    pick?(ray: THREE.Ray): boolean;
    /** Choose one of the object's parts from outside (its buttons in the page); null: none. */
    select?(i: number | null): void;
    /** A place the camera passes through (the tunnel): it stays put when left behind,
     *  instead of drifting up out of the frame as the others do. */
    fixed?: boolean;
    dispose(): void;
};

// Seeded randomness, so the crack is the same on every visit.
function rng(seed: number) {
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
}

type Path = { pts: THREE.Vector2[]; s: number[] };

/** A jagged crack from top to bottom (UV space), plus two short branches. */
function makeCrack(): Path[] {
    const r = rng(73);
    const main: THREE.Vector2[] = [];
    let x = 0.58;
    for (let i = 0; i <= 26; i++) {
        const y = 1.02 - (i / 26) * 1.04;
        x += (r() - 0.5) * 0.085 + (0.46 - x) * 0.08;
        main.push(new THREE.Vector2(x, y));
    }
    const paths: Path[] = [{ pts: main, s: [] }];
    for (const [from, dir, n] of [
        [8, 1, 6],
        [17, -1, 5],
    ] as const) {
        const b: THREE.Vector2[] = [main[from].clone()];
        let p = main[from].clone();
        for (let i = 0; i < n; i++) {
            p = p.clone().add(new THREE.Vector2(dir * (0.035 + r() * 0.03), -0.012 - r() * 0.03));
            b.push(p);
        }
        paths.push({ pts: b, s: [] });
    }
    // Arc length along the main crack, 0 at the top → 1 at the bottom; a branch carries
    // on from where it leaves the main crack.
    let total = 0;
    main.forEach((p, i) => {
        if (i) total += p.distanceTo(main[i - 1]);
        paths[0].s.push(total);
    });
    paths[0].s = paths[0].s.map((v) => v / total);
    for (const [k, from] of [
        [1, 8],
        [2, 17],
    ] as const) {
        let acc = paths[0].s[from] * total;
        paths[k].pts.forEach((p, i) => {
            if (i) acc += p.distanceTo(paths[k].pts[i - 1]);
            paths[k].s.push(Math.min(1, acc / total));
        });
    }
    return paths;
}

/** A value-noise field for the stone (cheap, tileable enough at this size). */
function noiseField(w: number, h: number, seed: number) {
    const r = rng(seed);
    const g = 64;
    const grid = new Float32Array((g + 1) * (g + 1)).map(() => r());
    const at = (x: number, y: number) => {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const i = (a: number, b: number) => grid[((b % g) + g) % g * (g + 1) + (((a % g) + g) % g)];
        return THREE.MathUtils.lerp(THREE.MathUtils.lerp(i(xi, yi), i(xi + 1, yi), u), THREE.MathUtils.lerp(i(xi, yi + 1), i(xi + 1, yi + 1), u), v);
    };
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            let n = 0, amp = 0.5, f = 4 / w;
            for (let o = 0; o < 5; o++) {
                n += amp * at(x * f * g / 4, y * f * g / 4);
                amp *= 0.5;
                f *= 2.1;
            }
            out[y * w + x] = n;
        }
    return out;
}

const W = 256, H = 320;

/** The front face's textures: colour, bump (with the carved code and the crack), and the
 *  crack data (R: distance to the crack, G: how far along it). */
function bakeFace(paths: Path[]) {
    const n = noiseField(W, H, 11);
    const fine = noiseField(W, H, 29);
    const col = new Uint8Array(W * H * 4);
    const bump = new Uint8Array(W * H * 4);
    const crack = new Uint8Array(W * H * 4);
    const r = rng(5);
    // Rows of carved code: indented runs of short "words".
    const rows: { y: number; segs: [number, number][] }[] = [];
    for (let i = 0; i < 19; i++) {
        const y = 0.12 + i * 0.041;
        const indent = 0.12 + Math.floor(r() * 4) * 0.045;
        const segs: [number, number][] = [];
        let x = indent;
        const end = 0.6 + r() * 0.28;
        if (r() < 0.12) continue; // a blank line
        while (x < end) {
            const len = 0.03 + r() * 0.09;
            segs.push([x, Math.min(end, x + len)]);
            x += len + 0.02;
        }
        rows.push({ y, segs });
    }
    // Flatten the crack into plain arrays: segments (ax, ay, bx, by, sa, sb).
    const seg: number[] = [];
    for (const path of paths)
        for (let k = 0; k < path.pts.length - 1; k++) seg.push(path.pts[k].x, path.pts[k].y, path.pts[k + 1].x, path.pts[k + 1].y, path.s[k], path.s[k + 1]);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const u = (x + 0.5) / W, v = (y + 0.5) / H;
            const i = y * W + x;
            // Distance to the crack and the arc position there.
            let best = 1e9, bs = 0;
            for (let q = 0; q < seg.length; q += 6) {
                const ax = seg[q], ay = seg[q + 1], dx = seg[q + 2] - ax, dy = seg[q + 3] - ay;
                let t = ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy);
                t = t < 0 ? 0 : t > 1 ? 1 : t;
                const ex = u - ax - dx * t, ey = v - ay - dy * t;
                const d = Math.sqrt(ex * ex + ey * ey);
                if (d < best) {
                    best = d;
                    bs = seg[q + 4] + (seg[q + 5] - seg[q + 4]) * t;
                }
            }
            crack[i * 4] = Math.min(255, (best / 0.06) * 255);
            crack[i * 4 + 1] = bs * 255;
            crack[i * 4 + 3] = 255;
            // Carved code: shallow grooves.
            let carve = 0;
            for (const row of rows) {
                if (Math.abs(1 - v - row.y) < 0.0085) for (const [s0, s1] of row.segs) if (u > s0 && u < s1) carve = 1;
            }
            const stone = n[i] * 0.75 + fine[i] * 0.25;
            const groove = Math.max(0, 1 - best / 0.012);
            const h = stone * 0.7 - carve * 0.35 - groove * 0.6 + 0.3;
            bump[i * 4] = bump[i * 4 + 1] = bump[i * 4 + 2] = THREE.MathUtils.clamp(h, 0, 1) * 255;
            bump[i * 4 + 3] = 255;
            // Dark basalt with a cool cast; carved lines a little darker.
            const c = 0.16 + stone * 0.14 - carve * 0.05;
            col[i * 4] = c * 0.9 * 255;
            col[i * 4 + 1] = c * 1.0 * 255;
            col[i * 4 + 2] = c * 1.05 * 255;
            col[i * 4 + 3] = 255;
        }
    }
    const tex = (data: Uint8Array, srgb: boolean) => {
        const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
        t.flipY = false;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 4;
        t.needsUpdate = true;
        return t;
    };
    return { color: tex(col, true), bump: tex(bump, false), crack: tex(crack, false) };
}

export function createTablet(water: WaterUniforms, envMap: THREE.Texture | null): BeatObject {
    const group = new THREE.Group();
    // 3.0 × 3.9 × 0.42 in stage units: a slab you could stand behind.
    const geo = new RoundedBoxGeometry(3.0, 3.9, 0.42, 4, 0.07);
    // Chip the slab a little so its edges aren't machined.
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const r = rng(17);
    const jitter = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
        const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
        if (!jitter.has(key)) jitter.set(key, (r() - 0.5) * 0.06);
        const j = jitter.get(key)!;
        pos.setXYZ(i, pos.getX(i) * (1 + j * 0.4), pos.getY(i) * (1 + j * 0.25), pos.getZ(i) + j);
    }
    geo.computeVertexNormals();

    const paths = makeCrack();
    const face = bakeFace(paths);
    const uniforms = {
        uCrack: { value: face.crack },
        uHeal: { value: 0 },
        uTime: { value: 0 },
        // The pointer on the face: uv, and how strongly it lights the stone there.
        uPtr: { value: new THREE.Vector3(0.5, 0.5, 0) },
    };
    const front = new THREE.MeshStandardMaterial({ map: face.color, bumpMap: face.bump, bumpScale: 2.6, roughness: 0.86, metalness: 0, envMap, envMapIntensity: 0.55 });
    front.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        injectWaterFog(shader, water);
        shader.fragmentShader = shader.fragmentShader
            .replace(
                "#include <common>",
                `#include <common>
uniform sampler2D uCrack;
uniform float uHeal;
uniform float uTime;
uniform vec3 uPtr;`,
            )
            .replace(
                "#include <map_fragment>",
                `#include <map_fragment>
vec4 ck = texture2D(uCrack, vMapUv);
float cd = ck.r * 0.06;
float cs = ck.g;
float core = 1.0 - smoothstep(0.0025, 0.008, cd);
float healed = smoothstep(uHeal + 0.012, uHeal - 0.03, cs) * step(0.0005, uHeal);
// An open crack is a black gap; sealed, it's filled.
diffuseColor.rgb *= mix(1.0, 0.08, core * (1.0 - healed));`,
            )
            .replace(
                "#include <emissivemap_fragment>",
                `#include <emissivemap_fragment>
// The gold: steady where sealed, white-hot at the front where it is sealing now.
float front = exp(-pow((cs - uHeal) / 0.022, 2.0)) * step(0.0005, uHeal) * (1.0 - step(0.999, uHeal));
float halo = 1.0 - smoothstep(0.006, 0.03, cd);
float flick = 0.85 + 0.15 * sin(uTime * 3.1 + cs * 40.0);
totalEmissiveRadiance += vec3(1.0, 0.6, 0.22) * (core * healed * 2.6 * flick + halo * healed * 0.18 + (core * 9.0 + halo * 1.2) * front);
// The visitor's light: a pool where the pointer is, raking the carving; the gold under it wakes.
vec2 pd = (vMapUv - uPtr.xy) * vec2(3.0, 3.9);
float pool = exp(-dot(pd, pd) / 0.36) * uPtr.z;
totalEmissiveRadiance += (diffuseColor.rgb * 2.4 + vec3(0.02, 0.035, 0.04)) * vec3(0.75, 0.95, 1.0) * pool + vec3(1.0, 0.6, 0.22) * (core * healed * 4.0 + halo * healed * 0.8) * pool;`,
            );
    };
    // One compiled program per look (three caches by this key).
    front.customProgramCacheKey = () => "v2-tablet-front";
    const side = new THREE.MeshStandardMaterial({ color: "#2b3335", roughness: 0.92, metalness: 0, envMap, envMapIntensity: 0.45 });
    applyWaterFog(side, water);
    // RoundedBoxGeometry keeps BoxGeometry's face groups: +x, -x, +y, -y, +z (front), -z.
    const mesh = new THREE.Mesh(geo, [side, side, side, side, front, side]);
    group.add(mesh);

    const center = new THREE.Vector3();
    const inv = new THREE.Matrix4();
    const local = new THREE.Ray();
    const hit = new THREE.Vector3();
    const facePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.21);
    const lean = new THREE.Vector2();
    const leanWant = new THREE.Vector2();
    let ptrWant = 0;
    let last = -1;
    return {
        group,
        pointer(ray, strength) {
            ptrWant = 0;
            leanWant.set(0, 0);
            if (!ray || strength <= 0) return;
            mesh.updateWorldMatrix(true, false);
            local.copy(ray).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
            if (!local.intersectPlane(facePlane, hit)) return;
            const u = hit.x / 3.0 + 0.5;
            const v = hit.y / 3.9 + 0.5;
            // Off the face it fades out over a little margin, rather than switching off.
            const out = Math.max(0, Math.abs(u - 0.5) - 0.5, Math.abs(v - 0.5) - 0.5);
            const on = Math.max(0, 1 - out / 0.12);
            if (on <= 0) return;
            uniforms.uPtr.value.x += (u - uniforms.uPtr.value.x) * (uniforms.uPtr.value.z < 0.02 ? 1 : 0.25);
            uniforms.uPtr.value.y += (v - uniforms.uPtr.value.y) * (uniforms.uPtr.value.z < 0.02 ? 1 : 0.25);
            ptrWant = on * strength;
            // It turns a touch toward where you look at it.
            leanWant.set(THREE.MathUtils.clamp(u - 0.5, -0.6, 0.6), THREE.MathUtils.clamp(v - 0.5, -0.6, 0.6)).multiplyScalar(on * strength);
        },
        update(heal, time) {
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            const k = 1 - Math.exp(-dt * 4);
            uniforms.uPtr.value.z += (ptrWant - uniforms.uPtr.value.z) * k;
            lean.lerp(leanWant, 1 - Math.exp(-dt * 2.2));
            // The gold waits for the trident's bow, runs down the crack at a steady pace
            // (easing in at the top, slowing into the last of it), and the seal is held.
            uniforms.uHeal.value = cruise(HEAL[0], HEAL[1], clock(heal), 0.22);
            uniforms.uTime.value = time;
            // It hangs in the water, turning very slowly.
            mesh.rotation.y = 0.18 + Math.sin(time * 0.21) * 0.05 + lean.x * 0.14;
            mesh.rotation.x = Math.sin(time * 0.17) * 0.02 - lean.y * 0.1;
            mesh.position.y = Math.sin(time * 0.33) * 0.05;
        },
        focus(out) {
            return mesh.getWorldPosition(out ?? center);
        },
        dispose() {
            geo.dispose();
            front.dispose();
            side.dispose();
            face.color.dispose();
            face.bump.dispose();
            face.crack.dispose();
        },
    };
}
