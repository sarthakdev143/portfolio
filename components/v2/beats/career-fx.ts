// components/v2/beats/career-fx.ts
// What each medallion shows when the visitor picks it: a short cinematic of the work done
// there, played round the medallion and looping gently while it stays picked.
//  - Augment Infotech (founding engineer, seven enterprise clients, a real-time ad
//    exchange): seven client beacons ring the medallion and live bids run out to them and
//    back, each beacon flaring as one lands.
//  - 8x (the customer-support platform: chat widget, help centre, AI-drafted replies):
//    visitors' chats rise from the medallion like small jellyfish, and a gold reply slides
//    out to answer each one.
//  - iMerit (evaluating AI support conversations for accuracy, safety and tone): a lens
//    sweeps down a stack of conversations; most pass in teal, two are flagged and set right
//    in gold; the three criteria light above it.
// Everything is additive light (no new lit materials), textures are drawn once on a canvas,
// and nothing is allocated per frame.
import * as THREE from "three";

export type JobFx = {
    readonly group: THREE.Group;
    /** level: 0-1, how present (eased by the caller); t: seconds since it was picked. */
    update(level: number, t: number, time: number): void;
    dispose(): void;
};

const GOLD = new THREE.Color("#ffc476");
const TEAL = new THREE.Color("#8ee6e0");
const PALE = new THREE.Color("#d8f1f4");
const AMBER = new THREE.Color("#ff8a5c");

const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#fff";
    g.strokeStyle = "#fff";
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
}

const glowTex = () =>
    canvasTex(128, 128, (g) => {
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, "rgba(255,255,255,1)");
        r.addColorStop(0.25, "rgba(255,255,255,0.45)");
        r.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = r;
        g.fillRect(0, 0, 128, 128);
    });

// ── Augment Infotech: the exchange ────────────────────────────────────────────────────

const LINK_VERT = /* glsl */ `
attribute float aAlong;
attribute float aId;
varying float vAlong;
varying float vId;
void main() {
  vAlong = aAlong;
  vId = aId;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const LINK_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uLevel;
varying float vAlong;
varying float vId;
void main() {
  // Each link carries a bid out and the answer back, at its own pace.
  float rate = 0.55 + fract(vId * 0.618) * 0.6;
  float p = fract(uTime * rate + vId * 0.37);
  float outward = exp(-pow((vAlong - p) / 0.05, 2.0));
  float back = exp(-pow((vAlong - (1.0 - fract(uTime * rate * 0.9 + vId * 0.71))) / 0.05, 2.0)) * 0.6;
  // The link draws out from the medallion as it appears.
  float drawn = step(vAlong, uLevel * 1.05);
  gl_FragColor = vec4(uColor * (0.12 + outward * 1.6 + back) * drawn * uLevel, 1.0);
}`;

export function exchangeFx(R: number): JobFx {
    const group = new THREE.Group();
    const N = 7;
    const glow = glowTex();
    const beaconGeo = new THREE.SphereGeometry(0.045 * R, 12, 8);
    const beacons: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; sprite: THREE.Sprite; smat: THREE.SpriteMaterial; rate: number; phase: number }[] = [];
    const pos: number[] = [], along: number[] = [], ids: number[] = [];
    for (let i = 0; i < N; i++) {
        // Round the right three-quarters (the words are to the left), a little uneven.
        const a = -1.75 + (i / (N - 1)) * 3.9 + Math.sin(i * 2.7) * 0.12;
        const rr = R * (1.6 + 0.25 * Math.sin(i * 1.9));
        const p = new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr * 0.82, R * 0.35 * Math.sin(i * 3.1));
        const mat = new THREE.MeshBasicMaterial({ color: GOLD, ...add });
        const mesh = new THREE.Mesh(beaconGeo, mat);
        mesh.position.copy(p);
        const smat = new THREE.SpriteMaterial({ map: glow, color: GOLD, ...add });
        const sprite = new THREE.Sprite(smat);
        sprite.position.copy(p);
        sprite.scale.setScalar(R * 0.55);
        group.add(mesh, sprite);
        beacons.push({ mesh, mat, sprite, smat, rate: 0.55 + ((i * 0.618) % 1) * 0.6, phase: (i * 0.37) % 1 });
        // A link from just outside the medallion's rim to the beacon.
        const from = p.clone().setZ(0).normalize().multiplyScalar(R * 1.05);
        const SEG = 24;
        for (let k = 0; k < SEG; k++) {
            const t0 = k / SEG, t1 = (k + 1) / SEG;
            const a0 = from.clone().lerp(p, t0), a1 = from.clone().lerp(p, t1);
            pos.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z);
            along.push(t0, t1);
            ids.push(i, i);
        }
    }
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    linkGeo.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
    linkGeo.setAttribute("aId", new THREE.Float32BufferAttribute(ids, 1));
    const linkU = { uColor: { value: GOLD.clone() }, uTime: { value: 0 }, uLevel: { value: 0 } };
    const linkMat = new THREE.ShaderMaterial({ uniforms: linkU, vertexShader: LINK_VERT, fragmentShader: LINK_FRAG, ...add });
    const links = new THREE.LineSegments(linkGeo, linkMat);
    links.frustumCulled = false;
    group.add(links);
    group.visible = false;

    return {
        group,
        update(level, t, time) {
            group.visible = level > 0.002;
            if (!group.visible) return;
            const reach = smooth(0.15, 1.3, t) * level;
            linkU.uLevel.value = reach;
            linkU.uTime.value = time;
            beacons.forEach((b, i) => {
                // A beacon lights as its link reaches it, then flares whenever a bid lands.
                const on = smooth(0.3 + i * 0.12, 0.7 + i * 0.12, t) * level;
                const p = (time * b.rate + b.phase) % 1;
                const land = Math.exp(-Math.pow((p - 0.98) / 0.05, 2)) + Math.exp(-Math.pow((p + 0.02) / 0.05, 2));
                b.mat.color.copy(GOLD).multiplyScalar(on * (0.7 + 1.6 * land));
                b.smat.color.copy(GOLD).multiplyScalar(on * (0.25 + 0.9 * land));
                b.sprite.scale.setScalar(R * 0.55 * (0.85 + 0.35 * land));
            });
        },
        dispose() {
            glow.dispose();
            beaconGeo.dispose();
            linkGeo.dispose();
            linkMat.dispose();
            for (const b of beacons) {
                b.mat.dispose();
                b.smat.dispose();
            }
        },
    };
}

