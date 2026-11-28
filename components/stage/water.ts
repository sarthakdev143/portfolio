// components/stage/water.ts
// The water every stage module sits in. One set of uniforms (shared by reference) and
// one GLSL chunk, so the backdrop, the bronze, the light shafts and the snow all fade
// into exactly the same dark water. Also home to the colour grade the post pass applies,
// so the look is tuned in one place.
//
// Colours here are SCENE-LINEAR (what the renderer writes into the HDR target, before
// the tone curve). The defaults were solved through the inverse of the post pass's ACES
// curve at exposure 1, so on screen the water reads #020a10 looking down, #06202b at the
// horizon and #0e3a46 looking up. To author by screen colour, convert with
// `displayToScene()` from ./post.
import * as THREE from "three";

/** A scene-linear colour: a three.js colour (hex/CSS strings are sRGB-decoded, not
 *  tone-map inverted) or a raw linear [r, g, b] triple. */
export type WaterColor = THREE.ColorRepresentation | readonly [number, number, number];

export type WaterSettings = {
    /** Looking straight down / far below. */
    deep: WaterColor;
    /** At the horizon. */
    body: WaterColor;
    /** Looking straight up, toward the surface. */
    up: WaterColor;
    /** Light scattered toward the sun (added on top of the gradient), pale cyan. */
    glow: WaterColor;
    /** Direction toward the light (normalised on set). */
    lightDir: THREE.Vector3Like;
    /** Fog density per world unit: fraction left after d units is exp(-d * density). */
    density: number;
    /** Extra per-channel extinction on top of the fog (red dies first in water). */
    absorb: readonly [number, number, number];
    /** World y of the surface; only used with depthDim. */
    surfaceY: number;
    /** How fast the whole water darkens as the eye goes deeper below surfaceY (0: off). */
    depthDim: number;
};

export const WATER_DEFAULTS: Readonly<WaterSettings> = {
    deep: [0.00447, 0.01168, 0.01689],
    body: [0.00992, 0.0313, 0.04415],
    up: [0.01807, 0.06101, 0.07841],
    // #bfe9f0 in linear, at ~0.45 strength: enough to brighten the top of frame.
    glow: [0.235, 0.367, 0.392],
    lightDir: { x: 0.12, y: 1, z: -0.35 },
    density: 0.035,
    absorb: [0.55, 0.12, 0.05],
    surfaceY: 20,
    depthDim: 0,
};

export type WaterUniforms = {
    uStageDeep: { value: THREE.Color };
    uStageBody: { value: THREE.Color };
    uStageUp: { value: THREE.Color };
    uStageGlow: { value: THREE.Color };
    uStageLightDir: { value: THREE.Vector3 };
    uStageDensity: { value: number };
    uStageAbsorb: { value: THREE.Vector3 };
    uStageSurfaceY: { value: number };
    uStageDepthDim: { value: number };
};

/** Defaults overlaid with only the options actually given: an explicit `undefined` in a
 *  Partial<> must not erase a default (it would reach a uniform as NaN or 0). */
export function withDefaults<T extends object>(defaults: T, options: Partial<T>): T {
    const out = { ...defaults };
    for (const k of Object.keys(options) as (keyof T)[]) {
        const v = options[k];
        if (v !== undefined) out[k] = v as T[keyof T];
    }
    return out;
}

function setColor(target: THREE.Color, c: WaterColor) {
    if (typeof c === "object" && !(c instanceof THREE.Color)) return target.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
    return target.set(c);
}

export function createWaterUniforms(settings: Partial<WaterSettings> = {}): WaterUniforms {
    const u: WaterUniforms = {
        uStageDeep: { value: new THREE.Color() },
        uStageBody: { value: new THREE.Color() },
        uStageUp: { value: new THREE.Color() },
        uStageGlow: { value: new THREE.Color() },
        uStageLightDir: { value: new THREE.Vector3() },
        uStageDensity: { value: 0 },
        uStageAbsorb: { value: new THREE.Vector3() },
        uStageSurfaceY: { value: 0 },
        uStageDepthDim: { value: 0 },
    };
    setWater(u, withDefaults<WaterSettings>(WATER_DEFAULTS, settings));
    return u;
}

