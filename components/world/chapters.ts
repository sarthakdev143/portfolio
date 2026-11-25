// components/world/chapters.ts
// The day on the lake, chapter by chapter. Each chapter says what the lake looks like
// at any point of its own scroll (0 → 1), and which drops land where as you pass. All
// of it is a function of scroll, so scrubbing backwards undoes it and a fling can't
// fire everything at once (the controller caps how many land per frame).
import { EIGHTX_DIAGRAM, EXPERIENCE_DATA, PROJECTS, type Project } from "@/lib/config";
import { stationsFor, stepAt, stepCount, type Plot, type Station } from "./constellation";
import { PALETTES, clamp01, hash01, lerp, mixPalette, smooth, type Monument, type Palette, type Vec3, type WorldState } from "./state";

export type ChapterId = "hero" | "8x" | "downbeat" | "doomscroller" | "oss-scout" | "index" | "record" | "contact";

export type SoundKind = "plink" | "splash" | "node";
export type DropEvent = { p: number; x: number; z: number; amp: number; sound: SoundKind };

/** What the page tells the lake besides scroll: the screen's shape and what's hovered. */
export type SceneCtx = { aspect: number; hover: string | null; recordHover: number | null };

export type ChapterDef = {
    id: ChapterId;
    /** Ink of the page over this stretch of sky. */
    tone: "light" | "dark";
    /** The lake's clock across the chapter, in minutes from the first midnight. */
    clock: [number, number];
    state: (p: number, ctx: SceneCtx) => WorldState;
    events: DropEvent[];
    stations: Station[];
    /** A HUD line set over the chapter's standing word, saying what the word means. */
    note?: string;
};

/** 0 on a phone held upright, 1 on a 16:10 desktop. */
export const wideness = (aspect: number) => clamp01((aspect - 0.55) / (1.5 - 0.55));

const NONE = { pos: [0, -5, 0] as Vec3, r: 0 };

/** The time the hero's drop hangs, and where. */
export const DROP = { y: 1.35, z: -0.6, r: 0.36, fallFrom: 0.42, fallTo: 0.84 } as const;
const dropX = (w: number) => lerp(0.55, 1.9, w);
/** Where in the hero's scroll the falling drop meets the water. */
export const SPLASH_P = DROP.fallFrom + (DROP.fallTo - DROP.fallFrom) * Math.sqrt(DROP.y / (DROP.y + 0.75));

function heroState(p: number, ctx: SceneCtx): WorldState {
    const w = wideness(ctx.aspect);
    const f = clamp01((p - DROP.fallFrom) / (DROP.fallTo - DROP.fallFrom));
    const y = DROP.y - (DROP.y + 0.75) * f * f;
    return {
        camPos: [0, 0.75, 6],
        camLook: [0, lerp(1.1, 0.72, smooth(f)), -20],
        fov: lerp(46, 36, w),
        palette: PALETTES.dawn,
        monuments: [{ word: "SARTHAK", height: lerp(7.5, 13.5, w), z: 120, x: 0, sink: 0, tracking: lerp(0.1, 0.38, w) }],
        drop: { pos: [dropX(w), y, DROP.z], r: f >= 1 ? 0 : DROP.r },
        lights: [],
    };
}

// ── 8x: 273 merged PRs, one drop each ────────────────────────────────────────

export const EIGHTX_PRS = Number(EXPERIENCE_DATA[0].metrics?.find((m) => m.label === "Merged PRs")?.value ?? 273);

/** Where in the chapter the k-th of the 273 drops lands. */
export const rainAt = (k: number) => 0.06 + 0.84 * Math.pow(k / EIGHTX_PRS, 0.92);

const RAIN: DropEvent[] = Array.from({ length: EIGHTX_PRS }, (_, k) => ({
    p: rainAt(k),
    x: lerp(-3.4, 7.5, hash01(k * 7 + 1)),
    z: lerp(-2.2, -13.5, hash01(k * 13 + 5)),
    amp: lerp(0.014, 0.026, hash01(k * 3 + 11)),
    sound: "plink",
}));

/** How many of the drops have landed at a point of the chapter. */
export function rainCount(p: number): number {
    let n = 0;
    for (let k = 0; k < EIGHTX_PRS; k++) if (rainAt(k) <= p) n = k + 1;
    return n;
}

