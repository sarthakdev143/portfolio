// components/v2/beats/career.ts
// Beat 7, where I've worked: a gold thread comes out of the dark toward the viewer through
// three marks, oldest farthest: Augment Infotech, then 8x, then iMerit (now, nearest). On
// arrival a bead of light runs along the thread from the far end; each mark ignites as it
// passes and its name surfaces beside it; the newest keeps a slow pulse, because it's where
// he is now. Built in scene units like the other beats' objects; the scene places it.
import * as THREE from "three";
import { WATER_GLSL, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { CAREER, clock, ease } from "./timing";

type Mark = { name: string; when: string; at: THREE.Vector3 };

const MARKS: Mark[] = [
    { name: "AUGMENT INFOTECH", when: "2026", at: new THREE.Vector3(-2.5, 0.95, -2.4) },
    { name: "8X", when: "2026", at: new THREE.Vector3(-0.15, 0.3, -0.7) },
    { name: "IMERIT", when: "NOW", at: new THREE.Vector3(2.1, -0.4, 1.1) },
];
/** Where the thread starts (lost in the dark) and ends (a short tail past the newest). */
const START = new THREE.Vector3(-5.2, 1.7, -5.4);
const END = new THREE.Vector3(3.1, -0.75, 1.9);
const GOLD = new THREE.Color("#ffc476");

const THREAD_VERT = /* glsl */ `
varying float vAlong;
varying vec3 vWorld;
void main() {
  vAlong = uv.x;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const THREAD_FRAG = /* glsl */ `
${WATER_GLSL}
uniform vec3 uGold;
uniform float uPulse;   // where the bead is along the thread (0-1); -1: not yet
uniform float uLit;     // how much of the thread behind the bead stays lit (0-1)
uniform float uTime;
varying float vAlong;
varying vec3 vWorld;
void main() {
  // Faint where nothing has passed yet, warm where the bead has been, hot at the bead.
  float behind = uPulse >= 0.0 ? step(vAlong, uPulse) : 0.0;
  float bead = uPulse >= 0.0 ? exp(-pow((vAlong - uPulse) / 0.018, 2.0)) : 0.0;
  float shimmer = 0.85 + 0.15 * sin(vAlong * 90.0 - uTime * 2.4);
  float far = smoothstep(0.0, 0.12, vAlong); // the far end fades into the dark
  float a = far * (0.08 + behind * uLit * 0.55 * shimmer + bead * 3.2);
  float dist = length(vWorld - cameraPosition);
  vec3 fog = exp(-dist * uStageDensity * uStageAbsorb) * stageTransmittance(dist);
  gl_FragColor = vec4(uGold * a * fog, 1.0);
}`;

/** A soft round glow (a canvas once, shared by every mark). */
function glowTexture(): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.25, "rgba(255,255,255,0.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

/** A mark's name and year, drawn in the page's mono face (it is loaded by now). */
function labelTexture(m: Mark): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 256;
    const g = c.getContext("2d")!;
    const probe = document.querySelector(".v2-mono") ?? document.body;
    const family = getComputedStyle(probe).fontFamily || "monospace";
    g.fillStyle = "#fff";
    g.textBaseline = "alphabetic";
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "10px";
    g.font = `500 76px ${family}`;
    g.fillText(m.name, 8, 120);
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "8px";
    g.font = `500 44px ${family}`;
    g.globalAlpha = 0.6;
    g.fillText(m.when, 8, 196);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

export function createCareer(water: WaterUniforms): BeatObject {
    const group = new THREE.Group();
    group.name = "career";

    // The thread: through the three marks, sagging a little as a line in water does.
    const curve = new THREE.CatmullRomCurve3([START, ...MARKS.map((m) => m.at), END], false, "centripetal");
    const threadGeo = new THREE.TubeGeometry(curve, 240, 0.028, 6, false);
    const threadUniforms = {
        ...water,
        uGold: { value: GOLD.clone().multiplyScalar(1.6) },
        uPulse: { value: -1 },
        uLit: { value: 0 },
        uTime: { value: 0 },
    };
    const threadMat = new THREE.ShaderMaterial({
        uniforms: threadUniforms,
        vertexShader: THREAD_VERT,
        fragmentShader: THREAD_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    const thread = new THREE.Mesh(threadGeo, threadMat);
    thread.frustumCulled = false;
    group.add(thread);

    // Where along the thread (0-1, by length) each mark sits.
    const along = MARKS.map((m) => {
        let best = 0, bd = Infinity;
        const p = new THREE.Vector3();
        for (let i = 0; i <= 600; i++) {
            curve.getPointAt(i / 600, p);
            const d = p.distanceToSquared(m.at);
            if (d < bd) {
                bd = d;
                best = i / 600;
            }
        }
        return best;
    });

    // The marks: a bead on the thread, a thin ring round it, a glow, and the name beside it.
    const glow = glowTexture();
    const beadGeo = new THREE.SphereGeometry(0.06, 16, 12);
    const ringGeo = new THREE.TorusGeometry(0.17, 0.008, 6, 48);
    const labelGeo = new THREE.PlaneGeometry(2.6, 0.65);
    type Live = { bead: THREE.MeshBasicMaterial; ring: THREE.MeshBasicMaterial; glow: THREE.SpriteMaterial; label: THREE.MeshBasicMaterial; labelMesh: THREE.Mesh; tex: THREE.CanvasTexture; ringMesh: THREE.Mesh };
    const live: Live[] = MARKS.map((m) => {
        const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
        const bead = new THREE.MeshBasicMaterial({ color: GOLD, ...add });
        const ring = new THREE.MeshBasicMaterial({ color: GOLD, ...add });
        const glowMat = new THREE.SpriteMaterial({ map: glow, color: GOLD, ...add });
        const tex = labelTexture(m);
        const label = new THREE.MeshBasicMaterial({ map: tex, color: GOLD, ...add });
        const b = new THREE.Mesh(beadGeo, bead);
        b.position.copy(m.at);
        const r = new THREE.Mesh(ringGeo, ring);
        r.position.copy(m.at);
        const s = new THREE.Sprite(glowMat);
        s.position.copy(m.at);
        s.scale.setScalar(1.1);
        const l = new THREE.Mesh(labelGeo, label);
        // Above and to the right of its mark, its left edge near the mark.
        l.position.set(m.at.x + 1.48, m.at.y + 0.46, m.at.z);
        group.add(b, r, s, l);
        return { bead, ring, glow: glowMat, label, labelMesh: l, tex, ringMesh: r };
    });

    const center = new THREE.Vector3();
    return {
        group,
        update(progress, time) {
            const t = clock(progress);
            const pulse = ease(CAREER.run[0], CAREER.run[1], t);
            threadUniforms.uPulse.value = t <= CAREER.run[0] ? -1 : pulse;
            threadUniforms.uLit.value = ease(CAREER.run[0], CAREER.run[0] + 0.1, t);
            threadUniforms.uTime.value = time;
            // The whole line breathes a little in the current.
            group.rotation.z = Math.sin(time * 0.23) * 0.012;
            live.forEach((m, i) => {
                // A mark ignites as the bead reaches it (a flash, then a steady light).
                const on = ease(along[i] - 0.015, along[i] + 0.05, pulse) * (t > CAREER.run[0] ? 1 : 0);
                const flash = Math.max(0, 1 - Math.abs(pulse - along[i]) / 0.06) * on;
                const now = i === MARKS.length - 1 ? 0.85 + 0.15 * Math.sin(time * 1.9) : 1;
                const lvl = (0.12 + 0.88 * on) * now;
                m.bead.color.copy(GOLD).multiplyScalar(0.4 + 1.4 * lvl + 2.5 * flash);
                m.ring.color.copy(GOLD).multiplyScalar(0.15 + 0.9 * lvl + 1.5 * flash);
                m.glow.color.copy(GOLD).multiplyScalar(0.05 + 0.5 * lvl + 1.6 * flash);
                m.ringMesh.rotation.x = 0.35 + Math.sin(time * 0.4 + i) * 0.05;
                // The name surfaces after its mark lights, rising a touch as it does.
                const name = ease(along[i] + 0.01, along[i] + 0.09, pulse) * (t > CAREER.run[0] ? 1 : 0);
                m.label.color.copy(GOLD).multiplyScalar(1.15 * name * now);
                m.labelMesh.position.y = MARKS[i].at.y + 0.46 - 0.1 * (1 - name);
            });
        },
        focus(out) {
            return group.localToWorld((out ?? center).copy(MARKS[1].at));
        },
        dispose() {
            threadGeo.dispose();
            threadMat.dispose();
            beadGeo.dispose();
            ringGeo.dispose();
            labelGeo.dispose();
            glow.dispose();
            for (const m of live) {
                m.bead.dispose();
                m.ring.dispose();
                m.glow.dispose();
                m.label.dispose();
                m.tex.dispose();
            }
        },
    };
}
