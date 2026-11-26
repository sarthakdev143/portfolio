import { describe, expect, it } from "vitest";
import { EXPERIENCE_DATA, PROJECTS } from "@/lib/config";
import {
    AUGMENT_STEP,
    CHAPTERS,
    DROP,
    EIGHTX_PRS,
    FLAGSHIP_PROOF,
    INDEX_PROJECTS,
    RECORD_CLIENTS,
    RECORD_STEPS,
    SPLASH_P,
    caseScene,
    rainAt,
    rainCount,
    recordWord,
    stepOf,
    steppedMonuments,
    wideness,
} from "./chapters";
import { stationsFor, stepAt, stepCount } from "./constellation";
import { edgesFor } from "./labels";
import { scrambleFrame } from "./scramble";
import { beatsBetween, panFor } from "./sound";
import {
    PALETTES,
    cameraBasis,
    clockLabel,
    hash01,
    lightLabel,
    luminance,
    mixPalette,
    mixWorld,
    project,
    waterUnder,
    type WorldState,
} from "./state";

const ctx = { aspect: 1.6, hover: null };

describe("the day", () => {
    it("runs hero, 8x, three flagships, index, record, contact", () => {
        expect(CHAPTERS.map((c) => c.id)).toEqual(["hero", "8x", "downbeat", "doomscroller", "oss-scout", "index", "record", "contact"]);
    });

    it("keeps its clock moving forward, chapter to chapter", () => {
        for (let i = 0; i < CHAPTERS.length; i++) {
            const [a, b] = CHAPTERS[i].clock;
            expect(b).toBeGreaterThan(a);
            if (i > 0) expect(a).toBeGreaterThan(CHAPTERS[i - 1].clock[1]);
        }
        // and closes the loop at the hour it opened, a day later
        expect(CHAPTERS[CHAPTERS.length - 1].clock[1] - 1440).toBe(CHAPTERS[0].clock[0]);
    });

    it("lands every scheduled drop inside its chapter", () => {
        for (const ch of CHAPTERS)
            for (const e of ch.events) {
                expect(e.p).toBeGreaterThan(0);
                expect(e.p).toBeLessThanOrEqual(1);
            }
    });

    it("gives every chapter a whole world at its start, middle and end", () => {
        for (const ch of CHAPTERS)
            for (const p of [0, 0.5, 1]) {
                const s = ch.state(p, ctx);
                expect(s.monuments.length).toBeLessThanOrEqual(2);
                expect(s.lights.length).toBeLessThanOrEqual(8);
                expect(Number.isFinite(s.camPos[1])).toBe(true);
            }
    });
});

describe("the hero's drop", () => {
    it("hangs, falls, and meets the water at SPLASH_P", () => {
        const hero = CHAPTERS[0];
        expect(hero.state(0, ctx).drop.pos[1]).toBeCloseTo(DROP.y);
        const before = hero.state(SPLASH_P - 0.01, ctx).drop.pos[1];
        const after = hero.state(SPLASH_P + 0.01, ctx).drop.pos[1];
        expect(before).toBeGreaterThan(0);
        expect(after).toBeLessThan(0);
        expect(hero.state(1, ctx).drop.r).toBe(0);
    });
});

describe("8x: one drop per merged PR", () => {
    it("schedules exactly the PR count from lib/config", () => {
        expect(EIGHTX_PRS).toBe(273);
        expect(CHAPTERS[1].events).toHaveLength(273);
    });

    it("counts up monotonically and reaches the total", () => {
        let last = -1;
        for (let p = 0; p <= 1.0001; p += 0.01) {
            const n = rainCount(p);
            expect(n).toBeGreaterThanOrEqual(last);
            last = n;
        }
        expect(rainCount(1)).toBe(273);
        expect(rainCount(0)).toBe(0);
        expect(rainAt(272)).toBeLessThan(1);
    });
});