// ── 8x: the support platform ──────────────────────────────────────────────────────────

export function supportFx(R: number): JobFx {
    const group = new THREE.Group();
    const bubbleTex = canvasTex(256, 160, (g) => {
        g.lineWidth = 7;
        roundRect(g, 12, 12, 232, 112, 34);
        g.stroke();
        // its tail
        g.beginPath();
        g.moveTo(54, 122);
        g.lineTo(40, 150);
        g.lineTo(84, 122);
        g.stroke();
        // three dots: someone is asking
        for (const x of [90, 128, 166]) {
            g.beginPath();
            g.arc(x, 68, 11, 0, Math.PI * 2);
            g.fill();
        }
    });
    const replyTex = canvasTex(256, 160, (g) => {
        roundRect(g, 12, 12, 232, 112, 34);
        g.fill();
        g.globalCompositeOperation = "destination-out";
        // lines of an answer, cut out of the filled bubble
        roundRect(g, 46, 44, 160, 14, 7);
        g.fill();
        roundRect(g, 46, 74, 116, 14, 7);
        g.fill();
        g.globalCompositeOperation = "source-over";
    });
    const N = 5;
    type B = { ask: THREE.Sprite; amat: THREE.SpriteMaterial; reply: THREE.Sprite; rmat: THREE.SpriteMaterial; to: THREE.Vector2; delay: number };
    const bubbles: B[] = [];
    for (let i = 0; i < N; i++) {
        const a = Math.PI * (0.18 + (i / (N - 1)) * 0.64);
        const to = new THREE.Vector2(Math.cos(a) * R * 1.7, Math.sin(a) * R * 1.25 + R * 0.35);
        const amat = new THREE.SpriteMaterial({ map: bubbleTex, color: PALE, ...add });
        const rmat = new THREE.SpriteMaterial({ map: replyTex, color: GOLD, ...add });
        const ask = new THREE.Sprite(amat);
        const reply = new THREE.Sprite(rmat);
        group.add(ask, reply);
        bubbles.push({ ask, amat, reply, rmat, to, delay: i * 0.32 });
    }
    group.visible = false;
    const W = R * 0.62, H = R * 0.39;
    return {
        group,
        update(level, t, time) {
            group.visible = level > 0.002;
            if (!group.visible) return;
            // The whole exchange loops every 5 s while picked (after the first, a quick fade).
            const loop = t < 5 ? t : 5 + ((t - 5) % 5);
            const lt = t < 5 ? loop : loop - 5;
            const fade = t < 5 ? 1 : 1 - smooth(4.2, 5, lt);
            bubbles.forEach((b, i) => {
                const rise = smooth(b.delay, b.delay + 1.1, lt);
                const bob = Math.sin(time * 1.6 + i * 1.3);
                const x = b.to.x * rise, y = b.to.y * rise + bob * R * 0.03;
                b.ask.position.set(x, y, R * 0.2);
                // Jellyfish: it breathes as it rises.
                const breathe = 1 + 0.06 * Math.sin(time * 2.4 + i) * rise;
                b.ask.scale.set(W * breathe * (0.4 + 0.6 * rise), H * (2 - breathe) * (0.4 + 0.6 * rise), 1);
                b.amat.color.copy(PALE).multiplyScalar(level * fade * smooth(b.delay, b.delay + 0.3, lt) * 0.9);
                // The answer slides out of it, gold.
                const ans = smooth(b.delay + 1.0, b.delay + 1.5, lt);
                b.reply.position.set(x + W * 0.55 * ans, y - H * 0.95, R * 0.24);
                b.reply.scale.set(W * 0.86 * ans, H * 0.86 * ans, 1);
                b.rmat.color.copy(GOLD).multiplyScalar(level * fade * ans * 1.1);
            });
        },
        dispose() {
            bubbleTex.dispose();
            replyTex.dispose();
            for (const b of bubbles) {
                b.amat.dispose();
                b.rmat.dispose();
            }
        },
    };
}

