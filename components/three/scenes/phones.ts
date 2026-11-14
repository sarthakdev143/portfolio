import {
    Color,
    ExtrudeGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    PerspectiveCamera,
    Scene,
    ShaderMaterial,
    Shape,
    ShapeGeometry,
    Vector2,
    Vector3,
    Vector4,
    type BufferGeometry,
    type Material,
} from "three";
import type { PrintPipeline, PrintScene } from "../pipeline";
import { clamp01, damp, lerp, smooth } from "./math";
import { fanLayout, fanRadius } from "./phones.layout";

// Doomscroller's plate: the Shorts studio as a hand of phones, one per channel. As the
// plate comes up the screen the stack is dealt out into a fan, and each phone's screen
// lights as it leaves the stack. Every screen plays a generated Short, printed, never
// footage: a soft subject drifting about the frame, two lines of captions with the word
// being spoken in orange (Doomscroller captions word by word), and a progress bar.
//
// The blue drum prints the phones (near-solid slabs with a camera cutout at the top of
// each screen) and the frames' grounds; the orange drum is the Shorts' own colour: each
// subject, the spoken word and the progress.
//
// Progress comes from the plate's own passage through the viewport (SceneCanvas's
// `track="plate"`), remapped so the stack is dealt as the plate comes up the screen and
// is fanned by the time it sits mid-screen; it is damped, so a fling glides.
//
// The framing never moves with the story, and the centre phone (the top of the stack)
// never moves at all, so the plate's top and bottom bands (paper and the labels) are
// the same stacked as fanned: the band showing when a plate swaps its still for the live
// scene. Colours are ink data for the print pipeline: grey sets the blue dots, warmth the
// orange, white is bare paper.

/** Plate progress at which the deal starts, and by which the fan is open. */
const STORY_FROM = 0.18;
const STORY_TO = 0.5;

const FOV = 18;
/** The share of the plate's height kept clear at the top for its printed labels. */
const TOP_ROOM = 0.09;

/** A phone, in world units (its width is 1, so the layout's units are world units). */
const PHONE_H = 2.06;
const CORNER = 0.17;
const DEPTH = 0.06;
const BEVEL = 0.016;
/** The bezel round the screen. */
const BEZEL = 0.064;
/** How far apart the stack's layers sit, front to back. */
const LAYER = 0.11;
/** In the stack, each layer down shows a sliver past the one above, as a stack of cards
 *  would: this far right and down per layer. */
const STACK_STEP = new Vector2(0.028, -0.034);
/** How far a fanned phone turns its face in toward the centre, per radian of lean, so
 *  the outer edges of the fan show the slabs' thickness. */
const YAW = 0.3;

const BODY = new Color("#1c1c1c");
const RIM = new Color("#5a5a5a");
/** The phones' flat shadow on the paper: a light screen, dropped down and to the right,
 *  behind the whole stack. */
const SHADOW = new Color("#c6c6c6");
const SHADOW_DROP = new Vector2(0.1, -0.13);
const SHADOW_Z = -0.34;

/** Each screen's look: a light frame with ink captions, or a mid-tone frame with its
 *  captions knocked out to paper. */
type Look = {
    back: string;
    backLow: string;
    blob: string;
    word: string;
    track: string;
};
const LIGHT: Look = { back: "#ececec", backLow: "#d6d6d6", blob: "#ff7a50", word: "#1c1c1c", track: "#b4b4b4" };
const MID: Look = { back: "#8c8c8c", backLow: "#6e6e6e", blob: "#ff9468", word: "#ffffff", track: "#d6d6d6" };

/** A rounded rectangle centred on the origin. */
function roundedRect(w: number, h: number, r: number): Shape {
    const x0 = -w / 2;
    const x1 = w / 2;
    const y0 = -h / 2;
    const y1 = h / 2;
    const s = new Shape();
    s.moveTo(x0 + r, y1);
    s.lineTo(x1 - r, y1);
    s.quadraticCurveTo(x1, y1, x1, y1 - r);
    s.lineTo(x1, y0 + r);
    s.quadraticCurveTo(x1, y0, x1 - r, y0);
    s.lineTo(x0 + r, y0);
    s.quadraticCurveTo(x0, y0, x0, y0 + r);
    s.lineTo(x0, y1 - r);
    s.quadraticCurveTo(x0, y1, x0 + r, y1);
    return s;
}

