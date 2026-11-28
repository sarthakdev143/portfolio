// components/stage/post.ts
// The lens and the film stock. The scene renders into an HDR (half-float) target; bright
// light is lifted out at a quarter of the resolution and blurred with a dual-filter
// (Kawase-style) pyramid; one full-screen composite then adds the bloom, applies
// exposure, a filmic tone curve, the shared colour grade, a touch of lateral chromatic
// aberration toward the edges, the vignette, and fine animated grain.
//
// Full-resolution work beyond the main render: exactly one pass (the composite). The
// bloom pyramid runs at 1/4, 1/8 (and 1/16) resolution: about 0.15 of a full pass in
// pixels across all its draws.
//
// Without renderable float targets the scene goes to an 8-bit sRGB target instead
// (never linear 8-bit: the whole #020a10-#06202b range would fall in ~3 code values).
// Highlights then clip at 1, so the bloom threshold drops and the tone curve is rescaled
// to keep white at white.
import * as THREE from "three";
import { createGradeUniforms, fullscreenTriangle, GRADE_GLSL, type GradeUniforms } from "./water";

export type ToneMap = "aces" | "agx";

export type PostSettings = {
    /** Scene-linear multiplier before the tone curve. */
    exposure: number;
    /** ACES (three's fit, with its 1/0.6 pre-scale) keeps bronze, gold and cyan saturated;
     *  AgX is softer and greys them. Changing it recompiles the composite once. */
    toneMapping: ToneMap;
    /** How much bloom is added (energy is normalised across the pyramid). */
    bloomStrength: number;
    /** Scene-linear brightness where bloom starts. Defaults to 0.9 (HDR) / 0.7 (8-bit). */
    bloomThreshold: number;
    /** Width of the soft knee under the threshold (0: hard cut). */
    bloomKnee: number;
    /** 0-1: how much the wider pyramid levels add (tight glow to wide haze). */
    bloomRadius: number;
    /** Vignette depth at the corners, 0-1. */
    vignette: number;
    /** 0-1: light falling from above (top middle brighter, the lower frame quieter). */
    topLight: number;
    /** Scene-linear brightness of the god rays fanning down from above the frame (0: off). */
    shafts: number;
    /** Where above the frame the rays come from, across the frame (0 left, 1 right). */
    shaftX: number;
    /** Grain amplitude in display units (0.03-0.05 reads as fine film grain). */
    grain: number;
    /** Lateral chromatic aberration: red/blue split at the corners, in UV units. */
    aberration: number;
};

export type PostOptions = Partial<PostSettings> & {
    /** Pyramid depth: 3 (1/4, 1/8, 1/16; wider, default) or 2 (1/4, 1/8; cheaper). */
    bloomLevels?: 2 | 3;
    /** MSAA samples on the scene target (0 = off; WebGL2 multisample renderbuffer). */
    samples?: number;
    /** Use the 8-bit path even if float targets work (for testing the fallback, or
     *  a GPU that is slow at RGBA16F). */
    forceLDR?: boolean;
    /** Grade uniforms to share (e.g. tuned elsewhere); created with defaults if omitted. */
    grade?: GradeUniforms;
};

const DEFAULTS: Omit<PostSettings, "bloomThreshold"> = {
    exposure: 1,
    toneMapping: "aces",
    bloomStrength: 0.85,
    bloomKnee: 0.6,
    bloomRadius: 0.75,
    vignette: 0.42,
    topLight: 0,
    shafts: 0,
    shaftX: 0.62,
    grain: 0.035,
    aberration: 0.0035,
};

// ── Shaders ──────────────────────────────────────────────────────────────────────────

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Full res to 1/4: 4 bilinear taps at +-1 source texel cover the 4x4 footprint exactly.
 *  Each tap is thresholded and weighted by 1/(1+luma) (Karis), so a single hot pixel (a
 *  specular glint, a snow speck) can't make the bloom flicker as it moves. */
