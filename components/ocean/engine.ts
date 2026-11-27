// components/ocean/engine.ts
// The ocean: one three.js scene the camera descends through. Light, colour and life
// change with depth; each part of the page has its own place on the way down.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { nextScale } from "./adapt";
import { Post } from "./post";
import { Plate } from "./plate";
import { DEPTHS, FLOOR, waterAt } from "./depth";
import { makeOceanUniforms, oceanify, stoneTexture, type OceanUniforms } from "./materials";
import { BACKDROP_FRAG, BACKDROP_VERT, MAX_RIPPLES, SNOW_FRAG, SNOW_VERT, SURFACE_FRAG, SURFACE_VERT, OCEAN_DECLS, OCEAN_FUNCS } from "./shaders";
import {
    archGeometry,
    blockGeometry,
    bottleGeometry,
    columnGeometry,
    fishGeometry,
    floorGeometry,
    jellyGeometry,
    kelpGeometry,
    obeliskGeometry,
    rand,
    relicRingGeometry,
    reseed,
} from "./geometry";

const ASSET = (name: string) => `/ocean/${name}.glb`;

type Stage = { depth: number; group: THREE.Group; assets: string[]; loaded: boolean; ready: boolean; build?: (g: THREE.Group) => void };

type Swimmer = {
    obj: THREE.Mesh;
    u: { uSwimT: { value: number }; uSwimAmp: { value: number }; uLen: { value: number }; uW: { value: number } };
    update: (t: number, s: Swimmer) => void;
};

/** Sections whose backdrop is a Cycles plate (public/plates, from scripts/plates). */
const PLATES: { name: string; depth: number }[] = (["about", "projects", "pair1", "pair2", "more", "experience", "proof", "contact"] as const).map((name) => ({
    name,
    depth: DEPTHS[name],
}));

/** How far from its stop a plate (and its section's live things) reaches: halfway to
 *  the nearest other stop, so neighbours never double up. */
const DEEPEST = Math.min(...Object.values(DEPTHS));
const reachOf = (depth: number) => Math.min(...Object.values(DEPTHS).filter((x) => x !== depth).map((x) => Math.abs(x - depth))) / 2;

