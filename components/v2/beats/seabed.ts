// components/v2/beats/seabed.ts
// Beat 8, the seabed: rippled sand that the lamp grazes. When the trident drives into it
// (the scene moves the trident; progress says how far along that is), a ring of light
// runs out across the sand and a column of gold light rises from the strike up through
// the water: the signal, sent. The group's origin is the point of impact, on the sand.
import * as THREE from "three";
import { injectWaterFog, type WaterUniforms } from "@/components/stage/water";
import type { BeatObject } from "./tablet";
import { clamp01, clock, easeOut, STRIKE } from "./timing";

/** progress at which the trident meets the sand (shared: poses.ts drives it down to it). */
export { STRIKE };
const T_STRIKE = clock(STRIKE);


export function createSeabed(water: WaterUniforms, envMap: THREE.Texture | null): BeatObject {
    const group = new THREE.Group();
    const uniforms = {
        uRing: { value: -1 }, // the ring's radius (-1: none)
        uRingFade: { value: 0 },
        uTime: { value: 0 },
    };

    // The sand: a large plane, rippled in the vertex shader, standard-lit (the lamp and the
    // cool light skim its ridges), with the impact ring added as light.
    const sandGeo = new THREE.PlaneGeometry(60, 60, 160, 160).rotateX(-Math.PI / 2);
    const sand = new THREE.MeshStandardMaterial({ color: "#7a755f", roughness: 0.94, metalness: 0, envMap, envMapIntensity: 0.45 });
    sand.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        injectWaterFog(shader, water);
        shader.vertexShader = shader.vertexShader
            .replace(
                "#include <common>",
                `#include <common>
varying vec2 vSandPos;
float ridgesS(vec2 p) {
  float bend = sin(p.y * 0.21) * 1.6 + sin(p.y * 0.07 + 1.3) * 3.0;
  float r = sin((p.x + bend) * 1.9);
  return r * r * 0.11 + sin(p.x * 0.55 + p.y * 0.3) * 0.06;
}`,
            )
            .replace(
                "#include <begin_vertex>",
                `#include <begin_vertex>
vSandPos = position.xz;
transformed.y += ridgesS(position.xz);`,
            )
            .replace(
                "#include <beginnormal_vertex>",
                `#include <beginnormal_vertex>
{
  // The ripples' normal, from the height's slope.
  float e = 0.05;
  float hx = ridgesS(position.xz + vec2(e, 0.0)) - ridgesS(position.xz - vec2(e, 0.0));
  float hz = ridgesS(position.xz + vec2(0.0, e)) - ridgesS(position.xz - vec2(0.0, e));
  objectNormal = normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));
}`,
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                "#include <common>",
                `#include <common>
varying vec2 vSandPos;
uniform float uRing;
uniform float uRingFade;
uniform float uTime;`,
            )
            .replace(
                "#include <emissivemap_fragment>",
                `#include <emissivemap_fragment>
// The ring of light running out over the sand, and the glow left at the strike.
float rr = length(vSandPos);
float ring = uRing < 0.0 ? 0.0 : exp(-pow((rr - uRing) / 0.12, 2.0)) * uRingFade;
float spot = uRing < 0.0 ? 0.0 : exp(-rr * rr * 0.9) * 0.9;
totalEmissiveRadiance += vec3(1.0, 0.62, 0.24) * (ring * 4.0 + spot * (0.6 + 0.4 * sin(uTime * 2.3)));`,
            )
            .replace(
                "#include <dithering_fragment>",
                `#include <dithering_fragment>
gl_FragColor.a *= 1.0 - smoothstep(17.0, 29.0, length(vSandPos));`,
            );
    };
    sand.transparent = true;
    sand.customProgramCacheKey = () => "v2-seabed-sand";
    const sandMesh = new THREE.Mesh(sandGeo, sand);
    group.add(sandMesh);

    // The column: light rising from the strike, brightest at the base, fraying upward.
    const colGeo = new THREE.CylinderGeometry(0.32, 0.12, 30, 32, 1, true).translate(0, 15, 0);
    const colMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uRise: { value: 0 }, uTime: { value: 0 }, uStrength: { value: 0 } },
        vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
        fragmentShader: /* glsl */ `
uniform float uRise;
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  // Soft at its edges (it's a beam, not a tube), brightest at the core.
  float edge = pow(abs(dot(vN, vView)), 2.2);
  float h = vUv.y; // 0 at the sand
  float head = smoothstep(uRise, uRise - 0.12, h); // the rising front
  float fray = 0.6 + 0.4 * sin(h * 40.0 - uTime * 6.0 + vUv.x * 12.566);
  float a = edge * head * exp(-h * 3.2) * fray * uStrength;
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.34) * a * 2.4, a);
}`,
    });
    const column = new THREE.Mesh(colGeo, colMat);
    column.frustumCulled = false;
    group.add(column);

    const out = new THREE.Vector3();
    return {
        group,
        update(progress, time) {
            uniforms.uTime.value = time;
            colMat.uniforms.uTime.value = time;
            if (progress <= STRIKE) {
                uniforms.uRing.value = -1;
                colMat.uniforms.uStrength.value = 0;
                column.visible = false;
                return;
            }
            // Since the strike, on the beat's own clock (seconds are this times AUTO). The
            // ring races out from the blow, slowing as it spreads, and fades; the column
            // flares up at once (eased off the top, no kink), rises fast and slows as it
            // climbs, and stays.
            const since = clock(progress) - T_STRIKE;
            uniforms.uRing.value = 0.3 + 3 * easeOut(0, 0.3, since);
            uniforms.uRingFade.value = (1 - clamp01(since / 0.24)) ** 2;
            colMat.uniforms.uRise.value = 0.1 + easeOut(0, 0.5, since);
            colMat.uniforms.uStrength.value = 1 - (1 - clamp01(since / 0.08)) ** 2;
            column.visible = true;
        },
        focus(o) {
            return group.getWorldPosition(o ?? out);
        },
        dispose() {
            sandGeo.dispose();
            sand.dispose();
            colGeo.dispose();
            colMat.dispose();
        },
    };
}