function eightxState(p: number, ctx: SceneCtx): WorldState {
    const w = wideness(ctx.aspect);
    return {
        camPos: [0, 2.4, 7],
        camLook: [lerp(1.4, 0.6, w), 0.1, -10],
        fov: lerp(50, 40, w),
        palette: mixPalette(PALETTES.dawn, PALETTES.day, smooth(0.35 + p)),
        monuments: [{ word: "273", height: lerp(9, 15, w), z: 90, x: lerp(3, 15, w), sink: 0, tracking: 0.04 }],
        drop: NONE,
        lights: [],
    };
}

// ── Flagships: the architecture, as lanterns ─────────────────────────────────

const project = (slug: string): Project => {
    const p = PROJECTS.find((x) => x.slug === slug);
    if (!p) throw new Error(`No project "${slug}" in lib/config`);
    return p;
};

/** The word a project raises out of the lake. */
export function monumentWord(p: Project): string {
    const special: Record<string, string> = { "yt-automation-factory": "FACTORY", "pdf-encryption-research": "PDF", "sentinel-c2": "SENTINEL" };
    return special[p.slug] ?? p.title.split(" ")[0];
}

function litFor(stations: Station[], p: number) {
    const steps = stepCount(stations);
    return stations.map((s) => ({ pos: [s.pos[0], 0.06, s.pos[2]] as Vec3, intensity: 0.14 + 0.86 * smooth((p - stepAt(s.step, steps)) / 0.05) }));
}

function firesFor(stations: Station[]): DropEvent[] {
    const steps = stepCount(stations);
    return stations.map((s) => ({ p: stepAt(s.step, steps), x: s.pos[0], z: s.pos[2], amp: 0.018, sound: "node" as const }));
}

/**
 * Each flagship raises its proof, not its name (the name is the page's title): one
 * true number or word from lib/config, with a HUD line saying what it counts.
 */
export const FLAGSHIP_PROOF: Record<string, { word: string; note: string }> = {
    downbeat: { word: "0 B", note: "Uploaded · the footage never leaves the browser" },
    doomscroller: { word: "1,100+", note: "Automated tests behind the studio" },
    "oss-scout": { word: "OWASP", note: "Where its first pull request was merged" },
};

function flagship(slug: string, from: Palette, to: Palette, clock: [number, number]): ChapterDef {
    const proj = project(slug);
    const stations = stationsFor(proj.diagram);
    const proof = FLAGSHIP_PROOF[slug];
    return {
        id: slug as ChapterId,
        tone: "light",
        clock,
        stations,
        note: proof.note,
        events: firesFor(stations),
        state: (p, ctx) => {
            const w = wideness(ctx.aspect);
            const mon: Monument = { word: proof.word, height: lerp(6.5, 10, w), z: 100, x: lerp(3, 16, w), sink: 0, tracking: 0.05 };
            return {
                camPos: [lerp(2.6, 0, w), lerp(2.2, 1.5, w), 6.5],
                camLook: [lerp(3.3, 1.4, w), 0.45, -14],
                fov: lerp(52, 38, w),
                palette: mixPalette(from, to, smooth(p)),
                monuments: [mon],
                drop: NONE,
                lights: litFor(stations, p),
            };
        },
    };
}

// ── Night: the index and the record ──────────────────────────────────────────

export const INDEX_PROJECTS = PROJECTS.filter((p) => p.tier === "index");
const INDEX_PLOT: Plot = { x: 2.4, z: -2.2, spanX: 5.6, spanZ: 7.5 };
export const INDEX_STATIONS: Record<string, Station[]> = Object.fromEntries(
    INDEX_PROJECTS.map((p) => [p.slug, stationsFor(p.diagram, INDEX_PLOT)]),
);

function indexState(_p: number, ctx: SceneCtx): WorldState {
    const w = wideness(ctx.aspect);
    const hovered = ctx.hover ? INDEX_PROJECTS.find((p) => p.slug === ctx.hover) : undefined;
    return {
        camPos: [0, 1.05, 6],
        camLook: [0, 1.0, -20],
        fov: lerp(46, 36, w),
        palette: PALETTES.night,
        monuments: hovered ? [{ word: monumentWord(hovered), height: lerp(6, 8.5, w), z: 130, x: lerp(2, 19, w), sink: 0, tracking: 0.08 }] : [],
        drop: NONE,
        lights: hovered ? INDEX_STATIONS[hovered.slug].map((s) => ({ pos: [s.pos[0], 0.06, s.pos[2]] as Vec3, intensity: 0.85 })) : [],
    };
}