const toLinear = (c: [number, number, number]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

export class OceanEngine {
    readonly renderer: THREE.WebGLRenderer;
    readonly scene = new THREE.Scene();
    readonly camera: THREE.PerspectiveCamera;
    readonly u: OceanUniforms = makeOceanUniforms();
    private loader = new GLTFLoader();
    private cache = new Map<string, Promise<THREE.Group>>();
    private stages: Stage[] = [];
    private swimmers: Swimmer[] = [];
    private plates = new Map<string, Plate | "loading" | null>();
    /** How present the nearest plate is (0-1): while one is up, the pointer turns the
     *  camera instead of moving it, which keeps a plate's perspective exact. */
    private plateFade = 0;
    /** Set by the page while the camera rises back to the surface after the last stop:
     *  that's open water, no plates. */
    ascending = false;
    private pulsePos = new THREE.Vector3();
    private pulseAt = -100;
    private start = performance.now();
    private last = performance.now();
    private frames: number[] = [];
    private vsync = Infinity;
    private lastAdapt = 0;
    private scale: number;
    private disposed = false;
    private post!: Post;
    private bufSize = new THREE.Vector2();
    private preloading = false;

    /** Where the page wants the camera (from scroll), and where it is (smoothed). */
    target: number = DEPTHS.surface;
    depth: number = DEPTHS.surface;
    private vel = 0;
    /** Pointer in normalized device coords, and whether it has moved recently. */
    pointer = new THREE.Vector2(0, 0);
    private look = new THREE.Vector2(0, 0);
    private raycaster = new THREE.Raycaster();

    // Interactive state the page sets.
    private ripples = new Float32Array(MAX_RIPPLES * 4);
    private rippleN = 0;
    private rippleHead = 0;
    private jobHover: number | null = null;
    private jobLit = [false, false, false, false];
    private jellyHover: number | null = null;
    private bottleHover: number | null = null;
    private launchAt = -1;

    // Scene parts the frame loop drives.
    private backdrop!: THREE.Mesh;
    private surface!: THREE.Mesh;
    private surfaceU!: { uRip: { value: Float32Array }; uRipN: { value: number } };
    private snow!: THREE.Points;
    private snowU!: { uBox: { value: number }; uScale: { value: number } };
    private sun = new THREE.DirectionalLight(0xffffff, 1);
    private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    private torch = new THREE.SpotLight(0xfff2d6, 0, 40, 0.32, 0.6, 1.2);
    private relicLamp = new THREE.PointLight("#7ff3de", 0, 26, 1.4);
    private school?: School;
    private jellies: { g: THREE.Group; base: THREE.Vector3; phase: number; color: THREE.Color; mat: THREE.ShaderMaterial; tmat: THREE.ShaderMaterial; push: THREE.Vector3 }[] = [];
    private obelisks: { glow: THREE.MeshLambertMaterial }[] = [];
    private relic?: { core: THREE.MeshLambertMaterial; halo: THREE.Mesh; shards: THREE.Group; level: number; lamp: THREE.PointLight };
    private bottles: { g: THREE.Group; base: THREE.Euler; glow: THREE.MeshLambertMaterial }[] = [];
    private flyer?: THREE.Group;
    private shafts: THREE.Mesh[] = [];
    private kelpU = { uSway: { value: 0 } };
    private kelp: THREE.InstancedMesh[] = [];
    private stone = new Map<string, THREE.CanvasTexture>();

    static create(canvas: HTMLCanvasElement): OceanEngine | null {
        try {
            const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
            if (!gl) return null;
            return new OceanEngine(canvas, gl);
        } catch {
            return null;
        }
    }

    private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
        this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.renderer.autoClear = true;
        const mobile = window.innerWidth < 760;
        this.scale = mobile ? 0.7 : 0.8;
        this.camera = new THREE.PerspectiveCamera(mobile ? 62 : 48, 1, 0.1, 240);
        this.loader.setMeshoptDecoder(MeshoptDecoder);
        this.post = new Post(this.renderer);
        this.build();
        this.resize();
    }

    // ── Build ────────────────────────────────────────────────────────────────

    private stoneMat(key: string, tint: string, repeat = 2, seed = 1) {
        let tex = this.stone.get(key);
        if (!tex) {
            tex = stoneTexture(seed, tint);
            this.stone.set(key, tex);
        }
        const t = tex.clone();
        t.repeat.set(repeat, repeat);
        t.needsUpdate = true;
        return oceanify(new THREE.MeshLambertMaterial({ map: t }), this.u, { caustics: 1 });
    }

    private build() {
        const u = this.u;
        reseed(11);

        // The backdrop: sky above, the water's body below; drawn first, behind everything.
        const bd = new THREE.ShaderMaterial({
            uniforms: { ...u, uInvViewProj: { value: new THREE.Matrix4() } },
            vertexShader: BACKDROP_VERT,
            fragmentShader: BACKDROP_FRAG,
            depthWrite: false,
            depthTest: false,
        });
        this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bd);
        this.backdrop.frustumCulled = false;
        this.backdrop.renderOrder = -10;
        this.scene.add(this.backdrop);

        // The surface.
        this.surfaceU = { uRip: { value: this.ripples }, uRipN: { value: 0 } };
        const sm = new THREE.ShaderMaterial({
            uniforms: { ...u, ...this.surfaceU },
            vertexShader: SURFACE_VERT,
            fragmentShader: SURFACE_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.surface = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 1, 1).rotateX(-Math.PI / 2), sm);
        this.surface.renderOrder = 5;
        this.scene.add(this.surface);

        // Light: the sun from above (dimmer with depth), the water's own glow all round.
        this.sun.position.set(0.3, 1, 0.2);
        this.relicLamp.position.set(8, -77.6, -15);
        this.scene.add(this.sun, this.hemi, this.torch, this.torch.target, this.relicLamp);

        // Marine snow.
        const n = 1400;
        const p = new Float32Array(n * 3), s = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            p[i * 3] = rand();
            p[i * 3 + 1] = rand();
            p[i * 3 + 2] = rand();
            s[i] = 1.2 + rand() * 2.6;
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute("position", new THREE.BufferAttribute(p, 3));
        sg.setAttribute("aSize", new THREE.BufferAttribute(s, 1));
        this.snowU = { uBox: { value: 34 }, uScale: { value: 300 } };
        this.snow = new THREE.Points(
            sg,
            new THREE.ShaderMaterial({ uniforms: { ...u, ...this.snowU }, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
        );
        this.snow.frustumCulled = false;
        this.snow.renderOrder = 6;
        this.scene.add(this.snow);

        // Shafts of light hanging from the surface, near the camera, in the shallows.
        const shaftMat = new THREE.ShaderMaterial({
            uniforms: { ...u },
            vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
            fragmentShader: /* glsl */ `${OCEAN_DECLS}
varying vec2 vUv; varying vec3 vWp;
${OCEAN_FUNCS}
void main(){
  float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
  float fall = smoothstep(0.0, 0.85, vUv.y) * (0.5 + 0.5 * vUv.y);
  float flick = 0.65 + 0.35 * oNoise(vec2(vUv.x * 3.0 + uTime * 0.25, vUv.y * 0.5 - uTime * 0.05));
  float d = length(vWp - uCamPos);
  float a = edge * fall * flick * uLight * 0.16 * smoothstep(2.0, 9.0, d) * exp(-d * uDensity * 0.8);
  gl_FragColor = vec4(mix(uWaterTop, vec3(1.0), 0.5) * a, 1.0);
  #include <colorspace_fragment>
}`,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        for (let i = 0; i < 7; i++) {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(3 + rand() * 4, 46), shaftMat);
            m.position.set(-6 + rand() * 26, -23, -4 - rand() * 26);
            m.rotation.z = (rand() - 0.5) * 0.2;
            m.renderOrder = 7;
            this.shafts.push(m);
            this.scene.add(m);
        }

        // The sea floor.
        const floorMat = this.stoneMat("sand", "#8d7f63", 26, 4);
        const floor = new THREE.Mesh(floorGeometry(320, 110), floorMat);
        floor.position.y = FLOOR;
        this.scene.add(floor);

        this.buildStages();
    }

    private stage(depth: number, assets: string[], build?: (g: THREE.Group) => void) {
        const group = new THREE.Group();
        group.visible = false;
        this.scene.add(group);
        const st: Stage = { depth, group, assets, loaded: false, ready: false, build };
        this.stages.push(st);
        return st;
    }

    private buildStages() {
        const stoneWarm = () => this.stoneMat("warm", "#8f8a7c", 2, 2);
        const stonePale = () => this.stoneMat("pale", "#a8a596", 1, 3);
        const stoneDark = () => this.stoneMat("dark", "#6f6a5e", 3, 5);

        // ── Surface: the sea god's trident, from the opening film, breaking the surface ──
        this.stage(DEPTHS.surface, ["trident"], (g) => {
            const base = new THREE.Mesh(blockGeometry(9, 3, 7, 0.08, 6), stoneDark());
            base.position.set(8, -15.5, -17);
            g.add(base);
        });

        // ── About: ruins on a sunlit ledge, kelp, a statue ──
        // (Off to the right of the sea god's bust, so no column crosses his face.)
        this.stage(DEPTHS.about, ["gothic_statue", "boulder_01"], (g) => {
            const plat = new THREE.Mesh(blockGeometry(14, 1.2, 8, 0.03, 8), stoneWarm());
            plat.position.set(16.5, -14.6, -12);
            g.add(plat);
            const xs = [12, 15.3, 18.6, 21.9];
            xs.forEach((x, i) => {
                const broken = i === 2 ? 0.55 : i === 3 ? 0.3 : 0;
                const c = new THREE.Mesh(columnGeometry(7.2, 0.52, broken), stonePale());
                c.position.set(x, -14, -13.5);
                c.rotation.y = rand() * 3;
                g.add(c);
            });
            const beam = new THREE.Mesh(blockGeometry(4.4, 0.8, 1.3, 0.04), stonePale());
            beam.position.set(13.65, -6.25, -13.5);
            g.add(beam);
            const fallen = new THREE.Mesh(columnGeometry(4, 0.5, 0.15), stonePale());
            fallen.rotation.set(Math.PI / 2, 0, 1.1);
            fallen.position.set(20.5, -13.4, -8.5);
            g.add(fallen);
            this.addKelp(g, 34, new THREE.Vector3(16.5, -14.6, -16), 16, 9);
        });

        // ── Projects: open water, a school of fish, a whale passing far off ──
        this.stage(DEPTHS.projects, ["bronze_whale_statue"]);

        // ── Pair 1: a wreck on the reef, a shark circling ──
        this.stage(DEPTHS.pair1, ["dutch_ship_medium", "bronze_shark_statue", "cannon_01", "treasure_chest", "boulder_01"], (g) => {
            const reef = new THREE.Mesh(blockGeometry(24, 4, 14, 0.18, 10), stoneDark());
            reef.position.set(10, -43.5, -19);
            g.add(reef);
        });

        // ── Pair 2: a sunken hall of columns ──
        this.stage(DEPTHS.pair2, ["lion_head", "bronze_ray_statue"], (g) => {
            const floorSlab = new THREE.Mesh(blockGeometry(18, 1, 32, 0.02, 10), stoneWarm());
            floorSlab.position.set(8, -54, -20);
            g.add(floorSlab);
            for (let i = 0; i < 5; i++) {
                for (const x of [3.2, 12.8]) {
                    const broken = (i * 7 + (x > 5 ? 3 : 0)) % 4 === 1 ? 0.45 : 0;
                    const c = new THREE.Mesh(columnGeometry(8.5, 0.6, broken), stonePale());
                    c.position.set(x, -53.5, -8 - i * 5.5);
                    c.rotation.y = rand() * 3;
                    g.add(c);
                }
                if (i % 2 === 0) {
                    const a = new THREE.Mesh(archGeometry(9.6, 0.9, 1.2), stonePale());
                    a.position.set(8, -44.3, -8 - i * 5.5);
                    g.add(a);
                }
            }
            const wall = new THREE.Mesh(blockGeometry(18, 13, 1.6, 0.04, 8), stoneDark());
            wall.position.set(8, -47.5, -33);
            g.add(wall);
        });

        // ── More work: a field of jellyfish ──
        this.stage(DEPTHS.more, [], (g) => this.addJellies(g));

        // ── Experience: a drowned city, a monument per job around a relic ──
        this.stage(DEPTHS.experience, ["gothic_statue", "lion_head"], (g) => {
            const plaza = new THREE.Mesh(blockGeometry(30, 1.2, 30, 0.02, 12), stoneWarm());
            plaza.position.set(8, -83, -16);
            g.add(plaza);
            const steps = [0, 1, 2].map((k) => {
                const s = new THREE.Mesh(blockGeometry(12 - k * 2.4, 0.55, 9 - k * 2.4, 0.02, 4), stonePale());
                s.position.set(8, -82.1 + k * 0.55, -15);
                return s;
            });
            g.add(...steps);
            // The relic: a stone ring with a living light in it.
            const ring = new THREE.Mesh(relicRingGeometry(2.3), stoneDark());
            ring.position.set(8, -77.6, -15);
            g.add(ring);
            const coreMat = oceanify(new THREE.MeshLambertMaterial({ color: "#0a2a2a", emissive: "#5fffe0", emissiveIntensity: 0.4 }), this.u, { glowAfterFog: true, caustics: 0 });
            const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 3), coreMat);
            core.position.copy(ring.position);
            core.userData.live = true;
            g.add(core);
            const halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), this.haloMaterial("#5fffe0"));
            halo.position.copy(ring.position);
            halo.renderOrder = 8;
            halo.userData.live = true;
            g.add(halo);
            const shards = new THREE.Group();
            for (let i = 0; i < 7; i++) {
                const sh = new THREE.Mesh(blockGeometry(0.35 + rand() * 0.3, 0.7 + rand() * 0.5, 0.3, 0.12, 2), stoneDark());
                const a = (i / 7) * Math.PI * 2;
                sh.position.set(Math.cos(a) * 3.4, Math.sin(a * 2) * 0.6, Math.sin(a) * 3.4);
                shards.add(sh);
            }
            shards.position.copy(ring.position);
            shards.userData.live = true;
            g.add(shards);
            this.relic = { core: coreMat, halo, shards, level: 0, lamp: this.relicLamp };
            // Four monuments, one for each job, in an arc before the relic.
            const pos = [
                [1.5, -9],
                [4.5, -7.5],
                [11.5, -7.5],
                [14.5, -9],
            ];
            this.obelisks = pos.map(([x, z]) => {
                const ob = new THREE.Mesh(obeliskGeometry(7.5, 1.1), stonePale());
                ob.position.set(x, -82.4, z - 3);
                g.add(ob);
                const glow = oceanify(new THREE.MeshLambertMaterial({ color: "#0a1a1a", emissive: "#8fffe8", emissiveIntensity: 0 }), this.u, { glowAfterFog: true, caustics: 0 });
                const band = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.88, 0.24, 4, 1, true).rotateY(Math.PI / 4), glow);
                band.position.set(x, -82.4 + 3.4, z - 3);
                band.userData.live = true;
                g.add(band);
                return { glow };
            });
            // Broken columns and a temple front further back.
            for (let i = 0; i < 6; i++) {
                const c = new THREE.Mesh(columnGeometry(9, 0.65, i % 3 === 1 ? 0.5 : 0), stonePale());
                c.position.set(-1 + i * 3.6, -82.4, -30);
                g.add(c);
            }
            const pediment = new THREE.Mesh(
                new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-10, 0), new THREE.Vector2(10, 0), new THREE.Vector2(0, 3.2)]), { depth: 1.6, bevelEnabled: false }),
                stoneDark(),
            );
            pediment.position.set(8, -72.2, -30.8);
            pediment.rotation.z = 0.06;
            g.add(pediment);
            const lintel = new THREE.Mesh(blockGeometry(21, 1.2, 1.8, 0.03), stonePale());
            lintel.position.set(8, -72.6, -30);
            lintel.rotation.z = 0.06;
            g.add(lintel);
        });

        // ── Proof: bottles on a sand bank, an open chest ──
        this.stage(DEPTHS.proof, ["treasure_chest", "antique_ceramic_vase_01", "lambis_shell", "boulder_01"], (g) => {
            const bank = new THREE.Mesh(new THREE.SphereGeometry(14, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.28, 0.8), this.stoneMat("sand2", "#958668", 6, 6));
            bank.position.set(5, -101.2, -4);
            g.add(bank);
            this.addBottles(g);
        });

        // ── Contact: the floor, and a bottle ready to rise ──
        this.stage(DEPTHS.contact, [], (g) => {
            const { glass, paper, cork } = bottleGeometry();
            const fly = new THREE.Group();
            fly.add(new THREE.Mesh(glass, oceanify(new THREE.MeshLambertMaterial({ color: "#5d8f78", transparent: true, opacity: 0.55, emissive: "#0d2a20" }), this.u)));
            fly.add(new THREE.Mesh(paper, oceanify(new THREE.MeshLambertMaterial({ color: "#d8cfae" }), this.u)));
            fly.add(new THREE.Mesh(cork, oceanify(new THREE.MeshLambertMaterial({ color: "#7a5a3a" }), this.u)));
            fly.scale.setScalar(1.6);
            fly.position.set(4, -101, -6);
            fly.rotation.set(0.2, 0.4, 0.2);
            fly.visible = false;
            fly.userData.live = true;
            fly.userData.ownVisibility = true; // shown only while it rises (see updateBottles)
            g.add(fly);
            this.flyer = fly;
        });
    }

    private haloMaterial(color: string) {
        return new THREE.ShaderMaterial({
            uniforms: { ...this.u, uCol: { value: new THREE.Color(color) }, uAmt: { value: 0 } },
            vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWp = wp.xyz;
  // Face the camera.
  vec3 c = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
  vec3 f = normalize(cameraPosition - c); vec3 r = normalize(cross(vec3(0.0,1.0,0.0), f)); vec3 up = cross(f, r);
  vec3 p = c + r * position.x + up * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0); }`,
            fragmentShader: /* glsl */ `${OCEAN_DECLS}
uniform vec3 uCol; uniform float uAmt; varying vec2 vUv; varying vec3 vWp;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = exp(-r * r * 5.0) * uAmt; float d = length(vWp - uCamPos);
  gl_FragColor = vec4(uCol * a * exp(-d * uDensity * 0.5), 1.0);
  #include <colorspace_fragment>
}`,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
    }

    private addKelp(g: THREE.Group, count: number, at: THREE.Vector3, spreadX: number, spreadZ: number) {
        const geo = kelpGeometry(1);
        const mat = oceanify(new THREE.MeshLambertMaterial({ color: "#4f5a2a", side: THREE.DoubleSide }), this.u, {
            caustics: 0.5,
            deformDecls: "uniform float uSway;",
            uniforms: this.kelpU,
            deform: /* glsl */ `
  float h = transformed.y;
  float ph = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.5;
  transformed.x += sin(uTime * 0.7 + ph + h * 2.2) * 0.35 * h * h;
  transformed.z += cos(uTime * 0.5 + ph * 1.3 + h * 1.7) * 0.25 * h * h;`,
        });
        const im = new THREE.InstancedMesh(geo, mat, count);
        this.kelp.push(im);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
        for (let i = 0; i < count; i++) {
            const h = 4.5 + rand() * 5.5;
            p.set(at.x + (rand() - 0.5) * spreadX, at.y, at.z + (rand() - 0.5) * spreadZ);
            q.setFromEuler(new THREE.Euler(0, rand() * Math.PI, 0));
            s.set(1 + rand() * 0.8, h, 1);
            m.compose(p, q, s);
            im.setMatrixAt(i, m);
        }
        im.frustumCulled = false;
        g.add(im);
    }

    private addJellies(g: THREE.Group) {
        const { bell, tentacles } = jellyGeometry();
        // Bioluminescence, not confectionery: pale cyans and blue-whites.
        const colors = ["#9fe9ff", "#c8f4ff", "#8ff3e2", "#b6dcff", "#e6fbff", "#7fdcef", "#a8f0ff"];
        for (let i = 0; i < 12; i++) {
            const color = new THREE.Color(colors[i % colors.length]);
            const mat = new THREE.ShaderMaterial({
                uniforms: { ...this.u, uCol: { value: color }, uPhase: { value: rand() * 6 }, uHi: { value: 0 } },
                vertexShader: /* glsl */ `uniform float uTime; uniform float uPhase; varying vec3 vN; varying vec3 vV; varying vec3 vWp; varying float vY;
