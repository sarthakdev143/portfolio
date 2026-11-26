import { describe, expect, it } from "vitest";
import { cameraDepth, waterAt, DEPTHS, type Anchor } from "./depth";

const anchors: Anchor[] = [
    { top: 0, bottom: 400, depth: 2 },
    { top: 900, bottom: 1500, depth: -10 },
    { top: 2200, bottom: 2600, depth: -30 },
];

describe("the camera's depth", () => {
    it("holds still while a section is read", () => {
        expect(cameraDepth(anchors, 200)).toBe(2);
        expect(cameraDepth(anchors, 1200)).toBe(-10);
        expect(cameraDepth(anchors, 2600)).toBe(-30);
    });

    it("glides between sections, easing in and out", () => {
        const mid = cameraDepth(anchors, 650);
        expect(mid).toBeCloseTo(-4, 5);
        // Eased: barely moving just after leaving a section.
        expect(cameraDepth(anchors, 410)).toBeGreaterThan(1.99);
    });

    it("stays at the ends beyond the first and last sections", () => {
        expect(cameraDepth(anchors, -50)).toBe(2);
        expect(cameraDepth(anchors, 9999)).toBe(-30);
        expect(cameraDepth([], 100)).toBe(0);
    });
});

describe("the water", () => {
    it("darkens and thickens with depth, and the deep glows", () => {
        const shallow = waterAt(-5), deep = waterAt(-95);
        expect(deep.light).toBeLessThan(shallow.light);
        expect(deep.top[2]).toBeLessThan(shallow.top[2]);
        expect(deep.density).toBeGreaterThan(shallow.density);
        expect(deep.glow).toBeGreaterThan(shallow.glow);
    });

    it("treats anything above the surface as the surface", () => {
        expect(waterAt(5)).toEqual(waterAt(0));
    });

    it("orders the dive from the surface down", () => {
        const order = ["surface", "about", "projects", "pair1", "pair2", "more", "experience", "proof", "contact"] as const;
        for (let i = 1; i < order.length; i++) expect(DEPTHS[order[i]]).toBeLessThan(DEPTHS[order[i - 1]]);
    });
});
