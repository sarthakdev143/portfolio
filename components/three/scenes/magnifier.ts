import {
    AmbientLight,
    CapsuleGeometry,
    CircleGeometry,
    Color,
    CylinderGeometry,
    DataTexture,
    DirectionalLight,
    ExtrudeGeometry,
    FloatType,
    Group,
    Mesh,
    MeshBasicMaterial,
    MeshLambertMaterial,
    NearestFilter,
    PerspectiveCamera,
    PlaneGeometry,
    Quaternion,
    RGBAFormat,
    Scene,
    ShaderMaterial,
    Shape,
    ShapeGeometry,
    TorusGeometry,
    Vector2,
    Vector3,
    Vector4,
    type BufferGeometry,
    type Material,
} from "three";
import type { PrintPipeline, PrintScene } from "../pipeline";
import { BUGS, bugHeat, bugInk, codeLines, CODE_LEFT, CODE_RIGHT, GUTTER_RIGHT, lensAt, prReveal } from "./magnifier.layout";

// OSS-Scout's plate: a magnifier working down a printed page of code. The page is
// abstract (pill-shaped bars for tokens, indented, line numbers down the gutter), set in
// the blue drum. As the lens reaches each bug, the bug's token flares orange with a
// halftone glow and an orange dot appears in the margin; a beat later the fix inks in:
// the token prints in plain ink again, its line takes a light band (an added line in a
// diff) and the dot becomes an orange proof tick. Once the last is fixed, the pull
// request slides in: a slab with an orange check.
//
// The orange drum is kept for the finds and the ticks, so each find is the moment the
// plate takes its second ink, and the finished page keeps a tick for every fix.
//
// The glass really magnifies: it is a disc inside the rim whose shader draws the page
// again, as seen through a loupe (the page point behind each glass pixel, pulled in
// towards what the middle of the glass sees, more so towards the rim). The page and the
// glass share one GLSL `page()`, so the rim and the glass agree by construction. The
// lens, its handle and the card cast flat, hard-edged shadows on the page, as a print
// would show them.
//
// Progress comes from the plate's own passage through the viewport (SceneCanvas's
// `track="plate"`), mapped onto the story so the lens reads the line that sits a little
// below the middle of the screen; it is damped, so a fling glides.
//
// Colours are ink data for the print pipeline: grey sets the blue dots, warmth the
// orange, white is bare paper. Shader colours are Color uniforms (linear, like every
// material's), so a tone prints as it would on a mesh.

/** Plate progress at which the story starts (the lens on the first bug) and ends. */
const STORY_FROM = 0.3;
const STORY_TO = 0.6;

const FOV = 18;
/** The share of the plate's height kept clear at the top for its printed labels. */
const TOP_ROOM = 0.09;

/** The sheet, in world units; page units (±1) map onto it. */
const SHEET_W = 1.6;
const SHEET_H = 2.0;
/** The sheet's offset shadow on the desk. */
const SHEET_DROP = new Vector2(0.05, -0.06);

/** The glass: radius, how high it rides over the page, its rim's tube. */
const GLASS_R = 0.28;
const LENS_Z = 0.2;
const RIM = 0.034;
/** The loupe: magnification at the middle of the glass, and how much it bulges toward
 *  the rim (the sample radius grows by 1 + BARREL * r²). */
const MAG = 1.8;
const BARREL = 0.35;
/** The handle leaves the rim downward, a touch to the left, rising toward the viewer. */
const HANDLE_ANGLE = -1.95;
const HANDLE_RISE = 0.24;
const COLLAR_LEN = 0.08;
const HANDLE_LEN = 0.4;
const HANDLE_R = 0.042;

/** Where a shadow falls, per unit of height: down and to the right of what casts it. */
const CAST = new Vector2(0.3, -0.42);

/** The pull request card: where it lands (page units), how high it rides, its size. */
const CARD_AT = { x: 0.48, y: 0.6 };
const CARD_Z = 0.06;
const CARD_W = 0.66;
const CARD_H = 0.26;
const CARD_DEPTH = 0.04;
const BEVEL = 0.012;

/** Most tokens a line holds (the layout fills at most five). */
const MAX_TOKENS = 6;

const PAPER = new Color("#ffffff");
const FACE = new Color("#1c1c1c");
const WALL = new Color("#141414");
const ORANGE = new Color("#ff5b2e");

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};
/** Frame-rate independent ease toward a target at `rate` per second. */
const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt));