describe("flagships raise a proof, not a name", () => {
    it("has one standing word and note for each flagship project", () => {
        for (const p of PROJECTS.filter((x) => x.tier === "flagship")) {
            expect(FLAGSHIP_PROOF[p.slug].word).toMatch(/\S/);
            expect(FLAGSHIP_PROOF[p.slug].note).toMatch(/\S/);
            const ch = CHAPTERS.find((c) => c.id === p.slug)!;
            expect(ch.state(0.5, ctx).monuments[0].word).toBe(FLAGSHIP_PROOF[p.slug].word);
        }
    });

    it("every proof is a fact the project's own copy states", () => {
        const text = (slug: string) => JSON.stringify(PROJECTS.find((p) => p.slug === slug));
        expect(text("doomscroller")).toContain("1,100+");
        expect(text("oss-scout")).toContain("merged at OWASP");
        expect(text("downbeat")).toMatch(/without a byte leaving your browser/);
    });

    it("lights each lantern once the pulse reaches it", () => {
        const ch = CHAPTERS.find((c) => c.id === "downbeat")!;
        expect(ch.state(0, ctx).lights.every((l) => l.intensity < 0.5)).toBe(true);
        expect(ch.state(1, ctx).lights.every((l) => l.intensity > 0.9)).toBe(true);
    });
});

describe("constellations", () => {
    it("lays out every node of every project's real diagram", () => {
        for (const p of PROJECTS) {
            const st = stationsFor(p.diagram);
            const d = p.diagram;
            const n = d.kind === "fanout" ? d.agents.length + 3 : d.kind === "secure" ? 3 : d.nodes.length;
            expect(st).toHaveLength(n);
            for (const s of st) expect(s.pos[1]).toBeGreaterThan(0);
        }
    });

    it("fires in data-flow order and finishes before the chapter leaves", () => {
        const st = stationsFor(PROJECTS.find((p) => p.slug === "downbeat")!.diagram);
        const steps = stepCount(st);
        expect(steps).toBe(4);
        expect(stepAt(0, steps)).toBeLessThan(stepAt(steps - 1, steps));
        expect(stepAt(steps - 1, steps)).toBeLessThan(0.8);
    });

    it("wires each step to the next, and closes a loop", () => {
        const loop = stationsFor(PROJECTS.find((p) => p.slug === "doomscroller")!.diagram);
        const edges = edgesFor(loop, true);
        expect(edges).toHaveLength(loop.length);
        expect(edges[edges.length - 1]).toEqual([loop.length - 1, 0]);
    });

    it("gives every index project a constellation", () => {
        expect(INDEX_PROJECTS).toHaveLength(7);
    });
});

describe("the record", () => {
    it("is one step per role, then the coda", () => {
        expect(RECORD_STEPS).toBe(EXPERIENCE_DATA.length + 1);
        expect(stepOf(0, RECORD_STEPS)).toBe(0);
        expect(stepOf(0.999, RECORD_STEPS)).toBe(RECORD_STEPS - 1);
        expect(stepOf(1, RECORD_STEPS)).toBe(RECORD_STEPS - 1);
    });

    it("raises each company as written", () => {
        expect(EXPERIENCE_DATA.map((j) => recordWord(j.company))).toEqual(["8x", "iMerit", "AUGMENT", "RAVWOLF"]);
    });

    it("lights Augment's three accounts only on Augment's step", () => {
        expect(RECORD_CLIENTS.map((c) => c.label)).toEqual(["DX Kulture", "Samsung SDS", "American College of Radiology"]);
        const rec = CHAPTERS.find((c) => c.id === "record")!;
        const on = rec.state((AUGMENT_STEP + 0.5) / RECORD_STEPS, ctx).lights.slice(-3);
        const off = rec.state(0.5 / RECORD_STEPS, ctx).lights.slice(-3);
        expect(on.every((l) => l.intensity > 0.5)).toBe(true);
        expect(off.every((l) => l.intensity === 0)).toBe(true);
    });

    it("sinks one word as the next rises, never more than two", () => {
        const base = { height: 8, z: 100, x: 0, tracking: 0 };
        expect(steppedMonuments(["A", "B"], 0.2, base).map((m) => m.word)).toEqual(["A"]);
        const mid = steppedMonuments(["A", "B"], 0.45, base);
        expect(mid.map((m) => m.word)).toEqual(["A", "B"]);
        expect(steppedMonuments(["A", null], 0.9, base)).toEqual([]);
    });
});

