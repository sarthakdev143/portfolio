import { describe, expect, test } from "vitest";
import {
    GAP,
    MARGIN,
    MAX_TILT,
    MIN_SCALE,
    atRest,
    cornerLift,
    keepClear,
    placePreview,
    springStep,
    tiltFor,
    type Box,
    type Placement,
} from "./preview";

const card = { width: 392, height: 300 };
const viewport = { width: 1440, height: 900, top: 66 };
const row = (top: number, height = 160): Box => ({ left: 72, top, width: 1296, height });

/** The card's footprint, leaning as far as it ever leans. */
function footprint(p: Placement) {
    const w = card.width * p.scale;
    const h = card.height * p.scale;
    const lift = cornerLift(w, h, MAX_TILT);
    return { top: p.y - lift, bottom: p.y + h + lift, left: p.x, right: p.x + w };
}

function clearOf(p: Placement, r: Box) {
    const f = footprint(p);
    return f.bottom <= r.top || f.top >= r.top + r.height;
}

describe("placePreview", () => {
    test("hangs below the row when there's room, a gap clear of its edge", () => {
        const r = row(200);
        const p = placePreview({ row: r, card, viewport, pointer: { x: 600, y: 280 } })!;
        expect(p.side).toBe("below");
        expect(p.y).toBeGreaterThanOrEqual(r.top + r.height + GAP);
        expect(p.scale).toBe(1);
    });

    test("flips above a row near the bottom of the screen", () => {
        const r = row(640);
        const p = placePreview({ row: r, card, viewport, pointer: { x: 600, y: 700 } })!;
        expect(p.side).toBe("above");
        expect(p.y + card.height).toBeLessThanOrEqual(r.top - GAP);
    });

    test("keeps its side while that side still fits, so it doesn't flip-flop", () => {
        const r = row(420, 120); // room both ways
        expect(placePreview({ row: r, card, viewport, pointer: null, prefer: "above" })!.side).toBe("above");
        expect(placePreview({ row: r, card, viewport, pointer: null, prefer: "below" })!.side).toBe("below");
    });

    test("never runs under the sticky header", () => {
        for (let top = 66; top < 900; top += 7) {
            const p = placePreview({ row: row(top), card, viewport, pointer: { x: 700, y: top + 10 } });
            if (p) expect(p.y).toBeGreaterThanOrEqual(viewport.top + MARGIN);
        }
    });

    test("centres on the pointer and stays on screen at either edge", () => {
        const r = row(200);
        expect(placePreview({ row: r, card, viewport, pointer: { x: 700, y: 260 } })!.x).toBe(700 - card.width / 2);
        expect(placePreview({ row: r, card, viewport, pointer: { x: 10, y: 260 } })!.x).toBe(MARGIN);
        expect(placePreview({ row: r, card, viewport, pointer: { x: 1435, y: 260 } })!.x).toBe(viewport.width - MARGIN - card.width);
    });

    test("for keyboard focus, sits flush with the row's right edge, under its link", () => {
        const r = row(200);
        const p = placePreview({ row: r, card, viewport, pointer: null })!;
        expect(p.x + card.width).toBe(r.left + r.width);
    });

    test("drifts only away from the row, never towards it", () => {
        const r = row(200);
        const atTop = placePreview({ row: r, card, viewport, pointer: { x: 600, y: r.top + 2 } })!;
        const atBottom = placePreview({ row: r, card, viewport, pointer: { x: 600, y: r.top + r.height - 2 } })!;
        expect(atTop.y).toBe(r.top + r.height + GAP);
        expect(atBottom.y).toBeGreaterThan(atTop.y);
    });

    test("prints smaller when neither side has room, and leaves out what can't fit", () => {
        const short = { ...viewport, height: 760 };
        const p = placePreview({ row: row(300, 200), card, viewport: short, pointer: null });
        expect(p).not.toBeNull();
        expect(p!.scale).toBeLessThan(1);
        expect(p!.scale).toBeGreaterThanOrEqual(MIN_SCALE);
        expect(clearOf(p!, row(300, 200))).toBe(true);
        expect(placePreview({ row: row(250, 300), card, viewport: { ...viewport, height: 700 }, pointer: null })).toBeNull();
    });

    test("never covers the previewed row, wherever the row and pointer are", () => {
        for (const vh of [600, 760, 900, 1200]) {
            for (const height of [110, 160, 240, 320]) {
                for (let top = -height + 1; top < vh; top += 13) {
                    for (const px of [0, 300, 720, 1400]) {
                        for (const py of [top, top + height / 2, top + height]) {
                            for (const prefer of ["above", "below"] as const) {
                                const r = row(top, height);
                                const p = placePreview({ row: r, card, viewport: { ...viewport, height: vh }, pointer: { x: px, y: py }, prefer });
                                if (p) expect(clearOf(p, r)).toBe(true);
                            }
                        }
                    }
                }
            }
        }
    });
});

describe("spring", () => {
    test("settles on the target, overshooting it once on the way", () => {
        let a = { p: 0, v: 0 };
        let peak = 0;
        for (let i = 0; i < 120; i++) {
            a = springStep(a, 100, 1 / 60);
            peak = Math.max(peak, a.p);
        }
        expect(atRest(a, 100)).toBe(true);
        expect(peak).toBeGreaterThan(100);
        expect(peak).toBeLessThan(110);
    });

    test("a long stalled frame doesn't fling it", () => {
        const a = springStep({ p: 0, v: 0 }, 100, 2);
        expect(Math.abs(a.p)).toBeLessThan(150);
    });

    test("keepClear stops the card at the row's edge, never past it", () => {
        expect(keepClear({ p: 90, v: -400 }, "below", 100)).toEqual({ p: 100, v: 0 });
        expect(keepClear({ p: 120, v: -40 }, "below", 100)).toEqual({ p: 120, v: -40 });
        expect(keepClear({ p: 110, v: 300 }, "above", 100)).toEqual({ p: 100, v: 0 });
        expect(keepClear({ p: 80, v: 30 }, "above", 100)).toEqual({ p: 80, v: 30 });
    });

    test("the lean is capped, and a leaning card's corner stays inside the gap", () => {
        expect(tiltFor(1e6)).toBe(MAX_TILT);
        expect(tiltFor(-1e6)).toBe(-MAX_TILT);
        expect(tiltFor(0)).toBe(0);
        expect(cornerLift(card.width, card.height, MAX_TILT)).toBeLessThan(GAP);
    });
});
