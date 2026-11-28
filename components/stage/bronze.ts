// components/stage/bronze.ts
// The trident's bronze: polished warm metal with verdigris settled in its hollows, and,
// once healed, gold light running up the flutes of its shaft, the same pattern as the
// opening film (scripts/blender/intro.py). A MeshStandardMaterial extended through
// onBeforeCompile, so it keeps three's full PBR lighting, plus a small procedural
// environment so the metal has something believable to reflect without an HDR download.
//
// Pattern space. The film drew its patterns in the trident's own Blender coordinates
// (Z up). glTF export turns Blender (x, y, z) into (x, z, -y), so in the GLB's local
// space the shaft runs along +Y and the film's atan2(y, x) becomes atan2(-z, x). The
// numbers below (shaft radius 0.33, y from -6.3 to 4.2) are in those units; fitTo()
// reads the geometry's bounds and maps whatever units it has back onto them.
//
// Flute phase. The film's lines are cos(8a + 1.4y) > ~0.8 in the finished trident's
// coordinates, but the shaft was fluted before it was moved down 1.9 units
// (scripts/trident_model.py), so the modelled valleys sit at cos(8a + 1.4(y + 1.9)).
// The film's gold therefore ran nearer the ridges. `flutePhase` 0 reproduces the film;
// TRIDENT_REFERENCE.valleyPhase (2.66) puts the gold in the modelled valleys. It is a
// uniform, so either can be chosen live.
//
// Crafted detail. public/ocean/trident-detail.glb is the same mesh as trident.glb with a
// proper UV unwrap, and two maps baked against it on GitHub Actions
// (scripts/blender/trident_detail.py, with the relief itself in trident_art.py): a
// tangent-space normal map carrying the engraving, chasing and hammer work, and a masks
// texture (R occlusion, G engraved recesses, B worn edges). loadTrident() uses them when
// they load and falls back to the plain trident when they don't; the masks darken and
// roughen the cuts, draw the verdigris into them and polish the edges.
import * as THREE from "three";
import { createWaterUniforms, injectAt, injectWaterFog, withDefaults, type WaterColor, type WaterUniforms } from "./water";

/** The trident in the film's units (Blender units, glTF Y-up). */
export const TRIDENT_REFERENCE = {
    /** The pommel's spike and the centre blade's tip. */
    minY: -9.55,
    maxY: 10.0,
    /** The fluted shaft: everything thinner than this, between these heights. */
    shaftRadius: 0.33,
    shaftMinY: -6.3,
    shaftMaxY: 4.2,
    /** uFill at which no line is lit, and at which the whole shaft is. */
    fillEmpty: -7.0,
    fillFull: 4.5,
    /** Puts the gold in the modelled flute valleys rather than the film's phase. */
    valleyPhase: 1.4 * 1.9,
} as const;

export type BronzeOptions = {
    /** Polished bronze (the metal's reflectance). */
    color: THREE.ColorRepresentation;
    /** Verdigris. */
    patinaColor: THREE.ColorRepresentation;
    /** The light in the flutes. */
    gold: THREE.ColorRepresentation;
    roughness: number;
    metalness: number;
    patinaRoughness: number;
    patinaMetalness: number;
    /** 0-1: how much of the surface the verdigris claims (it starts in the hollows). */
    patina: number;
    /** Frequency of the patina's patches, per reference unit (the film used 2.4). */
    patinaScale: number;
    /** uGlow: emission strength of the gold lines (0 until healed; ~4-6 once healed). */
    glow: number;
    /** uFill: reference-space height below which the lines are lit (see setFillProgress). */
    fill: number;
    /** Added to the flute phase: 0 = the film, TRIDENT_REFERENCE.valleyPhase = the valleys. */
    flutePhase: number;
    /** smoothstep range on cos(phase) that draws a line (the film used 0.62-0.96). */
    line: readonly [number, number];
    /** A soft gold glow along the silhouette once whole (the film's edge glow). */
    rim: number;
    /** Strength of the detail normal map (1 as baked; 0 flattens the relief). */
    normalScale: number;
    /** How much the baked occlusion shades what the metal reflects (aoMapIntensity). */
    occlusion: number;
    /** How much the engraved recesses darken and roughen the metal and gather verdigris. */
    recess: number;
    /** How much the worn edges and crowns brighten and smooth. */
    polish: number;
    envMap: THREE.Texture | null;
    envMapIntensity: number;
    side: THREE.Side;
    /** Shared water; private defaults if omitted. */
    water?: WaterUniforms;
};

