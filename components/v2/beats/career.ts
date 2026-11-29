// components/v2/beats/career.ts
// The Experience beat: five startups, five jellyfish. They rise into the light one after
// another, oldest first and deepest, each swimming with its own slow pulse (a quick squeeze
// of the bell, a long relaxing glide, the tentacles trailing behind the lift), and when
// they're all up, a wave of light runs down each in turn, from the crown of its bell to the
// tips of its tentacles; the page's row for that startup lights with it. The last is the
// nearest and the largest, and gold: where I am now. Afterwards they stay lit in their own
// rhythm, a slow twinkle each, shy of the pointer (they drift aside from it), and picking
// one (or its row) sends its light down it again.
//
// Chronological, as the indices run: 0 RavWolf, 1 Augment Infotech, 2 iMerit, 3 8x, 4 the
// Cisco project (now). Nothing is written on them: the page holds the words.
//
// All light (additive, no lit materials), every shape moves in its vertex shader from a
// handful of uniforms, the three geometries are shared, and nothing is allocated per frame.
import * as THREE from "three";
import type { WaterUniforms } from "@/components/stage/water";
import { AUTO } from "../poses";
import type { BeatObject } from "./tablet";
import { CAREER, clock, ease } from "./timing";

type Jelly = {
    /** Where it hangs (scene units, in the beat's group), its bell's radius and how far its
     *  tentacles reach. */
    at: [number, number, number];
    r: number;
    len: number;
    color: string;
    /** The colour of its light when it runs. */
    hot: string;
    /** Seconds per stroke, and where in its stroke it starts. */
    period: number;
    phase: number;
    seed: number;
};

const JELLIES: Jelly[] = [
    { at: [-0.55, -1.75, -5.6], r: 0.44, len: 2.3, color: "#4fcfc6", hot: "#dcfffb", period: 3.5, phase: 0.1, seed: 1.3 },
    { at: [3.25, -1.75, -3.2], r: 0.58, len: 2.7, color: "#6fd6ff", hot: "#e2f6ff", period: 3.1, phase: 0.55, seed: 2.7 },
    { at: [0.05, 1.25, -2.4], r: 0.5, len: 2.4, color: "#84ead2", hot: "#e6fff7", period: 2.9, phase: 0.3, seed: 4.1 },
    { at: [3.0, 2.0, -1.3], r: 0.4, len: 2.0, color: "#9ec2ff", hot: "#eef3ff", period: 2.6, phase: 0.8, seed: 5.6 },
    { at: [1.05, 0.35, 0.9], r: 0.8, len: 3.3, color: "#7fdcef", hot: "#e8fbff", period: 3.7, phase: 0.0, seed: 7.2 },
];

/** How long the light takes to run from the crown to the tentacles' tips (s). */
const RUN = 1.6;
/** The body's length coordinate: the bell is 0-0.32, the arms 0.3-0.8, the tentacles
 *  0.32-1.62; the light runs from just above the crown to past the tips. */
const WAVE_FROM = -0.15;
const WAVE_TO = 1.85;

// ── Geometry (unit size; the shaders scale and move it) ───────────────────────────────

function bellGeometry(): THREE.BufferGeometry {
    const U = 48, V = 20;
    const uv: number[] = [], pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= V; j++)
        for (let i = 0; i <= U; i++) {
            const u = i / U, v = j / V;
            const a = v * 1.66, ang = u * Math.PI * 2;
            uv.push(u, v);
            pos.push(Math.cos(ang) * Math.sin(a), 0.8 * Math.cos(a), Math.sin(ang) * Math.sin(a));
        }
    for (let j = 0; j < V; j++)
        for (let i = 0; i < U; i++) {
            const a = j * (U + 1) + i, b = a + U + 1;
            idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aUV", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
}

