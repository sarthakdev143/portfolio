import { describe, expect, it } from "vitest";
import { faceSrc, poseSrc, typedState } from "./host";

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