export const BRONZE_DEFAULTS: Readonly<Omit<BronzeOptions, "water">> = {
    color: "#c9925a",
    patinaColor: "#2e5a4c",
    gold: "#ffc46b",
    roughness: 0.3,
    metalness: 1,
    patinaRoughness: 0.75,
    patinaMetalness: 0.3,
    patina: 0.5,
    patinaScale: 2.4,
    glow: 0,
    fill: TRIDENT_REFERENCE.fillEmpty,
    flutePhase: 0,
    line: [0.62, 0.96],
    rim: 0,
    normalScale: 1,
    occlusion: 1,
    recess: 1,
    polish: 1,
    envMap: null,
    envMapIntensity: 1,
    side: THREE.FrontSide,
};

/** The detail maps' textures (see Bronze.setDetail). */
export type BronzeDetailMaps = {
    normalMap: THREE.Texture | null;
    masks: THREE.Texture | null;
};

export type BronzeUniforms = {
    uFill: { value: number };
    uGlow: { value: number };
    uBzGold: { value: THREE.Color };
    uBzPatinaColor: { value: THREE.Color };
    uBzPatina: { value: number };
    uBzPatinaScale: { value: number };
    uBzPatinaRough: { value: number };
    uBzPatinaMetal: { value: number };
    uBzFlutePhase: { value: number };
    uBzLine: { value: THREE.Vector2 };
    uBzRim: { value: number };
    uBzShaft: { value: THREE.Vector3 };
    uBzRefOrigin: { value: THREE.Vector3 };
    uBzRefInvUnit: { value: number };
    /** Caustics from the surface crawling over the metal (0 deep down). */
    uBzCaustic: { value: number };
    uBzTime: { value: number };
    /** x: recess, y: polish (the masks' strengths). */
    uBzDetail: { value: THREE.Vector2 };
};

const VERT_DECLS = /* glsl */ `
uniform vec3 uBzRefOrigin;
uniform float uBzRefInvUnit;
#ifdef BZ_CAVITY
attribute float aCavity;
#endif
varying vec3 vBzRef;
varying vec3 vBzObjN;
varying float vBzCavity;
varying vec3 vBzWorld;`;

const FRAG_DECLS = /* glsl */ `
uniform float uBzCaustic;
uniform float uBzTime;
varying vec3 vBzWorld;
// Light through a rippling surface: a bright moving web (the tileable caustic iteration).
float bzCaustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}
uniform float uFill;
uniform float uGlow;
uniform vec3 uBzGold;
uniform vec3 uBzPatinaColor;
uniform float uBzPatina;
uniform float uBzPatinaScale;
uniform float uBzPatinaRough;
uniform float uBzPatinaMetal;
uniform float uBzFlutePhase;
uniform vec2 uBzLine;
uniform float uBzRim;
uniform vec3 uBzShaft; // x: radius, y: lowest, z: highest (reference units)
uniform vec2 uBzDetail; // x: recess, y: polish
varying vec3 vBzRef;
varying vec3 vBzObjN;
varying float vBzCavity;
float bzHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float bzNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(bzHash(i), bzHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(bzHash(i + vec3(0.0, 1.0, 0.0)), bzHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(bzHash(i + vec3(0.0, 0.0, 1.0)), bzHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(bzHash(i + vec3(0.0, 1.0, 1.0)), bzHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`;

