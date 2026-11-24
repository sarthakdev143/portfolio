// components/morph/stage.ts
// One full-screen WebGL stage for the whole scroll: a swarm of particles that holds a
// shape per scene and flies to the next between them. The look is the site's riso
// print: round dots in blue and fluo orange, multiplied onto the paper so overlapping
// inks darken the way overprinted ink does.
//
// The six shapes are fixed — the name, the four flagships' architectures, the close —
// and the *sequence* is not: which shape sits at which scroll position is read from
// the DOM's order of the [data-scene] sections and travels to the shaders as the
// uOrder uniform. The architecture is bound to the chapter, not to a scroll index.
import * as THREE from "three";
import { ARCH_HEIGHT, ARCH_WIDTH } from "./arch";
import { CAMERA_Z, FORCE } from "./force";
import { NAME_WIDTH, SCENE_COUNT, shapeIndexFor, sceneShapes } from "./scenes";
import { type Shape } from "./shapes";

// ── The pure parts ──────────────────────────────────────────────────────────
// The stage needs WebGL, so the seams that can be tested without it are pure:
// the shapes to attributes, the scroll position to a place in the sequence, and
// the sequence itself, read from the DOM's scene values.

/**
 * The geometry's attributes: one position array and one ink array per shape.
 *
 * The position array is also the "position" attribute three needs to size the
 * draw, so every shape must carry the same number of particles — the draw count
 * comes from it.
 */
export function shapeAttributes(shapes: Shape[]): {
    pos: Float32Array[];
    ink: Float32Array[];
    spin: Float32Array;
} {
    const pos: Float32Array[] = [];
    const ink: Float32Array[] = [];
    for (const s of shapes) {
        pos.push(s.pos);
        ink.push(s.ink);
    }
    // The spin the geometry carries: one shape's, the flag the old vinyl shape
    // needed. Every shape keeps its own; the attribute holds one of them.
    return { pos, ink, spin: shapes.at(0)?.spin ?? new Float32Array(0) };
}

/** GLSL's smoothstep, to the letter: t = clamp((x - e0) / (e1 - e0), 0, 1); t * t * (3 - 2t). */
function smooth(a: number, b: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
}

/**
 * Which position in the sequence the reader is looking at, from the measured bounds.
 *
 * One smoothstep per section: a position moves from the section before the
 * reader's towards the one under them as the section passes the viewport. The
 * disagreement a role change creates lives in the *order*, not in this scalar —
 * this is the scroll to position half of the mapping, and nothing else.
 */
export function sceneForBounds(bounds: number[], y: number, vh: number): number {
    return bounds.reduce((sum, b) => sum + smooth(b - 1.25 * vh, b + 0.3 * vh, y), 0);
}

/**
 * The shape index at each position of the sequence, read from the DOM's scene values.
 *
 * The order is the DOM's: the chapters are re-ordered for the reader's role, so
 * the swarm follows by reading the order the chapters are in. A value the site
 * does not know throws rather than shifting every position after it.
 */
export function orderFromScenes(scenes: readonly string[]): number[] {
    return scenes.map((scene) => {
        if (!scene) throw new Error("a scene section carries no data-scene value");
        return shapeIndexFor(scene);
    });
}

/**
 * The six entries of the order uniform: the order given, padded with the identity order.
 *
 * The page may hold fewer scenes than the stage holds shapes — Task 8's page has
 * one — so the padding is the identity order rather than zeros: a position the
 * page has not filled yet shows its own shape, and not the name.
 *
 * An index that is not a shape's index throws. The shader would read uScale[i]
 * and uOffset[i] out of bounds — undefined behaviour, and silent — so this is
 * where the order says no.
 */
export function paddedOrder(order: readonly number[]): number[] {
    const full: number[] = [];
    for (let i = 0; i < SCENE_COUNT; i++) {
        const given = order[i];
        if (given === undefined) {
            full.push(i);
            continue;
        }
        // Throwing, not clamping: a clamp would hide the bug behind a plausible
        // shape, and this module's habit is to be loud about what it does not
        // know — `shapeIndexFor` throws on a scene it does not know, and
        // `orderFromScenes` throws on an empty value.
        if (!Number.isInteger(given) || given < 0 || given >= SCENE_COUNT) {
            throw new Error(`the order holds ${given}, which is not a shape's index (0..${SCENE_COUNT - 1})`);
        }
        full.push(given);
    }
    return full;
}

