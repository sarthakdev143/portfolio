// components/world/state.ts
// What the lake looks like at one instant, as plain numbers, and the arithmetic to move
// between two instants. Kept free of WebGL so it can be tested and reasoned about.

export type Vec3 = [number, number, number];

/** One time of day. Colours are sRGB hex; the engine linearises them. */
export type Palette = {
    skyTop: string;
    skyHor: string;
    fog: string;
    sun: string;
    sunDir: Vec3;
    deep: string;
    ink: string;
    lamp: string;
    fogA: number;
    fogD: number;
    stars: number;
    exposure: number;
    mist: number;
};

export type Monument = {
    word: string;
    /** Cap height in world units. */
    height: number;
    /** Distance down the lake (positive). */
    z: number;
    x: number;
    /** 0 standing, 1 fully under water. */
    sink: number;
    /** Extra tracking, in em. */
    tracking: number;
};

export type Light = { pos: Vec3; intensity: number };

export type WorldState = {
    camPos: Vec3;
    camLook: Vec3;
    fov: number;
    palette: Palette;
    monuments: Monument[];
    /** The hanging drop; `wobble` (default 1) scales how much it trembles. */
    drop: { pos: Vec3; r: number; wobble?: number };
    lights: Light[];
};

export const PALETTES = {
    dawn: {
        skyTop: "#7a838d", skyHor: "#dddcd6", fog: "#d4d4d0", sun: "#fff0d8", sunDir: [-0.32, 0.07, -1],
        deep: "#141a1f", ink: "#131518", lamp: "#ffe3b8", fogA: 0.012, fogD: 0.0016, stars: 0, exposure: 1.05, mist: 0.8,
    },
    day: {
        skyTop: "#76828f", skyHor: "#e2e3e1", fog: "#d8dadb", sun: "#fff6e8", sunDir: [0.28, 0.3, -1],
        deep: "#18212a", ink: "#15181b", lamp: "#ffe3b8", fogA: 0.01, fogD: 0.0013, stars: 0, exposure: 1.0, mist: 0.6,
    },
    afternoon: {
        skyTop: "#6a717c", skyHor: "#d7d4cf", fog: "#cbc8c4", sun: "#ffe4c4", sunDir: [0.45, 0.14, -1],
        deep: "#181c21", ink: "#141518", lamp: "#ffd9a0", fogA: 0.012, fogD: 0.0016, stars: 0, exposure: 1.0, mist: 0.7,
    },
    dusk: {
        skyTop: "#2c3341", skyHor: "#aaa49e", fog: "#8d8a88", sun: "#ffb47a", sunDir: [0.34, 0.035, -1],
        deep: "#0e1115", ink: "#0d0e10", lamp: "#ffc980", fogA: 0.016, fogD: 0.002, stars: 0.15, exposure: 1.0, mist: 0.9,
    },
    blueHour: {
        skyTop: "#141b27", skyHor: "#59657c", fog: "#48536a", sun: "#ff9e66", sunDir: [0.38, -0.015, -1],
        deep: "#07090d", ink: "#0a0c10", lamp: "#ffc070", fogA: 0.016, fogD: 0.0021, stars: 0.4, exposure: 1.0, mist: 0.9,
    },
    night: {
        skyTop: "#06080b", skyHor: "#1a1f26", fog: "#141920", sun: "#a9bbd0", sunDir: [0.55, 0.2, -1],
        deep: "#040506", ink: "#a7afb8", lamp: "#ffcf8a", fogA: 0.014, fogD: 0.0022, stars: 1, exposure: 1.0, mist: 0.9,
    },
    predawn: {
        skyTop: "#2a313d", skyHor: "#8f97a0", fog: "#7c848d", sun: "#dcc8ae", sunDir: [-0.3, 0.025, -1],
        deep: "#0c0f13", ink: "#15181c", lamp: "#ffd9a0", fogA: 0.016, fogD: 0.002, stars: 0.35, exposure: 1.0, mist: 1,
    },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
};
/** Ease in-out, a little firmer than smoothstep: for camera moves. */
export const easeInOut = (t: number) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function hexToRgb(hex: string): Vec3 {
    const n = parseInt(hex.replace("#", ""), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex([r, g, b]: Vec3): string {
    const c = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
    return `#${c(r)}${c(g)}${c(b)}`;
}
/** sRGB → linear, the space the shader lights in. */
export const toLinear = (rgb: Vec3): Vec3 => rgb.map((v) => Math.pow(v, 2.2)) as Vec3;

export function mixHex(a: string, b: string, t: number): string {
    return rgbToHex(lerp3(hexToRgb(a), hexToRgb(b), t));
}

export function mixPalette(a: Palette, b: Palette, t: number): Palette {
    if (t <= 0) return a;
    if (t >= 1) return b;
    return {
        skyTop: mixHex(a.skyTop, b.skyTop, t),
        skyHor: mixHex(a.skyHor, b.skyHor, t),
        fog: mixHex(a.fog, b.fog, t),
        sun: mixHex(a.sun, b.sun, t),
        sunDir: lerp3(a.sunDir, b.sunDir, t),
        deep: mixHex(a.deep, b.deep, t),
        ink: mixHex(a.ink, b.ink, t),
        lamp: mixHex(a.lamp, b.lamp, t),
        fogA: lerp(a.fogA, b.fogA, t),
        fogD: lerp(a.fogD, b.fogD, t),
        stars: lerp(a.stars, b.stars, t),
        exposure: lerp(a.exposure, b.exposure, t),
        mist: lerp(a.mist, b.mist, t),
    };
}

/** Relative luminance of an sRGB hex, 0–1: picks the HUD's ink against the sky. */
export function luminance(hex: string): number {
    const [r, g, b] = toLinear(hexToRgb(hex));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Blend two instants. Words that both instants share move in place; a word only one of
 * them has sinks into the lake (or rises out of it) as `t` crosses — the outgoing word
 * is under water by t = 0.6, the incoming one is up from t = 0.4.
 */
export function mixWorld(a: WorldState, b: WorldState, t: number): WorldState {
    if (t <= 0) return a;
    if (t >= 1) return b;
    const monuments: Monument[] = [];
    for (const m of a.monuments) {
        const twin = b.monuments.find((n) => n.word === m.word);
        if (twin) {
            monuments.push({
                ...m,
                height: lerp(m.height, twin.height, t),
                z: lerp(m.z, twin.z, t),
                x: lerp(m.x, twin.x, t),
                sink: lerp(m.sink, twin.sink, t),
            });
        } else {
            monuments.push({ ...m, sink: lerp(m.sink, 1, smooth(t / 0.6)) });
        }
    }
    for (const n of b.monuments) {
        if (a.monuments.some((m) => m.word === n.word)) continue;
        monuments.push({ ...n, sink: lerp(1, n.sink, smooth((t - 0.4) / 0.6)) });
    }
    const lights: Light[] = [];
    const nl = Math.max(a.lights.length, b.lights.length);
    for (let i = 0; i < nl; i++) {
        const la = a.lights[i], lb = b.lights[i];
        if (la && lb) lights.push({ pos: lerp3(la.pos, lb.pos, t), intensity: lerp(la.intensity, lb.intensity, t) });
        else if (la) lights.push({ pos: la.pos, intensity: la.intensity * (1 - smooth(t / 0.5)) });
        else if (lb) lights.push({ pos: lb.pos, intensity: lb.intensity * smooth((t - 0.5) / 0.5) });
    }
    const e = easeInOut(t);
    return {
        camPos: lerp3(a.camPos, b.camPos, e),
        camLook: lerp3(a.camLook, b.camLook, e),
        fov: lerp(a.fov, b.fov, e),
        palette: mixPalette(a.palette, b.palette, t),
        monuments: monuments.filter((m) => m.sink < 0.999).slice(0, 2),
        drop: { pos: lerp3(a.drop.pos, b.drop.pos, e), r: lerp(a.drop.r, b.drop.r, t) },
        lights,
    };
}

// ── Camera ───────────────────────────────────────────────────────────────────

export type Basis = { f: Vec3; r: Vec3; u: Vec3 };

const norm = (v: Vec3): Vec3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function cameraBasis(pos: Vec3, look: Vec3): Basis {
    const f = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    return { f, r, u };
}

/**
 * Where a point lands on screen, in CSS pixels, for the shader's camera
 * (uv = (frag − res/2) / res.y, ray = f + (uv.x·r + uv.y·u)·2·tan(fov/2)).
 */
export function project(p: Vec3, pos: Vec3, basis: Basis, fovDeg: number, w: number, h: number) {
    const d: Vec3 = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]];
    const z = dot(d, basis.f);
    if (z <= 0.05) return { x: 0, y: 0, depth: z, visible: false };
    const k = 2 * Math.tan((fovDeg * Math.PI) / 360);
    const ux = dot(d, basis.r) / z / k;
    const uy = dot(d, basis.u) / z / k;
    const x = w / 2 + ux * h;
    const y = h / 2 - uy * h;
    return { x, y, depth: z, visible: x > -80 && x < w + 80 && y > -80 && y < h + 80 };
}

/** The view ray through a screen position (CSS px), normalised. */
export function screenRay(sx: number, sy: number, pos: Vec3, basis: Basis, fovDeg: number, w: number, h: number): Vec3 {
    const k = 2 * Math.tan((fovDeg * Math.PI) / 360);
    const ux = (sx - w / 2) / h, uy = -(sy - h / 2) / h;
    return norm([
        basis.f[0] + (ux * basis.r[0] + uy * basis.u[0]) * k,
        basis.f[1] + (ux * basis.r[1] + uy * basis.u[1]) * k,
        basis.f[2] + (ux * basis.r[2] + uy * basis.u[2]) * k,
    ]);
}

/** The point on the water under a screen position, or null above the horizon. */
export function waterUnder(sx: number, sy: number, pos: Vec3, basis: Basis, fovDeg: number, w: number, h: number): Vec3 | null {
    const k = 2 * Math.tan((fovDeg * Math.PI) / 360);
    const ux = (sx - w / 2) / h, uy = -(sy - h / 2) / h;
    const rd = norm([
        basis.f[0] + (ux * basis.r[0] + uy * basis.u[0]) * k,
        basis.f[1] + (ux * basis.r[1] + uy * basis.u[1]) * k,
        basis.f[2] + (ux * basis.r[2] + uy * basis.u[2]) * k,
    ]);
    if (rd[1] >= -1e-3) return null;
    const t = -pos[1] / rd[1];
    if (t > 60) return null;
    return [pos[0] + rd[0] * t, 0, pos[2] + rd[2] * t];
}

// ── The lake's clock ─────────────────────────────────────────────────────────

/** Minutes after midnight → "06:12". */
export function clockLabel(minutes: number): string {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** A word for the light at a given minute. */
export function lightLabel(minutes: number): string {
    const m = ((minutes % 1440) + 1440) % 1440;
    if (m < 5 * 60) return "night";
    if (m < 6 * 60) return "first light";
    if (m < 8 * 60) return "dawn";
    if (m < 12 * 60) return "morning";
    if (m < 16 * 60) return "afternoon";
    if (m < 18 * 60) return "late afternoon";
    if (m < 19 * 60) return "dusk";
    if (m < 20 * 60) return "blue hour";
    return "night";
}

/** A deterministic 0–1 hash of an integer (for placing drops the same way every visit). */
export function hash01(n: number): number {
    let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
}
