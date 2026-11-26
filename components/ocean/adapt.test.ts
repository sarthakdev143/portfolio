import { describe, expect, it } from "vitest";
import { nextScale } from "./adapt";

const run = (ms: number, n = 45) => Array.from({ length: n }, () => ms);
const base = { scale: 0.8, minScale: 0.62, maxScale: 1.25 };

describe("the lake's render scale", () => {
    it("climbs while frames keep pace with the display", () => {
        const r = nextScale({ ...base, frames: run(16.7), vsync: 16.7 });
        expect(r.scale).toBeGreaterThan(0.8);
    });

    it("drops when frames fall below about 30 fps", () => {
        const r = nextScale({ ...base, frames: run(40), vsync: 16.7 });
        expect(r.scale).toBeLessThan(0.8);
    });

    it("reads a 40 Hz display at 25 ms as keeping up, not as slow", () => {
        const r = nextScale({ ...base, frames: run(25), vsync: Infinity });
        expect(r.vsync).toBe(25);
        expect(r.scale).toBeGreaterThan(0.8);
    });

    it("doesn't mistake a steadily slow GPU for the display once it has seen the display", () => {
        // 25 ms seen earlier (the display); now every frame takes 31 ms.
        const r = nextScale({ ...base, frames: run(31), vsync: 25 });
        expect(r.vsync).toBe(25);
        expect(r.scale).toBe(0.8); // inside the dead band: hold
        const worse = nextScale({ ...base, frames: run(36), vsync: 25 });
        expect(worse.scale).toBeLessThan(0.8);
    });

    it("sharpens a soft picture when there is headroom, even on a faster display", () => {
        // 60 Hz display, the GPU managing 38 fps: climb back toward sharp, then hold.
        expect(nextScale({ ...base, scale: 0.65, frames: run(26), vsync: 16.7 }).scale).toBe(0.7);
        expect(nextScale({ ...base, scale: 0.85, frames: run(26), vsync: 16.7 }).scale).toBe(0.85);
    });

    it("shrinks in proportion to how far behind it is, in one step", () => {
        // 50 ms at 0.85: cost goes with pixels, so ~0.66 lands near 30 ms.
        const r = nextScale({ ...base, scale: 0.85, frames: run(50), vsync: 25 });
        expect(r.scale).toBeGreaterThan(0.62);
        expect(r.scale).toBeLessThan(0.7);
    });

    it("doesn't climb past a ceiling set after a shrink", () => {
        expect(nextScale({ ...base, scale: 0.7, frames: run(16.7), vsync: 16.7, ceiling: 0.72 }).scale).toBe(0.72);
    });

    it("stays inside its limits", () => {
        expect(nextScale({ ...base, scale: 0.62, frames: run(80), vsync: 16.7 }).scale).toBe(0.62);
        expect(nextScale({ ...base, scale: 1.25, frames: run(16.7), vsync: 16.7 }).scale).toBe(1.25);
    });
});