// Computed once, right after the base colour; the masks are reused by roughness,
// metalness and emission further down main().
const FRAG_MASKS = /* glsl */ `
vec3 bzP = vBzRef;
float bzN1 = bzNoise(bzP * uBzPatinaScale);
float bzN2 = bzNoise(bzP * (uBzPatinaScale * 2.03) + 17.0);
float bzN3 = bzNoise(bzP * (uBzPatinaScale * 4.11) + 41.0);
float bzField = bzN1 * 0.57 + bzN2 * 0.29 + bzN3 * 0.14;
float bzR = length(bzP.xz);
float bzAng = atan(-bzP.z, bzP.x);
float bzOnShaft = (1.0 - smoothstep(uBzShaft.x - 0.03, uBzShaft.x, bzR))
                * smoothstep(uBzShaft.y - 0.1, uBzShaft.y + 0.1, bzP.y)
                * (1.0 - smoothstep(uBzShaft.z - 0.1, uBzShaft.z + 0.1, bzP.y));
// The baked masks (scripts/blender/trident_detail.py), read through three's own aoMap
// slot: r occlusion (1 open), g engraved recesses, b worn edges and crowns.
float bzCavity = vBzCavity;
float bzRecess = 0.0;
float bzEdge = 0.0;
#if defined( BZ_DETAIL ) && defined( USE_AOMAP )
vec3 bzMap = texture2D(aoMap, vAoMapUv).rgb;
// Where one part crowds another the occlusion is deep: the same hollows aCavity finds.
bzCavity = max(bzCavity, smoothstep(0.9, 0.4, bzMap.r));
bzRecess = bzMap.g * uBzDetail.x;
bzEdge = bzMap.b * uBzDetail.y;
#endif
// Verdigris settles where water stands still: the hollows, the engraved cuts and the
// modelled flute valleys, then spreads in noisy patches as uBzPatina rises.
float bzValley = smoothstep(0.2, 0.9, cos(8.0 * bzAng + 1.4 * bzP.y + ${TRIDENT_REFERENCE.valleyPhase.toFixed(4)})) * bzOnShaft;
float bzHollow = clamp(bzCavity + bzValley * 0.5 + bzRecess * 0.8, 0.0, 1.0);
float bzLo = mix(0.82, 0.38, uBzPatina);
float bzPatina = smoothstep(bzLo, bzLo + 0.16, bzField + bzHollow * 0.4) * step(0.001, uBzPatina);
// The gold: the film's lines, antialiased by the cosine's own screen derivative (the
// angle has a seam at -x; its cosine does not).
float bzFlute = cos(8.0 * bzAng + 1.4 * bzP.y + uBzFlutePhase);
float bzAA = fwidth(bzFlute);
float bzLine = smoothstep(uBzLine.x - bzAA, uBzLine.y + bzAA, bzFlute);
// Only the shaft's sides (not the tops of collars where they meet it).
float bzRadial = 1.0 - smoothstep(0.45, 0.75, abs(normalize(vBzObjN).y));
float bzLit = bzLine * bzOnShaft * bzRadial;
float bzFilled = 1.0 - smoothstep(uFill - 0.15, uFill + 0.15, bzP.y);
float bzFront = exp(-(uFill - bzP.y) * (uFill - bzP.y) * 6.0);
// Healed metal: where the gold runs, the verdigris is gone.
bzPatina *= 1.0 - bzLit * bzFilled * step(0.001, uGlow);
diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + 0.24 * bzN3), uBzPatinaColor, bzPatina);
// Grime darkens the cuts (the metal's reflectance, so they read in what it reflects);
// handling brightens the exposed edges.
diffuseColor.rgb *= (1.0 - 0.5 * bzRecess) * (1.0 + 0.25 * bzEdge * (1.0 - bzPatina));`;

const FRAG_ROUGHNESS = /* glsl */ `roughnessFactor = mix(roughnessFactor * (0.85 + 0.3 * bzN2), uBzPatinaRough, bzPatina);
roughnessFactor = clamp(roughnessFactor + 0.22 * bzRecess - 0.1 * bzEdge, 0.05, 1.0);`;
const FRAG_METALNESS = "metalnessFactor = mix(metalnessFactor, uBzPatinaMetal, bzPatina);";
const FRAG_EMISSIVE = /* glsl */ `
// A brighter band rides the front as the fill climbs.
totalEmissiveRadiance += uBzGold * (uGlow * bzLit * (bzFilled + 1.5 * bzFront));
// The rim follows the cast form, not the engraving, so the outline glow stays smooth.
totalEmissiveRadiance += uBzGold * (uBzRim * pow(1.0 - abs(dot(nonPerturbedNormal, normalize(vViewPosition))), 3.0));
// Near the surface, light through the waves crawls over the metal (strongest on what
// faces up, still there on the sides).
if (uBzCaustic > 0.001) {
  vec2 cuv = vec2(vBzWorld.x + vBzWorld.y * 0.35, vBzWorld.z + vBzWorld.y * 0.55) * 0.55;
  float cs = min(bzCaustic(cuv, uBzTime * 0.45), 1.6);
  float up = 0.3 + 0.7 * smoothstep(-0.2, 0.8, normalize(vBzObjN).y);
  totalEmissiveRadiance += vec3(0.62, 0.8, 0.82) * cs * up * uBzCaustic * 0.35;
}`;

function color(c: WaterColor | THREE.ColorRepresentation) {
    return typeof c === "object" && !(c instanceof THREE.Color) ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace) : new THREE.Color(c);
}

export class Bronze {
    readonly material: THREE.MeshStandardMaterial;
    readonly uniforms: BronzeUniforms;
    private normalStrength = 1;

