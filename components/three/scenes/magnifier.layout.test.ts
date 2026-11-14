import { describe, expect, it } from "vitest";
import {
    BUG_SPOTS,
    BUGS,
    bugHeat,
    bugInk,
    bugState,
    codeLines,
    CODE_LEFT,
    CODE_RIGHT,
    lensAt,
    prReveal,
} from "./magnifier.layout";

describe("bugState", () => {
    it("follows the brief", () => {
        expect(bugState(0, 0, 5)).toBe("hidden");
        expect(bugState(0.05, 0, 5)).toBe("found");
        expect(bugState(0.2, 0, 5)).toBe("fixed");
        expect(bugState(1, 4, 5)).toBe("fixed");
    });

    it("finds bug i as the lens passes i / n and fixes it 0.1 later", () => {
        expect(bugState(0.4, 2, 5)).toBe("hidden");
        expect(bugState(0.41, 2, 5)).toBe("found");
        expect(bugState(0.49, 2, 5)).toBe("found");
        expect(bugState(0.5, 2, 5)).toBe("fixed");
    });

    it("only ever moves forward: hidden, then found, then fixed", () => {
        const order = { hidden: 0, found: 1, fixed: 2 } as const;
        for (let i = 0; i < 5; i++) {
            let prev = 0;
            for (let k = 0; k <= 200; k++) {
                const s = order[bugState(k / 200, i, 5)];
                expect(s).toBeGreaterThanOrEqual(prev);
                prev = s;
            }
            expect(prev).toBe(2);
        }
    });

    it("clamps progress outside [0, 1]", () => {
        expect(bugState(-1, 0, 5)).toBe("hidden");
        expect(bugState(3, 4, 5)).toBe("fixed");
    });
});

describe("bugHeat and bugInk", () => {
    it("agree with bugState", () => {
        for (let i = 0; i < 5; i++) {
            for (let k = 0; k <= 400; k++) {
                const p = k / 400;
                const s = bugState(p, i, 5);
                const heat = bugHeat(p, i, 5);
                const ink = bugInk(p, i, 5);
                expect(heat).toBeGreaterThanOrEqual(0);
                expect(heat).toBeLessThanOrEqual(1);
                if (s === "hidden") {
                    expect(heat).toBe(0);
                    expect(ink).toBe(0);
                }
                if (s === "found") expect(ink).toBeLessThan(1);
                if (s === "fixed") {
                    expect(heat).toBe(0);
                    expect(ink).toBe(1);
                }
            }
        }
    });

    it("glows at full heat in the middle of a find", () => {
        expect(bugHeat(0.25, 1, 5)).toBe(1);
        expect(bugInk(0.25, 1, 5)).toBe(0);
    });
});

describe("lensAt", () => {
    it("stays within the page", () => {
        for (const p of [0, 0.5, 1]) {
            const { x, y } = lensAt(p);
            expect(Math.abs(x)).toBeLessThanOrEqual(1);
            expect(Math.abs(y)).toBeLessThanOrEqual(1);
        }
        for (let k = 0; k <= 1000; k++) {
            const { x, y } = lensAt(k / 1000);
            expect(Math.abs(x)).toBeLessThanOrEqual(1);
            expect(Math.abs(y)).toBeLessThanOrEqual(1);
        }
    });

    it("is over bug i as it is found, at i / n", () => {
        expect(BUG_SPOTS).toHaveLength(BUGS);
        BUG_SPOTS.forEach((spot, i) => {
            const at = lensAt(i / BUGS);
            expect(at.x).toBeCloseTo(spot.x, 6);
            expect(at.y).toBeCloseTo(spot.y, 6);
        });
    });

    it("moves without jumps", () => {
        let prev = lensAt(0);
        for (let k = 1; k <= 2000; k++) {
            const next = lensAt(k / 2000);
            expect(Math.hypot(next.x - prev.x, next.y - prev.y)).toBeLessThan(0.01);
            prev = next;
        }
    });

    it("reads the page top to bottom", () => {
        for (let i = 1; i < BUGS; i++) expect(BUG_SPOTS[i].y).toBeGreaterThan(BUG_SPOTS[i - 1].y);
    });

    it("holds still at the end, and clamps progress", () => {
        expect(lensAt(0.98)).toEqual(lensAt(1));
        expect(lensAt(-2)).toEqual(lensAt(0));
        expect(lensAt(4)).toEqual(lensAt(1));
    });
});

describe("prReveal", () => {
    it("is 0 until the last fix lands at 0.9, then slides to 1", () => {
        expect(prReveal(0)).toBe(0);
        expect(prReveal(0.9)).toBe(0);
        expect(prReveal(0.92)).toBeGreaterThan(0);
        expect(prReveal(1)).toBe(1);
    });

    it("only ever grows", () => {
        let prev = 0;
        for (let k = 0; k <= 200; k++) {
            const v = prReveal(k / 200);
            expect(v).toBeGreaterThanOrEqual(prev);
            prev = v;
        }
    });
});

describe("codeLines", () => {
    for (const rowsPerBug of [1, 2, 3]) {
        describe(`${rowsPerBug} rows per bug`, () => {
            const lines = codeLines(rowsPerBug);

            it("prints each bug once, centred where the lens finds it", () => {
                for (let i = 0; i < BUGS; i++) {
                    const hits = lines.flatMap((l) => l.tokens.filter((t) => t.bug === i).map((t) => ({ t, y: l.y })));
                    expect(hits).toHaveLength(1);
                    const { t, y } = hits[0];
                    expect(y).toBeCloseTo(BUG_SPOTS[i].y, 9);
                    expect((t.x0 + t.x1) / 2).toBeCloseTo(BUG_SPOTS[i].x, 9);
                }
            });

            it("lays its rows down the page at an even pitch", () => {
                for (let k = 1; k < lines.length; k++) {
                    expect(lines[k].y - lines[k - 1].y).toBeCloseTo(lines[1].y - lines[0].y, 9);
                }
                expect(lines[0].y).toBeGreaterThanOrEqual(-1);
                expect(lines[lines.length - 1].y).toBeLessThanOrEqual(1);
            });

            it("keeps tokens on the page, in order, without overlaps", () => {
                for (const l of lines) {
                    let edge = CODE_LEFT - 1e-9;
                    for (const t of l.tokens) {
                        expect(t.x1).toBeGreaterThan(t.x0);
                        expect(t.x0).toBeGreaterThanOrEqual(edge);
                        expect(t.x1).toBeLessThanOrEqual(CODE_RIGHT + 1e-9);
                        edge = t.x1;
                    }
                }
            });

            it("is the same page every time", () => {
                expect(codeLines(rowsPerBug)).toEqual(lines);
            });
        });
    }
});