const PREFILTER_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 bright(vec3 c) {
  c = min(c, vec3(64.0));
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  return c * (max(soft, br - uThreshold) / max(br, 1e-4));
}
void main() {
  vec3 a = bright(texture2D(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
  vec3 b = bright(texture2D(uSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb);
  vec3 c = bright(texture2D(uSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb);
  vec3 d = bright(texture2D(uSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb);
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float wa = 1.0 / (1.0 + dot(a, L));
  float wb = 1.0 / (1.0 + dot(b, L));
  float wc = 1.0 / (1.0 + dot(c, L));
  float wd = 1.0 / (1.0 + dot(d, L));
  gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), 1.0);
}`;

/** Dual-filter downsample: centre x4 plus four diagonal bilinear taps. */
const DOWN_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(uSrc, vUv).rgb * 4.0;
  s += texture2D(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  s += texture2D(uSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  s += texture2D(uSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  s += texture2D(uSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(s * 0.125, 1.0);
}`;

/** Dual-filter upsample (8-tap tent), added onto the next finer level by blending. */
const UP_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uScatter;
varying vec2 vUv;
void main() {
  vec2 h = uTexel * 0.5;
  vec3 s = texture2D(uSrc, vUv + vec2(-2.0 * h.x, 0.0)).rgb;
  s += texture2D(uSrc, vUv + vec2(2.0 * h.x, 0.0)).rgb;
  s += texture2D(uSrc, vUv + vec2(0.0, -2.0 * h.y)).rgb;
  s += texture2D(uSrc, vUv + vec2(0.0, 2.0 * h.y)).rgb;
  s += texture2D(uSrc, vUv + vec2(-h.x, h.y)).rgb * 2.0;
  s += texture2D(uSrc, vUv + vec2(h.x, h.y)).rgb * 2.0;
  s += texture2D(uSrc, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
  s += texture2D(uSrc, vUv + vec2(h.x, -h.y)).rgb * 2.0;
  gl_FragColor = vec4(s / 12.0 * uScatter, 1.0);
}`;

// Tone curves: the same constants as three.js r187's tonemapping_pars_fragment, kept
// here so this pass owns its own exposure and stays in step with displayToScene().
const TONEMAP_GLSL = /* glsl */ `
#if defined(STAGE_AGX)
vec3 stageAgxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 stageToneMap(vec3 c) {
  const mat3 SRGB_TO_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 R2020_TO_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 INSET = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 OUTSET = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  c = INSET * (SRGB_TO_2020 * c);
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.499999, 0.0, 1.0);
  c = OUTSET * stageAgxContrast(c);
  c = pow(max(c, 0.0), vec3(2.2));
  return clamp(R2020_TO_SRGB * c, 0.0, 1.0);
}
#else
vec3 stageToneMap(vec3 c) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c = IN * (c / 0.6);
  vec3 a = c * (c + 0.0245786) - 0.000090537;
  vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081;
  return clamp(OUT * (a / b), 0.0, 1.0);
}
#endif
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uBloomTexel;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uVignette;
uniform float uTopLight;
uniform float uShafts;
uniform float uShaftX;
uniform float uShaftTime;
uniform float uAspect;
uniform float uGrain;
uniform float uAberration;
uniform float uSeed;
varying vec2 vUv;
${TONEMAP_GLSL}
${GRADE_GLSL}
float shaftHash(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}
float shaftNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(shaftHash(i), shaftHash(i + 1.0), f);
}
float stageHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 d = vUv - 0.5;
  // Lateral aberration grows with the square of the radius: nothing at the centre,
  // uAberration at the corners (where |d|^2 = 0.5).
  vec2 ca = d * dot(d, d) * (uAberration * 2.828);
  vec3 c = vec3(texture2D(uScene, vUv - ca).r, texture2D(uScene, vUv).g, texture2D(uScene, vUv + ca).b);
  // A tent over the quarter-res bloom, so it never shows its texels.
  vec2 bt = uBloomTexel * 0.5;
  vec3 bloom = texture2D(uBloom, vUv + vec2(-bt.x, -bt.y)).rgb + texture2D(uBloom, vUv + vec2(bt.x, -bt.y)).rgb
             + texture2D(uBloom, vUv + vec2(-bt.x, bt.y)).rgb + texture2D(uBloom, vUv + vec2(bt.x, bt.y)).rgb;
  c += bloom * (0.25 * uBloomStrength);
  // God rays: shafts fanning down from a point above the frame (the sun through the
  // surface), drifting slowly as the surface moves; strongest high up, gone low down.
  if (uShafts > 0.0) {
    vec2 rv = vec2((vUv.x - uShaftX) * uAspect, vUv.y - 1.9);
    float ang = atan(rv.x, -rv.y);
    float st = uShaftTime;
    float s1 = shaftNoise(ang * 26.0 + st * 0.07);
    float s2 = shaftNoise(ang * 61.0 - st * 0.11 + 7.3);
    float s3 = shaftNoise(ang * 9.0 + st * 0.03 + 2.1);
    float shafts = (smoothstep(0.5, 0.95, s1) * 0.65 + smoothstep(0.6, 0.97, s2) * 0.45) * (0.55 + 0.45 * s3);
    float fall = smoothstep(0.05, 0.95, vUv.y);
    c += vec3(0.62, 0.86, 0.88) * shafts * fall * fall * uShafts;
  }
  // Light from above: brighter toward the top middle, quieter low and toward the sides.
  float tl = smoothstep(-0.15, 1.05, vUv.y) * (1.0 - 0.55 * pow(abs(d.x) * 2.0, 1.5));
  c *= mix(1.0, 0.68 + 0.62 * tl, uTopLight);
  c *= uExposure;
  #ifdef STAGE_LDR_SOURCE
  // The source already clipped at 1: rescale the curve so white stays white.
  c = stageToneMap(c) / max(stageToneMap(vec3(1.0)), vec3(1e-3));
  #else
  c = stageToneMap(c);
  #endif
  c = stageGrade(c);
  float vig = pow(16.0 * vUv.x * vUv.y * (1.0 - vUv.x) * (1.0 - vUv.y), 0.35);
  c *= mix(1.0, vig, uVignette);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  // Grain after encoding, so it is even to the eye. Triangular noise around zero leaves
  // the mean alone; the floor of ~1.5 code values is the dither that keeps the near-black
  // gradients from banding, so it is never scaled away in the darks.
  vec2 fc = gl_FragCoord.xy;
  float n = stageHash(fc + uSeed) + stageHash(fc.yx * 1.37 + uSeed * 1.91) - 1.0;
  float l = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb += n * max(uGrain * (1.0 - 0.6 * l), 1.5 / 255.0);
}`;

// ── The pipeline ─────────────────────────────────────────────────────────────────────

/** True if this renderer can render into half-float colour targets. */
export function supportsHalfFloatTargets(renderer: THREE.WebGLRenderer): boolean {
    const ext = renderer.extensions;
    return ext.has("EXT_color_buffer_float") || ext.has("EXT_color_buffer_half_float");
}

export class PostPipeline {
    /** False when running on the 8-bit fallback. */
    readonly hdr: boolean;
    readonly grade: GradeUniforms;
    private readonly levels: 2 | 3;
    private readonly sceneRT: THREE.WebGLRenderTarget;
    private readonly bloomRT: THREE.WebGLRenderTarget[];
    private readonly tri = fullscreenTriangle();
    private readonly quad: THREE.Mesh;
    private readonly cam = new THREE.Camera();
    private readonly prefilter: THREE.ShaderMaterial;
    private readonly down: THREE.ShaderMaterial;
    private readonly up: THREE.ShaderMaterial;
    private readonly composite: THREE.ShaderMaterial;
    private settings: PostSettings;
    private seed = 0;

    constructor(
        private readonly renderer: THREE.WebGLRenderer,
        options: PostOptions = {},
    ) {
        this.hdr = !options.forceLDR && supportsHalfFloatTargets(renderer);
        this.levels = options.bloomLevels ?? 3;
        this.grade = options.grade ?? createGradeUniforms();
        this.settings = { ...DEFAULTS, bloomThreshold: this.hdr ? 0.9 : 0.7, ...pickSettings(options) };

        const color = this.hdr
            ? { type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace }
            : { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace };
        this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { ...color, depthBuffer: true, stencilBuffer: false, samples: options.samples ?? 0 });
        this.sceneRT.texture.name = "stage-scene";
        this.bloomRT = Array.from({ length: this.levels }, (_, i) => {
            const rt = new THREE.WebGLRenderTarget(1, 1, { ...color, depthBuffer: false, stencilBuffer: false });
            rt.texture.name = `stage-bloom-${i}`;
            return rt;
        });

        const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
            new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
        this.prefilter = pass(PREFILTER_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uKnee: { value: 0.5 } });
        this.down = pass(DOWN_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
        // Added onto the finer level, which already holds its own downsampled light.
        this.up = pass(UP_FRAG, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: 1 } }, { blending: THREE.AdditiveBlending });
        this.composite = pass(COMPOSITE_FRAG, {
            uScene: { value: this.sceneRT.texture },
            uBloom: { value: this.bloomRT[0].texture },
            uBloomTexel: { value: new THREE.Vector2() },
            uBloomStrength: { value: 1 },
            uExposure: { value: 1 },
            uVignette: { value: 0 },
            uTopLight: { value: 0 },
            uShafts: { value: 0 },
            uShaftX: { value: 0.62 },
            uShaftTime: { value: 0 },
            uAspect: { value: 1 },
            uGrain: { value: 0 },
            uAberration: { value: 0 },
            uSeed: { value: 0 },
            ...this.grade,
        });
        this.quad = new THREE.Mesh(this.tri, this.composite);
        this.quad.frustumCulled = false;
        this.set(this.settings);
    }

    /** The scene's render target (for warming programs against the real target). */
    get target(): THREE.WebGLRenderTarget {
        return this.sceneRT;
    }

    /** Changes any setting at runtime (only `toneMapping` costs a recompile). */
    set(next: Partial<PostSettings>) {
        this.settings = { ...this.settings, ...pickSettings(next) };
        const s = this.settings;
        this.prefilter.uniforms.uThreshold.value = s.bloomThreshold;
        this.prefilter.uniforms.uKnee.value = Math.max(1e-3, s.bloomKnee);
        this.up.uniforms.uScatter.value = s.bloomRadius;
        // The pyramid sums d0 + r(d1 + r d2): divide that back out so radius changes the
        // shape of the glow, not its brightness.
        const r = s.bloomRadius;
        const norm = this.levels === 3 ? 1 + r + r * r : 1 + r;
        const u = this.composite.uniforms;
        u.uBloomStrength.value = s.bloomStrength / norm;
        u.uExposure.value = s.exposure;
        u.uVignette.value = s.vignette;
        u.uTopLight.value = s.topLight;
        u.uShafts.value = s.shafts;
        u.uShaftX.value = s.shaftX;
        u.uGrain.value = s.grain;
        u.uAberration.value = s.aberration;
        const defines: Record<string, string> = {};
        if (s.toneMapping === "agx") defines.STAGE_AGX = "";
        if (!this.hdr) defines.STAGE_LDR_SOURCE = "";
        if (Object.keys(defines).join() !== Object.keys(this.composite.defines ?? {}).join()) {
            this.composite.defines = defines;
            this.composite.needsUpdate = true;
        }
    }

    get(): Readonly<PostSettings> {
        return this.settings;
    }

    /** Sizes every target. Pass drawing-buffer pixels (renderer.getDrawingBufferSize),
     *  i.e. after the adaptive render scale. */
    setSize(width: number, height: number) {
        const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
        this.sceneRT.setSize(w, h);
        this.bloomRT.forEach((rt, i) => rt.setSize(Math.max(1, Math.ceil(w / (4 << i))), Math.max(1, Math.ceil(h / (4 << i)))));
        this.composite.uniforms.uBloomTexel.value.set(1 / this.bloomRT[0].width, 1 / this.bloomRT[0].height);
    }

    /** Reads the drawing-buffer size from the renderer and resizes to it. */
    syncSize() {
        const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
        this.setSize(v.x, v.y);
    }

    /** Renders `scene` through the whole chain into `output` (default: the canvas). */
    render(scene: THREE.Object3D, camera: THREE.Camera, output: THREE.WebGLRenderTarget | null = null) {
        const r = this.renderer;
        const autoClear = r.autoClear;
        r.autoClear = true;
        r.setRenderTarget(this.sceneRT);
        r.render(scene, camera);
        // Every pass below overwrites its whole target (or blends onto it on purpose).
        r.autoClear = false;

        const src = this.sceneRT;
        this.draw(this.prefilter, src.texture, 1 / src.width, 1 / src.height, this.bloomRT[0]);
        for (let i = 1; i < this.levels; i++) {
            const from = this.bloomRT[i - 1];
            this.draw(this.down, from.texture, 1 / from.width, 1 / from.height, this.bloomRT[i]);
        }
        for (let i = this.levels - 1; i > 0; i--) {
            const from = this.bloomRT[i];
            this.draw(this.up, from.texture, 1 / from.width, 1 / from.height, this.bloomRT[i - 1]);
        }

        // A new grain pattern each frame; wrapped so the hash input stays small.
        this.seed = (this.seed + 61.7) % 4096;
        this.composite.uniforms.uSeed.value = this.seed;
        this.composite.uniforms.uShaftTime.value = (performance.now() / 1000) % 1000;
        this.composite.uniforms.uAspect.value = src.width / Math.max(1, src.height);
        this.quad.material = this.composite;
        r.setRenderTarget(output);
        r.render(this.quad, this.cam);
        r.autoClear = autoClear;
    }

    private draw(mat: THREE.ShaderMaterial, tex: THREE.Texture, tx: number, ty: number, target: THREE.WebGLRenderTarget) {
        mat.uniforms.uSrc.value = tex;
        mat.uniforms.uTexel.value.set(tx, ty);
        this.quad.material = mat;
        this.renderer.setRenderTarget(target);
        this.renderer.render(this.quad, this.cam);
    }

    dispose() {
        this.sceneRT.dispose();
        for (const rt of this.bloomRT) rt.dispose();
        this.prefilter.dispose();
        this.down.dispose();
        this.up.dispose();
        this.composite.dispose();
        this.tri.dispose();
    }
}

const SETTING_KEYS = ["exposure", "toneMapping", "bloomStrength", "bloomThreshold", "bloomKnee", "bloomRadius", "vignette", "topLight", "shafts", "shaftX", "grain", "aberration"] as const;

/** Only the PostSettings keys that were actually given (options also carries
 *  construction-only fields, and an explicit undefined must not erase a default). */
function pickSettings(o: Partial<PostSettings>): Partial<PostSettings> {
    const out: Record<string, unknown> = {};
    for (const k of SETTING_KEYS) if (o[k] !== undefined) out[k] = o[k];
    return out as Partial<PostSettings>;
}

// ── Authoring by screen colour ───────────────────────────────────────────────────────
// CPU copies of the two tone curves (unclamped, so the solver has a gradient near black)
// and an inverse: give it the colour you want on screen, get the scene-linear value that
// produces it. Use it for dark, low-saturation colours (water, fog, backdrop). Bright
// saturated colours (gold, the shafts' cyan) are outside what a filmic curve can reach
// and blow up; author those as linear colour x intensity instead.

type V3 = [number, number, number];
const mul = (m: readonly number[], v: V3): V3 => [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
];
// Column-major, as GLSL's mat3(col0, col1, col2) above.
const ACES_IN = [0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777];
const ACES_OUT = [1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602];
const SRGB_TO_2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.088, 0.0433, 0.0113, 0.8956];
const R2020_TO_SRGB = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const AGX_IN = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const AGX_OUT = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];

function acesCurve(c: V3): V3 {
    const v = mul(ACES_IN, [c[0] / 0.6, c[1] / 0.6, c[2] / 0.6]);
    const f = (x: number) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
    return mul(ACES_OUT, [f(v[0]), f(v[1]), f(v[2])]);
}

function agxCurve(c: V3): V3 {
    const v = mul(AGX_IN, mul(SRGB_TO_2020, c));
    const f = (x: number) => {
        const t = (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.499999;
        const t2 = t * t, t4 = t2 * t2;
        return 15.5 * t4 * t2 - 40.14 * t4 * t + 31.96 * t4 - 6.868 * t2 * t + 0.4298 * t2 + 0.1191 * t - 0.00232;
    };
    const o = mul(AGX_OUT, [f(v[0]), f(v[1]), f(v[2])]);
    return mul(R2020_TO_SRGB, [Math.sign(o[0]) * Math.abs(o[0]) ** 2.2, Math.sign(o[1]) * Math.abs(o[1]) ** 2.2, Math.sign(o[2]) * Math.abs(o[2]) ** 2.2]);
}

/** The tone curve on the CPU (display-linear out, clamped to [0,1]). */
export function toneMapColor(color: THREE.Color, op: ToneMap = "aces", exposure = 1): THREE.Color {
    const c: V3 = [color.r * exposure, color.g * exposure, color.b * exposure];
    const o = (op === "agx" ? agxCurve : acesCurve)(c);
    return new THREE.Color().setRGB(...(o.map((x) => Math.min(1, Math.max(0, x))) as V3), THREE.LinearSRGBColorSpace);
}

function det3(a: V3, b: V3, c: V3) {
    return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

/**
 * The scene-linear colour that the post pass shows as `color` (an sRGB hex/CSS colour or
 * a THREE.Color) at this exposure and tone curve. A damped Newton solve in log space
 * (the curves couple the channels through their matrices, so a per-channel fixed point
 * diverges on mid teals). Ignores the grade and vignette.
 */
export function displayToScene(color: THREE.ColorRepresentation, options: { toneMapping?: ToneMap; exposure?: number } = {}): THREE.Color {
    const curve = options.toneMapping === "agx" ? agxCurve : acesCurve;
    const exposure = options.exposure ?? 1;
    const target = new THREE.Color(color);
    const t: V3 = [target.r, target.g, target.b];
    const f = (u: V3) => curve([Math.exp(u[0]), Math.exp(u[1]), Math.exp(u[2])]);
    const err = (y: V3) => Math.hypot(t[0] - y[0], t[1] - y[1], t[2] - y[2]);
    let u: V3 = [Math.log(Math.max(t[0], 1e-4)), Math.log(Math.max(t[1], 1e-4)), Math.log(Math.max(t[2], 1e-4))];
    let y = f(u);
    let e = err(y);
    const lo = Math.log(1e-6), hi = Math.log(64);
    for (let it = 0; it < 40 && e > 1e-7; it++) {
        const J: V3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let j = 0; j < 3; j++) {
            const up: V3 = [u[0], u[1], u[2]];
            up[j] += 1e-3;
            const yp = f(up);
            for (let i = 0; i < 3; i++) J[i][j] = (yp[i] - y[i]) / 1e-3;
        }
        const r: V3 = [t[0] - y[0], t[1] - y[1], t[2] - y[2]];
        const D = det3(J[0], J[1], J[2]);
        if (!(Math.abs(D) > 1e-30)) break;
        const col = (k: number): V3[] => J.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)) as V3);
        const step: V3 = [det3(...(col(0) as [V3, V3, V3])) / D, det3(...(col(1) as [V3, V3, V3])) / D, det3(...(col(2) as [V3, V3, V3])) / D];
        let s = 1;
        let moved = false;
        for (let ls = 0; ls < 8; ls++, s *= 0.5) {
            const un: V3 = [0, 1, 2].map((k) => Math.min(hi, Math.max(lo, u[k] + step[k] * s))) as V3;
            const yn = f(un);
            const en = err(yn);
            if (en < e) {
                u = un;
                y = yn;
                e = en;
                moved = true;
                break;
            }
        }
        if (!moved) break;
    }
    return new THREE.Color().setRGB(Math.exp(u[0]) / exposure, Math.exp(u[1]) / exposure, Math.exp(u[2]) / exposure, THREE.LinearSRGBColorSpace);
}
