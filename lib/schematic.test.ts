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
    type Pt,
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
        // The rounded path is ~97.4 long, so half of it lands inside the corner's arc.
        const corner = sampleWire(g, 50 / 100);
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

    test("a t that is not a number is the start of the wire", () => {
        const g: WireGeom = { kind: "poly", pts: [[0, 0], [100, 0]], r: 7 };
        expect(sampleWire(g, Number.NaN)).toEqual([0, 0]);
        expect(sampleWire(g, Number.POSITIVE_INFINITY)).toEqual([0, 0]);
    });
});

// ── Reading a drawn path back ───────────────────────────────────────────────
// The path the SVG draws and the geometry a particle walks have to be one curve.
// These helpers read the path string on its own terms — they know nothing about a
// geometry — so a wire's two halves can be held against each other.

type Seg =
    | { k: "L"; a: Pt; b: Pt }
    | { k: "Q"; a: Pt; c: Pt; b: Pt }
    | { k: "C"; a: Pt; c1: Pt; c2: Pt; b: Pt };

/** The segments of a path string, as a reader of the drawing would see them. */
function segments(d: string): Seg[] {
    const out: Seg[] = [];
    const tok = d.match(/[MLQC]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? [];
    let i = 0;
    let cur: Pt = [0, 0];
    const n = () => Number(tok[i++]);
    for (; i < tok.length; ) {
        const cmd = tok[i++];
        if (cmd === "M") cur = [n(), n()];
        else if (cmd === "L") {
            const b: Pt = [n(), n()];
            out.push({ k: "L", a: cur, b });
            cur = b;
        } else if (cmd === "Q") {
            const c: Pt = [n(), n()];
            const b: Pt = [n(), n()];
            out.push({ k: "Q", a: cur, c, b });
            cur = b;
        } else if (cmd === "C") {
            const c1: Pt = [n(), n()];
            const c2: Pt = [n(), n()];
            const b: Pt = [n(), n()];
            out.push({ k: "C", a: cur, c1, c2, b });
            cur = b;
        } else throw new Error(`unexpected path command ${cmd}`);
    }
    return out;
}

/** A point on a segment, at fraction `t` of its parameter. */
function onSeg(s: Seg, t: number): Pt {
    const u = 1 - t;
    if (s.k === "L") return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
    if (s.k === "Q")
        return [
            u * u * s.a[0] + 2 * u * t * s.c[0] + t * t * s.b[0],
            u * u * s.a[1] + 2 * u * t * s.c[1] + t * t * s.b[1],
        ];
    return [
        u * u * u * s.a[0] + 3 * u * u * t * s.c1[0] + 3 * u * t * t * s.c2[0] + t * t * t * s.b[0],
        u * u * u * s.a[1] + 3 * u * u * t * s.c1[1] + 3 * u * t * t * s.c2[1] + t * t * t * s.b[1],
    ];
}

/** A path sampled finely, with the length walked to reach each sample. */
function drawn(d: string, steps = 200) {
    const segs = segments(d);
    const pts: Pt[] = segs.length > 0 ? [segs[0].a] : [];
    const cum = [0];
    for (const s of segs) {
        for (let i = 1; i <= steps; i++) {
            const p = onSeg(s, i / steps);
            const prev = pts[pts.length - 1];
            pts.push(p);
            cum.push(cum[cum.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
        }
    }
    return { pts, cum, total: cum[cum.length - 1] };
}

/** The point at `len` along a drawn path, by its length. */
function atLength(path: ReturnType<typeof drawn>, len: number): Pt {
    const { pts, cum } = path;
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= len) lo = mid;
        else hi = mid;
    }
    const span = cum[lo + 1] - cum[lo];
    const f = span > 0 ? (len - cum[lo]) / span : 0;
    const a = pts[lo];
    const b = pts[lo + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

describe("a wire's geometry", () => {
    test("a route of fewer than two points draws nothing and carries no geometry", () => {
        const { d, geom } = route([[0, 0]]);
        expect(d).toBe("");
        expect(geom).toEqual({ kind: "poly", pts: [], r: 7 });
    });

    test("a route's geometry keeps its own copy of the points", () => {
        const pts: [number, number][] = [
            [0, 0],
            [50, 0],
            [50, 50],
        ];
        const { geom } = route(pts);
        pts[0][0] = 999; // the caller changes its mind after the route is built
        expect(geom).toEqual({ kind: "poly", pts: [[0, 0], [50, 0], [50, 50]], r: 7 });
        expect(sampleWire(geom, 0)).toEqual([0, 0]);
    });

    test("every wire's geometry walks the path its `d` draws", () => {
        let worst = 0;
        let worstWhere = "";
        for (const [slug, diagram] of all) {
            for (const m of layoutDiagram(diagram).marks) {
                if (m.kind !== "wire") continue;
                const path = drawn(m.d);
                for (let i = 0; i <= 40; i++) {
                    const t = i / 40;
                    const [gx, gy] = sampleWire(m.geom, t);
                    const [wx, wy] = atLength(path, t * path.total);
                    const off = Math.hypot(gx - wx, gy - wy);
                    if (off > worst) {
                        worst = off;
                        worstWhere = `${slug}: ${m.d} at t=${t}`;
                    }
                }
            }
        }
        expect(worst, `a wire's geometry left its drawn path by ${worst} units (${worstWhere})`).toBeLessThan(0.1);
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