void main(){ vec3 p = position; float pulse = sin(uTime * 1.7 + uPhase);
  p.xz *= 1.0 + 0.13 * pulse * (1.0 - p.y); p.y *= 1.0 - 0.08 * pulse; vY = position.y;
  vec4 wp = modelMatrix * vec4(p,1.0); vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp; }`,
                fragmentShader: /* glsl */ `${OCEAN_DECLS}
uniform vec3 uCol; uniform float uHi; varying vec3 vN; varying vec3 vV; varying vec3 vWp; varying float vY;
void main(){ float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 2.2);
  float d = length(vWp - uCamPos);
  float a = (0.05 + rim * 0.62 + (1.0 - vY) * 0.06) * (0.42 + uGlow * 0.45 + uHi * 1.3);
  gl_FragColor = vec4(uCol * a * exp(-d * uDensity * 0.7), 1.0);
  #include <colorspace_fragment>
}`,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                blending: THREE.AdditiveBlending,
            });
            const tmat = new THREE.ShaderMaterial({
                uniforms: { ...this.u, uCol: { value: color }, uPhase: mat.uniforms.uPhase, uHi: mat.uniforms.uHi },
                vertexShader: /* glsl */ `uniform float uTime; uniform float uPhase; varying float vT; varying vec3 vWp;