/** The camera's field of view, in degrees: the visible world follows from it. */
const FOV = 35;

/**
 * The viewport width where the swarm moves beside the flagship copy instead of above it.
 * Matches Tailwind `lg:` and `app/globals.css`'s flagship desktop grid so the WebGL stage
 * and CSS layout switch at the exact same pixel width.
 */
export const WIDE_MIN_PX = 1024;

/**
 * The visible world at a viewport: the camera's half-height and half-width.
 *
 * The camera looks down the z axis from CAMERA_Z, so the height it sees at
 * z = 0 is its tangent, and the width follows the aspect.
 */
export function viewportHalves(w: number, h: number): { halfW: number; halfH: number } {
    const halfH = Math.tan((FOV * Math.PI) / 360) * CAMERA_Z;
    return { halfW: halfH * (w / h), halfH };
}

/**
 * The six shapes' scales at a viewport: the name fitted to the width, the four
 * projects scaled to the architecture sheet's own box, and the close — which is
 * the name again — at the name's scale.
 */
export function sceneScales(w: number, h: number): number[] {
    const { halfW, halfH } = viewportHalves(w, h);
    const sc: number[] = new Array<number>(SCENE_COUNT).fill(1);
    // The name: fit to the width, the rule that has been tuned for it.
    const name = Math.min(0.82, (2 * halfW * 0.86) / NAME_WIDTH);
    sc[0] = name;
    // The projects: the architecture sheet's own box, so the drawing fills the
    // space the words leave.
    for (let i = 1; i < SCENE_COUNT - 1; i++) {
        sc[i] = Math.min((halfW * 0.92) / ARCH_WIDTH, (2 * halfH * 0.8) / ARCH_HEIGHT);
    }
    // The close is the name, so it is the name's scale.
    sc[SCENE_COUNT - 1] = name;
    return sc;
}

// ── The uniforms ────────────────────────────────────────────────────────────

/** A three uniform: a holder whose `value` three reads every frame. */
type Uniform<T> = { value: T };

/** The render pass's uniforms: where the swarm is, how big it is, and the ink's colours. */
type RenderUniforms = {
    uProgress: Uniform<number>;
    uTime: Uniform<number>;
    uSize: Uniform<number>;
    uPixelRatio: Uniform<number>;
    uScatter: Uniform<number>;
    uTurn: Uniform<THREE.Vector2>;
    uState: Uniform<THREE.Texture | null>;
    uStateSize: Uniform<THREE.Vector2>;
    uOffset: Uniform<THREE.Vector3[]>;
    uScale: Uniform<number[]>;
    uOrder: Uniform<number[]>;
    uBlue: Uniform<THREE.Color>;
    uOrange: Uniform<THREE.Color>;
};

/** The force pass's uniforms: the same swarm's wake, and the cursor's field. */
type ForceUniforms = {
    uProgress: Uniform<number>;
    uTime: Uniform<number>;
    uScatter: Uniform<number>;
    uTurn: Uniform<THREE.Vector2>;
    uOffset: Uniform<THREE.Vector3[]>;
    uScale: Uniform<number[]>;
    uOrder: Uniform<number[]>;
    uStateSize: Uniform<THREE.Vector2>;
    uState: Uniform<THREE.Texture | null>;
    uMouse: Uniform<THREE.Vector2>;
    uMouseOn: Uniform<number>;
    uRadius: Uniform<number>;
    uStrength: Uniform<number>;
    uSwirl: Uniform<number>;
    uSpring: Uniform<number>;
    uDamping: Uniform<number>;
    uCameraZ: Uniform<number>;
};

/** The stage's range of places: the first scene to the last. */
function clampScene(p: number): number {
    return Math.max(0, Math.min(SCENE_COUNT - 1, p));
}