/** One lantern far out for each role on the record, in the record's order. */
export const RECORD_LANTERNS: Vec3[] = [
    [-6.5, 0.06, -24],
    [-1.8, 0.06, -32],
    [3.2, 0.06, -27],
    [8.4, 0.06, -36],
];

function recordState(_p: number, ctx: SceneCtx): WorldState {
    const w = wideness(ctx.aspect);
    return {
        camPos: [0, 1.7, 6],
        camLook: [0, 0.9, -20],
        fov: lerp(46, 36, w),
        palette: PALETTES.night,
        monuments: [],
        drop: NONE,
        lights: RECORD_LANTERNS.slice(0, EXPERIENCE_DATA.length).map((pos, i) => ({ pos, intensity: ctx.recordHover === i ? 1 : 0.32 })),
    };
}

export const CONTACT_DROP_R = 0.31;

function contactState(p: number, ctx: SceneCtx): WorldState {
    const w = wideness(ctx.aspect);
    const grow = smooth((p - 0.15) / 0.55);
    return {
        camPos: [0, 0.75, 6],
        camLook: [0, 1.1, -20],
        fov: lerp(46, 36, w),
        palette: mixPalette(PALETTES.predawn, PALETTES.dawn, smooth(p * 1.4)),
        monuments: [],
        // A new drop gathers below the form, where the lake is empty.
        drop: { pos: [lerp(0.2, 0.55, w), 0.52 + (1 - grow) * 0.2, -2.6], r: CONTACT_DROP_R * grow },
        lights: [],
    };
}

// ── The day ──────────────────────────────────────────────────────────────────

const AFTERNOON_SOFT = mixPalette(PALETTES.day, PALETTES.afternoon, 0.5);

export const CHAPTERS: ChapterDef[] = [
    {
        id: "hero",
        tone: "light",
        clock: [372, 400],
        state: heroState,
        stations: [],
        events: [{ p: SPLASH_P, x: dropX(1), z: DROP.z, amp: 0.045, sound: "splash" }],
    },
    {
        id: "8x",
        tone: "light",
        clock: [510, 610],
        state: eightxState,
        stations: [],
        events: RAIN,
    },
    flagship("downbeat", PALETTES.day, AFTERNOON_SOFT, [760, 830]),
    flagship("doomscroller", AFTERNOON_SOFT, PALETTES.afternoon, [920, 1000]),
    flagship("oss-scout", mixPalette(PALETTES.afternoon, PALETTES.dusk, 0.55), PALETTES.dusk, [1085, 1145]),
    { id: "index", tone: "dark", clock: [1290, 1360], state: indexState, stations: [], events: [] },
    { id: "record", tone: "dark", clock: [1390, 1490], state: recordState, stations: [], events: [] },
    { id: "contact", tone: "light", clock: [1760, 1812], state: contactState, stations: [], events: [] },
];

export const chapterIndex = (id: ChapterId) => CHAPTERS.findIndex((c) => c.id === id);

// ── A case study's cover: one still moment of its chapter ────────────────────

export type CaseScene = { state: (ctx: SceneCtx) => WorldState; stations: Station[] };

const EIGHTX_STATIONS = stationsFor(EIGHTX_DIAGRAM);

export function caseScene(slug: string): CaseScene {
    if (slug === "8x") {
        return {
            stations: EIGHTX_STATIONS,
            state: (ctx) => {
                const w = wideness(ctx.aspect);
                return {
                    camPos: [lerp(2.6, 0, w), lerp(2.2, 1.5, w), 6.5],
                    camLook: [lerp(3.3, 1.4, w), 0.45, -14],
                    fov: lerp(52, 38, w),
                    palette: PALETTES.day,
                    monuments: [{ word: "8x", height: lerp(7, 11, w), z: 100, x: lerp(2, 15, w), sink: 0, tracking: 0.04 }],
                    drop: NONE,
                    lights: EIGHTX_STATIONS.map((s) => ({ pos: [s.pos[0], 0.06, s.pos[2]] as Vec3, intensity: 1 })),
                };
            },
        };
    }
    const ch = CHAPTERS.find((c) => c.id === slug);
    if (!ch) throw new Error(`No chapter for the case study "${slug}"`);
    return { stations: ch.stations, state: (ctx) => ch.state(1, ctx) };
}
