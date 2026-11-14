import { describe, expect, it } from "vitest";
import { inboxLayout, tagReveal, TAGS_AT } from "./inbox.layout";

describe("inboxLayout", () => {
    it("starts every bubble off-stage", () => {
        expect(inboxLayout(0, 6).every((b) => Math.abs(b.x) > 1)).toBe(true);
    });

    it("lands every bubble square in the column at the end", () => {
        expect(inboxLayout(1, 6).every((b) => Math.abs(b.x) < 0.05 && Math.abs(b.rot) < 0.01)).toBe(true);
    });

    it("stacks the column in index order at the end", () => {
        const end = inboxLayout(1, 6);
        for (let i = 1; i < end.length; i++) expect(end[i].y).toBeGreaterThan(end[i - 1].y);
    });

    it("returns a bubble per slot mid-flight, each with an opacity in [0, 1]", () => {
        const mid = inboxLayout(0.5, 6);
        expect(mid).toHaveLength(6);
        for (const b of mid) {
            expect(b.opacity).toBeGreaterThanOrEqual(0);
            expect(b.opacity).toBeLessThanOrEqual(1);
        }
    });

    it("has every bubble landed and fully printed before the tags come", () => {
        for (const b of inboxLayout(TAGS_AT, 6)) {
            expect(Math.abs(b.x)).toBeLessThan(0.05);
            expect(Math.abs(b.rot)).toBeLessThan(0.01);
            expect(b.opacity).toBe(1);
        }
    });

    it("brings bubbles in one after another, from both edges", () => {
        const early = inboxLayout(0.15, 6);
        expect(Math.abs(early[0].x)).toBeLessThan(Math.abs(early[5].x));
        const sides = inboxLayout(0, 6).map((b) => Math.sign(b.x));
        expect(sides).toContain(-1);
        expect(sides).toContain(1);
    });

    it("moves every bubble steadily toward the column as progress grows", () => {
        let prev = inboxLayout(0, 6);
        for (let k = 1; k <= 50; k++) {
            const next = inboxLayout(k / 50, 6);
            next.forEach((b, i) => expect(Math.abs(b.x)).toBeLessThanOrEqual(Math.abs(prev[i].x) + 1e-9));
            prev = next;
        }
    });

    it("clamps progress outside [0, 1]", () => {
        expect(inboxLayout(-0.4, 6)).toEqual(inboxLayout(0, 6));
        expect(inboxLayout(1.7, 6)).toEqual(inboxLayout(1, 6));
    });

    it("centres the column on y = 0 and keeps it on stage, whatever the count", () => {
        for (const n of [1, 4, 5, 6]) {
            const end = inboxLayout(1, n);
            expect(end).toHaveLength(n);
            const mean = end.reduce((s, b) => s + b.y, 0) / n;
            expect(Math.abs(mean)).toBeLessThan(1e-9);
            for (const b of end) expect(Math.abs(b.y)).toBeLessThan(1);
        }
    });
});

describe("tagReveal", () => {
    it("shows no tags until past the threshold", () => {
        for (let i = 0; i < 6; i++) {
            expect(tagReveal(0.5, i, 6)).toBe(0);
            expect(tagReveal(TAGS_AT, i, 6)).toBe(0);
        }
        expect(TAGS_AT).toBeCloseTo(0.7, 5);
    });

    it("shows every tag at the end", () => {
        for (let i = 0; i < 6; i++) expect(tagReveal(1, i, 6)).toBe(1);
    });

    it("tags down the column, top ticket first", () => {
        const p = 0.8;
        for (let i = 1; i < 6; i++) expect(tagReveal(p, i, 6)).toBeLessThanOrEqual(tagReveal(p, i - 1, 6));
        expect(tagReveal(p, 0, 6)).toBeGreaterThan(tagReveal(p, 5, 6));
    });

    it("only ever grows with progress, within [0, 1]", () => {
        for (let i = 0; i < 6; i++) {
            let prev = 0;
            for (let k = 0; k <= 100; k++) {
                const v = tagReveal(k / 100, i, 6);
                expect(v).toBeGreaterThanOrEqual(prev);
                expect(v).toBeLessThanOrEqual(1);
                prev = v;
            }
        }
    });
});
