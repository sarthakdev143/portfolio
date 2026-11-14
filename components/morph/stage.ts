// components/morph/stage.ts
// One full-screen WebGL stage for the whole scroll: a swarm of particles that holds a
// shape per scene and flies to the next between them. The look is the site's riso
// print: round dots in blue and fluo orange, multiplied onto the paper so overlapping
// inks darken the way overprinted ink does.
import * as THREE from "three";
import { galaxyShape, inboxShape, magnifierShape, phonesShape, textShape, vinylShape, type Shape } from "./shapes";

export const SCENES = 6; // name, 8x, Downbeat, OSS-Scout, Doomscroller, close

const vertex = /* glsl */ `
uniform float uProgress;
uniform float uTime;
uniform float uSpin;
uniform float uSize;
uniform float uPixelRatio;
uniform float uScatter;
uniform vec2 uMouse;
uniform float uMouseOn;
uniform vec3 uOffset[6];
uniform float uScale[6];

attribute vec3 aP0;
attribute vec3 aP1;
attribute vec3 aP2;
attribute vec3 aP3;
attribute vec3 aP4;
attribute vec3 aP5;
attribute vec3 aInkA;
attribute vec3 aInkB;
attribute float aRand;
attribute float aSpin;

varying float vInk;
varying float vAlpha;

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }

vec3 shapeAt(int i) {
    vec3 p;
    if (i == 0) p = aP0;
    else if (i == 1) p = aP1;
    else if (i == 2) {
        p = aP2;
        if (aSpin > 0.5) { float c = cos(uSpin), s = sin(uSpin); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
        p = rotX(p, -1.0);
    }
    else if (i == 3) p = aP3;
    else if (i == 4) p = aP4;
    else p = rotY(aP5, uTime * 0.05);
    return p * uScale[i] + uOffset[i];
}

float inkAt(int i) {
    if (i == 0) return aInkA.x;
    if (i == 1) return aInkA.y;
    if (i == 2) return aInkA.z;
    if (i == 3) return aInkB.x;
    if (i == 4) return aInkB.y;
    return aInkB.z;
}

void main() {
    float pr = clamp(uProgress, 0.0, 5.0);
    int seg = int(min(floor(pr), 4.0));
    float f = pr - float(seg);
    // Each particle leaves at its own moment, so the shape peels apart and re-forms.
    float t = clamp((f - aRand * 0.35) / 0.65, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);

    vec3 a = shapeAt(seg);
    vec3 b = shapeAt(seg + 1);
    vec3 p = mix(a, b, t);

    // In flight: thrown wide, swirled, then pulled into the next form.
    float flight = sin(t * 3.14159) * uScatter;
    vec3 n = vec3(
        sin(p.y * 1.3 + uTime * 0.7 + aRand * 6.0),
        sin(p.z * 1.7 + uTime * 0.5 + aRand * 4.0),
        sin(p.x * 1.1 + uTime * 0.6 + aRand * 5.0)
    );
    p += n * flight * 1.6;
    p = rotY(p, flight * (aRand - 0.5) * 1.6);
    p.z += flight * (aRand - 0.5) * 3.0;

    // At rest, a breath.
    p += 0.018 * vec3(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 30.0), 0.0);

    // The cursor parts the swarm.
    vec2 d = p.xy - uMouse;
    float dist = length(d);
    p.xy += (d / max(dist, 0.0001)) * smoothstep(1.3, 0.0, dist) * 0.55 * uMouseOn;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aRand * 0.9) / -mv.z;

    vInk = mix(inkAt(seg), inkAt(seg + 1), t);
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

export type Stage = {
    /** Where the swarm should be: 0 = the name ... 5 = the close. Eased towards. */
    setTarget(p: number): void;
    dispose(): void;
};

type Options = {
    reducedMotion: boolean;
    fontFamily: string;
    /** Jump straight to the target (screenshots in slow, headless browsers). */
    snap?: boolean;
};

const PAPER = new THREE.Color("#f8ecdf");

export function createStage(canvas: HTMLCanvasElement, { reducedMotion, fontFamily, snap = false }: Options): Stage {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const n = small ? 14000 : 30000;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setClearColor(PAPER, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0, 11);

    const shapes: Shape[] = [
        textShape(n, ["SARTHAK", "PARULEKAR"], fontFamily, 9.2, 5),
        inboxShape(n),
        vinylShape(n),
        magnifierShape(n),
        phonesShape(n),
        galaxyShape(n),
    ];

    const geo = new THREE.BufferGeometry();
    shapes.forEach((s, i) => geo.setAttribute(`aP${i}`, new THREE.BufferAttribute(s.pos, 3)));
    // three needs a `position` to size the draw; the shader never reads it.
    geo.setAttribute("position", new THREE.BufferAttribute(shapes[0].pos, 3));
    const inkA = new Float32Array(n * 3);
    const inkB = new Float32Array(n * 3);
    const rand = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        inkA[i * 3] = shapes[0].ink[i];
        inkA[i * 3 + 1] = shapes[1].ink[i];
        inkA[i * 3 + 2] = shapes[2].ink[i];
        inkB[i * 3] = shapes[3].ink[i];
        inkB[i * 3 + 1] = shapes[4].ink[i];
        inkB[i * 3 + 2] = shapes[5].ink[i];
        rand[i] = Math.random();
    }
    geo.setAttribute("aInkA", new THREE.BufferAttribute(inkA, 3));
    geo.setAttribute("aInkB", new THREE.BufferAttribute(inkB, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));
    geo.setAttribute("aSpin", new THREE.BufferAttribute(shapes[2].spin, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50); // never cull the swarm

    const uniforms = {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uSpin: { value: 0 },
        uSize: { value: small ? 34 : 30 },
        uPixelRatio: { value: dpr },
        uScatter: { value: reducedMotion ? 0 : 1 },
        uMouse: { value: new THREE.Vector2(99, 99) },
        uMouseOn: { value: 0 },
        uOffset: { value: Array.from({ length: SCENES }, () => new THREE.Vector3()) },
        uScale: { value: new Array(SCENES).fill(1) },
        uBlue: { value: new THREE.Color("#2a3cc0") },
        uOrange: { value: new THREE.Color("#ff5b2e") },
    };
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

    // ── Layout: where each scene sits, and how big, for this screen ──────────
    let halfW = 1;
    let halfH = 1;
    const layout = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        halfW = halfH * camera.aspect;
        const wide = w >= 900;
        const off = uniforms.uOffset.value;
        const sc = uniforms.uScale.value;
        // The name: centred in the upper part, clear of the line under it.
        sc[0] = Math.min(0.82, (2 * halfW * 0.86) / 9.2);
        off[0].set(0, wide ? 0.7 : 1.1, 0);
        // Projects: beside the words on a wide screen, above them on a phone.
        for (let i = 1; i <= 4; i++) {
            sc[i] = wide ? Math.min(1, (halfW * 0.92) / 3.6, (2 * halfH * 0.8) / 5.6) : Math.min(1, (2 * halfW * 0.92) / 6.4, (halfH * 0.95) / 2.9);
            off[i].set(wide ? halfW * 0.4 : 0, wide ? 0 : halfH * 0.36, 0);
        }
        sc[5] = Math.min(1.1, (2 * halfW) / 9);
        off[5].set(0, wide ? -0.3 : 0.2, -1.5);
        // Smaller dots on a small screen: the shapes are smaller, the swarm the same size.
        uniforms.uSize.value = (wide ? 30 : 21) * Math.max(0.75, Math.min(1.15, h / 900));
    };
    layout();
    window.addEventListener("resize", layout);

    // ── Input ────────────────────────────────────────────────────────────────
    const pointer = { x: 0, y: 0, active: false };
    const onMove = (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
        pointer.active = true;
    };
    const onLeave = () => (pointer.active = false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    // ── Loop ─────────────────────────────────────────────────────────────────
    let target = 0;
    let raf = 0;
    let last = performance.now();
    const cam = { x: 0, y: 0 };
    const tick = (now: number) => {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const u = uniforms;
        u.uTime.value += dt;
        // Ease towards the scroll's target; a little looser under reduced motion (snappier).
        const k = snap ? 1 : 1 - Math.exp(-dt * (reducedMotion ? 14 : 4.5));
        const before = u.uProgress.value;
        u.uProgress.value += (target - u.uProgress.value) * k;
        const speed = Math.abs(u.uProgress.value - before) / Math.max(dt, 1e-3);
        // The record turns; scrolling gives it a push.
        u.uSpin.value -= dt * (0.55 + Math.min(speed * 6, 6));

        // The mouse, on the z = 0 plane.
        const mx = pointer.active ? pointer.x * halfW : 99;
        const my = pointer.active ? pointer.y * halfH : 99;
        u.uMouse.value.set(mx, my);
        u.uMouseOn.value += ((pointer.active ? 1 : 0) - u.uMouseOn.value) * k;

        // A slow drift, and the camera leans with the mouse: the shapes are 3D.
        if (!reducedMotion) {
            cam.x += ((pointer.active ? pointer.x : 0) * 0.9 - cam.x) * k * 0.6;
            cam.y += ((pointer.active ? pointer.y : 0) * 0.6 - cam.y) * k * 0.6;
            camera.position.x = cam.x;
            camera.position.y = cam.y;
            camera.lookAt(0, 0, 0);
            points.rotation.y = Math.sin(u.uTime.value * 0.25) * 0.12;
            points.rotation.x = Math.sin(u.uTime.value * 0.19) * 0.05;
        }
        renderer.render(scene, camera);
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return {
        setTarget(p) {
            target = Math.max(0, Math.min(SCENES - 1, p));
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