    constructor(options: Partial<BronzeOptions> = {}) {
        const o = withDefaults<BronzeOptions>(BRONZE_DEFAULTS, options);
        const water = o.water ?? createWaterUniforms();
        this.uniforms = {
            uFill: { value: o.fill },
            uGlow: { value: o.glow },
            uBzGold: { value: color(o.gold) },
            uBzPatinaColor: { value: color(o.patinaColor) },
            uBzPatina: { value: o.patina },
            uBzPatinaScale: { value: o.patinaScale },
            uBzPatinaRough: { value: o.patinaRoughness },
            uBzPatinaMetal: { value: o.patinaMetalness },
            uBzFlutePhase: { value: o.flutePhase },
            uBzLine: { value: new THREE.Vector2(o.line[0], o.line[1]) },
            uBzRim: { value: o.rim },
            uBzShaft: { value: new THREE.Vector3(TRIDENT_REFERENCE.shaftRadius, TRIDENT_REFERENCE.shaftMinY, TRIDENT_REFERENCE.shaftMaxY) },
            uBzRefOrigin: { value: new THREE.Vector3() },
            uBzRefInvUnit: { value: 1 },
            uBzCaustic: { value: 0 },
            uBzTime: { value: 0 },
            uBzDetail: { value: new THREE.Vector2(o.recess, o.polish) },
        };
        this.material = new THREE.MeshStandardMaterial({
            color: o.color,
            roughness: o.roughness,
            metalness: o.metalness,
            envMap: o.envMap,
            envMapIntensity: o.envMapIntensity,
            side: o.side,
            aoMapIntensity: o.occlusion,
        });
        this.normalStrength = o.normalScale;
        this.material.name = "stage-bronze";
        const u = this.uniforms;
        this.material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, u);
            injectWaterFog(shader, water);
            let v = shader.vertexShader;
            v = injectAt(v, "#include <common>", VERT_DECLS);
            v = injectAt(v, "#include <beginnormal_vertex>", "vBzObjN = objectNormal;");
            v = injectAt(
                v,
                "#include <begin_vertex>",
                /* glsl */ `vBzRef = (transformed - uBzRefOrigin) * uBzRefInvUnit;
vBzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#ifdef BZ_CAVITY
vBzCavity = aCavity;
#else
vBzCavity = 0.0;
#endif`,
            );
            shader.vertexShader = v;
            let f = shader.fragmentShader;
            f = injectAt(f, "#include <common>", FRAG_DECLS);
            f = injectAt(f, "#include <color_fragment>", FRAG_MASKS);
            f = injectAt(f, "#include <roughnessmap_fragment>", FRAG_ROUGHNESS);
            f = injectAt(f, "#include <metalnessmap_fragment>", FRAG_METALNESS);
            f = injectAt(f, "#include <emissivemap_fragment>", FRAG_EMISSIVE);
            shader.fragmentShader = f;
        };
        this.material.customProgramCacheKey = () => "stage-bronze-2";
    }

    /**
     * Puts the baked detail on: the normal map (tangent space, OpenGL convention) and the
     * masks (R occlusion, G recesses, B edges, sampled in the aoMap slot). They need the
     * UVs they were baked against (public/ocean/trident-detail.glb's), loaded with flipY
     * false as glTF textures are. null takes either off. Recompiles the program once.
     */
    setDetail({ normalMap, masks }: BronzeDetailMaps): this {
        const m = this.material;
        m.normalMap = normalMap;
        m.aoMap = masks;
        this.normalScale = this.normalStrength;
        const defines = (m.defines ??= {});
        if (masks) defines.BZ_DETAIL = "";
        else delete defines.BZ_DETAIL;
        m.needsUpdate = true;
        return this;
    }

    /**
     * Strength of the detail normal map. Its y is stored negated: the GLB carries no
     * tangents, so three builds the tangent frame from the glTF UVs, whose v runs opposite
     * to Blender's, the way the map was baked (GLTFLoader flips it the same way).
     */
    get normalScale() {
        return this.normalStrength;
    }
    set normalScale(s: number) {
        this.normalStrength = s;
        this.material.normalScale.set(s, -s);
    }

    /**
     * Maps the geometry's local space onto the film's reference space from its bounds
     * (height along +Y, axis through the x/z centre), so the patterns land on the same
     * places whatever units the mesh was exported or rescaled in. Assumes Y-up, uniform
     * scale. A no-op for public/ocean/trident.glb, which is already in reference units.
     * Also turns the baked hollows on if the geometry carries aCavity (computeCavity).
     */
    fitTo(geometry: THREE.BufferGeometry): this {
        const hasCavity = geometry.hasAttribute("aCavity");
        const defines = (this.material.defines ??= {});
        if (hasCavity !== ("BZ_CAVITY" in defines)) {
            if (hasCavity) defines.BZ_CAVITY = "";
            else delete defines.BZ_CAVITY;
            this.material.needsUpdate = true;
        }
        geometry.computeBoundingBox();
        const bb = geometry.boundingBox;
        const height = bb ? bb.max.y - bb.min.y : 0;
        if (!bb || !(height > 0)) return this;
        const unit = height / (TRIDENT_REFERENCE.maxY - TRIDENT_REFERENCE.minY);
        this.uniforms.uBzRefInvUnit.value = 1 / unit;
        this.uniforms.uBzRefOrigin.value.set((bb.min.x + bb.max.x) / 2, bb.min.y - TRIDENT_REFERENCE.minY * unit, (bb.min.z + bb.max.z) / 2);
        return this;
    }

    /** The glow's height on the shaft, reference units (uFill). */
    get fill() {
        return this.uniforms.uFill.value;
    }
    set fill(y: number) {
        this.uniforms.uFill.value = y;
    }

    /** Emission strength of the gold (uGlow). */
    get glow() {
        return this.uniforms.uGlow.value;
    }
    set glow(v: number) {
        this.uniforms.uGlow.value = v;
    }

    /** 0: no line lit, 1: the whole shaft (the film's -7 to 4.5 sweep). */
    setFillProgress(t: number) {
        const k = Math.min(1, Math.max(0, t));
        this.uniforms.uFill.value = TRIDENT_REFERENCE.fillEmpty + (TRIDENT_REFERENCE.fillFull - TRIDENT_REFERENCE.fillEmpty) * k;
    }

    setEnvironment(texture: THREE.Texture | null, intensity = this.material.envMapIntensity) {
        this.material.envMap = texture;
        this.material.envMapIntensity = intensity;
        // envMap on/off changes the program's defines.
        this.material.needsUpdate = true;
    }

    /** Frees the material (not the env map, nor the detail maps: dispose those yourself). */
    dispose() {
        this.material.dispose();
    }
}