/** A rounded rectangle centred on the origin; radius h/2 makes a pill. */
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

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** The page, its marks and the shadows on it: shared by the page and the glass. */
const PAGE = /* glsl */ `
#define BUGS ${BUGS}
#define MAX_TOKENS ${MAX_TOKENS}

uniform sampler2D uTokens;  // per row: up to MAX_TOKENS of (x0, x1, soft, bug + 1)
uniform float uRows;
uniform float uRow0;        // the top row's y
uniform float uPitch;
uniform float uBar;         // a token's half height
uniform vec4 uBugA[BUGS];   // the bug's token: x0, x1, y; its heat
uniform vec4 uBugB[BUGS];   // its fix: ink
uniform vec2 uSheet;        // the sheet's half size
uniform vec2 uDrop;         // the sheet's shadow offset
uniform vec4 uGutter;       // line numbers' right edge, a digit's width; the margin marks' x, size
uniform vec2 uCode;         // a fixed line's band: left, right
uniform float uTime;

uniform vec4 uLens;         // the glass's centre (x, y, z) and radius
uniform float uRim;
uniform vec2 uCast;         // shadow offset per unit of height
uniform vec4 uHandleA;      // the handle's base (x, y, z) and radius
uniform vec3 uHandleB;      // its tip
uniform vec4 uCard;         // the card's centre (x, y, z) and turn
uniform vec4 uCardSize;     // its half size, corner radius; how much of it is in

uniform vec3 uInk;
uniform vec3 uSoft;
uniform vec3 uNumber;
uniform vec3 uOrange;
uniform vec3 uGlow;
uniform vec3 uBand;
uniform vec3 uDesk;
uniform vec3 uDropTone;
uniform vec3 uShade;

float sdBox(vec2 p, vec2 b) {
    vec2 d = abs(p) - b;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// A token: a bar from x0 to x1 on the row at y, its ends rounded.
float sdBar(vec2 p, float x0, float x1, float y, float r) {
    float hl = max(0.5 * (x1 - x0) - r, 0.0);
    vec2 q = vec2(max(abs(p.x - 0.5 * (x0 + x1)) - hl, 0.0), p.y - y);
    return length(q) - r;
}

float sdSeg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

float fill(float d, float aa) {
    return 1.0 - smoothstep(-aa, aa, d);
}

// Inks overprint: a layer of colour c at coverage a multiplies what's under it.
vec3 over(vec3 col, vec3 c, float a) {
    return col * mix(vec3(1.0), c, clamp(a, 0.0, 1.0));
}

vec3 page(vec2 p, float aa) {
    vec3 col = vec3(1.0);
    float sheet = fill(sdBox(p, uSheet), aa);
    col = over(col, uDesk, 1.0 - sheet);
    col = over(col, uDropTone, fill(sdBox(p - uDrop, uSheet), aa) * (1.0 - sheet));
    if (sheet <= 0.0) return col;

    for (int i = 0; i < BUGS; i++) {
        vec4 a = uBugA[i];
        float ink = uBugB[i].x;
        // A fixed line takes a light band, like an added line in a diff.
        vec2 bandC = vec2(0.5 * (uCode.x + uCode.y), a.z);
        vec2 bandH = vec2(0.5 * (uCode.y - uCode.x), 0.5 * uPitch * 0.86);
        col = over(col, uBand, fill(sdBox(p - bandC, bandH), aa) * ink);
        // A found bug glows: orange dots, shrinking away from its token.
        float d = max(sdBar(p, a.x, a.y, a.z, uBar), 0.0);
        float pulse = 0.88 + 0.12 * sin(uTime * 2.4 + float(i) * 1.7);
        col = over(col, uGlow, a.w * exp(-d / (uPitch * 0.5)) * pulse);
        // In the margin: an orange dot while it's found, an orange proof tick once fixed.
        vec2 m = p - vec2(uGutter.z, a.z);
        float s = uGutter.w;
        col = over(col, uOrange, fill(length(m) - s * 0.36, aa) * clamp(a.w * 2.0, 0.0, 1.0) * (1.0 - ink));
        float tick = min(sdSeg(m, vec2(-0.46, 0.04) * s, vec2(-0.12, -0.3) * s),
                         sdSeg(m, vec2(-0.12, -0.3) * s, vec2(0.5, 0.44) * s)) - s * 0.12;
        col = over(col, uOrange, fill(tick, aa) * ink);
    }

    float r = floor((uRow0 - p.y) / uPitch + 0.5);
    if (r < 0.0 || r >= uRows) return col;
    float y = uRow0 - r * uPitch;

    // The line number, right-aligned in the gutter: a digit or two.
    float digits = r < 8.5 ? 1.0 : 2.0;
    col = over(col, uNumber, fill(sdBar(p, uGutter.x - digits * uGutter.y, uGutter.x, y, uBar * 0.7), aa));

    for (int j = 0; j < MAX_TOKENS; j++) {
        vec4 t = texelFetch(uTokens, ivec2(j, int(r)), 0);
        if (t.y <= t.x) break;
        float cov = fill(sdBar(p, t.x, t.y, y, uBar), aa);
        if (cov <= 0.0) continue;
        vec3 c = t.z > 0.5 ? uSoft : uInk;
        int b = int(t.w + 0.5) - 1;
        if (b >= 0) c = mix(mix(uInk, uOrange, uBugA[b].w), uInk, uBugB[b].x);
        col = over(col, c, cov);
    }
    return col;
}

// How much shadow falls at p: the rim's ring, the glass's faint disc, the handle and the
// card, each a flat tint with a hard edge, as print shows a shadow.
float shade(vec2 p, float aa) {
    vec2 c = uLens.xy + uCast * uLens.z;
    float ring = abs(length(p - c) - (uLens.w + uRim * 0.4)) - uRim;
    float a = fill(ring, aa);
    a = max(a, 0.22 * fill(length(p - c) - uLens.w, aa));
    vec2 ha = uHandleA.xy + uCast * uHandleA.z;
    vec2 hb = uHandleB.xy + uCast * uHandleB.z;
    a = max(a, fill(sdSeg(p, ha, hb) - uHandleA.w, aa));
    vec2 q = p - (uCard.xy + uCast * uCard.z);
    float cs = cos(uCard.w);
    float sn = sin(uCard.w);
    q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y);
    a = max(a, uCardSize.w * fill(sdBox(q, uCardSize.xy - uCardSize.z) - uCardSize.z, aa));
    return a;
}
`;