describe("blending two moments", () => {
    const a = CHAPTERS[0].state(0, ctx);
    const b = CHAPTERS[1].state(0, ctx);

    it("returns either end exactly", () => {
        expect(mixWorld(a, b, 0)).toBe(a);
        expect(mixWorld(a, b, 1)).toBe(b);
    });

    it("sinks the outgoing word and raises the incoming one", () => {
        const early = mixWorld(a, b, 0.3).monuments.map((m) => m.word);
        const late = mixWorld(a, b, 0.8).monuments.map((m) => m.word);
        expect(early).toContain("SARTHAK");
        expect(late).toContain("273");
        expect(late).not.toContain("SARTHAK");
    });

    it("mixes palettes channel by channel", () => {
        const m = mixPalette(PALETTES.dawn, PALETTES.night, 0.5);
        expect(luminance(m.skyTop)).toBeLessThan(luminance(PALETTES.dawn.skyTop));
        expect(luminance(m.skyTop)).toBeGreaterThan(luminance(PALETTES.night.skyTop));
    });
});

describe("the camera", () => {
    const s: WorldState = CHAPTERS[0].state(0, ctx);
    const basis = cameraBasis(s.camPos, s.camLook);

    it("projects the point it looks at to the middle of the screen", () => {
        const p = project(s.camLook, s.camPos, basis, s.fov, 1600, 1000);
        expect(p.x).toBeCloseTo(800, 3);
        expect(p.y).toBeCloseTo(500, 3);
    });

    it("finds the water under a screen point, and projects it back there", () => {
        const w = waterUnder(400, 800, s.camPos, basis, s.fov, 1600, 1000)!;
        expect(w[1]).toBe(0);
        const back = project(w, s.camPos, basis, s.fov, 1600, 1000);
        expect(back.x).toBeCloseTo(400, 2);
        expect(back.y).toBeCloseTo(800, 2);
    });

    it("finds no water above the horizon", () => {
        expect(waterUnder(800, 20, s.camPos, basis, s.fov, 1600, 1000)).toBeNull();
    });

    it("narrows its framing on a phone held upright", () => {
        expect(wideness(390 / 844)).toBe(0);
        expect(wideness(16 / 10)).toBe(1);
    });
});

describe("case-study covers", () => {
    it("has a scene for every case study", () => {
        for (const slug of ["8x", "downbeat", "doomscroller", "oss-scout"]) {
            const sc = caseScene(slug);
            expect(sc.stations.length).toBeGreaterThan(0);
            expect(sc.state(ctx).monuments).toHaveLength(1);
        }
    });
});

describe("the lake's clock", () => {
    it("prints a 24-hour time, wrapping past midnight", () => {
        expect(clockLabel(372)).toBe("06:12");
        expect(clockLabel(1490)).toBe("00:50");
        expect(clockLabel(1812)).toBe("06:12");
    });

    it("names the light", () => {
        expect(lightLabel(372)).toBe("dawn");
        expect(lightLabel(13 * 60)).toBe("afternoon");
        expect(lightLabel(18 * 60 + 30)).toBe("dusk");
        expect(lightLabel(19 * 60 + 20)).toBe("blue hour");
        expect(lightLabel(23 * 60)).toBe("night");
    });
});

describe("small arithmetic", () => {
    it("hashes deterministically into 0–1", () => {
        for (let i = 0; i < 100; i++) {
            const h = hash01(i);
            expect(h).toBeGreaterThanOrEqual(0);
            expect(h).toBeLessThan(1);
            expect(hash01(i)).toBe(h);
        }
    });

    it("decodes text left to right and settles exactly", () => {
        expect(scrambleFrame("CLIP", 1)).toBe("CLIP");
        expect(scrambleFrame("CLIP", 0)).not.toBe("CLIP");
        expect(scrambleFrame("A B", 0)[1]).toBe(" ");
    });

    it("lands only the beats that fell since the last frame", () => {
        const beats = [0.2, 0.7, 1.2, 1.7];
        expect(beatsBetween(beats, 0.5, 1.3)).toEqual([0.7, 1.2]);
        expect(beatsBetween(beats, 1.3, 1.3)).toEqual([]);
        expect(beatsBetween(beats, 1.7, 0.1)).toEqual([]);
    });

    it("pans gently across the screen", () => {
        expect(panFor(0.5)).toBe(0);
        expect(panFor(0)).toBeCloseTo(-0.8);
        expect(panFor(1)).toBeCloseTo(0.8);
    });
});
