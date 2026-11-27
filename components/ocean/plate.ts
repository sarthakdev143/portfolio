// components/ocean/plate.ts
// A section's backdrop, rendered offline in Cycles (scripts/plates) and stood up in 3D:
// a grid mesh whose every vertex is pushed out along its pixel's ray to the depth Cycles
// measured. The camera can drift (pointer, bob, the glide between sections) and the
// picture keeps its perspective; live things (the shark, fish, snow) pass in front of it
// and behind it by the ordinary depth buffer.
import * as THREE from "three";

export type PlateMeta = {
    plate: string;
    depth: number;
    cam: [number, number, number];
    look: [number, number, number];
    fov: number;
    aspect: number;
    grid: [number, number];
    far: number;
};

const VERT = /* glsl */ `
attribute float aFar;
attribute float aEdge;
varying vec2 vUv;
varying float vFar;
varying float vEdge;
void main() {
  vUv = uv;
  vFar = aFar;
  vEdge = aEdge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFade;
uniform float uMove;
varying vec2 vUv;
varying float vFar;
varying float vEdge;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  // Leaving the section, the far water dissolves first and the near things last, so
  // the picture seems to fall away into the open water rather than fade as a sheet.
  float a = smoothstep(vFar * 0.82, vFar * 0.82 + 0.18, uFade);
  // Where the depth jumps (an object's outline against the distance), the mesh stretches
  // once the camera has moved off the pose it was rendered from: let those parts go.
  a *= 1.0 - vEdge * smoothstep(0.25, 1.2, uMove);
  if (a < 0.003) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

export class Plate {
    readonly meta: PlateMeta;
    readonly mesh: THREE.Mesh;
    private mat: THREE.ShaderMaterial;
    private camPos: THREE.Vector3;

    private constructor(meta: PlateMeta, depth: Float32Array, tex: THREE.Texture) {
        this.meta = meta;
        const [gw, gh] = meta.grid;
        const cam = new THREE.PerspectiveCamera(meta.fov, meta.aspect, 0.1, 400);
        cam.position.set(...meta.cam);
        cam.lookAt(new THREE.Vector3(...meta.look));
        cam.updateMatrixWorld();
        this.camPos = cam.position.clone();
        const tanY = Math.tan(THREE.MathUtils.degToRad(meta.fov / 2));
        const tanX = tanY * meta.aspect;

        const n = gw * gh;
        const pos = new Float32Array(n * 3);
        const uv = new Float32Array(n * 2);
        const far = new Float32Array(n);
        const edge = new Float32Array(n);
        const p = new THREE.Vector3();
        // Open water reads as open water at any distance; keep its far points under the
        // surface (y = 0), where the sea's own surface would otherwise draw over them.
        const ceiling = -1.5;
        for (let j = 0; j < gh; j++) {
            for (let i = 0; i < gw; i++) {
                const k = j * gw + i;
                const u = i / (gw - 1), v = j / (gh - 1);
                const d = depth[k];
                p.set((u * 2 - 1) * tanX * d, (1 - v * 2) * tanY * d, -d).applyMatrix4(cam.matrixWorld);
                if (p.y > ceiling) p.lerpVectors(this.camPos, p, (this.camPos.y - ceiling) / (this.camPos.y - p.y));
                pos.set([p.x, p.y, p.z], k * 3);
                uv.set([u, 1 - v], k * 2);
                far[k] = Math.min(1, Math.log(Math.max(1, d)) / Math.log(meta.far));
                // How sharply the depth changes here, against the nearer of the two.
                let jump = 0;
                for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ii = i + di, jj = j + dj;
                    if (ii < 0 || jj < 0 || ii >= gw || jj >= gh) continue;
                    const o = depth[jj * gw + ii];
                    jump = Math.max(jump, Math.abs(o - d) / Math.min(o, d));
                }
                edge[k] = THREE.MathUtils.smoothstep(jump, 0.08, 0.3);
            }
        }
        const idx = new Uint32Array((gw - 1) * (gh - 1) * 6);
        let q = 0;
        for (let j = 0; j < gh - 1; j++) {
            for (let i = 0; i < gw - 1; i++) {
                const a = j * gw + i, b = a + 1, c = a + gw, e = c + 1;
                idx.set([a, c, b, b, c, e], q);
                q += 6;
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        geo.setAttribute("aFar", new THREE.BufferAttribute(far, 1));
        geo.setAttribute("aEdge", new THREE.BufferAttribute(edge, 1));
        geo.setIndex(new THREE.BufferAttribute(idx, 1));
        geo.computeBoundingSphere();

        this.mat = new THREE.ShaderMaterial({
            uniforms: { uMap: { value: tex }, uFade: { value: 0 }, uMove: { value: 0 } },
            vertexShader: VERT,
            fragmentShader: FRAG,
            transparent: true,
            depthWrite: true,
        });
        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.frustumCulled = false;
        // Before the other see-through things, so snow and glows sort against it.
        this.mesh.renderOrder = -5;
        this.mesh.visible = false;
    }

    /** Loads /plates/<name>.json, .depth.bin and .jpg; null if the plate isn't there. */
    static async load(name: string): Promise<Plate | null> {
        try {
            const meta = (await (await fetch(`/plates/${name}.json`)).json()) as PlateMeta;
            const [bin, bmp] = await Promise.all([
                fetch(`/plates/${name}.depth.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("depth")))),
                fetch(`/plates/${name}.jpg`)
                    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("image"))))
                    .then((b) => createImageBitmap(b, { imageOrientation: "flipY" })),
            ]);
            const tex = new THREE.Texture(bmp as unknown as HTMLImageElement);
            tex.flipY = false; // already flipped while decoding, off the main thread
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.needsUpdate = true;
            return new Plate(meta, new Float32Array(bin), tex);
        } catch {
            return null;
        }
    }

    /** How present the plate is: 1 while its section is read, fading over the glide. */
    update(cameraDepth: number, camera: THREE.Camera) {
        const off = Math.abs(cameraDepth - this.meta.depth);
        const fade = 1 - THREE.MathUtils.smoothstep(off, 1.2, 6.5);
        this.mat.uniforms.uFade.value = fade;
        this.mat.uniforms.uMove.value = camera.position.distanceTo(this.camPos);
        this.mesh.visible = fade > 0.001;
        return fade;
    }

    dispose() {
        this.mesh.geometry.dispose();
        (this.mat.uniforms.uMap.value as THREE.Texture).dispose();
        this.mat.dispose();
    }
}