const SCREEN_VERTEX = /* glsl */ `
varying vec2 vPos;
void main() {
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// One frame of a generated Short, drawn in the screen's own units (its centre is 0).
const SCREEN_FRAGMENT = /* glsl */ `
precision highp float;

uniform vec2 uHalf;         // the screen's half size
uniform float uTime;
uniform float uSeed;
uniform float uOn;          // 0 dark glass, 1 playing
uniform vec4 uCap;          // a word's height, the line pitch, the space between words, words a line
uniform float uCapY;        // the first caption line's centre
uniform float uBar;         // the progress bar's thickness
uniform float uWordSec;     // how long each word is spoken

uniform vec3 uBack;         // the frame's ground, top
uniform vec3 uBackLow;      // and bottom
uniform vec3 uBlob;         // the subject
uniform vec3 uWord;         // caption words
uniform vec3 uHot;          // the word being spoken
uniform vec3 uTrack;        // the progress bar's track
uniform vec3 uFill;         // and how far the Short has played
uniform vec3 uGlass;        // the screen, dark
uniform vec3 uIsland;       // the camera cutout

varying vec2 vPos;

float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// A pill centred on c with half size h.
float sdPill(vec2 p, vec2 c, vec2 h) {
    float r = min(h.x, h.y);
    return sdBox(p - c, h - r) - r;
}

float fill(float d, float aa) {
    return 1.0 - smoothstep(-aa, aa, d);
}

float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
}

