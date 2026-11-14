import {
    LinearFilter,
    LinearMipmapLinearFilter,
    Mesh,
    OrthographicCamera,
    PlaneGeometry,
    Scene,
    ShaderMaterial,
    Vector2,
    Vector3,
    WebGLRenderTarget,
    WebGLRenderer,
    type Camera,
    type PerspectiveCamera,
} from "three";

// The print shop's press for 3D. A scene renders to an off-screen plate; a second pass
// screens that plate into halftone dots in two inks (riso blue for the shadows, orange
// for the scene's warm colour), pulls the orange plate slightly out of register, and
// lays both over grained paper. The result should look pulled off a riso, not rendered.
//
// Scenes paint in ink data, not in final colour: how dark a surface is decides the blue
// dots, how warm (red over blue) it is decides the orange. White is bare paper.
//
// This module is the only door to three.js's renderer, and it is only ever reached by a
// dynamic import() from SceneCanvas, so none of it is in the page's first load.

export type PrintPipeline = {
    render(scene: Scene, camera: Camera): void;
    setSize(w: number, h: number): void;
    dispose(): void;
};

/** A printed 3D centrepiece. `update` advances the scene and renders it through the
 *  pipeline it was mounted on. */
export type PrintScene = {
    mount(p: PrintPipeline, size: { w: number; h: number }): void;
    update(progress: number, timeSec: number): void;
    dispose(): void;
};

/** The press settings (the shader's uniforms), shared by every scene. */
export const PRINT = {
    paper: "#f8ecdf",
    inkA: "#2a3cc0",
    inkB: "#ff5b2e",
    ink: "#171514",
    /** Halftone cell, CSS px. */
    cell: 6.0,
    /** How far the orange plate sits off the blue one, CSS px. */
    misregister: [2.0, 1.5] as const,
    grain: 0.08,
};

/** The scene plate is drawn at this fraction of the canvas's pixels; it is only ever
 *  read a halftone cell at a time, so full resolution would be wasted. */
const PLATE_SCALE = 0.5;

/** A hex colour as raw sRGB, uploaded as is: the screen pass writes straight to the
 *  canvas with no colour management, so #f8ecdf on the uniform is #f8ecdf on screen. */
function srgb(hex: string): Vector3 {
    const n = parseInt(hex.slice(1), 16);
    return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;

uniform sampler2D tScene;
uniform vec2 uResolution;   // drawing buffer, device px
uniform float uDpr;         // device px per CSS px
uniform float uLod;         // the plate's mip level that averages about one cell

uniform vec3 uPaper;
uniform vec3 uInkA;         // riso blue: shadows
uniform vec3 uInkB;         // fluorescent orange: warm colour
uniform vec3 uInk;          // the shop's black: specks in the stock
uniform float uCell;        // CSS px
uniform vec2 uMisregister;  // CSS px
uniform float uGrain;

varying vec2 vUv;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// The plate holds linear light; inks respond to how dark a surface looks.
vec3 toSrgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Ink coverage (0..1) the scene asks for around device-px point p, averaged over about
// one cell by the plate's mipmaps. x: blue, from the tone (the brightest channel, so a
// lit orange surface takes no blue). y: orange, from warmth.
vec2 inks(vec2 p) {
    vec3 c = toSrgb(textureLod(tScene, p / uResolution, uLod).rgb);
    float value = max(c.r, max(c.g, c.b));
    float blue = clamp((1.0 - value - 0.02) / 0.98, 0.0, 1.0);
    float warm = clamp((c.r - c.b) * 1.3 - 0.1, 0.0, 1.0);
    return vec2(blue, warm);
}

mat2 rot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, s, -s, c);
}

// One ink's screen at device-px point p: round dots on a grid turned to angle a, each
// sized by the coverage at its own cell's centre. The four nearest cells are all
// checked, so a heavy dot can grow into its neighbours and solids close up.
float screen(vec2 p, float a, int channel) {
    float cell = uCell * uDpr;
    mat2 toGrid = rot(a);
    mat2 fromGrid = rot(-a);
    vec2 q = (toGrid * p) / cell;
    vec2 base = floor(q - 0.5);
    // A ragged edge, so dots read as ink pressed into paper rather than vector circles.
    float rough = (hash(floor(p)) - 0.5) * 0.9;
    float m = 0.0;
    for (int j = 0; j < 2; j++) {
        for (int i = 0; i < 2; i++) {
            vec2 c = base + vec2(float(i), float(j)) + 0.5;
            vec2 k = inks(fromGrid * (c * cell));
            float cov = channel == 0 ? k.x : k.y;
            // Dot area tracks coverage through the midtones; past ~70% the dots swell
            // to close up into a solid, as real dots do under pressure.
            float r = (0.58 * sqrt(cov) + 0.16 * smoothstep(0.7, 1.0, cov)) * cell;
            float d = length(q - c) * cell + rough;
            m = max(m, (1.0 - smoothstep(r - 0.8, r + 0.8, d)) * step(0.004, cov));
        }
    }
    return m;
}