void main(){ vec3 p = position; float t = -p.y; vT = t;
  p.x += sin(uTime * 1.3 + uPhase + t * 1.6) * 0.18 * t; p.z += cos(uTime * 1.1 + uPhase + t * 1.3) * 0.15 * t;
  vec4 wp = modelMatrix * vec4(p,1.0); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
                fragmentShader: /* glsl */ `${OCEAN_DECLS}
uniform vec3 uCol; uniform float uHi; varying float vT; varying vec3 vWp;
void main(){ float d = length(vWp - uCamPos); float a = exp(-vT * 0.7) * 0.36 * (0.5 + uGlow * 0.4 + uHi);
  gl_FragColor = vec4(uCol * a * exp(-d * uDensity * 0.7), 1.0);
  #include <colorspace_fragment>
}`,
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            });
            const j = new THREE.Group();
            const b = new THREE.Mesh(bell, mat);
            const t = new THREE.LineSegments(tentacles, tmat);
            b.renderOrder = t.renderOrder = 8;
            j.add(b, t);
            const size = 0.6 + rand() * 1.1;
            j.scale.setScalar(size);
            const base = new THREE.Vector3(1 + rand() * 15, DEPTHS.more + (rand() - 0.5) * 12, -4 - rand() * 20);
            j.position.copy(base);
            j.userData.live = true;
            g.add(j);
            this.jellies.push({ g: j, base, phase: rand() * 6, color, mat, tmat, push: new THREE.Vector3() });
        }
    }

    private addBottles(g: THREE.Group) {
        const { glass, paper, cork } = bottleGeometry();
        const paperMat = oceanify(new THREE.MeshLambertMaterial({ color: "#d8cfae" }), this.u);
        const corkMat = oceanify(new THREE.MeshLambertMaterial({ color: "#7a5a3a" }), this.u);
        const spots = [
            [0.8, -97.6, -1.5, 0.2],
            [3.4, -97.25, -4.2, 1.4],
            [6.2, -97.2, -2.0, 2.6],
            [8.8, -97.4, -5.0, 0.9],
            [11.0, -97.9, -1.8, 2.1],
            [5.0, -97.4, -7.2, 3.3],
        ];
        this.bottles = spots.map(([x, y, z, ry]) => {
            const glow = oceanify(new THREE.MeshLambertMaterial({ color: "#5d8f78", transparent: true, opacity: 0.55, emissive: "#9fffe0", emissiveIntensity: 0 }), this.u, { glowAfterFog: true });
            const b = new THREE.Group();
            b.add(new THREE.Mesh(glass, glow), new THREE.Mesh(paper, paperMat), new THREE.Mesh(cork, corkMat));
            b.scale.setScalar(1.25);
            b.position.set(x, y, z);
            const base = new THREE.Euler(0.08, ry, 0.12);
            b.rotation.copy(base);
            b.userData.live = true;
            g.add(b);
            return { g: b, base, glow };
        });
    }

    // ── Assets ───────────────────────────────────────────────────────────────

    private load(name: string): Promise<THREE.Group> {
        let p = this.cache.get(name);
        if (!p) {
            p = this.loader.loadAsync(ASSET(name)).then((gltf) => gltf.scene);
            this.cache.set(name, p);
        }
        return p;
    }

    /** A loaded model, put into the water: its own colour map, lit like everything else. */
    private wet(src: THREE.Object3D, tint = "#ffffff", caustics = 1): THREE.Object3D {
        const o = src.clone(true);
        // Rigged models lose their skeleton when copied: stand them in their rest pose
        // as ordinary meshes instead.
        const skinned: THREE.SkinnedMesh[] = [];
        o.traverse((c) => {
            if ((c as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(c as THREE.SkinnedMesh);
        });
        for (const sk of skinned) {
            const plain = new THREE.Mesh(sk.geometry, sk.material);
            plain.position.copy(sk.position);
            plain.quaternion.copy(sk.quaternion);
            plain.scale.copy(sk.scale);
            plain.name = sk.name;
            sk.parent?.add(plain);
            sk.parent?.remove(sk);
        }
        o.traverse((c) => {
            const m = c as THREE.Mesh;
            if (!m.isMesh) return;
            const old = m.material as THREE.MeshStandardMaterial;
            m.material = oceanify(new THREE.MeshLambertMaterial({ map: old.map ?? null, color: new THREE.Color(tint).multiply(old.color ?? new THREE.Color(1, 1, 1)) }), this.u, { caustics });
        });
        return o;
    }

    private async populate(st: Stage) {
        st.loaded = true;
        st.build?.(st.group);
        const models = await Promise.all(st.assets.map((a) => this.load(a).catch(() => null)));
        if (this.disposed) return;
        const get = (name: string) => models[st.assets.indexOf(name)] ?? null;
        const g = st.group;
        const place = (o: THREE.Object3D, size: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => {
            const box = new THREE.Box3().setFromObject(o);
            const dim = box.getSize(new THREE.Vector3());
            const s = size / Math.max(dim.x, dim.y, dim.z);
            o.scale.setScalar(s);
            o.position.set(x, y - box.min.y * s, z);
            o.rotation.set(rx, ry, rz);
            g.add(o);
            return o;
        };
        // The trident from the opening film, rising from its plinth through the surface.
        const trident = get("trident");
        if (trident && st.depth === DEPTHS.surface) place(this.wet(trident, "#b49a64", 0.8), 16, 12.5, -13.2, -15, 0.4, 0.05, -0.12);
        const statue = get("gothic_statue");
        if (statue && st.depth === DEPTHS.about) place(this.wet(statue, "#c8c2ad"), 4.2, 2.8, -14, -10.5, 0.5);
        if (statue && st.depth === DEPTHS.experience) {
            place(this.wet(statue, "#b7b19f"), 5.2, -1.5, -82.4, -20, 0.8);
            place(this.wet(statue, "#b7b19f"), 5.2, 17.5, -82.4, -21, -0.8);
        }
        const boulder = get("boulder_01");
        if (boulder) {
            const spots: Record<number, number[][]> = {
                [DEPTHS.about]: [[1, -15.2, -15, 3], [16, -15.4, -17, 4], [12, -15, -6, 1.8]],
                [DEPTHS.pair1]: [[2, -43, -12, 4], [17, -43.5, -10, 5], [5, -43.2, -25, 6]],
                [DEPTHS.proof]: [[-2.5, -99.8, -6, 3], [14.5, -99.8, -9, 3.5]],
            };
            for (const [x, y, z, s] of spots[st.depth] ?? []) place(this.wet(boulder, "#a49b88"), s, x, y, z, rand() * 6);
        }
        const ship = get("dutch_ship_medium");
        if (ship) {
            const w = this.wet(ship, "#7d7562", 0.8);
            w.traverse((c) => {
                if (c.name.includes("sails")) c.visible = false;
            });
            place(w, 21, 11, -42.2, -20, -0.7, 0.06, 0.32);
        }
        const cannon = get("cannon_01");
        if (cannon) place(this.wet(cannon, "#6f6a5c"), 2.4, 3.6, -41.5, -11, 1.1, 0, 0.25);
        const chest = get("treasure_chest");
        if (chest && st.depth === DEPTHS.pair1) place(this.wet(chest, "#8f7f68"), 1.6, 6.6, -41.4, -10, 0.6, 0, 0.1);
        if (chest && st.depth === DEPTHS.proof) place(this.wet(chest, "#a08d70"), 2.2, 8.5, -98, -9, -0.4);
        const vase = get("antique_ceramic_vase_01");
        if (vase) {
            place(this.wet(vase, "#a7b2ad"), 1.1, 1.2, -97.9, -6.5, 0, 0, 1.4);
            place(this.wet(vase, "#a7b2ad"), 0.9, 12.4, -98.2, -6, 1);
        }
        const shell = get("lambis_shell");
        if (shell) {
            place(this.wet(shell, "#e8d6c4"), 0.6, 4.6, -97.2, 0.5, 0.4);
            place(this.wet(shell, "#e8d6c4"), 0.5, 9.8, -97.6, -0.5, 2.2);
        }
        const lion = get("lion_head");
        if (lion && st.depth === DEPTHS.pair2) for (const x of [4.5, 11.5]) place(this.wet(lion, "#8e8a79"), 2.2, x, -49, -32, 0);
        if (lion && st.depth === DEPTHS.experience) place(this.wet(lion, "#8e8a79"), 2.6, 8, -70.5, -30, 0);
        const shark = get("bronze_shark_statue");
        if (shark) this.swimmer(shark, "shark", g);
        const whale = get("bronze_whale_statue");
        if (whale) this.swimmer(whale, "whale", g);
        const ray = get("bronze_ray_statue");
        if (ray) this.swimmer(ray, "ray", g);
        if (st.depth === DEPTHS.projects && !this.school) {
            this.school = new School(this.u, new THREE.Vector3(5.5, DEPTHS.projects - 0.8, -3));
            this.school.mesh.userData.live = true;
            g.add(this.school.mesh);
        }
        g.visible = true;
        try {
            await this.renderer.compileAsync(g, this.camera, this.scene);
        } catch {
            /* compile on first draw instead */
        }
        st.ready = true;
    }

    /**
     * A statue becomes a living animal: the stand is cut away, the body is turned to
     * swim nose-first along +z, coloured dark above and pale below, and bends as it swims.
     */
    private swimmer(src: THREE.Group, kind: "shark" | "whale" | "ray", g: THREE.Group) {
        const cut = { shark: 0.17, whale: 0.44, ray: 0.15 }[kind];
        const geos: THREE.BufferGeometry[] = [];
        src.updateMatrixWorld(true);
        src.traverse((c) => {
            const m = c as THREE.Mesh;
            if (!m.isMesh) return;
            const geo = (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrixWorld);
            const flat = geo.index ? geo.toNonIndexed() : geo;
            for (const k of Object.keys(flat.attributes)) if (k !== "position") flat.deleteAttribute(k);
            geos.push(flat);
        });
        const merged = mergeGeometries(geos)!;
        const pos = merged.attributes.position as THREE.BufferAttribute;
        // Drop the stand: every triangle that sits below the body.
        const keep: number[] = [];
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 3) {
            a.fromBufferAttribute(pos, i);
            b.fromBufferAttribute(pos, i + 1);
            c.fromBufferAttribute(pos, i + 2);
            if ((a.y + b.y + c.y) / 3 < cut || Math.min(a.y, b.y, c.y) < cut - 0.03) continue;
            keep.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        }
        const body = new THREE.BufferGeometry();
        body.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
        // Orient: the tail is the highest point of these statues; nose is the other way.
        let tail = new THREE.Vector3(0, -Infinity, 0);
        const centre = new THREE.Vector3();
        const p = body.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
            a.fromBufferAttribute(p, i);
            centre.add(a);
            if (a.y > tail.y) tail = a.clone();
        }
        centre.divideScalar(p.count);
        const fwd = centre.clone().sub(tail);
        if (kind === "ray") fwd.y = 0;
        fwd.normalize();
        const up = new THREE.Vector3(0, 1, 0).sub(fwd.clone().multiplyScalar(fwd.y)).normalize();
        const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
        const basis = new THREE.Matrix4().makeBasis(right, up, fwd).invert();
        body.translate(-centre.x, -centre.y, -centre.z);
        body.applyMatrix4(basis);
        body.computeBoundingBox();
        const bb = body.boundingBox!;
        const len = bb.max.z - bb.min.z, wid = bb.max.x - bb.min.x;
        const size = { shark: 6.5, whale: 26, ray: 7 }[kind];
        const s = size / Math.max(len, wid);
        body.scale(s, s, s);
        body.computeVertexNormals();
        // Countershading: dark back, pale belly.
        const back = new THREE.Color(kind === "whale" ? "#262d33" : kind === "ray" ? "#262b30" : "#4a5862");
        const belly = new THREE.Color(kind === "whale" ? "#8d979b" : "#c9d1d3");
        const nrm = body.attributes.normal as THREE.BufferAttribute;
        const cols = new Float32Array(nrm.count * 3);
        const col = new THREE.Color();
        for (let i = 0; i < nrm.count; i++) {
            const t = THREE.MathUtils.smoothstep(nrm.getY(i), -0.45, 0.25);
            col.copy(belly).lerp(back, t);
            cols.set([col.r, col.g, col.b], i * 3);
        }
        body.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        const su = { uSwimT: { value: 0 }, uSwimAmp: { value: 0 }, uLen: { value: len * s }, uW: { value: (wid * s) / 2 } };
        const deform = {
            shark: `float zt = clamp(0.5 - transformed.z / uLen, 0.0, 1.0); transformed.x += sin(uSwimT * 5.5 - transformed.z / uLen * 6.5) * uSwimAmp * zt * zt * uLen;`,
            whale: `float zt = clamp(0.5 - transformed.z / uLen, 0.0, 1.0); transformed.y += sin(uSwimT * 1.4 - transformed.z / uLen * 4.0) * uSwimAmp * zt * zt * uLen;`,
            ray: `float xt = abs(transformed.x) / uW; transformed.y += sin(uSwimT * 1.9 - xt * 2.6 + transformed.z / uLen * 1.2) * uSwimAmp * pow(xt, 1.5) * uW;`,
        }[kind];
        const mat = oceanify(new THREE.MeshLambertMaterial({ vertexColors: true }), this.u, {
            caustics: 0.6,
            deformDecls: "uniform float uSwimT; uniform float uSwimAmp; uniform float uLen; uniform float uW;",
            uniforms: su,
            deform,
        });
        const mesh = new THREE.Mesh(body, mat);
        mesh.frustumCulled = false;
        g.add(mesh);
        const paths = {
            shark: (t: number, sw: Swimmer) => {
                const a = t * 0.16;
                const c = new THREE.Vector3(7, DEPTHS.pair1 + 1.5 + Math.sin(t * 0.3) * 0.8, -14);
                sw.obj.position.set(c.x + Math.cos(a) * 11, c.y, c.z + Math.sin(a) * 8);
                sw.obj.rotation.set(0, Math.atan2(-Math.sin(a) * 11, Math.cos(a) * 8), Math.sin(t * 0.5) * 0.05);
                sw.u.uSwimT.value = t;
                sw.u.uSwimAmp.value = 0.06;
            },
            whale: (t: number, sw: Swimmer) => {
                const f = ((t / 95) % 1 + 1) % 1;
                sw.obj.position.set(-85 + f * 170, DEPTHS.projects - 7 + Math.sin(t * 0.1) * 1.5, -62);
                sw.obj.rotation.set(Math.sin(t * 0.1) * 0.04, Math.PI / 2, 0);
                sw.u.uSwimT.value = t;
                sw.u.uSwimAmp.value = 0.035;
            },
            ray: (t: number, sw: Swimmer) => {
                const f = ((t / 38) % 1 + 1) % 1;
                sw.obj.position.set(6 + Math.sin(t * 0.21) * 3, DEPTHS.pair2 - 2.5 + Math.sin(t * 0.4) * 0.8, 6 - f * 46);
                sw.obj.rotation.set(0, Math.PI, Math.sin(t * 0.3) * 0.12);
                sw.u.uSwimT.value = t;
                sw.u.uSwimAmp.value = 0.22;
            },
        };
        mesh.userData.live = true;
        this.swimmers.push({ obj: mesh, u: su, update: paths[kind] });
    }

    // ── Interaction ──────────────────────────────────────────────────────────

    /** A ripple where the pointer touches the water (surface only). */
    rippleAt(ndcX: number, ndcY: number, amp = 0.05) {
        if (this.camera.position.y <= 0.2) return;
        this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
        const r = this.raycaster.ray;
        if (r.direction.y >= -1e-3) return;
        const t = -r.origin.y / r.direction.y;
        const x = r.origin.x + r.direction.x * t, z = r.origin.z + r.direction.z * t;
        const i = this.rippleHead;
        this.ripples.set([x, z, this.now(), amp], i * 4);
        this.rippleHead = (i + 1) % MAX_RIPPLES;
        this.rippleN = Math.min(MAX_RIPPLES, this.rippleN + 1);
    }

    setJob(i: number | null) {
        this.jobHover = i;
        if (i !== null && i >= 0 && i < this.jobLit.length) this.jobLit[i] = true;
    }
    setJelly(i: number | null) {
        this.jellyHover = i;
    }
    setBottle(i: number | null) {
        this.bottleHover = i;
    }
    launch() {
        this.launchAt = this.now();
    }

    // ── Frame ────────────────────────────────────────────────────────────────

    now() {
        return (performance.now() - this.start) / 1000;
    }

    resize() {
        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.renderer.setPixelRatio(dpr * this.scale);
        this.renderer.setSize(w, h, false);
        this.renderer.getDrawingBufferSize(this.bufSize);
        this.post?.setSize(this.bufSize.x, this.bufSize.y);
        this.camera.aspect = w / h;
        this.camera.fov = w / h < 0.8 ? 62 : 48;
        this.camera.updateProjectionMatrix();
        this.snowU.uScale.value = h * dpr * this.scale * 0.014;
        this.canvas.dataset.scale = this.scale.toFixed(2);
    }

    private adapt(dt: number, now: number) {
        if (dt > 250) return;
        this.frames.push(dt);
        const k = this.frames.length;
        const behind = k >= 15 && this.frames.reduce((a, b) => a + b, 0) / k > 40;
        if (behind ? now - this.lastAdapt < 500 : k < 45 || now - this.lastAdapt < 1500) return;
        const { scale, vsync } = nextScale({ scale: this.scale, minScale: 0.45, maxScale: 1, frames: this.frames, vsync: this.vsync });
        this.vsync = vsync;
        this.frames = [];
        this.lastAdapt = now;
        if (scale !== this.scale) {
            this.scale = scale;
            this.resize();
        }
    }

    render() {
        if (this.disposed) return;
        const nowMs = performance.now();
        const dt = Math.min(0.05, (nowMs - this.last) / 1000);
        this.adapt(nowMs - this.last, nowMs);
        this.last = nowMs;
        const t = this.now();
        const u = this.u;
        u.uTime.value = t;

        // The camera glides to where the page is (a critically damped spring).
        const k = 9;
        const acc = k * k * (this.target - this.depth) - 2 * k * this.vel;
        this.vel += acc * dt;
        this.depth += this.vel * dt;
        const d = this.depth;
        this.look.lerp(this.pointer, 1 - Math.exp(-dt * 2.5));
        const wide = this.camera.aspect >= 0.8;
        const above = THREE.MathUtils.smoothstep(d, -3, 1.5);
        const slide = 1 - this.plateFade;
        {
            const narrow = this.camera.aspect < 0.8;
            const baseFov = narrow ? 62 : 48;
            // Half-widths the plates cover opaquely (wide: ~40 deg, narrow: ~23 deg), less a
            // little for the pointer's turn.
            const half = THREE.MathUtils.degToRad(narrow ? 21 : 37.5);
            const limit = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) / this.camera.aspect));
            const fov = THREE.MathUtils.lerp(baseFov, Math.min(baseFov, limit), this.plateFade);
            if (Math.abs(fov - this.camera.fov) > 0.01) {
                this.camera.fov = fov;
                this.camera.updateProjectionMatrix();
            }
        }
        const cx = (wide ? 0 : 1.5) + this.look.x * 0.7 * slide;
        const camZ = THREE.MathUtils.lerp(wide ? 6 : 9, wide ? 12 : 15, above);
        this.camera.position.set(cx, d + (this.look.y * 0.35 + Math.sin(t * 0.35) * 0.08) * slide, camZ);
        const lookY = THREE.MathUtils.lerp(d - (wide ? 1.8 : 2.6), 0.4, above);
        const lookZ = THREE.MathUtils.lerp(-10, -40, above);
        const aimX = wide ? 3.4 : THREE.MathUtils.lerp(1.2, 5.5, above);
        this.camera.lookAt(cx + aimX + this.look.x * 0.4, lookY + this.look.y * 0.3, lookZ);
        this.camera.updateMatrixWorld();
        u.uCamPos.value.copy(this.camera.position);

        // The water at this depth.
        const w = waterAt(this.camera.position.y);
        u.uWaterTop.value.copy(toLinear(w.top));
        u.uWaterBot.value.copy(toLinear(w.bottom));
        u.uDensity.value = w.density;
        u.uLight.value = w.light;
        u.uGlow.value = w.glow;
        this.sun.intensity = 1.3 + 3.4 * w.light;
        this.sun.color.copy(u.uWaterTop.value).lerp(new THREE.Color(1, 1, 1), 0.55);
        this.hemi.color.copy(u.uWaterTop.value).multiplyScalar(1.4);
        this.hemi.groundColor.copy(u.uWaterBot.value).multiplyScalar(0.6);
        this.hemi.intensity = 2.3 + 1.6 * w.light;
        // A plate's light is darker and moodier than the live scene's: live things in
        // front of it (the shark, the fish) take its tone.
        const plateDim = 1 - 0.5 * this.plateFade;
        this.sun.intensity *= plateDim;
        this.hemi.intensity *= plateDim;
        if (this.camera.position.y > 0) {
            this.sun.color.set("#ffd2a8");
            this.hemi.color.set("#9fb7cf");
            this.hemi.groundColor.set("#0b2a3a");
        }

        // The visitor's light: wherever they point, under water, the scene is lit.
        const underwater = THREE.MathUtils.smoothstep(-d, 1.5, 5);
        this.torch.intensity = 260 * underwater;
        if (underwater > 0.01) {
            this.raycaster.setFromCamera(this.look, this.camera);
            const r = this.raycaster.ray;
            const tz = (-12 - r.origin.z) / r.direction.z;
            this.torch.position.copy(this.camera.position).add(new THREE.Vector3(0.4, 0.6, 0));
            this.torch.target.position.copy(r.origin).addScaledVector(r.direction, Math.max(2, tz));
            this.torch.target.updateMatrixWorld();
        }

        this.updatePlates(d, t);

        if (!this.preloading && t > 2.5) {
            this.preloading = true;
            void this.preloadAll();
        }
        // Which parts of the ocean are near enough to need loading and drawing.
        for (const st of this.stages) {
            const dist = Math.abs(d - st.depth);
            if (!st.loaded && dist < 60) void this.populate(st);
            st.group.visible = st.ready && dist < 46;
        }
        this.shafts.forEach((m, i) => {
            m.visible = d < -0.6 && d > -42;
            m.rotation.y = Math.atan2(this.camera.position.x - m.position.x, this.camera.position.z - m.position.z);
            m.position.x += Math.sin(t * 0.05 + i) * 0.002;
        });
        this.surface.visible = d > -70;
        // Seen down through the surface, kelp reads as spikes: it's only drawn underwater.
        for (const k of this.kelp) if (this.camera.position.y >= 0) k.visible = false;
        this.snow.visible = d < 0.5;

        for (const s of this.swimmers) if (s.obj.parent?.visible !== false) s.update(t, s);
        if (this.school && this.school.mesh.parent?.visible) this.school.update(dt, t, this.pointerWorld(this.school.home.z));
        this.updateJellies(t, dt);
        this.updateCity(t, dt);
        this.updateBottles(t);

        // Ripples, and the trident's shaft stirring the surface now and then.
        if (d > -2 && Math.floor(t * 0.7) !== Math.floor((t - dt) * 0.7)) {
            const i = this.rippleHead;
            this.ripples.set([12.3, -14.2, t, 0.03], i * 4);
            this.rippleHead = (i + 1) % MAX_RIPPLES;
            this.rippleN = Math.min(MAX_RIPPLES, this.rippleN + 1);
        }
        this.surfaceU.uRipN.value = this.rippleN;

        (this.backdrop.material as THREE.ShaderMaterial).uniforms.uInvViewProj.value
            .copy(this.camera.projectionMatrix)
            .multiply(this.camera.matrixWorldInverse)
            .invert();
        this.post.render(this.scene, this.camera, t);
    }

    /** Builds the rest of the ocean, one part at a time, nearest first, in idle moments. */
    private async preloadAll() {
        const idle = () => new Promise<void>((r) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 200)));
        const order = [...this.stages].sort((a, b) => Math.abs(a.depth - this.depth) - Math.abs(b.depth - this.depth));
        for (const st of order) {
            if (this.disposed) return;
            if (st.loaded) continue;
            await idle();
            if (!st.loaded) await this.populate(st);
        }
    }

    /** True once the surface (the first thing anyone sees) is built and compiled. */
    isReady() {
        return this.stages[0]?.ready ?? false;
    }

    /** Where the pointer's ray crosses the plane z = zPlane. */
    private pointerWorld(zPlane: number) {
        this.raycaster.setFromCamera(this.look, this.camera);
        const r = this.raycaster.ray;
        const t = (zPlane - r.origin.z) / r.direction.z;
        return r.origin.clone().addScaledVector(r.direction, t);
    }

    private updateJellies(t: number, dt: number) {
        if (!this.jellies.length || !this.jellies[0].g.parent?.visible) return;
        const pw = this.pointerWorld(-12);
        this.jellies.forEach((j, i) => {
            const bob = new THREE.Vector3(Math.sin(t * 0.13 + j.phase) * 1.2, Math.sin(t * 0.21 + j.phase * 2) * 1.4, Math.cos(t * 0.11 + j.phase) * 0.8);
            const at = j.base.clone().add(bob).add(j.push);
            // Stirred by the visitor's hand.
            const away = at.clone().sub(pw);
            const dist = away.length();
            if (dist < 4.5) j.push.addScaledVector(away.normalize(), (4.5 - dist) * dt * 1.6);
            j.push.multiplyScalar(Math.exp(-dt * 0.35));
            j.g.position.copy(at);
            j.g.rotation.z = Math.sin(t * 0.3 + j.phase) * 0.12;
            const hi = this.jellyHover === i ? 1 : 0;
            j.mat.uniforms.uHi.value += (hi - j.mat.uniforms.uHi.value) * Math.min(1, dt * 6);
        });
    }

    private updateCity(t: number, dt: number) {
        if (!this.relic) return;
        const lit = this.jobLit.filter(Boolean).length / this.jobLit.length;
        this.relic.level += (lit - this.relic.level) * Math.min(1, dt * 1.5);
        const pulse = 0.85 + 0.15 * Math.sin(t * 2.1);
        this.relic.core.emissiveIntensity = (0.25 + this.relic.level * 2.4) * pulse;
        (this.relic.halo.material as THREE.ShaderMaterial).uniforms.uAmt.value = (0.15 + this.relic.level * 0.85) * pulse;
        this.relic.shards.rotation.y = t * (0.08 + this.relic.level * 0.25);
        this.relic.lamp.intensity = (18 + this.relic.level * 90) * pulse;
        this.obelisks.forEach((o, i) => {
            const on = (this.jobLit[i] ? 0.9 : 0) + (this.jobHover === i ? 1.4 : 0);
            o.glow.emissiveIntensity += (on * (0.85 + 0.15 * Math.sin(t * 3 + i)) - o.glow.emissiveIntensity) * Math.min(1, dt * 5);
        });
    }

    private updateBottles(t: number) {
        this.bottles.forEach((b, i) => {
            b.g.rotation.set(b.base.x + Math.sin(t * 0.6 + i) * 0.03, b.base.y, b.base.z + Math.sin(t * 0.8 + i * 2) * 0.04);
            const target = this.bottleHover === i ? 1.6 : 0;
            b.glow.emissiveIntensity += (target - b.glow.emissiveIntensity) * 0.1;
        });
        if (this.flyer) {
            const since = this.launchAt < 0 ? -1 : this.now() - this.launchAt;
            this.flyer.visible = since >= 0 && since < 14;
            if (since >= 0) {
                this.flyer.position.set(4 + Math.sin(since * 0.8) * 0.6, -101 + since * since * 1.1 + since * 2.2, -6);
                this.flyer.rotation.set(0.2 + Math.sin(since * 1.3) * 0.2, 0.4 + since * 0.5, 1.2);
            }
        }
    }

    /**
     * The Cycles plates: loaded as their section comes near, faded in and out over the
     * glide, freed once far away. While a plate is up it replaces its section's own
     * static scenery; live things (the shark, the fish) stay.
     */
    /** A pulse of light from where the visitor clicked (under water). */
    pulse(ndcX: number, ndcY: number) {
        this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
        this.pulsePos.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 14);
        this.pulseAt = this.now();
    }

    private updatePlates(d: number, t: number) {
        let fade = 0;
        let lead = Infinity;
        // Phones get plates rendered from their own (narrow) pose.
        const variant = this.camera.aspect < 0.8 ? "-n" : "";
        const torchDir = this.torch.target.position.clone().sub(this.torch.position).normalize();
        for (const { name: base, depth } of PLATES) {
            const name = base + variant;
            const other = this.plates.get(base + (variant ? "" : "-n"));
            if (other instanceof Plate) {
                this.scene.remove(other.mesh);
                other.dispose();
                this.plates.delete(base + (variant ? "" : "-n"));
            }
            const off = Math.abs(d - depth);
            const p = this.plates.get(name);
            if (p === undefined && off < 18 && !this.ascending) {
                this.plates.set(name, "loading");
                void Plate.load(name).then((pl) => {
                    if (this.disposed) return pl?.dispose();
                    this.plates.set(name, pl);
                    if (!pl) return;
                    // Upload now, while the section is still ~30 m off, not mid-glide.
                    this.renderer.initTexture(pl.texture);
                    this.scene.add(pl.mesh);
                });
                continue;
            }
            if (!(p instanceof Plate)) continue;
            if (off > 26) {
                this.scene.remove(p.mesh);
                p.dispose();
                this.plates.delete(name);
                continue;
            }
            // On the way back up only the last stop's plate shows, fading as it falls away.
            const f = p.update(this.ascending && depth !== DEEPEST ? Infinity : d, this.camera, this.ascending ? 1.6 : reachOf(depth));
            p.light(this.torch.position, torchDir, this.torch.intensity / 260, this.relicLamp.position, this.relicLamp.color, this.relicLamp.intensity / 108);
            const age = t - this.pulseAt;
            p.animate(t, this.u.uLight.value, this.bufSize, this.pulsePos, age < 4 ? age : -1);
            if (f > fade) lead = depth;
            fade = Math.max(fade, f);
        }
        this.plateFade = fade;

        // Under a plate the picture is the scenery: a section's own built scenery never
        // shows, and its live things (the shark, the bottles, the monuments' glow) only
        // within its reach. On the rise back up it's open water. A section whose plate
        // hasn't loaded (or failed) keeps its own scenery.
        for (const st of this.stages) {
            const plated = PLATES.find((pl) => pl.depth === st.depth);
            if (!plated) {
                // A section without a plate (the surface) steps aside while a plate near
                // it is up: the plate already shows what of it is in view.
                const hide = fade > 0.02 && Math.abs(st.depth - lead) < 20;
                for (const c of st.group.children) c.visible = !hide;
                continue;
            }
            const ready = this.plates.get(plated.name + variant) instanceof Plate;
            // Live things (the shark, the fish, the jellies) stay a little past their plate's
            // reach, so the glide between two stops is never empty water.
            const near = (!this.ascending || st.depth === DEEPEST) && Math.abs(d - st.depth) < reachOf(st.depth) * 1.35;
            for (const c of st.group.children) {
                if (c.userData.ownVisibility) continue;
                c.visible = ready ? near && c.userData.live === true : !this.ascending;
            }
        }
    }

    dispose() {
        this.disposed = true;
        for (const p of this.plates.values()) if (p instanceof Plate) p.dispose();
        this.scene.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
            const mat = m.material as THREE.Material | THREE.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
            else mat?.dispose();
        });
        for (const t of this.stone.values()) t.dispose();
        this.post.dispose();
        this.renderer.dispose();
    }
}

