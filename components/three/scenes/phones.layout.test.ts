import { describe, expect, it } from "vitest";
import { FAN_TILT, fanLayout, fanRadius } from "./phones.layout";

const ps = Array.from({ length: 41 }, (_, k) => k / 40);

describe("fanLayout", () => {
    it("stacks every phone at p = 0: x and rot are 0", () => {
        for (const n of [1, 2, 3, 5, 6]) {
            for (const phone of fanLayout(0, n)) {
                expect(phone.x).toBe(0);
                expect(phone.rot).toBe(0);
            }
        }
    });

    it("spreads symmetrically at p = 1: rot[0] === -rot[n-1], max |rot| <= 0.35", () => {
        for (const n of [2, 3, 5, 6]) {
            const fan = fanLayout(1, n);
            expect(fan[0].rot).toBe(-fan[n - 1].rot);
            expect(Math.max(...fan.map((f) => Math.abs(f.rot)))).toBeLessThanOrEqual(0.35);
            expect(Math.abs(fan[0].rot)).toBeGreaterThan(0.3); // it really fans
        }
    });

    it("lays the open fan out left to right: x increases with index at p = 1", () => {
        for (const n of [2, 3, 5, 6]) {
            const fan = fanLayout(1, n);
            for (let i = 1; i < n; i++) expect(fan[i].x).toBeGreaterThan(fan[i - 1].x);
        }
    });

    it("returns a pose per phone", () => {
        expect(fanLayout(0.5, 5)).toHaveLength(5);
        expect(fanLayout(0.5, 3)).toHaveLength(3);
    });

    it("is mirrored about the centre at every step of the deal", () => {
        for (const n of [3, 4, 5]) {
            for (const p of ps) {
                const fan = fanLayout(p, n);
                for (let i = 0; i < n; i++) {
                    expect(fan[i].x).toBe(-fan[n - 1 - i].x + 0);
                    expect(fan[i].rot).toBe(-fan[n - 1 - i].rot + 0);
                }
            }
        }
    });

    it("never tilts a phone past 0.35 rad, tilting the open fan outward like a hand of cards", () => {
        expect(FAN_TILT).toBeLessThanOrEqual(0.35);
        for (const n of [3, 5]) {
            for (const p of ps) for (const f of fanLayout(p, n)) expect(Math.abs(f.rot)).toBeLessThanOrEqual(0.35);
            // Left of centre leans left (counter-clockwise), right of centre leans right.
            const fan = fanLayout(1, n);
            expect(fan[0].rot).toBeGreaterThan(0);
            expect(fan[n - 1].rot).toBeLessThan(0);
        }
    });

    it("keeps the centre phone where the stack stands, square, the whole time", () => {
        for (const p of ps) {
            const mid = fanLayout(p, 5)[2];
            expect(mid.x).toBe(0);
            expect(mid.rot).toBe(0);
        }
    });

    it("opens steadily: every phone only ever moves outward as progress grows", () => {
        for (const n of [3, 5]) {
            let prev = fanLayout(0, n);
            for (const p of ps.slice(1)) {
                const next = fanLayout(p, n);
                next.forEach((f, i) => {
                    expect(Math.abs(f.x)).toBeGreaterThanOrEqual(Math.abs(prev[i].x) - 1e-12);
                    expect(Math.abs(f.rot)).toBeGreaterThanOrEqual(Math.abs(prev[i].rot) - 1e-12);
                });
                prev = next;
            }
        }
    });

    it("deals the outer phones a beat after the inner ones start", () => {
        const early = fanLayout(0.08, 5);
        expect(Math.abs(early[1].rot)).toBeGreaterThan(0);
        expect(early[0].rot).toBe(0);
    });

    it("keeps the stack in a fixed order: the centre phone on top, every phone at its own depth", () => {
        for (const n of [3, 4, 5]) {
            for (const p of [0, 0.5, 1]) {
                const zs = fanLayout(p, n).map((f) => f.z);
                expect(new Set(zs).size).toBe(n);
                expect(Math.max(...zs)).toBe(fanLayout(p, n)[Math.floor((n - 1) / 2)].z);
            }
            // Further out sits further back.
            const z = fanLayout(1, n).map((f) => f.z);
            expect(z[0]).toBeLessThan(z[1]);
            expect(z[n - 1]).toBeLessThan(z[n - 2]);
        }
    });

    it("clamps progress outside [0, 1]", () => {
        expect(fanLayout(-0.5, 5)).toEqual(fanLayout(0, 5));
        expect(fanLayout(1.7, 5)).toEqual(fanLayout(1, 5));
    });

    it("handles a single phone and no phones", () => {
        expect(fanLayout(1, 1)).toEqual([{ x: 0, rot: 0, z: 0 }]);
        expect(fanLayout(1, 0)).toEqual([]);
        expect(fanRadius(1)).toBe(0);
    });

    it("pivots the fan about a point below it: x is the arc's sweep at the phone's tilt", () => {
        const fan = fanLayout(1, 5);
        const r = fanRadius(5);
        expect(r).toBeGreaterThan(0);
        for (const f of fan) expect(f.x).toBeCloseTo(-r * Math.sin(f.rot), 12);
    });
});