/** Updates the shared uniforms in place (every material holding them sees the change). */
export function setWater(u: WaterUniforms, s: Partial<WaterSettings>) {
    if (s.deep !== undefined) setColor(u.uStageDeep.value, s.deep);
    if (s.body !== undefined) setColor(u.uStageBody.value, s.body);
    if (s.up !== undefined) setColor(u.uStageUp.value, s.up);
    if (s.glow !== undefined) setColor(u.uStageGlow.value, s.glow);
    if (s.lightDir !== undefined) u.uStageLightDir.value.copy(s.lightDir).normalize();
    if (s.density !== undefined) u.uStageDensity.value = s.density;
    if (s.absorb !== undefined) u.uStageAbsorb.value.set(s.absorb[0], s.absorb[1], s.absorb[2]);
    if (s.surfaceY !== undefined) u.uStageSurfaceY.value = s.surfaceY;
    if (s.depthDim !== undefined) u.uStageDepthDim.value = s.depthDim;
}

/**
 * The water's GLSL: uniform declarations plus
 *   stageWaterTint(dir, eyeY)  the colour of open water along a view direction;
 *   stageTransmittance(dist)   how much light survives `dist` units of water;
 *   stageWaterFog(col, wp)     a lit surface at world position wp, seen through the water.
 * Works in vertex and fragment shaders (needs three's built-in `cameraPosition`).
 */
export const WATER_GLSL = /* glsl */ `
// stage water (r3)
uniform vec3 uStageDeep;
uniform vec3 uStageBody;
uniform vec3 uStageUp;
uniform vec3 uStageGlow;
uniform vec3 uStageLightDir;
uniform float uStageDensity;
uniform vec3 uStageAbsorb;
uniform float uStageSurfaceY;
uniform float uStageDepthDim;

vec3 stageWaterTint(vec3 dir, float eyeY) {
  vec3 c = mix(uStageDeep, uStageBody, smoothstep(-0.75, 0.0, dir.y));
  c = mix(c, uStageUp, smoothstep(0.0, 0.85, dir.y));
  // Forward scattering: the water glows toward the light, a wide haze and a tighter core.
  float s = max(dot(dir, uStageLightDir), 0.0);
  float s4 = s * s; s4 *= s4;
  float s32 = s4 * s4; s32 *= s32; s32 *= s32;
  c += uStageGlow * (s4 * 0.35 + s32 * 0.9);
  return c * exp(-max(uStageSurfaceY - eyeY, 0.0) * uStageDepthDim);
}

float stageTransmittance(float dist) {
  return exp(-dist * uStageDensity);
}

vec3 stageWaterFog(vec3 col, vec3 wp) {
  vec3 d = wp - cameraPosition;
  float dist = length(d);
  vec3 dir = d / max(dist, 1e-4);
  col *= exp(-dist * uStageDensity * uStageAbsorb);
  return mix(stageWaterTint(dir, cameraPosition.y), col, stageTransmittance(dist));
}
`;

// ── Patching three's built-in materials ──────────────────────────────────────────────

/**
 * Inserts `code` after (or before) an `#include <...>` anchor. A missing anchor means a
 * three.js upgrade moved the chunk: the patch silently not applying would be a nasty
 * visual bug, so say so in development.
 */
export function injectAt(src: string, anchor: string, code: string, where: "after" | "before" = "after"): string {
    if (!src.includes(anchor)) {
        if (process.env.NODE_ENV !== "production") console.warn(`[stage] shader anchor not found: ${anchor}`);
        return src;
    }
    // A replacer function, so "$" in code is never read as a replacement pattern.
    return src.replace(anchor, () => (where === "after" ? `${anchor}\n${code}` : `${code}\n${anchor}`));
}

type CompileTarget = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };

/**
 * Adds the water fog to a built-in lit material's shader, inside its own
 * onBeforeCompile. Fog is applied right after lighting (opaque_fragment), in linear,
 * before three's tone mapping / colour-space chunks.
 */
export function injectWaterFog(shader: CompileTarget, water: WaterUniforms) {
    Object.assign(shader.uniforms, water);
    shader.vertexShader = injectAt(shader.vertexShader, "#include <common>", "varying vec3 vStageWorld;");
    shader.vertexShader = injectAt(
        shader.vertexShader,
        "#include <project_vertex>",
        /* glsl */ `{
  vec4 stageWp = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
  stageWp = batchingMatrix * stageWp;
  #endif
  #ifdef USE_INSTANCING
  stageWp = instanceMatrix * stageWp;
  #endif
  vStageWorld = (modelMatrix * stageWp).xyz;
}`,
    );
    shader.fragmentShader = injectAt(shader.fragmentShader, "#include <common>", `varying vec3 vStageWorld;\n${WATER_GLSL}`);
    shader.fragmentShader = injectAt(shader.fragmentShader, "#include <opaque_fragment>", "gl_FragColor.rgb = stageWaterFog(gl_FragColor.rgb, vStageWorld);");
}

/** Puts any built-in lit material (Standard, Physical, Lambert, Phong) into the water.
 *  Replaces the material's onBeforeCompile; returns the same material. */
