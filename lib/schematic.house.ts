// lib/schematic.house.ts

// The rules every drawing has to obey. The site's house rules, held once, so a
// drawing written for a test is held to the same standard as the ones on the site.
//
// They live here rather than in lib/schematic.test.ts so the test files that
// check drawings share one copy of them. This is test-support only: nothing in
// app/ imports it, so it never enters the app's import graph.

import { expect } from "vitest";
import {
    CHROME,
    TYPE,
    VIEW,
    labelWidth,
    layoutDiagram,
    subWidth,
    type BoxMark,
    type Diagram,
    type TextMark,
} from "./schematic";

/** Plates print this far off register, right and down. */
const PLATE = 3;

export const boxes = (d: Diagram) => layoutDiagram(d).marks.filter((m): m is BoxMark => m.kind === "box");
const texts = (d: Diagram) => layoutDiagram(d).marks.filter((m): m is TextMark => m.kind === "text");

function textBox(t: TextMark) {
    const w = t.variant === "sub" ? subWidth(t.text) : labelWidth(t.text);
    const left = t.anchor === "middle" ? t.x - w / 2 : t.anchor === "end" ? t.x - w : t.x;
    return { left, right: left + w };
}

/** Every box, and its offset plate, is on the sheet. */
export function expectBoxesOnSheet(diagram: Diagram) {
    for (const b of boxes(diagram)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.w);
        expect(b.y + b.h + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.h);
    }
}

/** Every label and sub fits inside its box. */
export function expectLabelsFit(diagram: Diagram) {
    for (const b of boxes(diagram)) {
        if (b.align === "split") {
            expect(labelWidth(b.lines[0]) + (b.sub ? subWidth(b.sub) + 12 : 0) + 20).toBeLessThanOrEqual(b.w);
            continue;
        }
        for (const line of b.lines) expect(labelWidth(line) + 16).toBeLessThanOrEqual(b.w);
        if (b.sub) expect(subWidth(b.sub) + 16).toBeLessThanOrEqual(b.w);
        expect(b.lines.length * TYPE.labelLine + (b.sub ? TYPE.subLine : 0) + 8 + (b.chrome ? CHROME : 0)).toBeLessThanOrEqual(b.h);
        // A pill's rounded ends eat into its width: keep the words off them.
        if (b.round) for (const line of b.lines) expect(labelWidth(line) + b.h * 0.6).toBeLessThanOrEqual(b.w);
    }
}

/** No two boxes overlap. */
export function expectNoOverlap(bs: BoxMark[]) {
    for (let i = 0; i < bs.length; i++)
        for (let j = i + 1; j < bs.length; j++) {
            const a = bs[i];
            const b = bs[j];
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
            expect(apart).toBe(true);
        }
}

/** Loose text stays on the sheet and clear of its neighbours. */
export function expectTextClear(diagram: Diagram) {
    const ts = texts(diagram).filter((t) => t.variant !== "serif");
    for (const t of ts) {
        const { left, right } = textBox(t);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(right).toBeLessThanOrEqual(VIEW.w);
        expect(t.y).toBeGreaterThan(TYPE.label.size);
        expect(t.y).toBeLessThanOrEqual(VIEW.h);
    }
    // Texts on the same baseline never run into each other.
    for (let i = 0; i < ts.length; i++)
        for (let j = i + 1; j < ts.length; j++) {
            if (Math.abs(ts[i].y - ts[j].y) > 1) continue;
            const a = textBox(ts[i]);
            const b = textBox(ts[j]);
            expect(a.right <= b.left || b.right <= a.left).toBe(true);
        }
}