/**
 * What the swarm is showing, and what it is heading for.
 *
 * The value is the progress uniform's own object — the one three reads — so
 * there is one place the swarm's place in the sequence lives: the loop eases
 * this, and a snap moves the value *and* the target, so the next frame cannot
 * ease the swarm back where it was.
 *
 * Pure: no clock, no canvas, no GPU. Everything is clamped to the stage's
 * range of places.
 *
 * The value cannot be set from outside — only eased towards the target, or
 * snapped there — so the two halves cannot drift apart. A snap that moved the
 * progress and not the target would be undone by the next frame, and nothing
 * would say so.
 */
export function createProgress(initial = 0) {
    const uniform = { value: clampScene(initial) };
    let target = uniform.value;
    return {
        /** The uniform three reads: `{ value: number }`. */
        uniform,
        /** Where the swarm is now. */
        get value() {
            return uniform.value;
        },
        /** Where the swarm is heading. */
        get target() {
            return target;
        },
        /** Head for a place; the loop eases the value towards it. */
        setTarget(at: number) {
            target = clampScene(at);
        },
        /** Ease the swarm towards the target — a fraction of the way, this frame. */
        ease(k: number) {
            uniform.value += (target - uniform.value) * k;
        },
        /** Go there at once: the value *and* the target. */
        snap(at: number) {
            uniform.value = clampScene(at);
            target = uniform.value;
        },
    };
}

/**
 * The stage's uniforms, built as one thing so the two passes cannot drift.
 *
 * The force pass reads the same swarm, at the same moment, as the render pass,
 * so it must read the same sequence: `uOrder` here is the *same object* as the
 * render pass's, not a copy. A copy would be a second order, and the force
 * would compute every particle's wake against shape 0 — the name — in all six
 * scenes, and nothing would say so.
 *
 * Pure: no canvas, no renderer, no WebGL context. The values only the GPU can
 * fill — the wake's two textures — are left empty for the stage to give them.
 */
export function stageUniforms(
    progress = createProgress(),
    options: { size?: number; pixelRatio?: number; reducedMotion?: boolean; stateSize?: THREE.Vector2 } = {},
): { uniforms: RenderUniforms; forceUniforms: ForceUniforms } {
    const uniforms: RenderUniforms = {
        uProgress: progress.uniform,
        uTime: { value: 0 },
        uSize: { value: options.size ?? 30 },
        uPixelRatio: { value: options.pixelRatio ?? 1 },
        uScatter: { value: options.reducedMotion ? 0 : 1 },
        uTurn: { value: new THREE.Vector2(0, 0) },
        uState: { value: null },
        uStateSize: { value: options.stateSize ?? new THREE.Vector2(1, 1) },
        uOffset: { value: Array.from({ length: SCENE_COUNT }, () => new THREE.Vector3()) },
        uScale: { value: new Array<number>(SCENE_COUNT).fill(1) },
        // The sequence: which shape sits at which place in it. The identity order
        // until the DOM says otherwise.
        uOrder: { value: paddedOrder([]) },
        uBlue: { value: new THREE.Color("#2a3cc0") },
        uOrange: { value: new THREE.Color("#ff5b2e") },
    };
    const forceUniforms: ForceUniforms = {
        uProgress: uniforms.uProgress,
        uTime: uniforms.uTime,
        uScatter: uniforms.uScatter,
        uTurn: uniforms.uTurn,
        uOffset: uniforms.uOffset,
        uScale: uniforms.uScale,
        // The order, by reference, like the offsets and the scales: the force pass
        // draws the same swarm the render pass does, so it must read the same
        // sequence. Without it the force would compute every particle's wake
        // against shape 0 — the name — in all six scenes, and nothing would say so.
        uOrder: uniforms.uOrder,
        uStateSize: uniforms.uStateSize,
        uState: { value: null },
        uMouse: { value: new THREE.Vector2(99, 99) },
        uMouseOn: { value: 0 },
        uRadius: { value: FORCE.radius },
        uStrength: { value: FORCE.strength },
        uSwirl: { value: FORCE.swirl },
        uSpring: { value: FORCE.spring },
        uDamping: { value: FORCE.damping },
        uCameraZ: { value: CAMERA_Z },
    };
    return { uniforms, forceUniforms };
}