function tentacleGeometry(): THREE.BufferGeometry {
    const N = 18, S = 40;
    const t: number[] = [], pos: number[] = [];
    let seed = 91;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let k = 0; k < N; k++) {
        const ang = (k / N) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
        const r = rnd();
        for (let s = 0; s < S; s++) {
            t.push(s / S, ang, r, (s + 1) / S, ang, r);
            pos.push(0, -s / S, 0, 0, -(s + 1) / S, 0);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aT", new THREE.Float32BufferAttribute(t, 3));
    return g;
}

function armGeometry(): THREE.BufferGeometry {
    const ARMS = 4, S = 30;
    const a: number[] = [], pos: number[] = [], idx: number[] = [];
    for (let k = 0; k < ARMS; k++) {
        const ang = (k / ARMS) * Math.PI * 2 + 0.4;
        const base = pos.length / 3;
        for (let s = 0; s <= S; s++)
            for (const w of [-1, 1]) {
                a.push(s / S, w, ang);
                pos.push(0, -s / S, 0);
            }
        for (let s = 0; s < S; s++) {
            const i = base + s * 2;
            idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aA", new THREE.Float32BufferAttribute(a, 3));
    g.setIndex(idx);
    return g;
}

// ── Shaders ───────────────────────────────────────────────────────────────────────────

// Light through water: what reaches the eye from a point (the scene's fog, for additive
// light: it dims and shifts toward the water's colour with distance; it isn't mixed in).
const FOG = /* glsl */ `
uniform float uStageDensity;
uniform vec3 uStageAbsorb;
vec3 lightThrough(vec3 wp) {
  float dist = length(wp - cameraPosition);
  return exp(-dist * uStageDensity * uStageAbsorb) * exp(-dist * uStageDensity);
}`;

const COMMON = /* glsl */ `
uniform float uR;
uniform float uLen;
uniform float uPulse;
uniform float uTime;
uniform float uSeed;
uniform vec3 uVel;
varying vec3 vFog;
${FOG}`;

const LIGHT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uLevel;
uniform float uWave;
uniform float uWaveAmp;
uniform float uGlow;
uniform float uTime;
uniform float uSeed;
varying vec3 vFog;
float waveAt(float pos, float w) { return uWaveAmp * exp(-pow((pos - uWave) / w, 2.0)); }`;

const BELL_VERT = /* glsl */ `
attribute vec2 aUV;
varying vec2 vUV;
varying vec3 vN;
varying vec3 vV;
${COMMON}
void main() {
  float u = aUV.x * 6.2831853, v = aUV.y;
  // The squeeze: the margin draws in most, the crown lifts.
  float sq = uPulse * (0.06 + 0.28 * v * v);
  float wob = (0.035 * sin(u * 3.0 + uTime * 1.1 + uSeed) + 0.02 * sin(u * 5.0 - uTime * 1.7 + uSeed * 2.0)) * v;
  float a = v * 1.66;
  float rad = sin(a) * (1.0 - sq + wob) - 0.07 * smoothstep(0.82, 1.0, v) * (0.4 + uPulse);
  float h = 0.8 * cos(a) + 0.16 * uPulse * (1.0 - v);
  vec3 p = vec3(cos(u) * rad, h, sin(u) * rad) * uR;
  vec3 n = normalize(vec3(cos(u) * sin(a), 1.25 * cos(a) + 0.2, sin(u) * sin(a)));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * wp;
  vN = normalize(normalMatrix * n);
  vV = normalize(-mv.xyz);
  vUV = aUV;
  vFog = lightThrough(wp.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BELL_FRAG = /* glsl */ `
varying vec2 vUV;
varying vec3 vN;
varying vec3 vV;
${LIGHT}
void main() {
  float u = vUV.x * 6.2831853, v = vUV.y;
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float fres = pow(1.0 - facing, 2.2);
  // Its anatomy, in light: eight radial canals, four lobes round the crown, the margin
  // and its ring of spots.
  float canals = pow(abs(cos(u * 4.0)), 60.0) * smoothstep(0.12, 0.5, v) * (1.0 - smoothstep(0.9, 1.0, v));
  float lobes = (1.0 - smoothstep(0.05, 0.5, v)) * smoothstep(0.06, 0.18, v) * pow(abs(cos(u * 2.0)), 4.0);
  float margin = smoothstep(0.84, 1.0, v);
  float spots = margin * pow(max(0.0, sin(u * 32.0)), 8.0);
  float body = 0.05 + fres * 0.9 + canals * 0.45 + lobes * 0.6 + margin * 0.3;
  float wave = waveAt(v * 0.32, 0.07);
  float spark = spots * (0.5 + 0.5 * sin(uTime * 3.0 + u * 7.0 + uSeed));
  vec3 col = uColor * body * 0.5
    + uHot * (wave * (0.45 + 1.2 * fres + lobes) + uGlow * (lobes * 0.6 + spots * 1.1 + fres * 0.22) + spark * 0.35);
  gl_FragColor = vec4(col * vFog * uLevel, 1.0);
}`;

const TENT_VERT = /* glsl */ `
attribute vec3 aT;
varying float vS;
varying float vRnd;
${COMMON}
void main() {
  float s = aT.x, ang = aT.y, rnd = aT.z;
  float L = uLen * (0.55 + 0.45 * rnd);
  vec3 p = vec3(cos(ang), 0.0, sin(ang)) * uR * (0.92 - 0.3 * uPulse);
  p.y = -0.02 * uR;
  p.xz *= 1.0 - 0.45 * smoothstep(0.0, 0.5, s);  // they gather under the bell
  p.y -= s * L;
  float sw = s * s;
  p.x += sin(uTime * 0.7 + s * 3.4 + rnd * 6.283 + uSeed) * sw * 0.22 * L;
  p.z += cos(uTime * 0.6 + s * 2.9 + rnd * 4.0 + uSeed) * sw * 0.18 * L;
  p.x += sin(s * 22.0 + uTime * 1.6 + rnd * 9.0) * 0.03 * uR * s;  // a fine curl
  p -= uVel * sw * 0.9;  // and they trail the swim
  vS = s;
  vRnd = rnd;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = lightThrough(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const TENT_FRAG = /* glsl */ `
varying float vS;
varying float vRnd;
${LIGHT}
void main() {
  float body = (1.0 - vS) * 0.6 + 0.1;
  float beads = 0.7 + 0.3 * sin(vS * 140.0 + vRnd * 30.0);
  float wave = waveAt(0.32 + vS * 1.3, 0.1);
  vec3 col = uColor * body * beads * 0.55 + uHot * (wave * 1.5 + uGlow * 0.18 * (1.0 - vS));
  gl_FragColor = vec4(col * vFog * uLevel, 1.0);
}`;

const ARM_VERT = /* glsl */ `
attribute vec3 aA;
varying float vS;
varying float vW;
${COMMON}
void main() {
  float s = aA.x, w = aA.y, ang = aA.z;
  vec3 c = vec3(cos(ang) * 0.12 * uR, -0.05 * uR - s * uR * 1.8, sin(ang) * 0.12 * uR);
  c.x += sin(uTime * 0.8 + s * 3.0 + ang) * s * 0.2 * uR;
  c.z += cos(uTime * 0.7 + s * 2.5 + ang) * s * 0.16 * uR;
  c -= uVel * s * s * 0.6;
  float width = uR * 0.17 * (1.0 - 0.6 * s) * (1.0 + 0.35 * sin(s * 18.0 - uTime * 2.0 + ang));
  float tw = ang + s * 3.0 + uTime * 0.3;
  vec3 p = c + vec3(cos(tw), 0.0, sin(tw)) * w * width;
  vS = s;
  vW = w;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = lightThrough(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const ARM_FRAG = /* glsl */ `
varying float vS;
varying float vW;
${LIGHT}
void main() {
  float edge = smoothstep(0.35, 1.0, abs(vW));
  float frill = 0.6 + 0.4 * sin(vS * 60.0 + vW * 3.0);
  float a = (0.1 + edge * 0.5 * frill) * (1.0 - vS * 0.7);
  float wave = waveAt(0.3 + vS * 0.5, 0.08);
  vec3 col = uColor * a * 0.6 + uHot * (wave * (0.5 + edge) + uGlow * 0.18 * edge);
  gl_FragColor = vec4(col * vFog * uLevel, 1.0);
}`;

function glowTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.3, "rgba(255,255,255,0.35)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

// ── The beat ──────────────────────────────────────────────────────────────────────────

/** Which startup is lit changed: the page's list follows (ui/Jobs.tsx). Chronological
 *  index (0 RavWolf … 4 now), or -1 for none. */
function announce(i: number) {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("v2:job", { detail: { i } }));
}

const smooth01 = (x: number) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

export function createCareer(
    water: WaterUniforms,
): BeatObject & { pointer(ray: THREE.Ray | null, strength: number): void; pick(ray: THREE.Ray): boolean; select(i: number | null): void } {
    const group = new THREE.Group();
    group.name = "career";
    const bellGeo = bellGeometry();
    const tentGeo = tentacleGeometry();
    const armGeo = armGeometry();
    const glow = glowTexture();
    const seconds = AUTO[5];

    const live = JELLIES.map((j) => {
        const u = {
            uR: { value: j.r },
            uLen: { value: j.len },
            uPulse: { value: 0 },
            uTime: { value: 0 },
            uSeed: { value: j.seed },
            uVel: { value: new THREE.Vector3() },
            uColor: { value: new THREE.Color(j.color) },
            uHot: { value: new THREE.Color(j.hot) },
            uLevel: { value: 0 },
            uWave: { value: -5 },
            uWaveAmp: { value: 0 },
            uGlow: { value: 0 },
            uStageDensity: water.uStageDensity,
            uStageAbsorb: water.uStageAbsorb,
        };
        const mat = (vertexShader: string, fragmentShader: string, side: THREE.Side = THREE.FrontSide) =>
            new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, side, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const bellMat = mat(BELL_VERT, BELL_FRAG, THREE.DoubleSide);
        const tentMat = mat(TENT_VERT, TENT_FRAG);
        const armMat = mat(ARM_VERT, ARM_FRAG, THREE.DoubleSide);
        const holder = new THREE.Group();
        holder.position.set(...j.at);
        const parts = [new THREE.Mesh(bellGeo, bellMat), new THREE.LineSegments(tentGeo, tentMat), new THREE.Mesh(armGeo, armMat)];
        for (const p of parts) {
            p.frustumCulled = false;
            holder.add(p);
        }
        // A soft halo round the bell, for the light it gives the water.
        const haloMat = new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(j.color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const halo = new THREE.Sprite(haloMat);
        halo.scale.setScalar(j.r * 4.2);
        halo.position.y = j.r * 0.25;
        holder.add(halo);
        group.add(holder);
        return {
            j,
            u,
            holder,
            mats: [bellMat, tentMat, armMat],
            haloMat,
            swimY: 0,
            vel: 0,
            lit: 0,
            off: new THREE.Vector3(),
            want: new THREE.Vector3(),
            world: new THREE.Vector3(),
        };
    });

    // The pointer: they drift aside from it.
    const ray = new THREE.Ray();
    let ptr = 0;
    let hasRay = false;
    const closest = new THREE.Vector3();
    const away = new THREE.Vector3();
    const inv = new THREE.Matrix4();

    // Which is lit: the arrival's sequence, or the visitor's pick, which wins.
    let picked = -1;
    let pickedAt = 0;
    let nowT = 0;
    let announced = -2;
    let last = -1;
    const choose = (i: number | null) => {
        if (i === null) {
            picked = -1;
            return;
        }
        picked = i;
        pickedAt = nowT;
    };

    const center = new THREE.Vector3(1.0, 0.4, -1.5);
    const tmp = new THREE.Vector3();
    return {
        group,
        pick(r) {
            let best = -1;
            let bestD = Infinity;
            live.forEach((m, i) => {
                if (m.u.uLevel.value < 0.5) return;
                // The bell, and the reach of its tentacles below it.
                for (const [dy, rr] of [
                    [0.2, 1.7],
                    [-m.j.len * 0.45, 1.3],
                ] as const) {
                    tmp.set(0, dy, 0);
                    m.holder.localToWorld(tmp);
                    const d = r.distanceSqToPoint(tmp);
                    const reach = m.j.r * rr;
                    if (d < reach * reach) {
                        const along = tmp.sub(r.origin).dot(r.direction);
                        if (along < bestD) {
                            bestD = along;
                            best = i;
                        }
                    }
                }
            });
            if (best < 0) return false;
            choose(best);
            return true;
        },
        select(i) {
            choose(i);
        },
        pointer(r, strength) {
            hasRay = !!r && strength > 0;
            if (r) ray.copy(r);
            ptr = strength;
        },
        update(progress, time) {
            const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
            last = time;
            nowT = time;
            const t = clock(progress);

            // Scrolled away (or back to the start of the change): the pick is put away, so
            // the sequence plays again next time.
            if (t < 0.04) picked = -1;
            let seq = -1;
            for (let i = 0; i < CAREER.glow.length; i++) if (t >= CAREER.glow[i]) seq = i;
            const shown = picked >= 0 ? picked : seq;
            if (shown !== announced) {
                announced = shown;
                announce(shown);
            }
            const settled = t >= CAREER.glow[CAREER.glow.length - 1];

            group.updateWorldMatrix(true, false);
            live.forEach((m, i) => {
                const { j, u } = m;
                // Rising into the light, oldest first.
                const up = ease(CAREER.rise[i][0], CAREER.rise[i][1], t);
                u.uLevel.value = up;
                u.uTime.value = time;

                // The stroke: a quick squeeze (a quarter of it), a long glide; the bell
                // lifts on the squeeze and sinks a little through the glide.
                const ph = (((time / j.period + j.phase) % 1) + 1) % 1;
                const squeeze = ph < 0.25 ? smooth01(ph / 0.25) : 1 - smooth01((ph - 0.25) / 0.75);
                u.uPulse.value = squeeze;
                const swimY = j.r * 0.45 * (smooth01(ph / 0.45) - ph);
                const v = dt > 0 ? (swimY - m.swimY) / dt : 0;
                m.swimY = swimY;
                // Wrapping round the stroke is a jump, not a speed.
                if (Math.abs(v) < 4) m.vel += (v - m.vel) * (1 - Math.exp(-dt * 6));

                // Shy of the pointer: if it passes near, drift aside.
                m.want.set(0, 0, 0);
                if (hasRay && up > 0.5) {
                    m.holder.getWorldPosition(m.world);
                    ray.closestPointToPoint(m.world, closest);
                    away.copy(m.world).sub(closest);
                    const d = away.length();
                    const R = 2.4 * j.r + 0.6;
                    if (d < R && d > 1e-4) {
                        const push = (1 - d / R) * ptr;
                        // Into the jelly's own space (its group's, near enough).
                        inv.copy(group.matrixWorld).invert();
                        away.transformDirection(inv).multiplyScalar(push * 0.9);
                        m.want.copy(away);
                    }
                }
                m.off.lerp(m.want, 1 - Math.exp(-dt * 2.2));

                const drift = Math.sin(time * 0.13 + j.seed) * 0.22;
                m.holder.position.set(
                    j.at[0] + drift + m.off.x,
                    j.at[1] - 3.4 * (1 - up) + swimY + m.off.y,
                    j.at[2] + Math.cos(time * 0.11 + j.seed) * 0.18 + m.off.z,
                );
                m.holder.rotation.z = Math.sin(time * 0.3 + j.seed) * 0.12 - m.off.x * 0.25;
                m.holder.rotation.x = Math.cos(time * 0.27 + j.seed) * 0.09 + m.off.z * 0.25;
                // The tentacles trail the lift (and the rise in).
                u.uVel.value.set(0, m.vel + (1 - up) * 1.2, 0);

                // Its light: the run down it (the sequence's or the pick's), a slow twinkle
                // otherwise, and a steadier glow while it's the one lit.
                let since = -1;
                let amp = 1;
                if (picked === i) since = time - pickedAt;
                else if (picked < 0 && t >= CAREER.glow[i]) since = (t - CAREER.glow[i]) * seconds;
                if (since < 0 || since > RUN + 0.3) {
                    // Idle: each its own rhythm, once all have shown.
                    const P = 6.5 + i * 1.7;
                    since = settled ? (time + j.seed * 3.1) % P : -1;
                    amp = 0.45;
                }
                if (since >= 0 && since <= RUN + 0.3) {
                    u.uWave.value = WAVE_FROM + ((WAVE_TO - WAVE_FROM) * since) / RUN;
                    u.uWaveAmp.value = amp;
                } else u.uWaveAmp.value = 0;
                const litWant = shown === i ? 1 : 0;
                m.lit += (litWant - m.lit) * (1 - Math.exp(-dt * 3));
                u.uGlow.value = 0.18 + 0.82 * m.lit;
                const onBell = u.uWaveAmp.value * Math.exp(-Math.pow((0.15 - u.uWave.value) / 0.25, 2));
                m.haloMat.color.set(j.color).multiplyScalar(up * (0.1 + 0.2 * m.lit + 0.32 * onBell + 0.06 * squeeze));
            });
        },
        focus(out) {
            return group.localToWorld((out ?? tmp).copy(center));
        },
        dispose() {
            bellGeo.dispose();
            tentGeo.dispose();
            armGeo.dispose();
            glow.dispose();
            for (const m of live) {
                for (const mm of m.mats) mm.dispose();
                m.haloMat.dispose();
            }
        },
    };
}