void main() {
    vec2 p = gl_FragCoord.xy;
    vec2 css = p / uDpr;

    float blue = screen(p, radians(15.0), 0);
    float orange = screen(p - uMisregister * uDpr, radians(75.0), 1);

    // Riso ink never lays perfectly flat: a slow mottle in each drum's coverage.
    blue *= 0.88 + 0.12 * vnoise(css / 46.0);
    orange *= 0.9 + 0.1 * vnoise(css / 38.0 + 11.0);

    // The stock: fibre and tooth, fixed to the page (paper doesn't flicker). Centred on
    // the paper colour, so the plate's stock averages the page's own.
    float g = 0.5 * vnoise(css / 2.5) + 0.3 * vnoise(css / 9.0 + 3.0) + 0.2 * hash(floor(css));
    vec3 col = uPaper * (1.0 - uGrain * (g - 0.5));

    // Inks are translucent and overprint: each multiplies what's under it. Divided by
    // the paper so a full dot on bare stock is exactly the ink's own colour.
    vec3 a = clamp(uInkA / uPaper, 0.0, 1.0);
    vec3 b = clamp(uInkB / uPaper, 0.0, 1.0);
    col *= mix(vec3(1.0), b, orange * 0.96);
    col *= mix(vec3(1.0), a, blue * 0.94);

    // The odd speck of black caught in the stock.
    float speck = step(0.9988, hash(floor(css) + 17.0));
    col = mix(col, uInk, speck * 0.3);

    gl_FragColor = vec4(col, 1.0);
}
`;

export function createPrintPipeline(canvas: HTMLCanvasElement, opts: { dpr: number }): PrintPipeline | null {
    let renderer: WebGLRenderer;
    try {
        renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    } catch {
        return null;
    }
    const dpr = opts.dpr;
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0xffffff, 1);

    // The scene's plate. Mipmapped so the screen pass can read a whole cell's average
    // tone in one lookup: thin geometry then grows and shrinks its dots smoothly as it
    // moves, instead of popping as it crosses a cell's centre.
    const plate = new WebGLRenderTarget(1, 1, {
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: true,
        depthBuffer: true,
    });

    const material = new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        depthTest: false,
        depthWrite: false,
        uniforms: {
            tScene: { value: plate.texture },
            uResolution: { value: new Vector2(1, 1) },
            uDpr: { value: dpr },
            uLod: { value: 0 },
            uPaper: { value: srgb(PRINT.paper) },
            uInkA: { value: srgb(PRINT.inkA) },
            uInkB: { value: srgb(PRINT.inkB) },
            uInk: { value: srgb(PRINT.ink) },
            uCell: { value: PRINT.cell },
            uMisregister: { value: new Vector2(...PRINT.misregister) },
            uGrain: { value: PRINT.grain },
        },
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const press = new Scene();
    press.add(quad);
    const pressCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const buffer = new Vector2();
    let aspect = 1;

    return {
        render(scene, camera) {
            // The pipeline owns the canvas's shape, so it keeps the camera in step with it.
            const persp = camera as PerspectiveCamera;
            if (persp.isPerspectiveCamera && Math.abs(persp.aspect - aspect) > 1e-4) {
                persp.aspect = aspect;
                persp.updateProjectionMatrix();
            }
            renderer.setRenderTarget(plate);
            renderer.clear();
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            renderer.render(press, pressCamera);
        },
        setSize(w, h) {
            const cw = Math.max(1, Math.round(w));
            const ch = Math.max(1, Math.round(h));
            aspect = cw / ch;
            renderer.setSize(cw, ch, false);
            renderer.getDrawingBufferSize(buffer);
            plate.setSize(Math.ceil(buffer.x * PLATE_SCALE), Math.ceil(buffer.y * PLATE_SCALE));
            material.uniforms.uResolution.value.copy(buffer);
            // Plate texels per cell, as a mip level (a touch under, to keep dots crisp).
            material.uniforms.uLod.value = Math.max(0, Math.log2(PRINT.cell * dpr * PLATE_SCALE) - 0.5);
        },
        dispose() {
            plate.dispose();
            quad.geometry.dispose();
            material.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
        },
    };
}