/** Where every particle is, before the cursor touches it. Shared by the render pass
 *  and the force pass, so the force acts on the position that is drawn. */
export const morph = /* glsl */ `
uniform float uProgress;
uniform float uTime;
uniform float uScatter;
uniform vec2 uTurn;
uniform vec3 uOffset[${SCENE_COUNT}];
uniform float uScale[${SCENE_COUNT}];
// The sequence: which shape sits at which place in it. Read from the DOM's order
// of the scene sections, so it is a uniform and not a baked per-vertex index.
uniform int uOrder[${SCENE_COUNT}];
uniform vec2 uStateSize;

attribute vec3 aP0;
attribute vec3 aP1;
attribute vec3 aP2;
attribute vec3 aP3;
attribute vec3 aP4;
attribute vec3 aP5;
attribute float aRand;
attribute float aIndex;

/** Where a particle's wake lives: one texel per particle.
 *  This is the *only* place the mapping from a particle to its texel is written.
 *  The render pass reads a particle's wake with it, and the force pass writes the
 *  wake to the texel it names — so the two passes cannot drift apart. */
vec2 stateUv(float index) {
    float x = mod(index, uStateSize.x);
    float y = floor(index / uStateSize.x);
    return (vec2(x, y) + 0.5) / uStateSize;
}

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }

/** The shape at index i: the name, a flagship's architecture, or the close.
 *  The index is a *shape*, not a place in the sequence — uOrder says which shape
 *  sits at which place — so a shape does not move when the sequence re-orders,
 *  and its scale and its offset stay its own. */
vec3 shapeAt(int i) {
    vec3 p;
    if (i == 0) p = aP0;
    else if (i == 1) p = aP1;
    else if (i == 2) p = aP2;
    else if (i == 3) p = aP3;
    else if (i == 4) p = aP4;
    else p = aP5;
    return p * uScale[i] + uOffset[i];
}

/** The particle's place in the world: the morph, the flight, the breath, the turn.
 *  \`scale\` is the size of the scene it is in — the force's radius is relative to it. */
vec3 morphPosition(out float scale, out int seg, out float t, out float flight) {
    float pr = clamp(uProgress, 0.0, ${SCENE_COUNT - 1}.0);
    seg = int(min(floor(pr), ${SCENE_COUNT - 2}.0));
    float f = pr - float(seg);
    // Each particle leaves at its own moment, so the shape peels apart and re-forms.
    t = clamp((f - aRand * 0.35) / 0.65, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);

    // The two shapes this particle is between: the ones the order puts at this
    // place in the sequence and the next.
    int from = uOrder[seg];
    int to = uOrder[seg + 1];
    vec3 a = shapeAt(from);
    vec3 b = shapeAt(to);
    vec3 p = mix(a, b, t);

    // In flight: thrown wide, swirled, then pulled into the next form.
    flight = sin(t * 3.14159) * uScatter;
    vec3 n = vec3(
        sin(p.y * 1.3 + uTime * 0.7 + aRand * 6.0),
        sin(p.z * 1.7 + uTime * 0.5 + aRand * 4.0),
        sin(p.x * 1.1 + uTime * 0.6 + aRand * 5.0)
    );
    p += n * flight * 1.6;
    p = rotY(p, flight * (aRand - 0.5) * 1.6);
    p.z += flight * (aRand - 0.5) * 3.0;

    // At rest, a breath (scaled by uScatter so reduced motion stays completely still).
    p += 0.018 * uScatter * vec3(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 30.0), 0.0);

    // The record turns.
    p = rotY(p, uTurn.y);
    p = rotX(p, uTurn.x);

    // The scale of the shapes themselves, so the force's radius follows the shape
    // on screen and not the place it sits at in the sequence.
    scale = mix(uScale[from], uScale[to], t);
    return p;
}
`;