const PAGE_FRAGMENT = /* glsl */ `
precision highp float;
${PAGE}
varying vec3 vWorld;
void main() {
    vec2 p = vWorld.xy;
    float aa = 0.75 * max(fwidth(p.x), fwidth(p.y));
    gl_FragColor = vec4(over(page(p, aa), uShade, shade(p, aa)), 1.0);
}
`;

const GLASS_FRAGMENT = /* glsl */ `
precision highp float;
${PAGE}
uniform vec2 uSee;      // the page point seen through the middle of the glass
uniform vec2 uOptics;   // magnification, barrel
uniform vec3 uGlass;
varying vec3 vWorld;
void main() {
    // The page point behind this pixel, were the glass not there...
    vec3 dir = vWorld - cameraPosition;
    vec2 behind = cameraPosition.xy + dir.xy * (-cameraPosition.z / dir.z);
    // ...pulled in toward what the middle sees: magnified, bulging toward the rim.
    vec2 off = vWorld.xy - uLens.xy;
    float rho = clamp(length(off) / uLens.w, 0.0, 1.0);
    vec2 s = uSee + (behind - uSee) * (1.0 + uOptics.y * rho * rho) / uOptics.x;
    float aa = 0.75 * max(fwidth(s.x), fwidth(s.y));
    vec3 col = over(page(s, aa), uShade, shade(s, aa));
    // The glass itself: a faint screen deepening toward the rim, and a glint top left.
    col = over(col, uGlass, smoothstep(0.78, 1.0, rho));
    float ang = atan(off.y, off.x);
    float glint = (1.0 - smoothstep(0.0, 0.07, abs(rho - 0.8))) * (1.0 - smoothstep(0.0, 0.5, abs(ang - 2.25)));
    col = mix(col, vec3(1.0), glint * 0.92);
    gl_FragColor = vec4(col, 1.0);
}
`;

export type MagnifierOptions = {
    /** Phones: a coarser page (a line per bug, against three) with heavier lines, and a
     *  larger lens and card, so they print as shapes through the screen on a small plate. */
    compact?: boolean;
};