export function applyWaterFog<T extends THREE.Material>(material: T, water: WaterUniforms): T {
    material.onBeforeCompile = (shader) => injectWaterFog(shader, water);
    material.customProgramCacheKey = () => "stage-water-fog";
    return material;
}

// ── The backdrop ─────────────────────────────────────────────────────────────────────

const BACKDROP_VERT = /* glsl */ `
varying vec3 vStageDir;
void main() {
  // A single oversized triangle at the far plane; each corner's view ray, rotated to world.
  vec4 clip = vec4(position.xy, 1.0, 1.0);
  vec4 view = inverse(projectionMatrix) * clip;
  vStageDir = transpose(mat3(viewMatrix)) * (view.xyz / view.w);
  gl_Position = clip;
}`;

const BACKDROP_FRAG = /* glsl */ `
${WATER_GLSL}
varying vec3 vStageDir;
void main() {
  gl_FragColor = vec4(stageWaterTint(normalize(vStageDir), cameraPosition.y), 1.0);
  #include <colorspace_fragment>
}`;

/** A full-screen triangle; shared by the backdrop and the post passes' layout. */
export function fullscreenTriangle(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    return g;
}

/**
 * The open water behind everything, drawn first (one full-screen triangle, no depth),
 * using the same tint as the fog, so distant things dissolve into it without a seam.
 * Add `mesh` to the scene instead of setting scene.background.
 */
export class WaterBackdrop {
    readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

    constructor(water: WaterUniforms) {
        const mat = new THREE.ShaderMaterial({
            uniforms: { ...water },
            vertexShader: BACKDROP_VERT,
            fragmentShader: BACKDROP_FRAG,
            depthTest: false,
            depthWrite: false,
        });
        this.mesh = new THREE.Mesh(fullscreenTriangle(), mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -1000;
        this.mesh.name = "stage-water-backdrop";
    }

    dispose() {
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}

// ── Colour grade (applied by the post pass, after the tone curve) ─────────────────────

export type GradeSettings = {
    /** Multiplier on the darks (a slight teal keeps blacks cold, not grey). */
    shadows: readonly [number, number, number];
    /** Multiplier on the brights (a slight warmth flatters the bronze and gold). */
    highlights: readonly [number, number, number];
    /** 1 = unchanged. */
    saturation: number;
    /** Power around mid-grey; >1 deepens the darks. 1 = unchanged. */
    contrast: number;
};

export const GRADE_DEFAULTS: Readonly<GradeSettings> = {
    shadows: [0.97, 1.0, 1.04],
    highlights: [1.04, 1.0, 0.95],
    saturation: 1.0,
    contrast: 1.05,
};

export type GradeUniforms = {
    uGradeShadows: { value: THREE.Vector3 };
    uGradeHighlights: { value: THREE.Vector3 };
    uGradeSaturation: { value: number };
    uGradeContrast: { value: number };
};

export function createGradeUniforms(settings: Partial<GradeSettings> = {}): GradeUniforms {
    const u: GradeUniforms = {
        uGradeShadows: { value: new THREE.Vector3() },
        uGradeHighlights: { value: new THREE.Vector3() },
        uGradeSaturation: { value: 1 },
        uGradeContrast: { value: 1 },
    };
    setGrade(u, withDefaults<GradeSettings>(GRADE_DEFAULTS, settings));
    return u;
}

export function setGrade(u: GradeUniforms, s: Partial<GradeSettings>) {
    if (s.shadows) u.uGradeShadows.value.set(s.shadows[0], s.shadows[1], s.shadows[2]);
    if (s.highlights) u.uGradeHighlights.value.set(s.highlights[0], s.highlights[1], s.highlights[2]);
    if (s.saturation !== undefined) u.uGradeSaturation.value = s.saturation;
    if (s.contrast !== undefined) u.uGradeContrast.value = s.contrast;
}

/** `vec3 stageGrade(vec3 c)`: display-linear in [0,1] in, the same out. */
export const GRADE_GLSL = /* glsl */ `
uniform vec3 uGradeShadows;
uniform vec3 uGradeHighlights;
uniform float uGradeSaturation;
uniform float uGradeContrast;

vec3 stageGrade(vec3 c) {
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  c *= mix(uGradeShadows, uGradeHighlights, smoothstep(0.02, 0.5, dot(c, LUMA)));
  float l = dot(c, LUMA);
  c = max(mix(vec3(l), c, uGradeSaturation), 0.0);
  // Contrast pivots on mid-grey, so the water's mid-tones hold while the depths deepen.
  c = 0.18 * pow(c / 0.18, vec3(uGradeContrast));
  return clamp(c, 0.0, 1.0);
}
`;