/** The cursor's force, and the spring-damper that carries a particle to it. These two
 *  functions are the mirror of `repulsion` and `integrate` in ./force.ts — the same
 *  operations in the same order, so the test can run both and compare.
 *
 *  GLSL leaves smoothstep *undefined* when edge0 >= edge1, so the falloff below is
 *  written the legal way round — one minus smoothstep(0, radius, dist). It is the
 *  same curve to the last bit: smoothstep's cubic is symmetric about its midpoint,
 *  so f(1 - u) == 1 - f(u). */
const force = /* glsl */ `
/** The force on a particle that rests at base and has been carried to base + offset.
 *  The field is read where the particle *is*, not where it rests: the shove weakens as
 *  the particle moves out of the cursor's reach and the direction turns with it, so the
 *  disturbance reads as a vortex and not as a hole punched in the shape. */
vec2 forceTarget(vec2 base, vec2 offset, float pz, vec2 m, float radius, float strength, float swirl, float cameraZ) {
    vec2 p = base + offset;
    vec2 d = p - m;
    float dist = max(length(d), 0.0001);
    if (dist > radius) return vec2(0.0, 0.0);
    float fall = 1.0 - smoothstep(0.0, radius, dist);
    float depth = (cameraZ - pz) / cameraZ;
    vec2 radial = (d / dist) * (fall * strength * depth);
    vec2 tangent = (vec2(-d.y, d.x) / dist) * (fall * swirl * depth);
    return radial + tangent;
}

vec4 stepForce(vec4 state, vec2 target, float spring, float damping) {
    vec2 velocity = (state.xy + (target - state.zw) * spring) * damping;
    vec2 offset = state.zw + velocity;
    return vec4(velocity, offset);
}
`;

const vertex = /* glsl */ `
${morph}
uniform float uSize;
uniform float uPixelRatio;
uniform sampler2D uState;

attribute vec3 aInkA;
attribute vec3 aInkB;

varying float vInk;
varying float vAlpha;

/** The ink of the shape at index i: 0 is blue, 1 is orange.
 *  A chain and not an indexed array, because GLSL ES 1.00 forbids indexing an
 *  *attribute* array with a non-constant expression. The order is a uniform, so
 *  inkAt(uOrder[seg]) is allowed — the index arrives as an argument. */
float inkAt(int i) {
    if (i == 0) return aInkA.x;
    if (i == 1) return aInkA.y;
    if (i == 2) return aInkA.z;
    if (i == 3) return aInkB.x;
    if (i == 4) return aInkB.y;
    return aInkB.z;
}

void main() {
    float scale; int seg; float t; float flight;
    vec3 p = morphPosition(scale, seg, t, flight);
    // The cursor is a force on the system, not a push on a decoration: the wake was
    // integrated on the GPU, and here it is only read.
    //
    // textureLod, and not texture2DLod: three compiles every ShaderMaterial as
    // GLSL ES 3.00, where texture2DLod does not exist and the vertex prefix
    // defines no such name. (texture2D is fine — three defines it as texture.)
    p.xy += textureLod(uState, stateUv(aIndex), 0.0).zw;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aRand * 0.9) / -mv.z;

    // The ink follows the order too: the shape on screen brings its own ink.
    vInk = mix(inkAt(uOrder[seg]), inkAt(uOrder[seg + 1]), t);
    vAlpha = 0.72 - flight * 0.2;
}
`;

const fragment = /* glsl */ `
uniform vec3 uBlue;
uniform vec3 uOrange;
varying float vInk;
varying float vAlpha;

void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.36, r) * vAlpha;
    vec3 ink = mix(uBlue, uOrange, step(0.5, vInk));
    // Multiplied onto the paper: white is "no ink".
    gl_FragColor = vec4(mix(vec3(1.0), ink, a), 1.0);
}
`;

/** The force pass: the same particle, drawn as a single texel of the wake buffer. */
const forceVertex = /* glsl */ `
${morph}

varying vec3 vBase;
varying float vScale;
varying vec2 vCell;

void main() {
    float scale; int seg; float t; float flight;
    vec3 p = morphPosition(scale, seg, t, flight);
    vBase = p;
    vScale = scale;
    // One particle per texel of the wake buffer, and the texel it is named by the
    // same stateUv the render pass reads it with.
    vCell = stateUv(aIndex);
    gl_Position = vec4(vCell * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = 1.0;
}
`;