/**
 * A school of fish: each keeps near its neighbours, matches their heading, stays
 * clear of them, keeps to its home water, and flees the visitor's hand.
 */
class School {
    readonly mesh: THREE.InstancedMesh;
    readonly home: THREE.Vector3;
    private n = 170;
    private p: Float32Array;
    private v: Float32Array;
    private m = new THREE.Matrix4();
    private q = new THREE.Quaternion();
    private s = new THREE.Vector3(1, 1, 1);
    private tmp = new THREE.Vector3();
    private dir = new THREE.Vector3();
    private z = new THREE.Vector3(0, 0, 1);

    constructor(u: OceanUniforms, home: THREE.Vector3) {
        this.home = home;
        const geo = fishGeometry();
        const nrm = geo.attributes.normal as THREE.BufferAttribute;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const cols = new Float32Array(nrm.count * 3);
        const back = new THREE.Color("#3d5868"), belly = new THREE.Color("#d9e3e6"), c = new THREE.Color();
        for (let i = 0; i < nrm.count; i++) {
            c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(nrm.getY(i) + pos.getY(i) * 2, -0.3, 0.4));
            cols.set([c.r, c.g, c.b], i * 3);
        }
        geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        const phase = new Float32Array(this.n);
        for (let i = 0; i < this.n; i++) phase[i] = rand() * 6.28;
        geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
        const mat = oceanify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), u, {
            caustics: 0.7,
            deformDecls: "attribute float aPhase;",
            deform: `transformed.x += sin(uTime * 13.0 + aPhase - transformed.z * 7.0) * 0.06 * clamp(0.5 - transformed.z, 0.0, 1.0);`,
        });
        this.mesh = new THREE.InstancedMesh(geo, mat, this.n);
        this.mesh.frustumCulled = false;
        this.p = new Float32Array(this.n * 3);
        this.v = new Float32Array(this.n * 3);
        for (let i = 0; i < this.n; i++) {
            this.p.set([home.x + (rand() - 0.5) * 8, home.y + (rand() - 0.5) * 4, home.z + (rand() - 0.5) * 6], i * 3);
            this.v.set([(rand() - 0.5) * 2, (rand() - 0.5) * 0.4, (rand() - 0.5) * 2], i * 3);
        }
    }

    update(dt: number, t: number, hand: THREE.Vector3) {
        const { n, p, v } = this;
        // The school's home drifts in a slow loop.
        const hx = this.home.x + Math.sin(t * 0.17) * 4, hy = this.home.y + Math.sin(t * 0.23) * 1.2, hz = this.home.z + Math.cos(t * 0.13) * 3;
        for (let i = 0; i < n; i++) {
            const ix = i * 3;
            let cx = 0, cy = 0, cz = 0, ax = 0, ay = 0, az = 0, sx = 0, sy = 0, sz = 0, cnt = 0;
            for (let j = 0; j < n; j += 2) {
                if (j === i) continue;
                const jx = j * 3;
                const dx = p[jx] - p[ix], dy = p[jx + 1] - p[ix + 1], dz = p[jx + 2] - p[ix + 2];
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 > 4) continue;
                cx += p[jx];
                cy += p[jx + 1];
                cz += p[jx + 2];
                ax += v[jx];
                ay += v[jx + 1];
                az += v[jx + 2];
                if (d2 < 0.25) {
                    sx -= dx / (d2 + 0.01);
                    sy -= dy / (d2 + 0.01);
                    sz -= dz / (d2 + 0.01);
                }
                cnt++;
            }
            let fx = 0, fy = 0, fz = 0;
            if (cnt) {
                fx += (cx / cnt - p[ix]) * 0.9 + (ax / cnt - v[ix]) * 1.2 + sx * 0.05;
                fy += (cy / cnt - p[ix + 1]) * 0.9 + (ay / cnt - v[ix + 1]) * 1.2 + sy * 0.05;
                fz += (cz / cnt - p[ix + 2]) * 0.9 + (az / cnt - v[ix + 2]) * 1.2 + sz * 0.05;
            }
            fx += (hx - p[ix]) * 0.25;
            fy += (hy - p[ix + 1]) * 0.5;
            fz += (hz - p[ix + 2]) * 0.25;
            const hdx = p[ix] - hand.x, hdy = p[ix + 1] - hand.y, hdz = (p[ix + 2] - hand.z) * 0.5;
            const hd2 = hdx * hdx + hdy * hdy + hdz * hdz;
            if (hd2 < 9) {
                const k = (9 - hd2) * 2.2;
                fx += hdx * k;
                fy += hdy * k;
                fz += hdz * k;
            }
            v[ix] += fx * dt;
            v[ix + 1] += fy * dt;
            v[ix + 2] += fz * dt;
            const sp = Math.hypot(v[ix], v[ix + 1], v[ix + 2]);
            const max = hd2 < 9 ? 7 : 3.2, min = 1.4;
            const clamp = sp > max ? max / sp : sp < min ? min / Math.max(sp, 1e-3) : 1;
            v[ix] *= clamp;
            v[ix + 1] *= clamp * 0.7;
            v[ix + 2] *= clamp;
            p[ix] += v[ix] * dt;
            p[ix + 1] += v[ix + 1] * dt;
            p[ix + 2] += v[ix + 2] * dt;
            this.dir.set(v[ix], v[ix + 1], v[ix + 2]).normalize();
            this.q.setFromUnitVectors(this.z, this.dir);
            const sc = 0.42 + ((i * 37) % 10) * 0.02;
            this.s.set(sc, sc, sc);
            this.tmp.set(p[ix], p[ix + 1], p[ix + 2]);
            this.m.compose(this.tmp, this.q, this.s);
            this.mesh.setMatrixAt(i, this.m);
        }
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}