// ── iMerit: evaluating the conversations ──────────────────────────────────────────────

export function reviewFx(R: number): JobFx {
    const group = new THREE.Group();
    const barTex = canvasTex(512, 64, (g) => {
        roundRect(g, 4, 8, 504, 48, 24);
        g.fill();
    });
    const ringTex = canvasTex(256, 256, (g) => {
        g.lineWidth = 10;
        g.beginPath();
        g.arc(128, 128, 100, 0, Math.PI * 2);
        g.stroke();
        g.lineWidth = 12;
        g.beginPath();
        g.moveTo(198, 198);
        g.lineTo(244, 244);
        g.stroke();
    });
    const tagTex = canvasTex(1024, 96, (g) => {
        g.font = "600 56px ui-monospace, 'IBM Plex Mono', monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "10px";
        g.fillText("ACCURACY · SAFETY · TONE", 512, 48);
    });
    // The conversations: six lines of differing length, stacked to the medallion's left.
    const N = 6;
    const lens = [0.95, 0.7, 0.85, 0.6, 0.9, 0.75];
    const flagged = [false, true, false, false, true, false];
    const x0 = -R * 1.85;
    type Bar = { s: THREE.Sprite; m: THREE.SpriteMaterial; y: number; w: number };
    const bars: Bar[] = [];
    for (let i = 0; i < N; i++) {
        const m = new THREE.SpriteMaterial({ map: barTex, color: PALE, ...add });
        const s = new THREE.Sprite(m);
        const w = R * 1.25 * lens[i];
        const y = R * (0.95 - (i * 1.9) / (N - 1));
        s.position.set(x0 + w / 2, y, R * 0.1);
        s.scale.set(w, R * 0.13, 1);
        group.add(s);
        bars.push({ s, m, y, w });
    }
    const ringMat = new THREE.SpriteMaterial({ map: ringTex, color: GOLD, ...add });
    const ring = new THREE.Sprite(ringMat);
    ring.scale.setScalar(R * 0.62);
    const tagMat = new THREE.SpriteMaterial({ map: tagTex, color: GOLD, ...add });
    const tag = new THREE.Sprite(tagMat);
    tag.scale.set(R * 2.2, R * 0.21, 1);
    tag.position.set(x0 + R * 0.75, R * 1.38, R * 0.1);
    group.add(ring, tag);
    group.visible = false;
    const tmp = new THREE.Color();
    return {
        group,
        update(level, t, time) {
            group.visible = level > 0.002;
            if (!group.visible) return;
            // The sweep: 0.6 s in, then down the stack over 3 s; it loops every 4.5 s.
            const loopT = t < 0.6 ? 0 : (t - 0.6) % 4.5;
            const sweep = smooth(0, 3, loopT);
            const ly = R * 0.95 - sweep * R * 1.9;
            ring.position.set(x0 + R * 0.5 + Math.sin(time * 1.3) * R * 0.25, ly, R * 0.3);
            ringMat.color.copy(GOLD).multiplyScalar(level * (1 - smooth(3.4, 4.3, loopT)) * smooth(0, 0.4, t));
            tagMat.color.copy(GOLD).multiplyScalar(level * smooth(0.4, 1.2, t) * (0.75 + 0.25 * Math.sin(time * 1.7)));
            bars.forEach((b, i) => {
                const seen = smooth(b.y + R * 0.08, b.y - R * 0.08, ly) * (loopT > 0 ? 1 : 0);
                const appear = smooth(0.1 + i * 0.07, 0.5 + i * 0.07, t);
                if (!flagged[i]) {
                    tmp.copy(PALE).lerp(TEAL, seen);
                } else {
                    // Flagged: amber as the lens finds it, then set right in gold.
                    const fixed = smooth(0.35, 0.9, loopT - (3 * (i / (N - 1))) - 0.2);
                    tmp.copy(PALE).lerp(AMBER, seen).lerp(GOLD, fixed * seen);
                }
                b.m.color.copy(tmp).multiplyScalar(level * appear * (0.35 + 0.65 * seen) * 0.95);
            });
        },
        dispose() {
            barTex.dispose();
            ringTex.dispose();
            tagTex.dispose();
            ringMat.dispose();
            tagMat.dispose();
            for (const b of bars) b.m.dispose();
        },
    };
}