const forceFragment = /* glsl */ `
${force}
uniform sampler2D uState;
uniform vec2 uMouse;
uniform float uMouseOn;
uniform float uRadius;
uniform float uStrength;
uniform float uSwirl;
uniform float uSpring;
uniform float uDamping;
uniform float uCameraZ;

varying vec3 vBase;
varying float vScale;
varying vec2 vCell;

void main() {
    // This particle's own wake, named by the same stateUv the render pass reads
    // it with — so the two passes cannot read each other's particles.
    vec4 state = texture2D(uState, vCell);
    // The radius is relative to the scene the particle is in, so the disturbance is
    // the same size on the name as it is on a diagram.
    float radius = uRadius * vScale;
    // The force acts on where the particle *is*, not on where it would rest: the field
    // is sampled at the base plus the wake's own offset.
    vec2 target = forceTarget(vBase.xy, state.zw, vBase.z, uMouse, radius, uStrength, uSwirl, uCameraZ) * uMouseOn;
    gl_FragColor = stepForce(state, target, uSpring, uDamping);
}
`;

export type Stage = {
    /** Where the swarm should be: 0 = the name ... 5 = the close. Eased towards. */
    setTarget(p: number): void;
    /** The shape index at each position of the sequence, in DOM order. */
    setSceneOrder(order: number[]): void;
    /** Jump to a position immediately, instead of easing toward it. */
    snapTo(p: number): void;
    dispose(): void;
};

type Options = {
    reducedMotion: boolean;
    fontFamily: string;
    /** Jump straight to the target (screenshots in slow, headless browsers). */
    snap?: boolean;
    /** Optional prebuilt shapes (e.g. from `sceneShapesAsync`) to avoid one long sync build. */
    shapes?: Shape[];
};

const PAPER = new THREE.Color("#f8ecdf");

/** How many particles the stage draws for this viewport. */
export function stageParticleCount(w: number, h: number): number {
    return Math.min(w, h) < 700 ? 10000 : 30000;
}

