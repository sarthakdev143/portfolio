import { describe, expect, test } from "vitest";
import { PROJECTS } from "./config";
import {
    CHROME,
    TYPE,
    VIEW,
    capacity,
    circlePath,
    describe as describeDiagram,
    labelWidth,
    layoutDiagram,
    nodesOf,
    roundedRect,
    route,
    sampleWire,
    subWidth,
    wrap,
    type BoxMark,
    type Diagram,
    type TextMark,
    type WireGeom,
} from "./schematic";

/** Plates print this far off register, right and down. */
const PLATE = 3;

const all = PROJECTS.map((p) => [p.slug, p.diagram] as const);
const boxes = (d: Diagram) => layoutDiagram(d).marks.filter((m): m is BoxMark => m.kind === "box");
const texts = (d: Diagram) => layoutDiagram(d).marks.filter((m): m is TextMark => m.kind === "text");

function textBox(t: TextMark) {
    const w = t.variant === "sub" ? subWidth(t.text) : labelWidth(t.text);
    const left = t.anchor === "middle" ? t.x - w / 2 : t.anchor === "end" ? t.x - w : t.x;
    return { left, right: left + w };
}

describe("wrap", () => {
    test("fills lines greedily at word breaks", () => {
        expect(wrap("OR-TOOLS LAYOUT", 11)).toEqual(["OR-TOOLS", "LAYOUT"]);
        expect(wrap("NEWS FEEDS", 10)).toEqual(["NEWS FEEDS"]);
        expect(wrap("A B C", 3)).toEqual(["A B", "C"]);
    });
    test("a word longer than a line keeps a line of its own", () => {
        expect(wrap("DIFFERENTIAL", 5)).toEqual(["DIFFERENTIAL"]);
    });
});

describe("path builders", () => {
    test("shapes are single closed paths that start where they're drawn from", () => {
        expect(roundedRect(0, 0, 100, 40, 6)).toMatch(/^M6 0 .* Z$/);
        expect(circlePath(10, 10, 5)).toMatch(/^M5 10 a5 5/);
    });
    test("routes round their corners and end on the last point", () => {
        const d = route([[0, 0], [0, 20], [40, 20]]).d;
        expect(d).toContain("Q0 20");
        expect(d.endsWith("L40 20")).toBe(true);
        expect(route([[0, 0]]).d).toBe("");
    });
});

describe("sampleWire", () => {
    test("a poly geometry starts and ends at its ends", () => {
        const g: WireGeom = { kind: "poly", pts: [[0, 0], [100, 0]], r: 7 };
        expect(sampleWire(g, 0)).toEqual([0, 0]);
        expect(sampleWire(g, 1)).toEqual([100, 0]);
    });

    test("a poly geometry rounds its corner rather than cutting it", () => {
        const g: WireGeom = { kind: "poly", pts: [[0, 0], [50, 0], [50, 50]], r: 7 };
        const corner = sampleWire(g, 50 / 100); // halfway along a 100-long path
        expect(corner[0]).toBeLessThan(50); // it has already turned
        expect(corner[1]).toBeGreaterThan(0);
    });

    test("a bezier geometry hits its control points' curve, not the chord", () => {
        const g: WireGeom = { kind: "bezier", p: [[0, 0], [0, 50], [100, 50], [100, 0]] };
        expect(sampleWire(g, 0)).toEqual([0, 0]);
        expect(sampleWire(g, 1)).toEqual([100, 0]);
        const mid = sampleWire(g, 0.5);
        expect(mid[1]).toBeGreaterThan(25); // the curve bows away from the chord
    });

    test("distance from the start never decreases", () => {
        const g: WireGeom = { kind: "poly", pts: [[0, 0], [50, 0], [50, 50]], r: 7 };
        let last = 0;
        for (let i = 0; i <= 20; i++) {
            const [x, y] = sampleWire(g, i / 20);
            const d = Math.hypot(x, y);
            expect(d).toBeGreaterThanOrEqual(last - 1e-6);
            last = d;
        }
    });

    test("every laid-out wire carries its geometry", () => {
        for (const [, d] of all) {
            for (const m of layoutDiagram(d).marks) {
                if (m.kind === "wire") expect(m.geom).toBeDefined();
            }
        }
    });
});

describe.each(all)("%s schematic", (_slug, diagram) => {
    test("every box, and its offset plate, is on the sheet", () => {
        for (const b of boxes(diagram)) {
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.y).toBeGreaterThanOrEqual(0);
            expect(b.x + b.w + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.w);
            expect(b.y + b.h + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.h);
        }
    });

    test("every label and sub fits inside its box", () => {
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
    });

    test("no two boxes overlap", () => {
        const bs = boxes(diagram);
        for (let i = 0; i < bs.length; i++)
            for (let j = i + 1; j < bs.length; j++) {
                const a = bs[i];
                const b = bs[j];
                const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
                expect(apart).toBe(true);
            }
    });

    test("loose text stays on the sheet and clear of its neighbours", () => {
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
    });

    test("prints every node it was given", () => {
        const printed = layoutDiagram(diagram)
            .marks.flatMap((m) => (m.kind === "box" ? [m.lines.join(" ")] : m.kind === "text" ? [m.text] : []));
        for (const n of nodesOf(diagram)) expect(printed).toContain(n.label);
    });

    test("draws in order and finishes in under two seconds", () => {
        const { marks, span } = layoutDiagram(diagram);
        expect(marks.every((m) => m.at >= 0)).toBe(true);
        expect(span * 100).toBeLessThan(2000); // ProjectSchematic's STEP is 100 ms
    });

    test("has a text alternative naming every part", () => {
        const text = describeDiagram(diagram);
        for (const n of nodesOf(diagram)) expect(text).toContain(n.label);
        expect(text).toContain(diagram.caption);
    });
});

test("the PDF schematic draws all six engines the caption counts", () => {
    const pdf = PROJECTS.find((p) => p.slug === "pdf-encryption-research")!.diagram;
    expect(pdf.kind).toBe("fanout");
    if (pdf.kind !== "fanout") return;
    expect(pdf.agents.map((a) => a.label)).toEqual(["PDF.JS", "PDFIUM", "MUPDF", "QPDF", "PYPDF", "PDFMINER"]);
    expect(pdf.caption).toContain("6 engines");
    const printed = boxes(pdf).map((b) => b.lines.join(" "));
    for (const a of pdf.agents) expect(printed).toContain(a.label);
});

test("capacity matches the mono advance", () => {
    expect(capacity(16 + TYPE.label.advance * 12)).toBe(12);
});
