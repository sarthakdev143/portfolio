import { describe, expect, it } from "vitest";
import { clamp01, damp, lerp, smooth } from "./math";

describe("scene math", () => {
    it("clamps to [0, 1]", () => {
        expect(clamp01(-0.5)).toBe(0);
        expect(clamp01(0.25)).toBe(0.25);
        expect(clamp01(3)).toBe(1);
    });

    it("interpolates", () => {
        expect(lerp(2, 6, 0)).toBe(2);
        expect(lerp(2, 6, 0.5)).toBe(4);
        expect(lerp(2, 6, 1)).toBe(6);
    });

    it("smoothsteps, flat at both ends and clamped outside", () => {
        expect(smooth(-1)).toBe(0);
        expect(smooth(0)).toBe(0);
        expect(smooth(0.5)).toBe(0.5);
        expect(smooth(1)).toBe(1);
        expect(smooth(2)).toBe(1);
        expect(smooth(0.01)).toBeLessThan(0.01);
    });

    it("damps the same distance in one long step as in many short ones", () => {
        let x = 0;
        for (let k = 0; k < 10; k++) x = damp(x, 1, 3, 0.01);
        expect(x).toBeCloseTo(damp(0, 1, 3, 0.1), 12);
        expect(damp(0, 1, 3, 0)).toBe(0);
    });
});
