// components/v2/beats/proof.ts
// Beat 7, Proof: "My code is merged into Apache, OWASP and Kornia."
//
// A face of dark rock hangs in the water, its middle dressed smooth by a mason and cut with
// five names in classical capitals, a roll of honour: APACHE AMORO, OWASP, KORNIA,
// TABULARIS, CAREER-OPS. Through the beat's hold, gold light runs into the cuts one name
// after another, each from left to right, settling first in the bottom of each V-cut and
// then filling it to its edges, with a white-hot front where it is running now. The names
// are a beat apart in time (on the beat's own clock, timing.ts NAMES), each pours in
// slowly, runs and slows into its last letter; the last completes at 0.92 and is held.
//
// Everything is baked on the CPU at load (in a worker: proof-bake.ts, proof.worker.ts), so
// the frame costs one draw call:
//   the names are drawn with Canvas 2D (a generic serif: web fonts aren't loaded into
//   canvas), turned into V-cut grooves by a distance transform, and merged with the stone
//   into one data texture: R height (the bump), G groove depth, B a wide blur of the
//   letters (where their light spills onto the stone). A smaller texture holds the colour.
// The gold front is computed per pixel from the UV (which row, how far along the name), so
// it moves smoothly at any speed, with no 8-bit stepping.
import * as THREE from "three";
import { injectAt, injectWaterFog, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { clock, NAMES as NAME_CUES } from "./timing";
import { ROCK_NAMES } from "@/lib/merged";
import { bakeProof, clamp01, CH, CW, DH, DW, fbm, ROW_PITCH, rowY, smooth, UVH, UVW, valueNoise, type ProofBake } from "./proof-bake";

// ── Tunables ─────────────────────────────────────────────────────────────────────────

/** From GitHub's data (lib/merged): Apache and OWASP, then the biggest of the rest. */
const NAMES = ROCK_NAMES;

/** The face's half size (5 × 2.8 units), before its ragged outline. */
const HW = 2.5, HH = 1.4;
/** (The textures' frame and sizes, the inscription's layout and the bake itself are in
 *  proof-bake.ts, which a worker runs.) */
/** Grid of the face's mesh (100 × 56 quads, 11.2k triangles). */
const NX = 100, NY = 56;

/** The inscription: five rows, centred; cap height and row pitch in units. */
/** When each name's gold runs (the beat's clock): name k from T0 + k·STEP, for DUR. */
const { t0: T0, step: STEP, dur: DUR } = NAME_CUES;


/** The visitor (pointer()): a soft pool of light follows the cursor across the rock.
 *  POOL_R: its radius (units). POOL_LIFT: how far in front of the face its light hangs
 *  (lower rakes the carving harder). POOL_GAIN: its strength (a fake diffuse light, times
 *  the stone's own colour, so it lights the stone rather than painting on it). POOL_GOLD:
 *  how much brighter lit letters glow under it. POOL_RATE / POOL_FOLLOW: how fast it eases
 *  in and out, and follows the cursor (per second). FACE_Z: the face's front, where the
 *  pointer's ray is met (the dressed panel sits about there). */
const POOL_R = 0.6;
const POOL_LIFT = 0.5;
const POOL_GAIN = 2.4;
const POOL_GOLD = 1.3;
const POOL_RATE = 4;
const POOL_FOLLOW = 8;
const FACE_Z = 0.12;
const glslFloat = (x: number) => x.toFixed(5);

function dataTexture(data: Uint8Array, w: number, h: number, srgb: boolean) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

/**
 * The rock: one displaced grid. Its outline is a rounded rectangle (a superellipse) with
 * a ragged noise; its rim falls away behind in a rounded break (so the face reads as the
 * front of a boulder, not a sheet); outside the dressed panel the surface is rough, inside
 * it is nearly flat. Rows and columns crowd toward the rim, where the shape turns fastest.
 * UVs are the flat (x, y) in the texture frame, so the lettering is never distorted.
 */
function buildFace(): THREE.BufferGeometry {
    const reliefN = valueNoise(5), chipN = valueNoise(7);
    const cols = NX + 1;
    const pos = new Float32Array((NX + 1) * (NY + 1) * 3);
    const uv = new Float32Array((NX + 1) * (NY + 1) * 2);
    const R = 0.4, DEPTH = 0.5, PULL = 0.08; // the rounded break: width, depth, undercut
    for (let j = 0; j <= NY; j++)
        for (let i = 0; i <= NX; i++) {
            const a = (i / NX) * 2 - 1, b = (j / NY) * 2 - 1;
            const t = Math.max(Math.abs(a), Math.abs(b));
            let sx = 0, sy = 0, rho = 0;
            if (t > 0) {
                // The square's ring at t → the superellipse's ring at rho (dense near 1).
                const dx = a / t, dy = b / t;
                const se = Math.pow(Math.abs(dx) ** 5 + Math.abs(dy) ** 5, 1 / 5);
                rho = 1 - Math.pow(1 - t, 1.6);
                sx = (dx / se) * rho;
                sy = (dy / se) * rho;
            }
            const th = Math.atan2(sy, sx);
            const ragged = 1 + 0.09 * (reliefN(Math.cos(th) * 2.2 + 9, Math.sin(th) * 2.2 + 9) - 0.5) + 0.04 * (reliefN(Math.cos(th) * 6 + 30, Math.sin(th) * 6 + 30) - 0.5);
            const out = 1 + (ragged - 1) * rho ** 3;
            let x = sx * HW * out, y = sy * HH * out;
            // Distance in from the rim (world units, along whichever side is nearer).
            const ax = Math.abs(sx) ** 4, ay = Math.abs(sy) ** 4;
            const side = ax / (ax + ay + 1e-9);
            const de = (1 - rho) * (HH + (HW - HH) * side);
            const e = Math.max(0, de + (chipN(x * 2.3, y * 2.3) - 0.5) * 0.1); // the break isn't clean
            let z = 0;
            if (e < R) {
                const q = 1 - e / R;
                z -= DEPTH * (1 - Math.sqrt(Math.max(0, 1 - q * q)));
                const pull = (PULL * q * q) / Math.max(1e-6, Math.hypot(sx * HW, sy * HH));
                x -= sx * HW * pull;
                y -= sy * HH * pull;
            }
            // The mason dressed the middle; the rest is rough rock, on a gentle bulge.
            const dressed = (1 - smooth(1.85, 2.3, Math.abs(x))) * (1 - smooth(1.05, 1.32, Math.abs(y)));
            z += (fbm(reliefN, x * 0.9, y * 0.9, 4) - 0.5) * (0.24 - 0.19 * dressed);
            z += (reliefN(x * 3.1 + 50, y * 3.1 + 50) - 0.5) * (0.05 - 0.04 * dressed);
            z += 0.16 * (1 - 0.55 * (x / HW) ** 2 - 0.45 * (y / HH) ** 2);
            const k = j * cols + i;
            pos.set([x, y, z], k * 3);
            uv.set([x / UVW + 0.5, y / UVH + 0.5], k * 2);
        }
    const index: number[] = [];
    for (let j = 0; j < NY; j++)
        for (let i = 0; i < NX; i++) {
            const q = j * cols + i;
            index.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols);
        }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return geo;
}