export function createStage(
    canvas: HTMLCanvasElement,
    { reducedMotion, fontFamily, snap = false, shapes: prebuilt }: Options,
): Stage {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const n = stageParticleCount(window.innerWidth, window.innerHeight);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setClearColor(PAPER, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.75);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.set(0, 0, CAMERA_Z);

    // The six shapes, built once: the name, the four flagships' architectures, the
    // close. What changes later is the sequence — which of them sits where — and
    // that is read from the DOM, not from here.
    const shapes = prebuilt ?? sceneShapes(n, fontFamily);
    const attrs = shapeAttributes(shapes);
    if (attrs.pos.length !== SCENE_COUNT) {
        throw new Error(`the stage needs ${SCENE_COUNT} shapes, not ${attrs.pos.length}`);
    }

    const geo = new THREE.BufferGeometry();
    attrs.pos.forEach((p, i) => geo.setAttribute(`aP${i}`, new THREE.BufferAttribute(p, 3)));
    // three needs a `position` to size the draw; the shader never reads it.
    const first = attrs.pos[0];
    if (!first) throw new Error("the stage needs at least one shape");
    geo.setAttribute("position", new THREE.BufferAttribute(first, 3));
    // The ink: three shapes to an attribute, so the shader can name a shape's ink.
    const inkA = new Float32Array(n * 3);
    const inkB = new Float32Array(n * 3);
    attrs.ink.forEach((shapeInk, s) => {
        const target = s < 3 ? inkA : inkB;
        const slot = s % 3;
        for (let i = 0; i < n; i++) target[i * 3 + slot] = shapeInk[i];
    });
    const rand = new Float32Array(n);
    for (let i = 0; i < n; i++) rand[i] = Math.random();
    geo.setAttribute("aInkA", new THREE.BufferAttribute(inkA, 3));
    geo.setAttribute("aInkB", new THREE.BufferAttribute(inkB, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50); // never cull the swarm

    // ── The wake: one texel per particle, ping-ponged between two buffers ───────
    // Each particle carries a velocity and an offset from the shape it belongs to.
    // The force pass integrates them towards the cursor's field; the render pass
    // reads the offset back and draws the particle where the wake has carried it.
    const STATE_W = 256;
    const STATE_H = Math.ceil(n / STATE_W);
    const stateSize = new THREE.Vector2(STATE_W, STATE_H);
    const makeState = () =>
        new THREE.WebGLRenderTarget(STATE_W, STATE_H, {
            type: THREE.FloatType,
            format: THREE.RGBAFormat,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
            depthBuffer: false,
            stencilBuffer: false,
            generateMipmaps: false,
        });
    let stateRead = makeState();
    let stateWrite = makeState();

    // Each particle's number: the wake buffer is indexed by particle.
    const index = new Float32Array(n);
    for (let i = 0; i < n; i++) index[i] = i;
    geo.setAttribute("aIndex", new THREE.BufferAttribute(index, 1));

    // The stage's uniforms, built as one thing: the force pass reads the same
    // swarm, at the same moment, as the render pass, so the two share the objects.
    const progress = createProgress();
    const { uniforms, forceUniforms } = stageUniforms(progress, {
        size: small ? 35 : 30,
        pixelRatio: dpr,
        reducedMotion,
        stateSize,
    });
    // The wake's textures are the GPU's, and the two passes read different buffers.
    uniforms.uState.value = stateWrite.texture;
    forceUniforms.uState.value = stateRead.texture;

    const forceMaterial = new THREE.ShaderMaterial({
        vertexShader: forceVertex,
        fragmentShader: forceFragment,
        uniforms: forceUniforms,
        transparent: false,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NoBlending,
    });
    const forceScene = new THREE.Scene();
    const forcePoints = new THREE.Points(geo, forceMaterial);
    forcePoints.frustumCulled = false; // the force pass places the particles by hand
    forceScene.add(forcePoints);
    const forceCamera = new THREE.Camera();

    const material = new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        // Multiply: result = ink x paper, so blue over orange prints dark, like overprint.
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.ZeroFactor,
    });
    const points = new THREE.Points(geo, material);
    scene.add(points);

    // The wake starts at rest: zero velocity and zero offset in all four channels
    // (alpha = 0, because state.w holds the vertical particle offset oy).
    renderer.setClearColor(0x000000, 0);
    for (const target of [stateRead, stateWrite]) {
        renderer.setRenderTarget(target);
        renderer.clear();
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(PAPER, 1);

    // The force's GPU resources live and die with the swarm's geometry.
    geo.addEventListener("dispose", () => {
        stateRead.dispose();
        stateWrite.dispose();
        forceMaterial.dispose();
    });

    // ── Layout: where each scene sits, and how big, for this screen ──────────
    const layout = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const { halfW, halfH } = viewportHalves(w, h);
        const wide = w >= WIDE_MIN_PX;
        const off = uniforms.uOffset.value;
        // The scales: the name fitted to the width, the projects to the
        // architecture sheet's own box, the close as the name.
        uniforms.uScale.value = sceneScales(w, h);
        // The name: centred in the upper part, clear of the line under it.
        off[0].set(0, wide ? 0.7 : 1.1, 0);
        // Projects: beside the words on a wide screen, above them on a phone.
        for (let i = 1; i < SCENE_COUNT - 1; i++) {
            off[i].set(wide ? halfW * 0.4 : 0, wide ? 0 : halfH * 0.36, 0);
        }
        // The close: the name again, framed cleanly inside .ending-close-bay above SiteFooter.
        off[SCENE_COUNT - 1].set(0, wide ? halfH * 0.69 : halfH * 0.15, wide ? -4.3 : -1.8);
        // Smaller dots on a small screen: the shapes are smaller, the swarm the same size.
        uniforms.uSize.value = (wide ? 30 : 21) * Math.max(0.75, Math.min(1.15, h / 900));
    };
    layout();
    window.addEventListener("resize", layout);

    // ── Input ────────────────────────────────────────────────────────────────
    const pointer = { x: 0, y: 0, active: false };
    // Run the GPU force ping-pong pass only while the pointer is active or its wake
    // is still settling (~3 s after pointerleave). Mobile touch devices and idle
    // loads skip both force shader compilation and the extra FBO render pass.
    let wakeFrames = 0;
    const onMove = (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
        pointer.active = true;
        wakeFrames = 180;
    };
    const onLeave = () => (pointer.active = false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    // The cursor, in the world: the ray through the pointer, and the z = 0 plane the
    // swarm lives on. The camera leans, so this has to be the camera that is there.
    const raycaster = new THREE.Raycaster();
    const planeZ0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const ndc = new THREE.Vector2();
    const onPlane = new THREE.Vector3();

    // ── Loop ─────────────────────────────────────────────────────────────────
    let raf = 0;
    let last = performance.now();
    const cam = { x: 0, y: 0 };
    const tick = (now: number) => {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const u = uniforms;
        // Under reduced motion the clock stops and scroll progress snaps directly to
        // its target, so every rest state is a genuinely still frame with zero drift.
        const k = snap || reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);
        // The progress's own uniform is the one three reads, so easing it is the
        // swarm moving: there is no second copy to fall out of step.
        progress.ease(k);

        // A slow drift, and the camera leans with the mouse: the shapes are 3D.
        if (!reducedMotion) {
            u.uTime.value += dt;
            cam.x += ((pointer.active ? pointer.x : 0) * 0.9 - cam.x) * k * 0.6;
            cam.y += ((pointer.active ? pointer.y : 0) * 0.6 - cam.y) * k * 0.6;
            camera.position.x = cam.x;
            camera.position.y = cam.y;
            camera.lookAt(0, 0, 0);
            u.uTurn.value.set(Math.sin(u.uTime.value * 0.25) * 0.12, Math.sin(u.uTime.value * 0.19) * 0.05);
        }
        camera.updateMatrixWorld();

        // The mouse, on the z = 0 plane, through the camera that is actually there.
        // Disabled under reduced motion so the scene remains a calm still.
        if (!reducedMotion && pointer.active) {
            ndc.set(pointer.x, pointer.y);
            raycaster.setFromCamera(ndc, camera);
            if (raycaster.ray.intersectPlane(planeZ0, onPlane)) forceUniforms.uMouse.value.set(onPlane.x, onPlane.y);
            else forceUniforms.uMouse.value.set(99, 99);
        } else {
            forceUniforms.uMouse.value.set(99, 99);
        }
        forceUniforms.uMouseOn.value = reducedMotion
            ? 0
            : forceUniforms.uMouseOn.value + ((pointer.active ? 1 : 0) - forceUniforms.uMouseOn.value) * k;

        // The force: the wake is integrated on the GPU, one texel per particle, and
        // the swarm is then drawn with it. Under reduced motion or while the wake is
        // completely at rest (including all touch devices), the force pass is skipped.
        const runForce = !reducedMotion && (pointer.active || wakeFrames > 0);
        if (runForce) {
            if (!pointer.active) wakeFrames--;
            forceUniforms.uState.value = stateRead.texture;
            uniforms.uState.value = stateWrite.texture;
            renderer.autoClear = false;
            renderer.setRenderTarget(stateWrite);
            renderer.render(forceScene, forceCamera);
            renderer.setRenderTarget(null);
            renderer.autoClear = true;
        }

        renderer.render(scene, camera);

        if (runForce) {
            // Next frame reads what this one wrote.
            const swap = stateRead;
            stateRead = stateWrite;
            stateWrite = swap;
        }

        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return {
        setTarget(p) {
            progress.setTarget(p);
        },
        setSceneOrder(order) {
            // The uniform always holds six entries: the order given, padded.
            uniforms.uOrder.value = paddedOrder(order);
        },
        snapTo(p) {
            // Both the progress and the target: the loop eases the progress towards
            // the target every frame, so a progress set on its own would be undone
            // on the next frame and the swarm would ease back where it was.
            progress.snap(p);
        },
        dispose() {
            cancelAnimationFrame(raf);
            window.removeEventListener("resize", layout);
            window.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerleave", onLeave);
            geo.dispose();
            material.dispose();
            renderer.dispose();
        },
    };
}
