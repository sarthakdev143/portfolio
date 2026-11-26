import { describe, expect, it } from "vitest";
import { TICK_COUNT, progressAt, tickHeight, tickIndex, tickInfluence } from "./ticks";

describe("the scrubber's ticks", () => {
    it("has 33 ticks", () => expect(TICK_COUNT).toBe(33));

    it("swells most at the focus and fades away from it", () => {
        expect(tickInfluence(16, 0.5)).toBeCloseTo(1);
        expect(tickInfluence(0, 0.5)).toBeLessThan(0.01);
        expect(tickInfluence(15, 0.5)).toBeGreaterThan(tickInfluence(12, 0.5));
    });

    it("stands majors taller at rest, and grows every tick toward the same peak", () => {
        expect(tickHeight(0, true)).toBeGreaterThan(tickHeight(0, false));
        expect(tickHeight(1, true)).toBeGreaterThanOrEqual(tickHeight(1, false));
        expect(tickHeight(2, false)).toBe(tickHeight(1, false));
    });

    it("maps progress and pointer position onto the bar", () => {
        expect(tickIndex(0)).toBe(0);
        expect(tickIndex(1)).toBe(32);
        expect(tickIndex(0.5)).toBe(16);
        expect(progressAt(150, 100, 200)).toBe(0.25);
        expect(progressAt(50, 100, 200)).toBe(0);
        expect(progressAt(400, 100, 200)).toBe(1);
    });
});