// ── Hollows ──────────────────────────────────────────────────────────────────────────

/**
 * Bakes how enclosed each vertex is into an `aCavity` attribute (0 open, 1 a deep
 * hollow), where verdigris settles. The trident is built from separate intersecting parts
 * (collars pushed onto the shaft, blades in sockets), so its hollows are where one part
 * crowds another, not creases in a connected surface: a curvature measure can't see them.
 * This is a point-based ambient occlusion instead: every other vertex within `radius` that
 * sits above this vertex's tangent plane blocks it, weighted as a small disk (its share
 * of triangle area) by the usual disk form factor A cos / (pi d^2 + A). Looked up through
 * a spatial grid; then smoothed over the mesh so the patina pools rather than speckles.
 * One-off CPU cost: ~0.12 s for the 6k-vertex trident (Node, this dev machine; budget
 * ~0.2 s on an older laptop CPU). Run it at load, behind the loader, never per frame.
 */
export function computeCavity(geometry: THREE.BufferGeometry, options: { radius?: number; strength?: number; smoothing?: number } = {}): THREE.BufferAttribute {
    const pos = geometry.getAttribute("position");
    const nrm = geometry.getAttribute("normal");
    const n = pos.count;
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const size = bb ? Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) : 1;
    // ~0.5 reference units on the trident: about a collar's reach onto the shaft.
    const radius = options.radius ?? size * 0.025;
    const strength = options.strength ?? 2.2;
    const smoothing = options.smoothing ?? 2;

    // Weld vertices split at seams, so each surface point counts once. Numeric keys
    // (quantised to 1/10000 of the size, offset from the box corner) keep this fast.
    const weld = new Int32Array(n);
    const ids = new Map<number, number>();
    const q = 1e4 / size;
    const ox = bb ? bb.min.x : 0, oy = bb ? bb.min.y : 0, oz = bb ? bb.min.z : 0;
    let m = 0;
    for (let i = 0; i < n; i++) {
        const key = Math.round((pos.getX(i) - ox) * q) + Math.round((pos.getY(i) - oy) * q) * 20011 + Math.round((pos.getZ(i) - oz) * q) * 400440121;
        let id = ids.get(key);
        if (id === undefined) {
            id = m++;
            ids.set(key, id);
        }
        weld[i] = id;
    }
    const P = new Float32Array(m * 3);
    const N = new Float32Array(m * 3);
    const A = new Float32Array(m);
    for (let i = 0; i < n; i++) {
        const w = weld[i] * 3;
        P[w] = pos.getX(i);
        P[w + 1] = pos.getY(i);
        P[w + 2] = pos.getZ(i);
        if (nrm) {
            N[w] += nrm.getX(i);
            N[w + 1] += nrm.getY(i);
            N[w + 2] += nrm.getZ(i);
        }
    }
    const index = geometry.getIndex();
    const corners = index ? index.count : n;
    const at = (k: number) => weld[index ? index.getX(k) : k];
    // Edges (both directions) for the smoothing pass; a third of each triangle's area to
    // each corner; face normals if the mesh has none.
    const from = new Int32Array(corners * 2);
    const to = new Int32Array(corners * 2);
    let e = 0;
    for (let k = 0; k + 2 < corners; k += 3) {
        const a = at(k), b = at(k + 1), c = at(k + 2);
        const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
        const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
        const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
        const third = Math.hypot(fx, fy, fz) / 6;
        for (const v of [a, b, c]) {
            A[v] += third;
            if (!nrm) {
                N[v * 3] += fx;
                N[v * 3 + 1] += fy;
                N[v * 3 + 2] += fz;
            }
        }
        for (const [p, r] of [[a, b], [b, c], [c, a]]) {
            from[e] = p;
            to[e++] = r;
            from[e] = r;
            to[e++] = p;
        }
    }
    for (let v = 0; v < m; v++) {
        const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1;
        N[v * 3] /= l;
        N[v * 3 + 1] /= l;
        N[v * 3 + 2] /= l;
    }

    // A uniform grid of cell = radius: a query only visits the 27 cells around it. Cells
    // are counted from the box corner (at most ~1/0.025 = 40 per axis at the default
    // radius), so a numeric key never collides.
    const cell = (x: number) => Math.floor(x / radius) + 1;
    const span = Math.ceil(size / radius) + 3;
    const ckey = (x: number, y: number, z: number) => x + (y + z * span) * span;
    const grid = new Map<number, number[]>();
    for (let v = 0; v < m; v++) {
        P[v * 3] -= ox;
        P[v * 3 + 1] -= oy;
        P[v * 3 + 2] -= oz;
    }
    for (let v = 0; v < m; v++) {
        const key = ckey(cell(P[v * 3]), cell(P[v * 3 + 1]), cell(P[v * 3 + 2]));
        const list = grid.get(key);
        if (list) list.push(v);
        else grid.set(key, [v]);
    }
    const r2max = radius * radius;
    let h = new Float32Array(m);
    for (let v = 0; v < m; v++) {
        const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2];
        const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
        const cx = cell(px), cy = cell(py), cz = cell(pz);
        let occ = 0;
        for (let i = -1; i <= 1; i++)
            for (let j = -1; j <= 1; j++)
                for (let k = -1; k <= 1; k++) {
                    const list = grid.get(ckey(cx + i, cy + j, cz + k));
                    if (!list) continue;
                    for (const u of list) {
                        const dx = P[u * 3] - px, dy = P[u * 3 + 1] - py, dz = P[u * 3 + 2] - pz;
                        const d2 = dx * dx + dy * dy + dz * dz;
                        if (d2 < 1e-12 || d2 > r2max) continue;
                        const d = Math.sqrt(d2);
                        // Only what rises above the tangent plane encloses; a little margin
                        // keeps a gently curved surface from shading itself.
                        const cos = (dx * nx + dy * ny + dz * nz) / d;
                        if (cos <= 0.15) continue;
                        const fall = 1 - d / radius;
                        occ += ((A[u] * (cos - 0.15)) / 0.85 / (Math.PI * d2 + A[u])) * fall * fall;
                    }
                }
        h[v] = 1 - Math.exp(-occ * strength);
    }
    const cnt = new Float32Array(m);
    for (let k = 0; k < e; k++) cnt[from[k]]++;
    for (let s = 0; s < smoothing; s++) {
        const sum = new Float32Array(m);
        for (let k = 0; k < e; k++) sum[from[k]] += h[to[k]];
        const next = new Float32Array(m);
        for (let v = 0; v < m; v++) next[v] = cnt[v] ? 0.5 * h[v] + 0.5 * (sum[v] / cnt[v]) : h[v];
        h = next;
    }
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = h[weld[i]];
    const attr = new THREE.BufferAttribute(out, 1);
    geometry.setAttribute("aCavity", attr);
    return attr;
}

