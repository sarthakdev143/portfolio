import { describe, expect, it } from "vitest";
import { FACE_ART, FACE_ORDER, faceCrop, faceSrc, poseSrc, typedState } from "./model";

describe("typedState", () => {
    it("never shows or finishes a new, shorter line from a stale count", () => {
        expect(typedState({ text: "a long previous line", count: 20 }, "short", false)).toEqual({ count: 0, done: false });
    });
    it("tracks progress for the same text", () => {
        expect(typedState({ text: "hello", count: 5 }, "hello", false)).toEqual({ count: 5, done: true });
        expect(typedState({ text: "hello", count: 2 }, "hello", false)).toEqual({ count: 2, done: false });
    });
    it("shows everything at once under reduced motion", () => {
        expect(typedState({ text: "", count: 0 }, "hello", true)).toEqual({ count: 5, done: true });
    });
});

describe("host asset helpers", () => {
    it("maps poses to cut-out paths", () => {
        expect(poseSrc("wave")).toBe("/character/g-wave.webp");
        expect(poseSrc("laptop")).toBe("/character/g-laptop.webp");
    });
    it("maps faces to indexed heads in order", () => {
        expect(faceSrc("neutral")).toBe("/character/f-0.webp");
        expect(faceSrc("talking")).toBe("/character/f-5.webp");
        expect(faceSrc("determined")).toBe("/character/f-8.webp");
    });
});

describe("faceCrop", () => {
    it("puts every expression's face at the same point in the chip, so swaps don't jitter", () => {
        for (const f of FACE_ORDER) {
            const c = faceCrop(f, 48);
            const { cx, cy } = FACE_ART[f];
            expect(c.left + cx * c.scale).toBeCloseTo(24, 5);
            expect(c.top + cy * c.scale).toBeCloseTo(48 * 0.56, 5);
        }
    });

    it("draws every expression at one scale, sized from its real pixels", () => {
        const a = faceCrop("smile", 48);
        const b = faceCrop("talking", 48);
        expect(a.scale).toBe(b.scale);
        expect(a.width).toBeCloseTo(FACE_ART.smile.width * a.scale, 5);
        expect(b.height).toBeCloseTo(FACE_ART.talking.height * b.scale, 5);
    });
});