// ── Shading ──────────────────────────────────────────────────────────────────────────

const PF_DECLS = /* glsl */ `
uniform float uPfProgress;
uniform float uPfTime;
uniform vec3 uPfGold;
uniform vec2 uPfRows;      // x: v of the first row's middle, y: the row pitch in v
uniform vec4 uPfNames[5];  // per name: left and right edge (u), when its gold starts and ends
uniform vec3 uPfHover;     // the visitor's pool of light: xy its centre (uv), z how much
uniform vec3 uPfLamp;      // its light, world space, just in front of the face`;

// Unlit, the cuts must still read as cuts: darker inside (less light reaches into a
// groove), darkest along the spine. The bump does the rest.
const PF_COLOR = /* glsl */ `
vec4 pfData = texture2D(bumpMap, vBumpMapUv);
float pfCut = smoothstep(0.03, 0.5, pfData.g);
diffuseColor.rgb *= 1.0 - 0.6 * pfCut * (0.6 + 0.4 * pfData.g);`;

const PF_EMISSIVE = /* glsl */ `
// The visitor's pool of light: a soft light just in front of the face where the pointer
// is. It shades the stone with the bumped normal, so the carving under it stands out.
vec2 pfHd = (vBumpMapUv - uPfHover.xy) * vec2(${glslFloat(UVW)}, ${glslFloat(UVH)});
float pfTouch = uPfHover.z * exp(-dot(pfHd, pfHd) / ${glslFloat(POOL_R * POOL_R)});
vec3 pfToLamp = normalize((viewMatrix * vec4(uPfLamp, 1.0)).xyz + vViewPosition);
totalEmissiveRadiance += diffuseColor.rgb * vec3(0.8, 0.93, 1.0) * (${glslFloat(POOL_GAIN)} * pfTouch * max(dot(normal, pfToLamp), 0.0));
// Which name this is (rows are evenly spaced, row 0 at the top), and when the gold
// reaches this point of it: linearly from the name's left edge to its right.
float pfRowF = (uPfRows.x - vBumpMapUv.y) / uPfRows.y;
vec4 pfName = uPfNames[int(clamp(floor(pfRowF + 0.5), 0.0, 4.0))];
float pfAlong = clamp((vBumpMapUv.x - pfName.x) / max(pfName.y - pfName.x, 1e-4), 0.0, 1.0);
// The front runs eased (slow out of the first letter, slow into the last): this point is
// reached when a smoothstep of the name's own time reads pfAlong (its inverse, here).
float pfT = mix(pfName.z, pfName.w, 0.5 - sin(asin(1.0 - 2.0 * pfAlong) / 3.0));
// Gold settles in the bottom of the V first, then fills it to its edges.
float pfTs = pfT + (1.0 - pfData.g) * 0.006;
float pfFill = smoothstep(pfTs, pfTs + 0.004, uPfProgress);
// The white-hot front where it is running now (zero ahead of it, and long gone behind).
float pfFq = (uPfProgress - pfTs) / 0.011;
float pfFront = exp(-pfFq * pfFq) * smoothstep(pfTs - 0.003, pfTs + 0.002, uPfProgress);
float pfFlick = 0.9 + 0.1 * sin(uPfTime * 2.3 + vBumpMapUv.x * 41.0 + vBumpMapUv.y * 17.0);
float pfPool = 0.65 + 0.35 * pfData.g;
totalEmissiveRadiance += pfCut * pfPool * (uPfGold * (2.6 * pfFill * pfFlick * (1.0 + ${glslFloat(POOL_GOLD)} * pfTouch)) + mix(uPfGold, vec3(1.0, 0.86, 0.64), 0.55) * (7.5 * pfFront));
// Its light on the stone around the letters: a faint warmth once lit, more by the front.
float pfLit = smoothstep(pfT, pfT + 0.012, uPfProgress);
float pfNq = (uPfProgress - pfT) / 0.02;
float pfNear = exp(-pfNq * pfNq);
totalEmissiveRadiance += uPfGold * (pfData.b * (0.05 * pfLit + 0.25 * pfNear));`;