export function createMagnifierScene(opts: MagnifierOptions = {}): PrintScene {
    const compact = !!opts.compact;
    const rowsPerBug = compact ? 1 : 3;
    const lines = codeLines(rowsPerBug);
    const pitch = (lines[1].y - lines[0].y) * (SHEET_H / 2);
    const bar = pitch * (compact ? 0.22 : 0.31);
    /** The lens's and the card's scale. */
    const lensK = compact ? 1.3 : 1;
    const cardK = compact ? 1.15 : 1;
    const glassR = GLASS_R * lensK;

    const wx = (x: number) => (x * SHEET_W) / 2;
    const wy = (y: number) => (-y * SHEET_H) / 2;

    const geometries: BufferGeometry[] = [];
    const materials: Material[] = [];
    const keep = <G extends BufferGeometry>(g: G) => (geometries.push(g), g);
    const own = <M extends Material>(m: M) => (materials.push(m), m);

    // The page's tokens, a row per texture row.
    const data = new Float32Array(MAX_TOKENS * lines.length * 4);
    const bugToken: { x0: number; x1: number; y: number }[] = [];
    lines.forEach((line, r) => {
        line.tokens.slice(0, MAX_TOKENS).forEach((t, j) => {
            const o = (r * MAX_TOKENS + j) * 4;
            data[o] = wx(t.x0);
            data[o + 1] = wx(t.x1);
            data[o + 2] = t.tone === "soft" ? 1 : 0;
            data[o + 3] = t.bug === undefined ? 0 : t.bug + 1;
            if (t.bug !== undefined) bugToken[t.bug] = { x0: wx(t.x0), x1: wx(t.x1), y: wy(line.y) };
        });
    });
    const tokens = new DataTexture(data, MAX_TOKENS, lines.length, RGBAFormat, FloatType);
    tokens.minFilter = NearestFilter;
    tokens.magFilter = NearestFilter;
    tokens.needsUpdate = true;

    const bugA = Array.from({ length: BUGS }, (_, i) => new Vector4(bugToken[i].x0, bugToken[i].x1, bugToken[i].y, 0));
    const bugB = Array.from({ length: BUGS }, () => new Vector4(0, 0, 0, 0));
    const markSize = Math.min(Math.max(pitch * 1.05, 0.12), 0.16);

    // One set of uniforms, shared by the page and the glass.
    const uniforms = {
        uTokens: { value: tokens },
        uRows: { value: lines.length },
        uRow0: { value: wy(lines[0].y) },
        uPitch: { value: pitch },
        uBar: { value: bar },
        uBugA: { value: bugA },
        uBugB: { value: bugB },
        uSheet: { value: new Vector2(SHEET_W / 2, SHEET_H / 2) },
        uDrop: { value: SHEET_DROP },
        uGutter: { value: new Vector4(wx(GUTTER_RIGHT), compact ? 0.045 : 0.034, wx(-0.9), markSize) },
        uCode: { value: new Vector2(wx(CODE_LEFT) - 0.02, wx(CODE_RIGHT) + 0.02) },
        uTime: { value: 0 },
        uLens: { value: new Vector4(0, 0, LENS_Z, glassR) },
        uRim: { value: RIM * lensK },
        uCast: { value: CAST },
        uHandleA: { value: new Vector4(0, 0, 0, HANDLE_R * lensK) },
        uHandleB: { value: new Vector3() },
        uCard: { value: new Vector4(0, 0, 0, 0) },
        uCardSize: { value: new Vector4((CARD_W / 2) * cardK, (CARD_H / 2) * cardK, CARD_H * 0.22 * cardK, 0) },
        uInk: { value: new Color("#1c1c1c") },
        uSoft: { value: new Color("#7a7a7a") },
        uNumber: { value: new Color("#a2a2a2") },
        uOrange: { value: ORANGE.clone() },
        uGlow: { value: new Color("#ff9d74") },
        uBand: { value: new Color("#dcdcdc") },
        uDesk: { value: new Color("#ffffff") },
        uDropTone: { value: new Color("#9c9c9c") },
        uShade: { value: new Color("#bdbdbd") },
    };

    const scene = new Scene();
    scene.add(new AmbientLight(0xffffff, 1.15));
    const key = new DirectionalLight(0xffffff, 2.4);
    key.position.set(-2, 3, 4);
    scene.add(key);

    // The desk and the sheet on it: one plane, drawn by the page shader.
    const desk = new Mesh(
        keep(new PlaneGeometry(8, 8)),
        own(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: PAGE_FRAGMENT, uniforms })),
    );
    scene.add(desk);

    // The magnifier: the glass, its rim and its handle, moved as one.
    const lens = new Group();
    lens.scale.setScalar(lensK);
    scene.add(lens);
    const glassUniforms = {
        ...uniforms,
        uSee: { value: new Vector2() },
        uOptics: { value: new Vector2(MAG, BARREL) },
        uGlass: { value: new Color("#e2e2e2") },
    };
    const glass = new Mesh(
        keep(new CircleGeometry(GLASS_R, 96)),
        own(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: GLASS_FRAGMENT, uniforms: glassUniforms })),
    );
    lens.add(glass);
    const rimMat = own(new MeshLambertMaterial({ color: "#363636" }));
    const rim = new Mesh(keep(new TorusGeometry(GLASS_R + RIM * 0.4, RIM, 16, 112)), rimMat);
    lens.add(rim);

    // The handle: a collar where it meets the rim, then the grip, rising toward the viewer.
    const handleDir = new Vector3(
        Math.cos(HANDLE_ANGLE) * Math.cos(HANDLE_RISE),
        Math.sin(HANDLE_ANGLE) * Math.cos(HANDLE_RISE),
        Math.sin(HANDLE_RISE),
    );
    const handleBase = new Vector3(Math.cos(HANDLE_ANGLE), Math.sin(HANDLE_ANGLE), 0).multiplyScalar(GLASS_R + RIM * 1.2);
    const along = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), handleDir);
    const collar = new Mesh(
        keep(new CylinderGeometry(HANDLE_R * 1.25, HANDLE_R * 1.25, COLLAR_LEN, 24)),
        own(new MeshLambertMaterial({ color: "#9a9a9a" })),
    );
    collar.quaternion.copy(along);
    collar.position.copy(handleBase).addScaledVector(handleDir, COLLAR_LEN / 2);
    lens.add(collar);
    const grip = new Mesh(keep(new CapsuleGeometry(HANDLE_R, HANDLE_LEN, 8, 24)), own(new MeshLambertMaterial({ color: "#2c2c2c" })));
    grip.quaternion.copy(along);
    grip.position.copy(handleBase).addScaledVector(handleDir, COLLAR_LEN + HANDLE_LEN / 2 + HANDLE_R * 0.6);
    lens.add(grip);
    const handleTip = handleBase.clone().addScaledVector(handleDir, COLLAR_LEN + HANDLE_LEN + HANDLE_R);

    // The pull request: a slab in ink, an orange badge with a paper check, two lines of
    // title knocked out to paper.
    const card = new Group();
    card.scale.setScalar(cardK);
    card.visible = false;
    scene.add(card);
    const cardFront = CARD_DEPTH + BEVEL + 0.002;
    const paper = own(new MeshBasicMaterial({ color: PAPER }));
    card.add(
        new Mesh(
            keep(
                new ExtrudeGeometry(roundedRect(CARD_W, CARD_H, CARD_H * 0.22), {
                    depth: CARD_DEPTH,
                    bevelEnabled: true,
                    bevelThickness: BEVEL,
                    bevelSize: BEVEL,
                    bevelSegments: 2,
                    curveSegments: 12,
                }),
            ),
            [own(new MeshBasicMaterial({ color: FACE })), own(new MeshBasicMaterial({ color: WALL }))],
        ),
    );
    const badgeR = CARD_H * 0.3;
    const badgeX = -CARD_W / 2 + CARD_H * 0.17 + badgeR;
    const badge = new Mesh(keep(new CircleGeometry(badgeR, 40)), own(new MeshBasicMaterial({ color: ORANGE })));
    badge.position.set(badgeX, 0, cardFront);
    card.add(badge);
    // The check: two strokes, short then long.
    const stroke = badgeR * 0.26;
    const checkPts = [new Vector2(-0.5, 0.02), new Vector2(-0.12, -0.36), new Vector2(0.52, 0.36)].map((v) =>
        v.multiplyScalar(badgeR),
    );
    for (let k = 0; k < 2; k++) {
        const a = checkPts[k];
        const b = checkPts[k + 1];
        const len = a.distanceTo(b) + stroke;
        const seg = new Mesh(keep(new PlaneGeometry(len, stroke)), paper);
        seg.position.set(badgeX + (a.x + b.x) / 2, (a.y + b.y) / 2, cardFront + 0.002);
        seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
        card.add(seg);
    }
    const textX = badgeX + badgeR + CARD_H * 0.2;
    const lineH = CARD_H * 0.16;
    [
        { w: CARD_W * 0.5, y: CARD_H * 0.15 },
        { w: CARD_W * 0.3, y: -CARD_H * 0.15 },
    ].forEach(({ w, y }) => {
        const line = new Mesh(keep(new ShapeGeometry(roundedRect(w, lineH, lineH / 2))), paper);
        line.position.set(textX + w / 2, y, cardFront);
        card.add(line);
    });

    let pipeline: PrintPipeline | null = null;
    let camera: PerspectiveCamera | null = null;
    const target = new Vector3();
    const see = new Vector3();
    const tmp = new Vector3();

    let last = -1;
    let story = -1;

    // What the camera keeps in frame: the sheet and a margin, as half extents.
    const halfW = SHEET_W / 2 + 0.1;
    const halfH = SHEET_H / 2 + 0.07;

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
            uniforms.uTime.value = timeSec;

            // Framing: the sheet fits the plate's shape under the labels' band, whichever
            // side binds, centred in the space left.
            const tanV = Math.tan(((FOV / 2) * Math.PI) / 180);
            const tanH = tanV * camera.aspect;
            const dist = Math.max(halfH / (tanV * (1 - TOP_ROOM)), halfW / tanH) * 1.02;
            target.set(0, dist * tanV * TOP_ROOM, 0);
            // Nearly square on, from a little below and to the right, so the lens's height
            // over the page shows; drifting a touch as the page is read.
            const azimuth = lerp(0.07, 0.04, smooth(story));
            const elevation = lerp(-0.1, -0.07, smooth(story));
            camera.position.set(
                target.x + dist * Math.cos(elevation) * Math.sin(azimuth),
                target.y + dist * Math.sin(elevation),
                target.z + dist * Math.cos(elevation) * Math.cos(azimuth),
            );
            camera.lookAt(target);

            // The bugs.
            for (let i = 0; i < BUGS; i++) {
                bugA[i].w = bugHeat(story, i, BUGS);
                bugB[i].x = bugInk(story, i, BUGS);
            }

            // The lens: placed so the middle of the glass sees lensAt's page point, hovering
            // (a hand holds it) a touch.
            const at = lensAt(story);
            see.set(wx(at.x) + 0.004 * Math.sin(timeSec * 0.9), wy(at.y) + 0.004 * Math.cos(timeSec * 0.7), 0);
            const z = LENS_Z + 0.008 * Math.sin(timeSec * 1.2);
            const cam = camera.position;
            tmp.copy(see).sub(cam).multiplyScalar((cam.z - z) / cam.z).add(cam);
            lens.position.copy(tmp);
            uniforms.uLens.value.set(tmp.x, tmp.y, tmp.z, glassR);
            glassUniforms.uSee.value.set(see.x, see.y);
            uniforms.uHandleA.value.set(
                tmp.x + handleBase.x * lensK,
                tmp.y + handleBase.y * lensK,
                tmp.z + handleBase.z * lensK,
                HANDLE_R * lensK,
            );
            uniforms.uHandleB.value.set(tmp.x + handleTip.x * lensK, tmp.y + handleTip.y * lensK, tmp.z + handleTip.z * lensK);

            // The pull request slides in from past the plate's right edge and settles.
            const pr = prReveal(story);
            card.visible = pr > 0.001;
            const edge = dist * tanH + CARD_W * cardK;
            const cx = lerp(edge, wx(CARD_AT.x), pr);
            const cy = wy(CARD_AT.y);
            const cz = CARD_Z + 0.22 * (1 - pr);
            const turn = lerp(-0.22, -0.035, pr);
            card.position.set(cx, cy, cz);
            card.rotation.set(0.12 * (1 - pr), -0.2 * (1 - pr), turn);
            uniforms.uCard.value.set(cx, cy, cz, turn);
            uniforms.uCardSize.value.w = card.visible ? 1 : 0;

            pipeline.render(scene, camera);
        },

        dispose() {
            for (const g of geometries) g.dispose();
            for (const mat of materials) mat.dispose();
            tokens.dispose();
            scene.clear();
            pipeline = null;
            camera = null;
        },
    };
}
