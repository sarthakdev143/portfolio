// components/ocean/materials.ts
// One set of uniforms for the whole ocean, and a way to put any ordinary material
// "into the water": caustics on what faces up, and the water's fog and colour.
import * as THREE from "three";
import { OCEAN_DECLS, OCEAN_FUNCS } from "./shaders";

export type OceanUniforms = {
    uTime: { value: number };
    uCamPos: { value: THREE.Vector3 };
    uWaterTop: { value: THREE.Color };
    uWaterBot: { value: THREE.Color };
    uShallow: { value: THREE.Color };
    uDensity: { value: number };
    uLight: { value: number };
    uGlow: { value: number };
    uSkyTop: { value: THREE.Color };
    uSkyHor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunCol: { value: THREE.Color };
    uCaustics: { value: number };
};

export function makeOceanUniforms(): OceanUniforms {
    return {
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector3() },
        uWaterTop: { value: new THREE.Color() },
        uWaterBot: { value: new THREE.Color() },
        // The water seen into from above: a deep, clear teal.
        uShallow: { value: new THREE.Color("#0c5a70") },
        uDensity: { value: 0.03 },
        uLight: { value: 1 },
        uGlow: { value: 0 },
        // Blue hour: the sun just down, the horizon still warm.
        uSkyTop: { value: new THREE.Color("#091a2e") },
        uSkyHor: { value: new THREE.Color("#a8765c") },
        uSunDir: { value: new THREE.Vector3(0.45, 0.06, -1).normalize() },
        uSunCol: { value: new THREE.Color("#ffb27a") },
        uCaustics: { value: 1 },
    };
}

export type OceanOpts = {
    /** GLSL run on the vertex in object space (edits \`transformed\`), e.g. a swim. */
    deform?: string;
    /** Extra uniform declarations for the deform code. */
    deformDecls?: string;
    /** Extra uniforms (by reference) for the deform code. */
    uniforms?: Record<string, { value: unknown }>;
    /** How strongly caustics show on this surface (0–1). */
    caustics?: number;
    /** Emissive glow added after the fog has had its say (for bioluminescence). */
    glowAfterFog?: boolean;
};

/** Puts a Lambert/Standard material into the water. Returns the same material. */
export function oceanify<T extends THREE.Material>(mat: T, u: OceanUniforms, opts: OceanOpts = {}): T {
    const caustics = opts.caustics ?? 1;
    mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, u, opts.uniforms ?? {});
        shader.vertexShader = shader.vertexShader
            .replace(
                "#include <common>",
                `#include <common>
uniform float uTime;
${opts.deformDecls ?? ""}
varying vec3 vOceanWp;
varying vec3 vOceanN;`,
            )
            .replace("#include <begin_vertex>", `#include <begin_vertex>\n${opts.deform ?? ""}`)
            .replace(
                "#include <worldpos_vertex>",
                `#include <worldpos_vertex>
{
  vec4 owp = vec4(transformed, 1.0);
  vec3 on = objectNormal;
  #ifdef USE_INSTANCING
  owp = instanceMatrix * owp;
  on = mat3(instanceMatrix) * on;
  #endif
  owp = modelMatrix * owp;
  vOceanWp = owp.xyz;
  vOceanN = normalize(mat3(modelMatrix) * on);
}`,
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                "#include <common>",
                `#include <common>
${OCEAN_DECLS}
varying vec3 vOceanWp;
varying vec3 vOceanN;
${OCEAN_FUNCS}`,
            )
            .replace(
                "#include <opaque_fragment>",
                `#include <opaque_fragment>
{
  vec3 c = gl_FragColor.rgb;
  float up = clamp(vOceanN.y, 0.0, 1.0);
  float deep = exp(min(vOceanWp.y, 0.0) * 0.04);
  c += diffuseColor.rgb * ${caustics.toFixed(2)} * uCaustics * caustic(vOceanWp.xz * 0.09, uTime * 0.32) * up * deep * uLight * 1.4 * step(vOceanWp.y, 0.0);
  ${opts.glowAfterFog ? "vec3 glowAdd = totalEmissiveRadiance; c -= glowAdd;" : ""}
  c = oceanFog(c, vOceanWp);
  ${opts.glowAfterFog ? "c += glowAdd * exp(-length(vOceanWp - uCamPos) * uDensity * 0.6);" : ""}
  gl_FragColor.rgb = c;
}`,
            );
    };
    // Different deform code means a different program.
    mat.customProgramCacheKey = () => `ocean:${caustics}:${opts.glowAfterFog ? 1 : 0}:${opts.deform ?? ""}`;
    return mat;
}

/** A tileable stone texture drawn in code: grain, pits and stains. */
export function stoneTexture(seed = 1, tint = "#8a8577"): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    g.fillStyle = tint;
    g.fillRect(0, 0, size, size);
    const img = g.getImageData(0, 0, size, size);
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    // Value noise at a few scales, tileable.
    const grid = (n: number) => Array.from({ length: n * n }, () => rnd());
    const layers = [8, 16, 32, 64].map((n) => ({ n, g: grid(n) }));
    const sample = (L: { n: number; g: number[] }, x: number, y: number) => {
        const fx = (x / size) * L.n, fy = (y / size) * L.n;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const at = (i: number, j: number) => L.g[((j % L.n) + L.n) % L.n * L.n + (((i % L.n) + L.n) % L.n)];
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
    };
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            let v = 0, a = 0.5, t = 0;
            for (const L of layers) {
                v += sample(L, x, y) * a;
                t += a;
                a *= 0.55;
            }
            v /= t;
            const k = (y * size + x) * 4;
            const m = 0.62 + v * 0.62 + (rnd() - 0.5) * 0.06;
            img.data[k] *= m;
            img.data[k + 1] *= m;
            img.data[k + 2] *= m * 0.97;
        }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;
    return tex;
}
