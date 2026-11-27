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
    /** A moving plate: <plate>.webm / .mp4 loop over the same (locked-off) view. */
    video?: boolean;
};

const VERT = /* glsl */ `
attribute float aFar;
attribute float aEdge;
varying vec2 vUv;
varying float vFar;
varying float vEdge;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vFar = aFar;
  vEdge = aEdge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uFade;
uniform float uMove;
uniform vec3 uTorchPos;
uniform vec3 uTorchDir;
uniform float uTorch;
uniform vec3 uLampPos;
uniform vec3 uLamp;
uniform float uTime;
uniform float uLight;
uniform vec2 uRes;
uniform vec3 uPulsePos;
uniform float uPulseT;
varying vec2 vUv;
varying float vFar;
varying float vEdge;
varying vec3 vWorld;

// Light through a rippling surface, as it falls on the ground: a bright moving web.
// (The well-known tileable water-caustic iteration, four rounds.)
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

void main() {
  // The water between us and the picture is never still: a faint refraction shimmer.
  vec2 wob = vec2(sin(vUv.y * 38.0 + uTime * 1.1), cos(vUv.x * 31.0 + uTime * 0.9)) * 0.0012;
  vec3 c = texture2D(uMap, vUv + wob).rgb;
  // Live light on the rendered stone: the visitor's torch (a warm cone) and the relic's
  // lamp (a cyan glow), shaded by the surface the picture's depth describes.
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(n, cameraPosition - vWorld) < 0.0) n = -n;
  // Caustics crawl over whatever faces the surface, strongest in the shallows.
  float up = smoothstep(0.1, 0.8, n.y) * (1.0 - 0.7 * vFar);
  float cs = caustic(vWorld.xz * 0.07, uTime * 0.42);
  c += c * min(cs, 1.6) * up * (1.0 + 2.4 * uLight);
  // Slanted shafts drifting through the open water, brighter near the top.
  vec2 sp = gl_FragCoord.xy / uRes;
  float sx = sp.x + sp.y * 0.32;
  float rays = (0.5 + 0.5 * sin(sx * 19.0 + uTime * 0.12)) * (0.5 + 0.5 * sin(sx * 7.3 - uTime * 0.08 + 1.3));
  c += vec3(0.38, 0.78, 0.86) * pow(rays, 3.0) * smoothstep(0.15, 1.0, sp.y) * (0.25 + 0.75 * vFar) * (0.05 + 0.1 * uLight);
  // A pulse sent by a click: a ring of cyan light sweeping out over the stone.
  if (uPulseT >= 0.0) {
    float r = distance(vWorld, uPulsePos);
    float ring = exp(-pow((r - uPulseT * 11.0) / 0.7, 2.0)) * exp(-uPulseT * 1.1) * smoothstep(0.0, 0.25, uPulseT);
    c += c * vec3(0.4, 1.6, 1.4) * ring * (0.3 + 0.7 * max(dot(n, normalize(uPulsePos - vWorld)), 0.0)) * 1.3;
  }
  vec3 tl = uTorchPos - vWorld;
  float td = length(tl);
  tl /= td;
  float cone = smoothstep(0.9, 0.985, dot(-tl, uTorchDir));
  c += c * vec3(1.0, 0.88, 0.7) * uTorch * cone * (0.3 + 0.7 * max(dot(n, tl), 0.0)) * 12.0 / (1.0 + td * td * 0.012);
  vec3 ll = uLampPos - vWorld;
  float ld2 = dot(ll, ll);
  c += c * uLamp * (0.3 + 0.7 * max(dot(n, normalize(ll)), 0.0)) * 3.0 / (1.0 + ld2 * 0.06);
  // Leaving the section, the picture fades into the open water, the far water a little
  // ahead of the near things. (A smooth ramp, not a threshold: a threshold would trace
  // the mesh's grid.)
  float a = clamp(uFade * 1.45 - vFar * 0.45, 0.0, 1.0);
  // Its own edges are soft, so once the camera drifts no border shows.
  a *= smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.93, vUv.y) * smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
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
    private video: HTMLVideoElement | null;

    private constructor(meta: PlateMeta, depth: Float32Array, tex: THREE.Texture, video: HTMLVideoElement | null = null) {
        this.meta = meta;
        this.video = video;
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
            uniforms: {
                uMap: { value: tex },
                uFade: { value: 0 },
                uMove: { value: 0 },
                uTorchPos: { value: new THREE.Vector3() },
                uTorchDir: { value: new THREE.Vector3(0, -1, 0) },
                uTorch: { value: 0 },
                uLampPos: { value: new THREE.Vector3() },
                uLamp: { value: new THREE.Vector3() },
                uTime: { value: 0 },
                uLight: { value: 0.5 },
                uRes: { value: new THREE.Vector2(1, 1) },
                uPulsePos: { value: new THREE.Vector3() },
                uPulseT: { value: -1 },
            },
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
            if (meta.video) {
                const [bin, video] = await Promise.all([
                    fetch(`/plates/${name}.depth.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("depth")))),
                    Plate.loop(name),
                ]);
                const vt = new THREE.VideoTexture(video);
                vt.colorSpace = THREE.SRGBColorSpace;
                vt.generateMipmaps = false;
                vt.minFilter = THREE.LinearFilter;
                return new Plate(meta, new Float32Array(bin), vt, video);
            }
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

    /** A muted, looping, inline video, ready to play through. */
    private static loop(name: string): Promise<HTMLVideoElement> {
        return new Promise((resolve, reject) => {
            const v = document.createElement("video");
            v.muted = true;
            v.loop = true;
            v.playsInline = true;
            v.preload = "auto";
            v.crossOrigin = "anonymous";
            for (const [ext, type] of [["webm", "video/webm"], ["mp4", "video/mp4"]]) {
                const src = document.createElement("source");
                src.src = `/plates/${name}.${ext}`;
                src.type = type;
                v.appendChild(src);
            }
            v.addEventListener("canplay", () => resolve(v), { once: true });
            v.addEventListener("error", () => reject(new Error("video")), { once: true });
            v.load();
        });
    }

    /** How present the plate is: 1 while its section is read, fading over the glide;
     *  gone halfway to the next stop (reach), so neighbours never double up. */
    update(cameraDepth: number, camera: THREE.Camera, reach = 6.5) {
        const off = Math.abs(cameraDepth - this.meta.depth);
        const fade = 1 - THREE.MathUtils.smoothstep(off, reach * 0.2, reach);
        this.mat.uniforms.uFade.value = fade;
        this.mat.uniforms.uMove.value = camera.position.distanceTo(this.camPos);
        this.mesh.visible = fade > 0.001;
        // A moving plate only decodes while it can be seen.
        if (this.video) {
            if (this.mesh.visible && this.video.paused) void this.video.play().catch(() => undefined);
            else if (!this.mesh.visible && !this.video.paused) this.video.pause();
        }
        return fade;
    }

    /** The picture itself (so it can go up to the GPU before it's needed). */
    get texture(): THREE.Texture {
        return this.mat.uniforms.uMap.value as THREE.Texture;
    }

    /** The water's clock and light, the drawing size, and the latest pulse (age < 0: none). */
    animate(time: number, light: number, res: THREE.Vector2, pulsePos: THREE.Vector3, pulseAge: number) {
        const u = this.mat.uniforms;
        u.uTime.value = time;
        u.uLight.value = light;
        u.uRes.value.copy(res);
        u.uPulsePos.value.copy(pulsePos);
        u.uPulseT.value = pulseAge;
    }

    /** The live lights that should show on the picture. */
    light(torchPos: THREE.Vector3, torchDir: THREE.Vector3, torch: number, lampPos: THREE.Vector3, lampColor: THREE.Color, lamp: number) {
        const u = this.mat.uniforms;
        u.uTorchPos.value.copy(torchPos);
        u.uTorchDir.value.copy(torchDir);
        u.uTorch.value = torch;
        u.uLampPos.value.copy(lampPos);
        u.uLamp.value.set(lampColor.r * lamp, lampColor.g * lamp, lampColor.b * lamp);
    }

    dispose() {
        if (this.video) {
            this.video.pause();
            this.video.removeAttribute("src");
            this.video.load();
        }
        this.mesh.geometry.dispose();
        (this.mat.uniforms.uMap.value as THREE.Texture).dispose();
        this.mat.dispose();
    }
}