// ── Environment ──────────────────────────────────────────────────────────────────────

export type EnvironmentOptions = {
    /** Scene-linear colours of the surroundings the metal reflects. */
    nadir: WaterColor;
    horizon: WaterColor;
    zenith: WaterColor;
    /** Snell's window overhead: the whole sky squeezed into a ~97 degree cone. */
    windowColor: THREE.ColorRepresentation;
    /** Its brightness (HDR; it is what puts the bright highlights on the bronze). */
    windowIntensity: number;
    /** PMREM face size; three r187 clamps it to at least 256. */
    size: number;
};

export const ENVIRONMENT_DEFAULTS: Readonly<EnvironmentOptions> = {
    nadir: [0.004, 0.012, 0.017],
    horizon: [0.02, 0.075, 0.09],
    zenith: [0.06, 0.22, 0.26],
    windowColor: "#bfe9f0",
    windowIntensity: 5,
    size: 256,
};

const ENV_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const ENV_FRAG = /* glsl */ `
uniform vec3 uNadir;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uWindow;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(uNadir, uHorizon, smoothstep(-0.8, 0.0, d.y));
  c = mix(c, uZenith, smoothstep(0.0, 0.9, d.y));
  // The window's rim (cos 48.6 deg ~ 0.66) is soft with the surface's ripples; inside,
  // faint radial streaks, the shafts seen from below.
  float a = atan(d.z, d.x);
  float streak = 0.6 + 0.4 * (0.5 + 0.5 * sin(a * 9.0)) * (0.5 + 0.5 * sin(a * 5.0 + 1.3));
  c += uWindow * smoothstep(0.6, 0.74, d.y) * streak;
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * A prefiltered (PMREM) environment from a small procedural scene: dark below, teal
 * around, the bright window of the surface above. Assign `texture` to Bronze (or
 * scene.environment). One-time cost: a cube render plus three's GGX prefilter at 256
 * (256 samples per texel on the sharp levels), tens of ms on an HD 4000; do it while
 * a loader is still showing. Returns null if float targets are not renderable (PMREM
 * needs them); the bronze then relies on direct light alone.
 */
export function createUnderwaterEnvironment(renderer: THREE.WebGLRenderer, options: Partial<EnvironmentOptions> = {}): { texture: THREE.Texture; dispose(): void } | null {
    const ext = renderer.extensions;
    if (!ext.has("EXT_color_buffer_float") && !ext.has("EXT_color_buffer_half_float")) return null;
    const o = withDefaults<EnvironmentOptions>(ENVIRONMENT_DEFAULTS, options);
    const mat = new THREE.ShaderMaterial({
        uniforms: {
            uNadir: { value: color(o.nadir) },
            uHorizon: { value: color(o.horizon) },
            uZenith: { value: color(o.zenith) },
            uWindow: { value: new THREE.Color(o.windowColor).multiplyScalar(o.windowIntensity) },
        },
        vertexShader: ENV_VERT,
        fragmentShader: ENV_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
    });
    const scene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat);
    scene.add(sky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(scene, 0.02, 0.1, 50, { size: o.size });
    pmrem.dispose();
    sky.geometry.dispose();
    mat.dispose();
    return { texture: rt.texture, dispose: () => rt.dispose() };
}

// ── The trident ──────────────────────────────────────────────────────────────────────

/** A map's file, or several to try in order (the first that loads is used); null for none. */
export type DetailMapSource = string | readonly string[] | null;

/** The crafted trident: a GLB and the maps baked against its UVs. */
export type TridentDetail = {
    url: string;
    /** Tangent-space normal map (OpenGL convention, +Y up). */
    normalMap: DetailMapSource;
    /** R occlusion, G engraved recesses, B worn edges. */
    masks: DetailMapSource;
};

/**
 * Baked by scripts/blender/trident_detail.py (1024 px maps). AVIF first: it keeps all
 * three channels at full resolution (4:4:4), where WebP halves two of them, which costs a
 * normal map about half its detail (a 5.7 deg median error against 1.4 deg, measured as
 * three reads them). The WebP copies are for browsers without AVIF.
 */
export const TRIDENT_DETAIL: Readonly<TridentDetail> = {
    url: "/ocean/trident-detail.glb",
    normalMap: ["/ocean/trident-normal.avif", "/ocean/trident-normal.webp"],
    masks: ["/ocean/trident-masks.avif", "/ocean/trident-masks.webp"],
};

/** The plain trident: the same mesh without usable UVs, shaded by the bronze alone. */
export const TRIDENT_PLAIN_URL = "/ocean/trident.glb";

export type TridentOptions = Partial<BronzeOptions> & {
    /**
     * A mesh to load as it is, without detail maps (unless `detail` is also given). Also
     * the fallback when the detailed GLB fails to load. Default TRIDENT_PLAIN_URL.
     */
    url?: string;
    /** The crafted version to try first. Default TRIDENT_DETAIL, unless `url` is given; null for none. */
    detail?: TridentDetail | null;
    /**
     * Bake aCavity for the hollows (~0.1-0.2 s of CPU, once at load). Default: only when
     * there is no masks texture, whose occlusion already finds them.
     */
    cavity?: boolean;
    /**
     * World height to scale the trident to. Default 6: the water, snow and shaft defaults
     * are tuned for a hero ~6 units tall framed from ~10-12 units. At the file's own 19.55
     * units you would frame it from ~35, where the default water leaves under a third of
     * the light and the gold reads olive. null keeps the file's size. Scaling the object
     * is safe: the bronze's patterns live in object space.
     */
    height?: number | null;
};

/**
 * Whether image bitmaps can be trusted here: they decode off the main thread, so the
 * upload is a copy rather than a decode in the middle of a frame. GLTFLoader's own test
 * (older Safari and Firefox ignore the options that keep data images untouched).
 */
function bitmapsWork() {
    if (typeof createImageBitmap === "undefined") return false;
    if (typeof navigator === "undefined") return true;
    const ua = navigator.userAgent;
    const safari = /^((?!chrome|android).)*safari/i.test(ua) ? parseInt(ua.match(/Version\/(\d+)/)?.[1] ?? "-1", 10) : -1;
    const firefox = ua.includes("Firefox") ? parseInt(ua.match(/Firefox\/(\d+)\./)?.[1] ?? "-1", 10) : -1;
    return !(safari >= 0 && safari < 17) && !(firefox >= 0 && firefox < 98);
}

/**
 * Loads a detail map as data, oriented as glTF textures are (flipY false, which is also
 * how an image bitmap comes): the first of its files that loads and decodes, or null.
 */
async function loadDetailMap(source: DetailMapSource): Promise<THREE.Texture | null> {
    const urls = source === null ? [] : typeof source === "string" ? [source] : source;
    for (const url of urls) {
        try {
            const t = bitmapsWork() ? new THREE.Texture(await new THREE.ImageBitmapLoader().loadAsync(url)) : await new THREE.TextureLoader().loadAsync(url);
            t.flipY = false;
            t.colorSpace = THREE.NoColorSpace;
            // Kept sharp on the shaft, which the camera often sees at a grazing angle.
            t.anisotropy = 4;
            t.needsUpdate = true;
            return t;
        } catch (err) {
            console.warn(`[stage] trident detail map ${url} did not load`, err);
        }
    }
    return null;
}

/** Frees a detail map, and its image bitmap (which the garbage collector does not). */
function disposeDetailMap(t: THREE.Texture | null) {
    if (!t) return;
    t.dispose();
    const image: unknown = t.image;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) image.close();
}

/**
 * Loads the trident GLB (one mesh) and dresses it in bronze, fitted to its bounds,
 * standing upright and centred on the origin at `height` units tall. By default the
 * crafted version (TRIDENT_DETAIL): its GLB and maps load together and the promise
 * resolves with everything in place, so nothing recompiles later; a map that fails is
 * left off, and if the detailed GLB itself fails the plain one is used, without maps.
 * The loader is imported on demand, so pulling in Bronze alone stays light.
 */
export async function loadTrident(options: TridentOptions = {}): Promise<{ mesh: THREE.Mesh; bronze: Bronze; dispose(): void }> {
    const { url, detail: detailOption, cavity, height = 6, ...bronzeOptions } = options;
    const detail = detailOption !== undefined ? detailOption : url ? null : TRIDENT_DETAIL;
    const plainUrl = url ?? TRIDENT_PLAIN_URL;
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const loader = new GLTFLoader();
    const maps: Promise<[THREE.Texture | null, THREE.Texture | null]> = detail ? Promise.all([loadDetailMap(detail.normalMap), loadDetailMap(detail.masks)]) : Promise.resolve([null, null]);
    let gltf: Awaited<ReturnType<typeof loader.loadAsync>> | null = null;
    if (detail) {
        try {
            gltf = await loader.loadAsync(detail.url);
        } catch (err) {
            console.warn(`[stage] ${detail.url} failed to load; using ${plainUrl}`, err);
        }
    }
    const detailed = gltf !== null;
    // The maps only fit the UVs they were baked against: the detailed GLB's.
    if (!detailed) {
        void maps.then(([n, m]) => {
            disposeDetailMap(n);
            disposeDetailMap(m);
        });
    }
    let [normalMap, masks]: [THREE.Texture | null, THREE.Texture | null] = detailed ? await maps : [null, null];
    gltf ??= await loader.loadAsync(plainUrl);
    const meshes: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    const mesh = meshes[0];
    if (!mesh) {
        disposeDetailMap(normalMap);
        disposeDetailMap(masks);
        throw new Error(`[stage] no mesh in ${detailed && detail ? detail.url : plainUrl}`);
    }
    if (!mesh.geometry.hasAttribute("uv")) {
        disposeDetailMap(normalMap);
        disposeDetailMap(masks);
        normalMap = masks = null;
    }
    // Keep whatever transform the file gave the node, then stand the mesh on its own.
    gltf.scene.updateMatrixWorld(true);
    mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.removeFromParent();
    const old = mesh.material;
    for (const mat of Array.isArray(old) ? old : [old]) mat.dispose();
    if (cavity ?? !masks) computeCavity(mesh.geometry);
    // Centre the geometry itself (fitTo reads the bounds afterwards, so the patterns stay
    // put), leaving position free for placing the trident.
    if (height !== null) mesh.geometry.center();
    const bronze = new Bronze(bronzeOptions).fitTo(mesh.geometry);
    if (normalMap || masks) bronze.setDetail({ normalMap, masks });
    mesh.material = bronze.material;
    mesh.name = "stage-trident";
    const bb = mesh.geometry.boundingBox; // computed by fitTo
    if (height !== null && bb && bb.max.y > bb.min.y) {
        mesh.position.set(0, 0, 0);
        mesh.quaternion.identity();
        mesh.scale.setScalar(height / (bb.max.y - bb.min.y));
    }
    return {
        mesh,
        bronze,
        dispose: () => {
            mesh.geometry.dispose();
            bronze.dispose();
            disposeDetailMap(normalMap);
            disposeDetailMap(masks);
        },
    };
}
