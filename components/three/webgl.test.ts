import { describe, expect, it } from "vitest";
import { canUseWebGL, pixelRatioFor } from "./webgl";

describe("canUseWebGL", () => {
    it("is false when no WebGL2 context comes back", () => {
        expect(canUseWebGL(() => null)).toBe(false);
        expect(canUseWebGL(() => undefined)).toBe(false);
    });

    it("is true when a context comes back", () => {
        expect(canUseWebGL(() => ({}))).toBe(true);
    });

    it("is false when asking for a context throws", () => {
        expect(
            canUseWebGL(() => {
                throw new Error("blocked");
            }),
        ).toBe(false);
    });

    it("asks for webgl2", () => {
        const asked: string[] = [];
        canUseWebGL((id) => {
            asked.push(id);
            return {};
        });
        expect(asked).toEqual(["webgl2"]);
    });
});

describe("pixelRatioFor", () => {
    it("caps the device pixel ratio at 1.5", () => {
        expect(pixelRatioFor(1440, 2)).toBe(1.5);
        expect(pixelRatioFor(1440, 3)).toBe(1.5);
        expect(pixelRatioFor(1440, 1.25)).toBe(1.25);
        expect(pixelRatioFor(1440, 1)).toBe(1);
    });

    it("draws at 1.0 under 768px wide", () => {
        expect(pixelRatioFor(390, 3)).toBe(1);
        expect(pixelRatioFor(767, 2)).toBe(1);
        expect(pixelRatioFor(768, 2)).toBe(1.5);
    });

    it("never goes below 1", () => {
        expect(pixelRatioFor(1440, 0.5)).toBe(1);
        expect(pixelRatioFor(1440, 0)).toBe(1);
    });
});
