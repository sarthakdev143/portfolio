import { describe, expect, test } from "vitest";
import { PROJECTS } from "./config";
import {
    CHROME,
    TYPE,
    VIEW,
    capacity,
    circlePath,
    curve,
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
    type WireMark,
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

// ── The rules every drawing has to obey ─────────────────────────────────────
// The site's house rules, held once, so a drawing written for a test is held
// to the same standard as the ones on the site.

/** Every box, and its offset plate, is on the sheet. */
function expectBoxesOnSheet(diagram: Diagram) {
    for (const b of boxes(diagram)) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.w);
        expect(b.y + b.h + (b.plate ? PLATE : 0)).toBeLessThanOrEqual(VIEW.h);
    }
}

/** Every label and sub fits inside its box. */
function expectLabelsFit(diagram: Diagram) {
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
function expectNoOverlap(bs: BoxMark[]) {
    for (let i = 0; i < bs.length; i++)
        for (let j = i + 1; j < bs.length; j++) {
            const a = bs[i];
            const b = bs[j];
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
            expect(apart).toBe(true);
        }
}

/** Loose text stays on the sheet and clear of its neighbours. */
function expectTextClear(diagram: Diagram) {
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

/** Every wire of a chain starts on the box it leaves and ends on the box it
 *  enters, both on the flat part of that box's edge, and the arrow points
 *  along the chain rather than back up it. */
function expectChainWiresJoinTheirBoxes(diagram: Diagram) {
    const bs = boxes(diagram);
    const wires = layoutDiagram(diagram).marks.filter((m): m is WireMark => m.kind === "wire");
    expect(wires.length).toBe(bs.length - 1);
    if (wires.length !== bs.length - 1) return;

    wires.forEach((m, i) => {
        const a = bs[i];
        const b = bs[i + 1];
        const head = m.head;
        expect(head).toBeDefined();
        if (!head) return;
        const geom = m.geom;
        expect(geom.kind).toBe("poly");
        if (geom.kind !== "poly") return;
        const tail = geom.pts[0];

        // the tail leaves the source box, on its flat edge
        expect(tail[0]).toBeGreaterThanOrEqual(a.x + a.h / 2);
        expect(tail[0]).toBeLessThanOrEqual(a.x + a.w - a.h / 2);
        expect([a.y, a.y + a.h]).toContain(tail[1]);

        // the head lands on the destination box, on its flat edge
        expect(head.x).toBeGreaterThanOrEqual(b.x + b.h / 2);
        expect(head.x).toBeLessThanOrEqual(b.x + b.w - b.h / 2);
        expect([b.y, b.y + b.h]).toContain(head.y);

        // the arrow points along the chain, not back up it
        expect(head.x).toBeGreaterThan(tail[0]);
    });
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
    if (path.total === 0) return [0, 0]; // a path that draws nothing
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

/** How far a wire's geometry may sit from the path it was drawn from.
 *  The drawn path's coordinates are rounded to 0.1, moving a control point by up to
 *  0.071 and the curve it draws by as much (a curve is a mix of its control points),
 *  and the flattened corner arc adds ~0.005 more. Over a four-corner wire those
 *  accumulate to ~0.11; the worst actually measured over today's 60 wires is 0.042.
 *  0.25 clears that budget and stays well under the 1.3-unit stroke a real desync
 *  would have to move to show. */
const TOLERANCE = 0.25;

/** A geometry narrowed to the kind a test is about, so it can be looked at. */
function asPoly(g: WireGeom) {
    expect(g.kind).toBe("poly");
    if (g.kind !== "poly") throw new Error("not a poly geometry");
    return g;
}

/** A geometry narrowed to the kind a test is about, so it can be looked at. */
function asBezier(g: WireGeom) {
    expect(g.kind).toBe("bezier");
    if (g.kind !== "bezier") throw new Error("not a bezier geometry");
    return g;
}

describe("a wire's geometry", () => {
    test("a route of fewer than two points draws nothing and carries no geometry", () => {
        const { d, geom } = route([[0, 0]]);
        expect(d).toBe("");
        expect(geom).toEqual({ kind: "poly", pts: [], r: 7 });
        expect(Object.isFrozen(asPoly(geom).pts)).toBe(true);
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

    test("a wire's geometry is frozen, so its curve cannot change once it is drawn", () => {
        const poly = asPoly(route([[0, 0], [50, 0], [50, 50]]).geom);
        expect(poly.pts.length).toBe(3); // so the next line cannot pass by absence
        expect(Object.isFrozen(poly.pts)).toBe(true);
        expect(Object.isFrozen(poly.pts[0])).toBe(true);
        const bez = asBezier(curve(0, 0, 100, 50).geom);
        expect(bez.p.length).toBe(4); // so the next line cannot pass by absence
        expect(Object.isFrozen(bez.p)).toBe(true);
        expect(Object.isFrozen(bez.p[0])).toBe(true);
    });

    test("every wire's geometry walks the path its `d` draws", () => {
        let wires = 0;
        let worst = 0;
        let worstWhere = "";
        for (const [slug, diagram] of all) {
            for (const m of layoutDiagram(diagram).marks) {
                if (m.kind !== "wire") continue;
                wires++;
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
        expect(wires).toBeGreaterThan(0); // so the comparison above is not vacuous
        expect(worst, `a wire's geometry left its drawn path by ${worst} units (${worstWhere})`).toBeLessThan(TOLERANCE);
    });

    test("the paths every wire draws have not moved", () => {
        // The 2D renderer draws these paths as SVG, so a change to one moves the
        // drawing. This is a standing snapshot for the length of the plan: to change
        // a path, run `npx vitest -u` and say in the commit that the drawing changed.
        const paths: Record<string, string[]> = {};
        for (const [slug, diagram] of all) {
            paths[slug] = layoutDiagram(diagram)
                .marks.filter((m): m is WireMark => m.kind === "wire")
                .map((m) => m.d);
        }
        expect(paths).toMatchInlineSnapshot(`
          {
            "doomscroller": [
              "M114.7 66.5 L138.7 66.5",
              "M235.3 66.5 L259.3 66.5",
              "M307.7 88 L307.7 98 Q307.7 105 300.7 105 L133.7 105 Q126.7 105 126.7 112 L126.7 122",
              "M175 143.5 L199 143.5",
              "M247.3 165 L247.3 170 Q247.3 175 242.3 175 L18 175 Q11 175 11 168 L11 70 Q11 66.5 14.5 66.5 L18 66.5",
            ],
            "downbeat": [
              "M88 105 C105 105 105 55.5 122 55.5",
              "M218 55.5 C235 55.5 235 71.5 252 71.5",
              "M88 105 C105 105 105 110.5 122 110.5",
              "M218 110.5 C235 110.5 235 71.5 252 71.5",
              "M88 105 C105 105 105 165.5 122 165.5",
              "M218 165.5 C235 165.5 235 71.5 252 71.5",
              "M304 93 L304 117",
            ],
            "oss-scout": [
              "M105.3 66.5 L129.3 66.5",
              "M230.7 66.5 L254.7 66.5",
              "M305.3 88 L305.3 98 Q305.3 105 298.3 105 L61.7 105 Q54.7 105 54.7 112 L54.7 122",
              "M105.3 143.5 L129.3 143.5",
              "M230.7 143.5 L254.7 143.5",
            ],
            "pdf-encryption-research": [
              "M88 105 C105 105 105 40.5 122 40.5",
              "M218 40.5 C235 40.5 235 65 252 65",
              "M88 105 C105 105 105 68.5 122 68.5",
              "M218 68.5 C235 68.5 235 65 252 65",
              "M88 105 C105 105 105 96.5 122 96.5",
              "M218 96.5 C235 96.5 235 65 252 65",
              "M88 105 C105 105 105 124.5 122 124.5",
              "M218 124.5 C235 124.5 235 65 252 65",
              "M88 105 C105 105 105 152.5 122 152.5",
              "M218 152.5 C235 152.5 235 65 252 65",
              "M88 105 C105 105 105 180.5 122 180.5",
              "M218 180.5 C235 180.5 235 65 252 65",
              "M304 80.5 L304 104.5",
            ],
            "seekcode": [
              "M56 82 L96 128",
              "M108 128 L148 82",
              "M160 82 L200 128",
              "M212 128 L252 82",
              "M264 82 L304 128",
            ],
            "sentinel-c2": [
              "M108 114 L252 114",
              "M108 136 L252 136",
              "M158 125 L118 125",
              "M202 125 L242 125",
            ],
            "shadow": [
              "M158 206 L158 192",
              "M158 162 L158 144",
              "M158 114 L158 96",
              "M158 66 L158 48",
              "M158 18 L158 4",
              "M275 66 L279 66 Q282 66 282 69 L282 141 Q282 144 279 144 L275 144",
            ],
            "toofan-express": [
              "M88 105 C105 105 105 68.5 122 68.5",
              "M218 68.5 C235 68.5 235 77.5 252 77.5",
              "M88 105 C105 105 105 110.5 122 110.5",
              "M218 110.5 C235 110.5 235 77.5 252 77.5",
              "M88 105 C105 105 105 152.5 122 152.5",
              "M218 152.5 C235 152.5 235 77.5 252 77.5",
              "M304 99.5 L304 123.5",
            ],
            "wingman": [
              "M105.3 66.5 L129.3 66.5",
              "M230.7 66.5 L254.7 66.5",
              "M305.3 88 L305.3 98 Q305.3 105 298.3 105 L124.3 105 Q117.3 105 117.3 112 L117.3 122",
              "M168 143.5 L192 143.5",
            ],
            "yt-automation-factory": [
              "M105.3 66.5 L129.3 66.5",
              "M230.7 66.5 L254.7 66.5",
              "M305.3 88 L305.3 98 Q305.3 105 298.3 105 L124.3 105 Q117.3 105 117.3 112 L117.3 122",
              "M168 143.5 L192 143.5",
            ],
          }
        `);
    });
});

describe.each(all)("%s schematic", (_slug, diagram) => {
    test("every box, and its offset plate, is on the sheet", () => {
        expectBoxesOnSheet(diagram);
    });

    test("every label and sub fits inside its box", () => {
        expectLabelsFit(diagram);
    });

    test("no two boxes overlap", () => {
        expectNoOverlap(boxes(diagram));
    });

    test("loose text stays on the sheet and clear of its neighbours", () => {
        expectTextClear(diagram);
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

describe("zigzag", () => {
    const six: Diagram = {
        kind: "graph",
        caption: "agent graph",
        nodes: [
            { label: "plan" },
            { label: "worktree" },
            { label: "ci" },
            { label: "ai review" },
            { label: "sec audit" },
            { label: "merge" },
        ],
    };
    const seven: Diagram = {
        kind: "graph",
        caption: "seven",
        nodes: ["one", "two", "three", "four", "five", "six", "seven"].map((label) => ({ label })),
    };
    /** A chain of `n` nodes: the short ones leave a wide gap between pills. */
    const chain = (n: number): Diagram => ({
        kind: "graph",
        caption: `${n} nodes`,
        nodes: Array.from({ length: n }, (_, i) => ({ label: `node ${i + 1}` })),
    });
    /** A chain the sheet cannot hold: ten pills this wide cannot share a row. */
    const tooLong: Diagram = {
        kind: "graph",
        caption: "long chain",
        nodes: Array.from({ length: 10 }, (_, i) => ({ label: "DEP GRAPH", sub: `step ${i}` })),
    };

    test("every wire starts on the box it leaves and ends on the box it enters", () => {
        expectChainWiresJoinTheirBoxes(six);
    });

    test("a short chain's wires still land on the pills they join", () => {
        // Two, three and four nodes put the pills far apart, so the ends have
        // nothing to sit on unless they are clamped into the flat of an edge.
        for (const n of [2, 3, 4]) expectChainWiresJoinTheirBoxes(chain(n));
    });

    test("every node label fits its pill without wrapping", () => {
        for (const b of boxes(six)) expect(b.lines.length).toBe(1);
    });

    test("a longer chain of pills still fits the sheet", () => {
        // The pill's width follows the number of nodes, so a chain of seven keeps
        // the pills of a row apart instead of running them into one another.
        const bs = boxes(seven);
        expect(bs.length).toBe(7);
        for (const b of bs) expect(b.x + b.w).toBeLessThanOrEqual(VIEW.w);
        expectNoOverlap(bs);
    });

    test("the site's drawing rules hold for the graphs", () => {
        for (const d of [six, seven, chain(2), chain(3), chain(4)]) {
            expectBoxesOnSheet(d);
            expectLabelsFit(d);
            expectNoOverlap(boxes(d));
            expectTextClear(d);
        }
    });

    test("a chain too long for the sheet keeps its labels whole", () => {
        // Ten pills this wide cannot share a row, but a label that wrapped would
        // be taller, and a taller pill's rounded ends would eat the text.
        for (const b of boxes(tooLong)) {
            expect(b.lines.length).toBe(1);
            expect(labelWidth(b.lines[0]) + b.h * 0.6).toBeLessThanOrEqual(b.w);
        }
    });

    test("a chain the sheet cannot hold runs the pills of a row into one another", () => {
        // The other half of that trade-off, pinned rather than merely said: the
        // words stay whole on one line, and the row's pills collide instead.
        const bs = boxes(tooLong);
        for (const b of bs) expect(b.lines.length).toBe(1);
        // Two pills of the same row are two apart in the chain.
        const overlaps = (a: BoxMark, b: BoxMark) => a.x + a.w > b.x && b.x + b.w > a.x;
        expect(overlaps(bs[0], bs[2])).toBe(true);
    });

    test("a chain longer than the sheet still gives every pill a width", () => {
        const long: Diagram = {
            kind: "graph",
            caption: "very long chain",
            nodes: Array.from({ length: 60 }, (_, i) => ({ label: `n${i}` })),
        };
        for (const b of boxes(long)) expect(b.w).toBeGreaterThan(0);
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
