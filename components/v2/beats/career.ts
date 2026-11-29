// components/v2/beats/career.ts
// The Experience beat: where I've worked, forged. Each company is a bronze medallion that
// assembles out of the water from its own shards, the way the trident assembles in the
// opening film: the pieces drift as a loose cloud of debris, then spiral in, each on its own
// curved path, and lock into place with a small settle and a flash of gold along the seam.
// The name is engraved across the pieces, so it assembles with them. When the last piece
// locks, molten gold runs into the engraving and the seams glow (the tablet's kintsugi, in
// another key). Oldest first: Augment Infotech, then 8x, then iMerit, nearest, which keeps a
// slow pulse because it's now. Each carries its role and year round the rim, turns gently in
// the current and tilts toward the visitor's pointer.
//
// One draw per medallion: every shard is in one geometry and moves in the vertex shader
// (its final place, where it starts, the axis it turns about and when it sets off are
// attributes), so the forging costs the GPU almost nothing and allocates nothing per frame.
import * as THREE from "three";
import { injectWaterFog, type WaterUniforms } from "@/components/stage/water";
import { mulberry32 } from "../fx/common";
import type { BeatObject } from "./tablet";
import { CAREER, bell, clock, ease } from "./timing";
import { exchangeFx, reviewFx, supportFx, type JobFx } from "./career-fx";

type Medal = {
    /** The name across the face (one or two lines), and the rim's small lettering. */
    name: string[];
    rim: string;
    /** Where it hangs (scene units, in the beat's group) and its radius. */
    at: [number, number, number];
    r: number;
    seed: number;
};

/** Oldest to newest; forged in this order. */
const MEDALS: Medal[] = [
    { name: ["AUGMENT", "INFOTECH"], rim: "FOUNDING ENGINEER  ·  2026", at: [-2.2, 1.3, -1.5], r: 0.98, seed: 11 },
    { name: ["8x"], rim: "SOFTWARE ENGINEER  ·  2026", at: [0.25, 0.2, -0.3], r: 1.0, seed: 23 },
    { name: ["iMerit"], rim: "AI QUALITY ANALYST  ·  NOW", at: [2.6, -0.95, 0.7], r: 1.12, seed: 37 },
];

/** The medallion's rings of shards (fractions of the radius) and how many shards in each:
 *  a pie-cut core, then rings of narrowing cells, the raised rim last. */
const RINGS = [0, 0.2, 0.38, 0.55, 0.71, 0.86, 1];
const SECTORS = [6, 9, 12, 16, 21, 28];
const THICK = 0.075; // face to back (scene units)
const RIM_LIFT = 1.45; // the rim stands proud of the face
const GAP = 0.009; // the seam between shards
const FLIGHT = 0.46; // of the medallion's own clock, each shard's flight
const SPREAD = 0.54; // of that clock, how late the last shard sets off

/** Where a picked medallion comes to (scene units, in the beat's group): right of the
 *  words, clear of the trident, with room round it for its cinematic. */
const STAGE: [number, number, number] = [0.95, 0.05, 0.55];
/** Where the other two wait meanwhile: small and dim, above the words. */
const SHELF: [number, number, number][] = [
    [-1.75, 1.85, -0.9],
    [-0.55, 2.0, -0.9],
];

const GOLD = new THREE.Color("#ffc476");
const FONT = "Georgia, 'Times New Roman', serif";

// ── The engraving ─────────────────────────────────────────────────────────────────────

type Ctx2D = CanvasRenderingContext2D & { letterSpacing?: string };

/** The face's lettering as a mask (white where cut): the name across the middle between
 *  two fine rules, the role and year round the top of the rim, a maker's mark below. */
