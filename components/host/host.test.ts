import { describe, expect, it } from "vitest";
import { faceSrc, poseSrc } from "./host";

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