// ── The beat object ──────────────────────────────────────────────────────────────────

export function createProof(water: WaterUniforms, envMap: THREE.Texture | null): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void } {
    const group = new THREE.Group();
    const geo = buildFace();
    // The textures at their final sizes, a plain stone until the bake arrives (from the
    // worker, or baked here where a worker can't draw text), then filled in place.
    const plain = (w: number, h: number, rgba: [number, number, number, number]) => {
        const d = new Uint8Array(w * h * 4);
        for (let i = 0; i < d.length; i += 4) d.set(rgba, i);
        return d;
    };
    const tex = { data: dataTexture(plain(DW, DH, [158, 0, 0, 255]), DW, DH, false), color: dataTexture(plain(CW, CH, [45, 50, 52, 255]), CW, CH, true) };
    const spans: [number, number][] = NAMES.map(() => [0.45, 0.55]);

    const uniforms = {
        uPfProgress: { value: 0 },
        uPfTime: { value: 0 },
        uPfGold: { value: new THREE.Color("#ffc476") },
        uPfRows: { value: new THREE.Vector2(0.5 + rowY(0) / UVH, ROW_PITCH / UVH) },
        uPfNames: { value: spans.map(([x0, x1], k) => new THREE.Vector4(x0, x1, T0 + k * STEP, T0 + k * STEP + DUR)) },
        uPfHover: { value: new THREE.Vector3(0.5, 0.5, 0) },
        uPfLamp: { value: new THREE.Vector3() },
    };
    // Stone as tablet.ts: baked colour and bump, rough, a little of the environment.
    // bumpScale is higher than the tablet's because the V-cut walls are gentle slopes, not
    // steps (three's bump is per pixel, so steeper looks stronger).
    const mat = new THREE.MeshStandardMaterial({ map: tex.color, bumpMap: tex.data, bumpScale: 4, roughness: 0.9, metalness: 0, envMap, envMapIntensity: 0.5 });
    mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        injectWaterFog(shader, water);
        let f = shader.fragmentShader;
        f = injectAt(f, "#include <common>", PF_DECLS);
        f = injectAt(f, "#include <map_fragment>", PF_COLOR);
        f = injectAt(f, "#include <emissivemap_fragment>", PF_EMISSIVE);
        shader.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => "v2-proof-face";
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    const fill = (b: ProofBake) => {
        (tex.data.image.data as Uint8Array).set(b.data);
        (tex.color.image.data as Uint8Array).set(b.color);
        tex.data.needsUpdate = true;
        tex.color.needsUpdate = true;
        b.spans.forEach(([x0, x1], k) => {
            const v = uniforms.uPfNames.value[k];
            if (v) v.set(x0, x1, v.z, v.w);
        });
    };
    const bakeHere = () => fill(bakeProof(NAMES, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h })));
    let baker: Worker | null = null;
    if (typeof Worker !== "undefined") {
        try {
            baker = new Worker(new URL("./proof.worker.ts", import.meta.url), { type: "module" });
            baker.onmessage = (e: MessageEvent<ProofBake | { fail: true }>) => {
                baker?.terminate();
                baker = null;
                if ("fail" in e.data) bakeHere();
                else fill(e.data);
            };
            baker.onerror = () => {
                baker?.terminate();
                baker = null;
                bakeHere();
            };
            baker.postMessage({ names: [...NAMES] });
        } catch {
            baker = null;
            bakeHere();
        }
    } else bakeHere();

    // The visitor: pointer() only records the ray; update() eases the pool toward it (it
    // knows the time step). All scratch objects are made once, here.
    const rayW = new THREE.Ray();
    const rayL = new THREE.Ray();
    const inv = new THREE.Matrix4();
    const at = new THREE.Vector2(); // the pool's centre on the face (mesh space), eased
    const hover = uniforms.uPfHover.value;
    const lamp = uniforms.uPfLamp.value;
    let hasRay = false;
    let strength = 0;
    let last = -1;

    return {
        group,
        pointer(ray, s) {
            hasRay = ray !== null && s > 0;
            strength = clamp01(s);
            if (ray) rayW.copy(ray);
        },
        update(progress, time) {
            uniforms.uPfProgress.value = clock(clamp01(progress));
            uniforms.uPfTime.value = time;
            // It hangs in the water, all but still: just enough to move the light on it.
            mesh.rotation.y = Math.sin(time * 0.19) * 0.02;
            mesh.rotation.x = Math.sin(time * 0.15) * 0.012;
            mesh.position.y = Math.sin(time * 0.3) * 0.035;

            // The pool: where the ray meets the face's front (from in front only), fading
            // out as the cursor leaves the rock. A fresh touch starts where it lands; a held
            // one glides after the cursor.
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            let target = 0, hx = at.x, hy = at.y;
            if (hasRay) {
                rayL.copy(rayW).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
                const dz = rayL.direction.z;
                const t = dz < -1e-4 ? (FACE_Z - rayL.origin.z) / dz : -1;
                if (t > 0) {
                    hx = rayL.origin.x + rayL.direction.x * t;
                    hy = rayL.origin.y + rayL.direction.y * t;
                    const off = Math.hypot(Math.max(Math.abs(hx) - HW, 0), Math.max(Math.abs(hy) - HH, 0));
                    target = strength * (1 - smooth(0, 0.45, off));
                }
            }
            const follow = hover.z < 0.02 ? 1 : 1 - Math.exp(-dt * POOL_FOLLOW);
            if (target > 0) {
                at.x += (hx - at.x) * follow;
                at.y += (hy - at.y) * follow;
            }
            hover.z += (target - hover.z) * (1 - Math.exp(-dt * POOL_RATE));
            hover.x = at.x / UVW + 0.5;
            hover.y = at.y / UVH + 0.5;
            mesh.localToWorld(lamp.set(at.x, at.y, FACE_Z + POOL_LIFT));
        },
        focus(out) {
            return mesh.getWorldPosition(out);
        },
        dispose() {
            baker?.terminate();
            geo.dispose();
            mat.dispose();
            tex.data.dispose();
            tex.color.dispose();
        },
    };
}