function faceTexture(m: Medal): THREE.CanvasTexture {
    const S = 1024;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d") as Ctx2D;
    g.fillStyle = "#000";
    g.fillRect(0, 0, S, S);
    g.fillStyle = "#fff";
    g.strokeStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const cx = S / 2;
    const lines = m.name;
    const maxW = S * 0.62;
    let px = lines.length > 1 ? 138 : 240;
    const setFont = () => {
        g.letterSpacing = `${(px * 0.12).toFixed(1)}px`;
        g.font = `bold ${px}px ${FONT}`;
    };
    setFont();
    while (Math.max(...lines.map((l) => g.measureText(l).width)) > maxW && px > 40) {
        px -= 4;
        setFont();
    }
    const lh = px * 1.08;
    lines.forEach((l, i) => g.fillText(l, cx, cx + (i - (lines.length - 1) / 2) * lh));
    g.lineWidth = 5;
    const half = (lines.length * lh) / 2 + px * 0.32;
    for (const y of [cx - half, cx + half]) {
        g.beginPath();
        g.moveTo(cx - S * 0.16, y);
        g.lineTo(cx + S * 0.16, y);
        g.stroke();
    }
    // The rim's lettering, round the top: each letter set on the circle, upright to it.
    const rr = S * 0.392;
    g.letterSpacing = "0px";
    g.font = `bold 58px ${FONT}`;
    const text = m.rim;
    const widths = [...text].map((ch) => g.measureText(ch).width + 6);
    const total = widths.reduce((a, b) => a + b, 0);
    let a = -Math.PI / 2 - total / rr / 2;
    for (let i = 0; i < text.length; i++) {
        const mid = a + widths[i] / rr / 2;
        g.save();
        g.translate(cx + Math.cos(mid) * rr, cx + Math.sin(mid) * rr);
        g.rotate(mid + Math.PI / 2);
        g.fillText(text[i], 0, 0);
        g.restore();
        a += widths[i] / rr;
    }
    // Three short arcs round the bottom of the rim: a maker's mark.
    g.lineWidth = 6;
    for (const k of [-1, 0, 1]) {
        g.beginPath();
        g.arc(cx, cx, rr, Math.PI / 2 + k * 0.22 - 0.07, Math.PI / 2 + k * 0.22 + 0.07);
        g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
}

// ── The shards ────────────────────────────────────────────────────────────────────────

/** One medallion's shards as a single geometry. Every vertex carries its shard's final
 *  centre, where the shard starts (an offset from its place), the axis it tumbles about,
 *  how far, when it sets off, and whether it is front face (1), back (0) or seam wall (2). */
function medalGeometry(R: number, seed: number): THREE.BufferGeometry {
    const rnd = mulberry32(seed);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [];
    const cen: number[] = [], from: number[] = [], axis: number[] = [], spin: number[] = [], delay: number[] = [], kind: number[] = [];

    for (let ring = 0; ring < SECTORS.length; ring++) {
        const r0 = RINGS[ring] * R, r1 = RINGS[ring + 1] * R;
        const n = SECTORS[ring];
        const phase = rnd() * ((Math.PI * 2) / n);
        // Shared, jittered cuts, so neighbouring shards still meet.
        const cuts: number[] = [];
        for (let s = 0; s < n; s++) cuts.push(phase + ((s + (rnd() - 0.5) * 0.36) * Math.PI * 2) / n);
        const thick = THICK * (ring === SECTORS.length - 1 ? RIM_LIFT : 1);
        for (let s = 0; s < n; s++) {
            const a0 = cuts[s];
            const a1 = s + 1 < n ? cuts[s + 1] : cuts[0] + Math.PI * 2;
            // The outline: the outer arc, then the inner arc back (or the centre, for the core).
            const steps = Math.max(2, Math.ceil(((a1 - a0) * r1) / (R * 0.09)));
            const outline: [number, number][] = [];
            for (let k = 0; k <= steps; k++) {
                const ang = a0 + ((a1 - a0) * k) / steps;
                outline.push([Math.cos(ang) * r1, Math.sin(ang) * r1]);
            }
            if (r0 > 0) {
                for (let k = steps; k >= 0; k--) {
                    const ang = a0 + ((a1 - a0) * k) / steps;
                    outline.push([Math.cos(ang) * r0, Math.sin(ang) * r0]);
                }
            } else outline.push([0, 0]);
            // Its centre, and the outline drawn in a little: the seam.
            let cx = 0, cy = 0;
            for (const [x, y] of outline) {
                cx += x;
                cy += y;
            }
            cx /= outline.length;
            cy /= outline.length;
            const pts = outline.map(([x, y]) => {
                const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1;
                return [x + (dx / d) * GAP, y + (dy / d) * GAP] as [number, number];
            });
            // Where it starts: out in the water round the medallion, a little behind and below,
            // swung round so its path spirals in.
            const aMid = Math.atan2(cy, cx) || rnd() * Math.PI * 2;
            const swing = aMid + 1.6 + rnd() * 1.4;
            const far = R * (1.7 + rnd() * 1.6);
            const fx = Math.cos(swing) * far - cx;
            const fy = Math.sin(swing) * far - cy - R * (0.3 + rnd() * 0.9);
            const fz = -R * (0.6 + rnd() * 1.8);
            // Its tumble: any axis, a turn or so.
            let ax = rnd() - 0.5, ay = rnd() - 0.5, az = rnd() - 0.5;
            const al = Math.hypot(ax, ay, az) || 1;
            ax /= al;
            ay /= al;
            az /= al;
            const turn = (2 + rnd() * 3.5) * (rnd() < 0.5 ? -1 : 1);
            // The core first, then outward ring by ring, a little scattered within each.
            const when = (ring / (SECTORS.length - 1)) * SPREAD * 0.8 + rnd() * SPREAD * 0.2;

            const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number) => {
                pos.push(x, y, z);
                nor.push(nx, ny, nz);
                uv.push(x / (2 * R) + 0.5, y / (2 * R) + 0.5);
                cen.push(cx, cy, 0);
                from.push(fx, fy, fz);
                axis.push(ax, ay, az);
                spin.push(turn);
                delay.push(when);
                kind.push(k);
            };
            const zf = thick / 2, zb = -THICK / 2;
            for (let i = 0; i < pts.length; i++) {
                const [x0, y0] = pts[i];
                const [x1, y1] = pts[(i + 1) % pts.length];
                // Front and back: a fan from the centre (each shard is star-shaped about it).
                push(cx, cy, zf, 0, 0, 1, 1);
                push(x0, y0, zf, 0, 0, 1, 1);
                push(x1, y1, zf, 0, 0, 1, 1);
                push(cx, cy, zb, 0, 0, -1, 0);
                push(x1, y1, zb, 0, 0, -1, 0);
                push(x0, y0, zb, 0, 0, -1, 0);
                // The wall along this edge (the seam), facing out of the shard.
                let nx = y1 - y0, ny = -(x1 - x0);
                const nl = Math.hypot(nx, ny) || 1;
                nx /= nl;
                ny /= nl;
                if (nx * ((x0 + x1) / 2 - cx) + ny * ((y0 + y1) / 2 - cy) < 0) {
                    nx = -nx;
                    ny = -ny;
                }
                push(x0, y0, zf, nx, ny, 0, 2);
                push(x0, y0, zb, nx, ny, 0, 2);
                push(x1, y1, zb, nx, ny, 0, 2);
                push(x0, y0, zf, nx, ny, 0, 2);
                push(x1, y1, zb, nx, ny, 0, 2);
                push(x1, y1, zf, nx, ny, 0, 2);
            }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("aCenter", new THREE.Float32BufferAttribute(cen, 3));
    geo.setAttribute("aFrom", new THREE.Float32BufferAttribute(from, 3));
    geo.setAttribute("aAxis", new THREE.Float32BufferAttribute(axis, 3));
    geo.setAttribute("aSpin", new THREE.Float32BufferAttribute(spin, 1));
    geo.setAttribute("aDelay", new THREE.Float32BufferAttribute(delay, 1));
    geo.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
    return geo;
}

// ── The forging, in the shaders ───────────────────────────────────────────────────────

const VERT_HEAD = /* glsl */ `
attribute vec3 aCenter;
attribute vec3 aFrom;
attribute vec3 aAxis;
attribute float aSpin;
attribute float aDelay;
attribute float aKind;
uniform float uT;      // the medallion's own clock: 0 debris, 1 every shard home
uniform float uTime;
uniform float uFlight;
varying vec2 vFaceUv;
varying float vFace;
varying float vSeam;
varying float vLock;
vec3 mdlRotate(vec3 v, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}
// Away fast, in slow, a hair past home and back: it locks rather than just stopping.
float mdlArrive(float t) {
  float c1 = 1.35, c3 = c1 + 1.0;
  return 1.0 + c3 * pow(t - 1.0, 3.0) + c1 * pow(t - 1.0, 2.0);
}
`;

const VERT_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
float mdlLp = clamp((uT - aDelay) / uFlight, 0.0, 1.0);
float mdlE = mdlArrive(mdlLp);
float mdlAng = aSpin * (1.0 - mdlE);
objectNormal = mdlRotate(objectNormal, aAxis, mdlAng);
`;

const VERT_POS = /* glsl */ `
#include <begin_vertex>
// Waiting as debris it drifts and turns slowly where it floats.
float mdlIdle = 1.0 - mdlLp;
vec3 mdlDrift = vec3(sin(uTime * 0.37 + aDelay * 40.0), cos(uTime * 0.31 + aDelay * 23.0), sin(uTime * 0.29 + aDelay * 17.0)) * 0.05 * mdlIdle;
// On its way in it swings round the medallion's axis, so its path spirals home.
vec3 mdlOff = aFrom * (1.0 - mdlE);
float mdlSw = (1.0 - mdlE) * 1.1;
mdlOff.xy = mat2(cos(mdlSw), sin(mdlSw), -sin(mdlSw), cos(mdlSw)) * mdlOff.xy;
transformed = mdlRotate(transformed - aCenter, aAxis, mdlAng) + aCenter + mdlOff + mdlDrift;
vFaceUv = uv;
vFace = aKind > 0.5 && aKind < 1.5 ? 1.0 : 0.0;
vSeam = aKind > 1.5 ? 1.0 : 0.0;
// A flash as it locks home, fading over the next moments.
float mdlHome = uT - aDelay - uFlight;
vLock = smoothstep(-0.06, 0.0, mdlHome) * exp(-max(mdlHome, 0.0) * 9.0);
`;

const FRAG_HEAD = /* glsl */ `
uniform sampler2D uFaceMask;
uniform float uFill;   // gold run into the engraving (0-1)
uniform float uSeams;  // the seams' steady glow (0-1)
uniform vec3 uGold;
uniform float uDim;    // 1, or less while another medallion is picked
varying vec2 vFaceUv;
varying float vFace;
varying float vSeam;
varying float vLock;
`;

const FRAG_COLOR = /* glsl */ `
#include <map_fragment>
float mdlCut = texture2D(uFaceMask, vFaceUv).r * vFace;
// The engraving is cut into the bronze: darker, until the gold fills it.
diffuseColor.rgb *= mix(1.0, 0.32, mdlCut);
`;

const FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
// Gold runs into the cut from the centre outward as it fills.
float mdlR = length(vFaceUv - 0.5) * 2.0;
float mdlRun = smoothstep(mdlR - 0.08, mdlR + 0.02, uFill * 1.12);
totalEmissiveRadiance += uGold * (mdlCut * mdlRun * 2.4 + vSeam * (vLock * 3.2 + uSeams * 0.9) + vFace * vLock * 0.35);
totalEmissiveRadiance *= uDim;
diffuseColor.rgb *= uDim;
`;

/** Which medallion is picked changed: the page's words follow (ui/Jobs.tsx). An index into
 *  MEDALS (0 Augment, 1 8x, 2 iMerit), or -1 for none. */
function announce(i: number) {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("v2:job", { detail: { i } }));
}

export function createCareer(
    water: WaterUniforms,
    envMap: THREE.Texture | null = null,
): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void; pick(ray: THREE.Ray): boolean; select(i: number | null): void } {
    const group = new THREE.Group();
    group.name = "career";

    type Live = {
        holder: THREE.Group;
        uniforms: { uT: { value: number }; uTime: { value: number }; uFlight: { value: number }; uFaceMask: { value: THREE.Texture }; uFill: { value: number }; uSeams: { value: number }; uGold: { value: THREE.Color }; uDim: { value: number } };
        fx: JobFx;
        /** 0-1: how picked it is (eased), its cinematic's presence, how far it has gone to
         *  the shelf, and when its turn began. */
        sel: number;
        fxLevel: number;
        shelf: number;
        spun: number;
        geo: THREE.BufferGeometry;
        mat: THREE.MeshStandardMaterial;
        tex: THREE.CanvasTexture;
        tilt: THREE.Vector2;
        want: THREE.Vector2;
    };
    const live: Live[] = MEDALS.map((m) => {
        const geo = medalGeometry(m.r, m.seed);
        const tex = faceTexture(m);
        const uniforms = {
            uT: { value: 0 },
            uTime: { value: 0 },
            uFlight: { value: FLIGHT },
            uFaceMask: { value: tex as THREE.Texture },
            uFill: { value: 0 },
            uSeams: { value: 0 },
            uGold: { value: GOLD.clone().multiplyScalar(1.4) },
            uDim: { value: 1 },
        };
        const mat = new THREE.MeshStandardMaterial({ color: "#8c6a3c", metalness: 0.92, roughness: 0.34, envMap, envMapIntensity: 0.65 });
        mat.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, uniforms);
            injectWaterFog(shader, water);
            shader.vertexShader = shader.vertexShader
                .replace("#include <common>", "#include <common>\n" + VERT_HEAD)
                .replace("#include <beginnormal_vertex>", VERT_NORMAL)
                .replace("#include <begin_vertex>", VERT_POS);
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\n" + FRAG_HEAD)
                .replace("#include <map_fragment>", FRAG_COLOR)
                .replace("#include <emissivemap_fragment>", FRAG_EMISSIVE);
        };
        mat.customProgramCacheKey = () => "v2-medal";
        const mesh = new THREE.Mesh(geo, mat);
        // The debris reaches well past the finished disc; placed by the shader.
        mesh.frustumCulled = false;
        const holder = new THREE.Group();
        holder.position.set(...m.at);
        holder.add(mesh);
        const fx = [exchangeFx, supportFx, reviewFx][MEDALS.indexOf(m)](m.r);
        holder.add(fx.group);
        group.add(holder);
        return { holder, uniforms, geo, mat, tex, tilt: new THREE.Vector2(), want: new THREE.Vector2(), fx, sel: 0, fxLevel: 0, shelf: 0, spun: 0 };
    });

    // Picking: one medallion at a time; picking it again puts it back.
    let active = -1;
    let pickedAt = 0;
    let clockNow = 0;
    let forged = false;
    let shown = false; // the newest has shown itself once, unasked
    const choose = (i: number | null) => {
        const next = i === null || i === active ? -1 : i;
        if (next === active) return;
        active = next;
        pickedAt = clockNow;
        if (active >= 0) live[active].spun = clockNow;
        announce(active);
    };

    // The pointer: the medallion under it turns a little toward it.
    const ray = new THREE.Ray();
    let ptr = 0;
    let hasRay = false;
    const inv = new THREE.Matrix4();
    const local = new THREE.Ray();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    let last = -1;

    const center = new THREE.Vector3();
    return {
        group,
        pick(r) {
            if (!forged) return false;
            let best = -1;
            let bestD = Infinity;
            live.forEach((m, i) => {
                m.holder.updateWorldMatrix(true, false);
                local.copy(r).applyMatrix4(inv.copy(m.holder.matrixWorld).invert());
                if (!local.intersectPlane(plane, hit)) return;
                if (Math.hypot(hit.x, hit.y) > MEDALS[i].r * 1.15) return;
                const d = local.origin.distanceTo(hit);
                if (d < bestD) {
                    bestD = d;
                    best = i;
                }
            });
            if (best < 0) return false;
            choose(best);
            return true;
        },
        select(i) {
            if (forged) choose(i);
        },
        pointer(r, strength) {
            hasRay = !!r && strength > 0;
            if (r) ray.copy(r);
            ptr = strength;
        },
        update(progress, time) {
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            const t = clock(progress);
            clockNow = time;
            // Forged once the last medallion's gold has run in; scrolling back before that
            // puts any pick away.
            const wasForged = forged;
            forged = t >= CAREER.forge[2][1] + CAREER.fill * 0.6;
            if (!forged && active >= 0) choose(null);
            if (forged && !wasForged) pickedAt = time;
            // The newest shows what it is once by itself, if nothing has been picked.
            if (forged && !shown && active < 0 && time - pickedAt > 0.8) {
                shown = true;
                choose(MEDALS.length - 1);
            }
            live.forEach((m, i) => {
                const [a, b] = CAREER.forge[i];
                // Its own clock through its forging (even in time: each shard's flight is
                // eased in the shader); then the gold fills, then the seams settle.
                m.uniforms.uT.value = Math.min(1.05, Math.max(0, (t - a) / (b - a)));
                m.uniforms.uTime.value = time;
                const fill = ease(b - 0.02, b + CAREER.fill, t);
                const now = i === MEDALS.length - 1 ? 0.78 + 0.22 * Math.sin(time * 1.8) : 1;
                m.uniforms.uFill.value = fill * now;
                m.uniforms.uSeams.value = fill * (0.55 + 0.45 * now) + 0.6 * bell(t, b - 0.02, b, b + 0.01, b + 0.12);
                // It turns in the current, and toward the pointer when it's over it.
                m.want.set(0, 0);
                if (hasRay && ptr > 0) {
                    m.holder.updateWorldMatrix(true, false);
                    local.copy(ray).applyMatrix4(inv.copy(m.holder.matrixWorld).invert());
                    if (local.intersectPlane(plane, hit)) {
                        const R = MEDALS[i].r;
                        const near = Math.max(0, 1 - Math.hypot(hit.x, hit.y) / (R * 1.6));
                        m.want.set(THREE.MathUtils.clamp(hit.x / R, -1, 1), THREE.MathUtils.clamp(hit.y / R, -1, 1)).multiplyScalar(near * ptr);
                    }
                }
                m.tilt.lerp(m.want, 1 - Math.exp(-dt * 3));
                // Picked: it comes forward and turns once round; the others step back and dim.
                m.sel += ((active === i ? 1 : 0) - m.sel) * (1 - Math.exp(-dt * 3.2));
                // Its cinematic comes in with it, and goes at once when another is picked.
                const fxWant = active === i ? 1 : 0;
                m.fxLevel += (fxWant - m.fxLevel) * (1 - Math.exp(-dt * (fxWant > m.fxLevel ? 3 : 10)));
                const dim = active >= 0 && active !== i ? 0.45 : 1;
                m.uniforms.uDim.value += (dim - m.uniforms.uDim.value) * (1 - Math.exp(-dt * 4));
                const turnT = active === i ? Math.min(1, (time - m.spun) / 1.25) : 1;
                const turn = active === i ? Math.PI * 2 * (1 - Math.pow(1 - turnT, 3)) : 0;
                // Idle, a breath of gold runs round the seams, one medallion after another.
                if (forged && active < 0) m.uniforms.uSeams.value += 0.5 * Math.max(0, Math.sin(time * 1.4 - i * 1.1)) ** 6;
                const calm = 1 - m.sel;
                m.holder.rotation.y = Math.sin(time * 0.29 + i * 1.7) * 0.16 * calm + m.tilt.x * 0.32 + turn;
                m.holder.rotation.x = Math.sin(time * 0.23 + i * 2.3) * 0.07 * calm - m.tilt.y * 0.28;
                // Picked, it glides to the stage (on an eased, arcing path, turning on the
                // way); the other two glide up to the shelf, small and dim, and back again
                // when nothing is picked.
                const k = m.sel * m.sel * (3 - 2 * m.sel);
                const away = active >= 0 && active !== i ? 1 : 0;
                m.shelf += (away - m.shelf) * (1 - Math.exp(-dt * 3.2));
                const q = m.shelf * m.shelf * (3 - 2 * m.shelf);
                const slot = active < 0 ? 0 : [0, 1, 2].filter((j) => j !== active).indexOf(i);
                const sh = SHELF[Math.max(0, slot)];
                const base = MEDALS[i].at;
                const bob = Math.sin(time * 0.41 + i) * 0.04;
                m.holder.position.set(
                    base[0] + (STAGE[0] - base[0]) * k + (sh[0] - base[0]) * q,
                    base[1] + (STAGE[1] - base[1]) * k + (sh[1] - base[1]) * q + bob + Math.sin(Math.PI * k) * 0.25,
                    base[2] + (STAGE[2] - base[2]) * k + (sh[2] - base[2]) * q,
                );
                m.holder.scale.setScalar(1 - 0.5 * q);
                m.fx.update(m.fxLevel, active === i ? time - pickedAt : 99, time);
            });
            // The scene's warm-up draws everything once at time 0: the cinematics too, so the
            // first pick never waits on its shaders.
            if (time === 0) for (const m of live) m.fx.group.visible = true;
        },
        focus(out) {
            return live[1].holder.getWorldPosition(out ?? center);
        },
        dispose() {
            for (const m of live) {
                m.fx.dispose();
                m.geo.dispose();
                m.mat.dispose();
                m.tex.dispose();
            }
        },
    };
}