void main() {
    vec2 p = vPos;
    vec2 h = uHalf;
    float aa = 0.75 * max(fwidth(p.x), fwidth(p.y));
    float t = uTime;

    // The ground, a shade deeper toward the bottom, where the captions sit.
    vec3 col = mix(uBackLow, uBack, smoothstep(-h.y, h.y * 0.6, p.y));

    // The subject: a soft gradient blob drifting slowly about the upper frame, two lobes
    // wheeling round each other so its shape keeps changing, never a disc.
    vec2 c = vec2(
        h.x * 0.3 * sin(t * 0.21 + uSeed * 4.1),
        h.y * (0.24 + 0.1 * sin(t * 0.15 + uSeed * 2.3))
    );
    float spin = t * 0.33 + uSeed * 9.0;
    vec2 lobe = vec2(cos(spin), sin(spin) * 1.3) * h.x * 0.34;
    vec2 d1 = (p - c - lobe) / vec2(h.x * 0.8, h.x * 0.95);
    vec2 d2 = (p - c + lobe) / vec2(h.x * 0.62, h.x * 0.74);
    float blob = max(exp(-2.2 * dot(d1, d1)), 0.85 * exp(-2.2 * dot(d2, d2)));
    col = mix(col, uBlob, 0.86 * blob);

    // Captions, word by word: two lines, the word being spoken in orange. A new pair of
    // lines (new word lengths) each time the last word has been spoken.
    float perLine = uCap.w;
    float said = t / uWordSec + uSeed * 13.0;
    float page = floor(said / (2.0 * perLine));
    float speaking = floor(mod(said, 2.0 * perLine));
    for (int line = 0; line < 2; line++) {
        float y = uCapY - float(line) * uCap.y;
        float ws[3];
        float total = 0.0;
        for (int j = 0; j < 3; j++) {
            ws[j] = 0.0;
            if (float(j) >= perLine) continue;
            ws[j] = h.x * (0.22 + 0.26 * hash(vec3(page + uSeed * 7.0, float(line) * 3.1, float(j) * 1.7)));
            total += ws[j] + (j > 0 ? uCap.z : 0.0);
        }
        float x = -0.5 * total;
        for (int j = 0; j < 3; j++) {
            if (float(j) >= perLine) break;
            float cov = fill(sdPill(p, vec2(x + 0.5 * ws[j], y), vec2(0.5 * ws[j], 0.5 * uCap.x)), aa);
            float index = float(line) * perLine + float(j);
            col = mix(col, index == speaking ? uHot : uWord, cov);
            x += ws[j] + uCap.z;
        }
    }

    // The progress bar along the bottom, filling as the Short plays, then the next.
    float by = -h.y + uBar * 2.0;
    vec2 bh = vec2(h.x - uBar * 2.0, 0.5 * uBar);
    float track = fill(sdPill(p, vec2(0.0, by), bh), aa);
    col = mix(col, uTrack, track);
    float played = fract(t / 16.0 + uSeed * 0.37);
    float fx = mix(-bh.x, bh.x, played);
    float done = fill(sdBox(p - vec2(0.5 * (fx - bh.x), by), vec2(0.5 * (fx + bh.x), bh.y)), aa);
    col = mix(col, uFill, done * track);

    // The camera cutout at the top of the screen.
    float island = fill(sdPill(p, vec2(0.0, h.y - uBar * 2.4), vec2(h.x * 0.27, uBar * 0.95)), aa);
    col = mix(col, uIsland, island);

    gl_FragColor = vec4(mix(uGlass, col, uOn), 1.0);
}
`;

type Phone = {
    group: Group;
    screen: ShaderMaterial;
    shadow: Mesh;
    /** Its pose in the open fan, to tell how far it has been dealt. */
    sweep: number;
};

export type PhonesOptions = {
    /** Phones (a square plate, under 640px): three phones, with bigger captions and bar
     *  so they print as shapes through the screen on a small plate. */
    compact?: boolean;
};

export function createPhonesScene(opts: PhonesOptions = {}): PrintScene {
    const compact = !!opts.compact;
    const count = compact ? 3 : 5;
    const radius = fanRadius(count);
    const open = fanLayout(1, count);
    const centre = (count - 1) / 2;
    // Light and mid-tone frames alternate across the fan, so neighbouring cards part
    // clearly: the centre light, its neighbours mid, the outer pair light.
    const looks: Look[] = open.map((_, i) => {
        const rank = Math.abs(i - centre);
        return compact ? (rank === 0 ? LIGHT : MID) : rank === 1 ? MID : LIGHT;
    });

    const geometries: BufferGeometry[] = [];
    const materials: Material[] = [];
    const keep = <G extends BufferGeometry>(g: G) => (geometries.push(g), g);
    const own = <M extends Material>(m: M) => (materials.push(m), m);

    const scene = new Scene();
    const body = keep(
        new ExtrudeGeometry(roundedRect(1, PHONE_H, CORNER), {
            depth: DEPTH,
            bevelEnabled: true,
            bevelThickness: BEVEL,
            bevelSize: BEVEL,
            bevelSegments: 2,
            curveSegments: 14,
        }),
    );
    const bodyMats = [own(new MeshBasicMaterial({ color: BODY })), own(new MeshBasicMaterial({ color: RIM }))];
    const sw = 1 - BEZEL * 2;
    const sh = PHONE_H - BEZEL * 2;
    const screenGeo = keep(new ShapeGeometry(roundedRect(sw, sh, CORNER - BEZEL * 0.8), 14));
    const front = DEPTH + BEVEL + 0.002;
    // Each phone's shadow on the paper: its outline in a flat light screen, behind the
    // whole stack, so it only ever prints on bare paper.
    const shadowGeo = keep(new ShapeGeometry(roundedRect(1 + BEVEL * 2, PHONE_H + BEVEL * 2, CORNER + BEVEL), 14));
    const shadowMat = own(new MeshBasicMaterial({ color: SHADOW }));

    // Sizes on the screen, in its units: a caption word is about two halftone cells tall
    // on a desktop plate, and on a phone's.
    const capH = compact ? 0.13 : 0.1;
    const bar = compact ? 0.064 : 0.054;

    const phones: Phone[] = open.map((pose, i) => {
        const group = new Group();
        group.add(new Mesh(body, bodyMats));
        const look = looks[i];
        const screen = own(
            new ShaderMaterial({
                vertexShader: SCREEN_VERTEX,
                fragmentShader: SCREEN_FRAGMENT,
                uniforms: {
                    uHalf: { value: new Vector2(sw / 2, sh / 2) },
                    uTime: { value: 0 },
                    uSeed: { value: 0.137 + i * 0.618 },
                    uOn: { value: i === centre ? 1 : 0 },
                    uCap: { value: new Vector4(capH, capH * 1.55, capH * 0.6, compact ? 2 : 3) },
                    uCapY: { value: -sh * 0.12 },
                    uBar: { value: bar },
                    uWordSec: { value: 0.62 + 0.05 * i },
                    uBack: { value: new Color(look.back) },
                    uBackLow: { value: new Color(look.backLow) },
                    uBlob: { value: new Color(look.blob) },
                    uWord: { value: new Color(look.word) },
                    uHot: { value: new Color("#ff5b2e") },
                    uTrack: { value: new Color(look.track) },
                    uFill: { value: new Color("#ff5b2e") },
                    uGlass: { value: new Color("#262626") },
                    uIsland: { value: new Color("#141414") },
                },
            }),
        );
        const glass = new Mesh(screenGeo, screen);
        glass.position.z = front;
        group.add(glass);
        scene.add(group);
        const shadow = new Mesh(shadowGeo, shadowMat);
        scene.add(shadow);
        return { group, screen, shadow, sweep: Math.abs(pose.x) };
    });

    // What the camera keeps in frame: the open fan's corners and a margin, as half
    // extents about its centre.
    const corners = [
        [-0.5, -PHONE_H / 2],
        [0.5, -PHONE_H / 2],
        [-0.5, PHONE_H / 2],
        [0.5, PHONE_H / 2],
    ];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pose of open) {
        const cy = radius * (Math.cos(pose.rot) - 1);
        const cs = Math.cos(pose.rot);
        const sn = Math.sin(pose.rot);
        for (const [x, y] of corners) {
            const px = pose.x + x * cs - y * sn;
            const py = cy + x * sn + y * cs;
            minX = Math.min(minX, px);
            maxX = Math.max(maxX, px);
            minY = Math.min(minY, py);
            maxY = Math.max(maxY, py);
        }
    }
    const fanX = (minX + maxX) / 2;
    const fanY = (minY + maxY) / 2;
    const halfW = (maxX - minX) / 2 + 0.16;
    const halfH = (maxY - minY) / 2 + 0.12;

    let pipeline: PrintPipeline | null = null;
    let camera: PerspectiveCamera | null = null;
    const target = new Vector3();

    let last = -1;
    let story = -1;

    return {
        mount(p, size) {
            pipeline = p;
            camera = new PerspectiveCamera(FOV, size.w / Math.max(1, size.h), 0.1, 100);
        },

        update(scroll, timeSec) {
            if (!pipeline || !camera) return;
            const now = performance.now();
            const dt = last < 0 ? 1 / 60 : Math.min(0.1, (now - last) / 1000);
            last = now;

            const goal = clamp01((scroll - STORY_FROM) / (STORY_TO - STORY_FROM));
            story = story < 0 ? goal : damp(story, goal, 4, dt);

            const poses = fanLayout(story, count);
            poses.forEach((pose, i) => {
                const ph = phones[i];
                // How far it has been dealt, 0 in the stack to 1 in the fan.
                const out = ph.sweep > 0 ? clamp01(Math.abs(pose.x) / ph.sweep) : 1;
                const down = -pose.z * (1 - smooth(out * 1.4));
                ph.group.position.set(
                    pose.x + STACK_STEP.x * down,
                    radius * (Math.cos(pose.rot) - 1) + STACK_STEP.y * down,
                    pose.z * LAYER,
                );
                ph.group.rotation.set(0, pose.rot * YAW, pose.rot);
                ph.shadow.position.set(ph.group.position.x + SHADOW_DROP.x, ph.group.position.y + SHADOW_DROP.y, SHADOW_Z);
                ph.shadow.rotation.z = pose.rot;
                // Its screen lights as it leaves the stack.
                const u = ph.screen.uniforms;
                u.uOn.value = i === centre ? 1 : smooth((out - 0.15) / 0.5);
                u.uTime.value = timeSec;
            });

            // Framing: the open fan fits the plate's shape under the labels' band,
            // whichever side binds, centred in the space left. It never moves with the
            // story; only the camera's angle drifts a touch.
            const tanV = Math.tan(((FOV / 2) * Math.PI) / 180);
            const tanH = tanV * camera.aspect;
            const dist = Math.max(halfH / (tanV * (1 - TOP_ROOM)), halfW / tanH) * 1.02;
            target.set(fanX, fanY + dist * tanV * TOP_ROOM, 0);
            const azimuth = lerp(0.06, 0.03, smooth(story));
            const elevation = -0.05;
            camera.position.set(
                target.x + dist * Math.cos(elevation) * Math.sin(azimuth),
                target.y + dist * Math.sin(elevation),
                target.z + dist * Math.cos(elevation) * Math.cos(azimuth),
            );
            camera.lookAt(target);

            pipeline.render(scene, camera);
        },

        dispose() {
            for (const g of geometries) g.dispose();
            for (const mat of materials) mat.dispose();
            scene.clear();
            pipeline = null;
            camera = null;
        },
    };
}
