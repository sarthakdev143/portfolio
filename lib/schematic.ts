// Architecture schematics as print-shop line drawings: a pure layout from a project's
// `Diagram` (lib/config) to the marks components/ProjectSchematic.tsx draws in SVG.
//
// Every diagram lays out in one fixed sheet (VIEW), so the work index's preview card
// is the same size whatever it holds. Labels are set in JetBrains Mono, so a line's
// width is its length times a fixed advance: the layout wraps and sizes boxes without
// measuring anything in a browser, and the tests can check every label fits.
//
// Marks carry `at` (when they start drawing) and `dur` (how long), in STEPs, so the
// drawing follows the data through the system.

export type SchematicNode = { label: string; sub?: string };

export type Diagram =
    | { kind: "pipeline"; caption: string; nodes: SchematicNode[] }
    | { kind: "stack"; caption: string; nodes: SchematicNode[] }
    | { kind: "loop"; caption: string; nodes: SchematicNode[] }
    | { kind: "graph"; caption: string; nodes: SchematicNode[] }
    | {
          kind: "fanout";
          caption: string;
          groupLabel?: string;
          source: SchematicNode;
          agents: SchematicNode[];
          sink: SchematicNode;
          out: SchematicNode;
      }
    | { kind: "secure"; caption: string; left: SchematicNode; right: SchematicNode; tunnel: string };

export type DiagramKind = Diagram["kind"];

/** What each kind of drawing is called on the card. */
export const KIND_LABEL: Record<DiagramKind, string> = {
    pipeline: "Pipeline",
    stack: "Layers",
    loop: "Loop",
    graph: "Graph",
    fanout: "Fan-out",
    secure: "Channel",
};

/** The sheet every schematic is drawn on, in SVG user units (1:1 with CSS px on desktop). */
export const VIEW = { w: 360, h: 210 } as const;

/** Mono type in the drawing: sizes, and the advance per character (0.6em + tracking). */
export const TYPE = {
    label: { size: 11, tracking: 0.4, advance: 7.0 },
    sub: { size: 9.5, tracking: 0.1, advance: 5.8 },
    labelLine: 13,
    subLine: 12,
} as const;

const PAD_X = 8;
const PAD_Y = 8;
/** Height of a box's title bar, when it has one. */
export const CHROME = 16;
/** Inset from the sheet's edge, so a stroke is never clipped. */
const EDGE = 4;

/** The second ink a box is printed with, a few px off register. */
export type Plate = "blue" | "orange";

export type BoxMark = {
    kind: "box";
    x: number;
    y: number;
    w: number;
    h: number;
    lines: string[];
    sub?: string;
    plate?: Plate;
    /** "center": label lines over the sub, centred. "split": label left, sub right (a layer). */
    align: "center" | "split";
    /** Fully rounded ends (a graph's node). */
    round?: boolean;
    /** A title bar across the top, like a machine's window (a channel's ends). */
    chrome?: boolean;
    at: number;
    dur: number;
};

/** A point on the sheet. */
export type Pt = readonly [number, number];

/** The shape of a wire, as something a particle can walk: a route's straight runs
 *  and rounded corners, or a fan's cubic Bézier. */
export type WireGeom =
    | { kind: "poly"; pts: readonly Pt[]; r: number }
    | { kind: "bezier"; p: readonly [Pt, Pt, Pt, Pt] };

export type WireMark = {
    kind: "wire";
    /** The path the SVG draws. */
    d: string;
    /** The same path as geometry, so both renderers describe one curve. */
    geom: WireGeom;
    tone: "ink" | "blue" | "orange";
    head?: { x: number; y: number; angle: number };
    at: number;
    dur: number;
};
export type TextMark = {
    kind: "text";
    x: number;
    y: number;
    text: string;
    anchor: "start" | "middle" | "end";
    variant: "label" | "sub" | "note" | "serif";
    at: number;
};
export type FrameMark = { kind: "frame"; x: number; y: number; w: number; h: number; label: string; at: number; dur: number };
export type LockMark = { kind: "lock"; cx: number; cy: number; at: number; dur: number };

export type Mark = BoxMark | WireMark | TextMark | FrameMark | LockMark;

export type Layout = { w: number; h: number; marks: Mark[]; /** When the last mark finishes, in steps. */ span: number };

// ── Measuring and wrapping ───────────────────────────────────────────────────

export function labelWidth(text: string): number {
    return text.length * TYPE.label.advance;
}

export function subWidth(text: string): number {
    return text.length * TYPE.sub.advance;
}

/** How many label characters fit on one line of a box `w` wide. */
export function capacity(w: number): number {
    return Math.floor((w - PAD_X * 2) / TYPE.label.advance);
}

/** Greedy word wrap to `max` characters a line. A word longer than a line keeps its own line. */
export function wrap(text: string, max: number): string[] {
    const lines: string[] = [];
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const last = lines[lines.length - 1];
        if (last !== undefined && last.length + 1 + word.length <= max) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
    }
    return lines;
}

/** Height of a centred box holding `lines` label lines and maybe a sub line. */
export function boxHeight(lines: number, sub: boolean): number {
    return PAD_Y * 2 + lines * TYPE.labelLine + (sub ? TYPE.subLine : 0) + 2;
}

// ── Path builders ────────────────────────────────────────────────────────────

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A rounded rectangle traced clockwise from the top-left, as one path (it draws as one stroke). */
export function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
    const k = Math.min(r, w / 2, h / 2);
    return [
        `M${r1(x + k)} ${r1(y)}`,
        `H${r1(x + w - k)}`,
        `Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + k)}`,
        `V${r1(y + h - k)}`,
        `Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - k)} ${r1(y + h)}`,
        `H${r1(x + k)}`,
        `Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - k)}`,
        `V${r1(y + k)}`,
        `Q${r1(x)} ${r1(y)} ${r1(x + k)} ${r1(y)}`,
        "Z",
    ].join(" ");
}

/** A circle as two arcs (a path, so it can draw itself like every other stroke). */
export function circlePath(cx: number, cy: number, r: number): string {
    return `M${r1(cx - r)} ${r1(cy)} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;
}

/** A route's corner: where the turn starts, the corner itself, and where the turn ends. */
function corner(pts: readonly Pt[], i: number, r: number): { a: Pt; c: Pt; b: Pt } {
    const [px, py] = pts[i - 1];
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[i + 1];
    const inLen = Math.hypot(cx - px, cy - py);
    const outLen = Math.hypot(nx - cx, ny - cy);
    const k = Math.min(r, inLen / 2, outLen / 2);
    return {
        a: [cx - ((cx - px) / (inLen || 1)) * k, cy - ((cy - py) / (inLen || 1)) * k],
        c: [cx, cy],
        b: [cx + ((nx - cx) / (outLen || 1)) * k, cy + ((ny - cy) / (outLen || 1)) * k],
    };
}

/** A geometry's own point: copied, so the array a caller passed in is left alone,
 *  and frozen, so the curve cannot be changed once a path has been drawn from it. */
function ownPt(p: Pt): Pt {
    const q: [number, number] = [p[0], p[1]];
    return Object.freeze(q);
}

/** An orthogonal route through `pts`, its corners rounded by `r`, and the geometry it draws. */
export function route(pts: readonly Pt[], r = 7): { d: string; geom: WireGeom } {
    // A route of fewer than two points draws nothing, so it carries no geometry either.
    if (pts.length < 2) return { d: "", geom: { kind: "poly", pts: Object.freeze([]), r } };
    const out = [`M${r1(pts[0][0])} ${r1(pts[0][1])}`];
    for (let i = 1; i < pts.length - 1; i++) {
        const { a, c, b } = corner(pts, i, r);
        out.push(`L${r1(a[0])} ${r1(a[1])}`, `Q${r1(c[0])} ${r1(c[1])} ${r1(b[0])} ${r1(b[1])}`);
    }
    const [lx, ly] = pts[pts.length - 1];
    out.push(`L${r1(lx)} ${r1(ly)}`);
    // The geometry keeps its own copy of the points, so a caller changing the array
    // it passed in cannot leave the walked curve out of step with the drawn one.
    return { d: out.join(" "), geom: { kind: "poly", pts: Object.freeze(pts.map(ownPt)), r } };
}

/** A horizontal S-curve from one port to another (a fan's wire), and the geometry it draws. */
export function curve(x1: number, y1: number, x2: number, y2: number): { d: string; geom: WireGeom } {
    const mx = (x1 + x2) / 2;
    const q: [Pt, Pt, Pt, Pt] = [ownPt([x1, y1]), ownPt([mx, y1]), ownPt([mx, y2]), ownPt([x2, y2])];
    // The path is written from the control points the geometry holds, so the drawn
    // curve and the walked curve cannot be two different expressions of one idea.
    const p: readonly [Pt, Pt, Pt, Pt] = Object.freeze(q);
    return {
        d: `M${r1(p[0][0])} ${r1(p[0][1])} C${r1(p[1][0])} ${r1(p[1][1])} ${r1(p[2][0])} ${r1(p[2][1])} ${r1(p[3][0])} ${r1(p[3][1])}`,
        geom: { kind: "bezier", p },
    };
}

// ── Walking a wire ───────────────────────────────────────────────────────────

/** A wire flattened into points, with the length walked to reach each. */
type Track = { pts: Pt[]; cum: number[] };

/** How finely a corner's arc is sampled. The flattening error grows with the arc's
 *  size, so this is tuned to today's sheet (360 units, r = 7) where it stays under
 *  0.05 units: a bigger canvas, or a larger `r`, means revisiting this. */
const ARC_STEPS = 16;
/** How finely a Bézier is sampled. */
const BEZIER_STEPS = 64;

/** The length walked to reach each point of a flattened path. */
function lengths(pts: Pt[]): number[] {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        cum.push(cum[i - 1] + Math.hypot(bx - ax, by - ay));
    }
    return cum;
}

/** A route flattened: straight runs between corners, each corner sampled as the arc it is. */
function polyTrack(pts: readonly Pt[], r: number): Track {
    const out: Pt[] = [];
    if (pts.length > 0) out.push(pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
        const { a, c, b } = corner(pts, i, r);
        out.push(a);
        for (let s = 1; s < ARC_STEPS; s++) {
            const t = s / ARC_STEPS;
            const u = 1 - t;
            out.push([
                u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
                u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
            ]);
        }
        out.push(b);
    }
    if (pts.length > 1) out.push(pts[pts.length - 1]);
    return { pts: out, cum: lengths(out) };
}

/** A Bézier flattened into points along its curve. */
function bezierTrack(p: readonly [Pt, Pt, Pt, Pt]): Track {
    const out: Pt[] = [];
    for (let i = 0; i <= BEZIER_STEPS; i++) {
        const t = i / BEZIER_STEPS;
        const u = 1 - t;
        const a = u * u * u;
        const b = 3 * u * u * t;
        const c = 3 * u * t * t;
        const d = t * t * t;
        out.push([
            a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0],
            a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1],
        ]);
    }
    return { pts: out, cum: lengths(out) };
}

/** Flattened wires, kept so the same wire is only walked once. */
const tracks = new WeakMap<WireGeom, Track>();

function track(g: WireGeom): Track {
    const hit = tracks.get(g);
    if (hit) return hit;
    const built = g.kind === "poly" ? polyTrack(g.pts, g.r) : bezierTrack(g.p);
    tracks.set(g, built);
    return built;
}

/** The point at fraction `t` along a wire: `t` is the share of the wire's *length* walked,
 *  so a particle keeps its pace whatever the wire's shape. */
export function sampleWire(g: WireGeom, t: number): Pt {
    const { pts, cum } = track(g);
    const n = pts.length;
    if (n === 0) return [0, 0];
    if (n === 1) return pts[0];
    const total = cum[n - 1];
    if (total <= 0) return pts[0];
    // A `t` that is not a number is the start of the wire, not a hole in it.
    const want = (Number.isFinite(t) ? Math.min(Math.max(t, 0), 1) : 0) * total;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= want) lo = mid;
        else hi = mid;
    }
    const span = cum[lo + 1] - cum[lo];
    const f = span > 0 ? (want - cum[lo]) / span : 0;
    const a = pts[lo];
    const b = pts[lo + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

const RIGHT = 0;
const DOWN = 90;
const LEFT = 180;
const UP = 270;

// ── Layouts, one per kind ────────────────────────────────────────────────────

const BOX_DUR = 3;
const WIRE_DUR = 2;

function box(x: number, y: number, w: number, h: number, node: SchematicNode, lines: string[], at: number, plate?: Plate): BoxMark {
    return { kind: "box", x, y, w, h, lines, sub: node.sub, plate, align: "center", at, dur: BOX_DUR };
}

/** Pipelines and loops: rows of three, left to right, each row returning to the next
 *  like a carriage. A short last row is centred. */
function snake(nodes: SchematicNode[], loop: boolean): Mark[] {
    const cols = Math.min(3, nodes.length);
    const gap = 24;
    const lane = loop ? 14 : 0; // the loop's return runs down the left edge
    const left = EDGE + lane;
    const w = (VIEW.w - left - EDGE - (cols - 1) * gap) / cols;
    const max = capacity(w);
    const wrapped = nodes.map((n) => wrap(n.label, max));
    const h = boxHeight(Math.max(...wrapped.map((l) => l.length)), nodes.some((n) => n.sub));
    const rows = Math.ceil(nodes.length / cols);
    const rowGap = 34;
    const top = (VIEW.h - (rows * h + (rows - 1) * rowGap)) / 2;
    const core = Math.floor((nodes.length - 1) / 2);

    const pos = nodes.map((_, i) => {
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, nodes.length - row * cols);
        const shift = ((cols - inRow) * (w + gap)) / 2;
        return { x: left + shift + (i % cols) * (w + gap), y: top + row * (h + rowGap), row };
    });

    const marks: Mark[] = [];
    nodes.forEach((n, i) => {
        const plate: Plate | undefined = i === nodes.length - 1 ? "orange" : i === core ? "blue" : undefined;
        marks.push(box(pos[i].x, pos[i].y, w, h, n, wrapped[i], i * 2.5, plate));
        if (i === nodes.length - 1) return;
        const a = pos[i];
        const b = pos[i + 1];
        if (a.row === b.row) {
            const y = a.y + h / 2;
            const seg = route([[a.x + w, y], [b.x, y]]);
            marks.push({
                kind: "wire",
                d: seg.d,
                geom: seg.geom,
                tone: "ink",
                head: { x: b.x, y, angle: RIGHT },
                at: i * 2.5 + 1.8,
                dur: WIRE_DUR,
            });
        } else {
            // Carriage return: down from this box, back along the gutter, down into the next.
            const mid = a.y + h + rowGap / 2;
            const ax = a.x + w / 2;
            const bx = b.x + w / 2;
            const seg = route([[ax, a.y + h], [ax, mid], [bx, mid], [bx, b.y]]);
            marks.push({
                kind: "wire",
                d: seg.d,
                geom: seg.geom,
                tone: "ink",
                head: { x: bx, y: b.y, angle: DOWN },
                at: i * 2.5 + 1.8,
                dur: WIRE_DUR,
            });
        }
    });

    if (loop && nodes.length > 1) {
        const last = pos[nodes.length - 1];
        const first = pos[0];
        const x = EDGE + lane / 2;
        const below = last.y + h + 10;
        const seg = route([
            [last.x + w / 2, last.y + h],
            [last.x + w / 2, below],
            [x, below],
            [x, first.y + h / 2],
            [first.x, first.y + h / 2],
        ]);
        marks.push({
            kind: "wire",
            d: seg.d,
            geom: seg.geom,
            tone: "orange",
            head: { x: first.x, y: first.y + h / 2, angle: RIGHT },
            at: (nodes.length - 1) * 2.5 + 2,
            dur: WIRE_DUR * 1.5,
        });
    }
    return marks;
}

/** A point held on the flat part of a round box's edge. The rounded ends of a
 *  pill eat h/2 off each side, so the flat runs from x + h/2 to x + w - h/2; a
 *  pill narrower than it is tall has no flat at all, and its middle is all
 *  there is to land on. */
function flatEdge(v: number, x: number, w: number, h: number): number {
    const lo = x + h / 2;
    const hi = x + w - h / 2;
    if (lo > hi) return x + w / 2;
    return Math.min(Math.max(v, lo), hi);
}

/** A graph: pill nodes zigzagging between two rows, each joined to the next by a
 *  diagonal edge, so the drawing reads as a path through a graph, not a conveyor. */
function zigzag(nodes: SchematicNode[]): Mark[] {
    const n = nodes.length;
    // A pill wider than this reads as a slab rather than a node.
    const maxW = 92;
    // The gap between two pills of the same row.
    const gap = 12;
    const hasSub = nodes.some((node) => node.sub);
    // The height of a pill whose label sits on one line.
    const oneLine = boxHeight(1, hasSub);
    // The chain of pills has to fit the sheet, and two pills of a row sit two steps
    // apart, so a step is half a pill plus the gap between them. The pill's width
    // follows from the number of nodes: the chain uses the whole sheet and the
    // row's gap is kept, so a chain too long for the sheet gets a narrower pill
    // rather than pills that run into one another.
    const sheet = (2 * (VIEW.w - EDGE * 2) - gap * (n - 1)) / (n + 1);
    // A pill has to hold its own label too: a label that wraps makes the pill
    // taller, and a taller pill's rounded ends eat into the flat part its words
    // sit on. The label's need is therefore a floor under the width, and the
    // height it assumes is the one-line height.
    const need = Math.max(
        0,
        ...nodes.map((node) => labelWidth(node.label) + oneLine * 0.6),
        ...nodes.map((node) => (node.sub ? subWidth(node.sub) + PAD_X * 2 : 0)),
    );
    // So the pill is never wider than a slab, never narrower than the sheet's
    // share of the chain, never narrower than its own label needs (nor than it
    // is tall, which keeps a flat edge for a wire to land on), and never a
    // negative width at all. A chain too long for the sheet to hold both its
    // labels and its row's gap gets the wider pill: the words stay whole and on
    // one line, and the pills of a row run into one another instead, which is a
    // chain the sheet cannot draw either way.
    const w = Math.min(maxW, Math.max(sheet, need, oneLine));
    const step = n > 1 ? (VIEW.w - EDGE * 2 - w) / (n - 1) : 0;
    const max = capacity(w);
    const wrapped = nodes.map((node) => wrap(node.label, max));
    const h = boxHeight(Math.max(...wrapped.map((l) => l.length)), hasSub);
    const rowGap = 46;
    const top = (VIEW.h - (h * 2 + rowGap)) / 2;
    const pos = nodes.map((_, i) => ({ x: EDGE + i * step, y: i % 2 === 0 ? top : top + h + rowGap }));
    const marks: Mark[] = [];
    nodes.forEach((node, i) => {
        const plate: Plate | undefined = i === 0 ? "blue" : i === n - 1 ? "orange" : undefined;
        marks.push({ ...box(pos[i].x, pos[i].y, w, h, node, wrapped[i], i * 2.2, plate), round: true });
        if (i === n - 1) return;
        const a = pos[i];
        const b = pos[i + 1];
        const down = b.y > a.y;
        // The edge's ends sit on the flat part of the edge they belong to: the
        // tail on the pill it leaves, the head on the pill it enters. A pill's
        // rounded ends eat h/2 off each side, so its flat part runs from
        // x + h/2 to x + w - h/2. The ends are clamped into that flat rather
        // than assumed to fall on it, because two pills only overlap when the
        // step is shorter than the pill: on a short chain the step is much
        // longer, and the ends would float in the gap and the arrow would point
        // back up the chain.
        const x1 = flatEdge(b.x, a.x, w, h);
        const y1 = down ? a.y + h : a.y;
        const x2 = flatEdge(a.x + w, b.x, w, h);
        const y2 = down ? b.y : b.y + h;
        const seg = route([[x1, y1], [x2, y2]]);
        marks.push({
            kind: "wire",
            d: seg.d,
            geom: seg.geom,
            tone: "ink",
            head: { x: x2, y: y2, angle: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI },
            at: i * 2.2 + 1.6,
            dur: WIRE_DUR,
        });
    });
    return marks;
}

/** A stack of layers, data rising from the bottom; the repeated block bracketed "×N". */
function layers(nodes: SchematicNode[]): Mark[] {
    const w = 214;
    const h = 30;
    const gap = 18;
    const stub = 14;
    const n = nodes.length;
    const total = n * h + (n - 1) * gap + stub * 2;
    const x = (VIEW.w - w) / 2 - 22;
    const top = (VIEW.h - total) / 2 + stub;
    const yOf = (i: number) => top + (n - 1 - i) * (h + gap);
    const cx = x + w / 2;
    const stem = route([[cx, yOf(0) + h + stub], [cx, yOf(0) + h]]);
    const marks: Mark[] = [
        { kind: "wire", d: stem.d, geom: stem.geom, tone: "ink", head: { x: cx, y: yOf(0) + h, angle: UP }, at: 0, dur: 1 },
    ];
    nodes.forEach((node, i) => {
        const plate: Plate | undefined = i === n - 1 ? "orange" : i > 0 ? "blue" : undefined;
        marks.push({ kind: "box", x, y: yOf(i), w, h, lines: [node.label], sub: node.sub, plate, align: "split", at: 1 + i * 2.5, dur: BOX_DUR });
        if (i < n - 1) {
            const seg = route([[cx, yOf(i)], [cx, yOf(i + 1) + h]]);
            marks.push({
                kind: "wire",
                d: seg.d,
                geom: seg.geom,
                tone: "ink",
                head: { x: cx, y: yOf(i + 1) + h, angle: UP },
                at: 1 + i * 2.5 + 2,
                dur: 1,
            });
        }
    });
    const end = 1 + (n - 1) * 2.5 + BOX_DUR;
    const tip = route([[cx, yOf(n - 1)], [cx, yOf(n - 1) - stub]]);
    marks.push({ kind: "wire", d: tip.d, geom: tip.geom, tone: "ink", head: { x: cx, y: yOf(n - 1) - stub, angle: UP }, at: end, dur: 1 });
    if (n >= 3) {
        // The block between the embedding and the head repeats.
        const bx = x + w + 10;
        const y1 = yOf(n - 2);
        const y2 = yOf(1) + h;
        const repeat = route([[bx, y1], [bx + 7, y1], [bx + 7, y2], [bx, y2]], 3);
        marks.push({ kind: "wire", d: repeat.d, geom: repeat.geom, tone: "blue", at: end, dur: 2 });
        marks.push({ kind: "text", x: bx + 15, y: (y1 + y2) / 2 + 6, text: "×N", anchor: "start", variant: "serif", at: end + 1.5 });
    }
    return marks;
}

/** One source fanning out to parallel parts, which fan back in to a sink and its result. */
function fan(d: Extract<Diagram, { kind: "fanout" }>): Mark[] {
    const src = { x: EDGE, w: 84 };
    const mid = { x: 122, w: 96 };
    const right = { x: 252, w: VIEW.w - EDGE - 252 };
    const n = d.agents.length;
    const agentSub = d.agents.some((a) => a.sub);
    const ah = agentSub ? boxHeight(1, true) : n > 3 ? 22 : 30;
    const ag = n > 3 ? 6 : 12;
    const agentsH = n * ah + (n - 1) * ag;
    const head = 18;
    const pad = 7;
    const frameH = head + agentsH + pad;
    const frameY = (VIEW.h - frameH) / 2;
    const agentsTop = frameY + head;
    const cy = VIEW.h / 2;

    const srcLines = wrap(d.source.label, capacity(src.w));
    const srcH = boxHeight(srcLines.length, !!d.source.sub);
    const sinkLines = wrap(d.sink.label, capacity(right.w));
    const outLines = wrap(d.out.label, capacity(right.w));
    const sinkH = boxHeight(sinkLines.length, !!d.sink.sub);
    const outH = boxHeight(outLines.length, !!d.out.sub);
    const drop = 24;
    const sinkY = cy - (sinkH + drop + outH) / 2;
    const outY = sinkY + sinkH + drop;
    const sinkCy = sinkY + sinkH / 2;

    const marks: Mark[] = [
        box(src.x, cy - srcH / 2, src.w, srcH, d.source, srcLines, 0),
        { kind: "frame", x: mid.x - pad, y: frameY, w: mid.w + pad * 2, h: frameH, label: d.groupLabel ?? "agents", at: 1.5, dur: 3 },
    ];
    d.agents.forEach((a, i) => {
        const ay = agentsTop + i * (ah + ag);
        const acy = ay + ah / 2;
        const toAgent = curve(src.x + src.w, cy, mid.x, acy);
        marks.push({ kind: "wire", d: toAgent.d, geom: toAgent.geom, tone: "ink", at: 2 + i * 0.3, dur: WIRE_DUR });
        marks.push(box(mid.x, ay, mid.w, ah, a, wrap(a.label, capacity(mid.w)), 3 + i * 0.3, "blue"));
        const toSink = curve(mid.x + mid.w, acy, right.x, sinkCy);
        marks.push({ kind: "wire", d: toSink.d, geom: toSink.geom, tone: "ink", at: 5.5 + i * 0.3, dur: WIRE_DUR });
    });
    const after = 5.5 + (n - 1) * 0.3 + WIRE_DUR;
    marks.push(box(right.x, sinkY, right.w, sinkH, d.sink, sinkLines, after));
    const dx = right.x + right.w / 2;
    const down = route([[dx, sinkY + sinkH], [dx, outY]]);
    marks.push({
        kind: "wire",
        d: down.d,
        geom: down.geom,
        tone: "ink",
        head: { x: dx, y: outY, angle: DOWN },
        at: after + 2.5,
        dur: 1,
    });
    marks.push(box(right.x, outY, right.w, outH, d.out, outLines, after + 3.5, "orange"));
    return marks;
}

/** Two ends of an encrypted channel, the session sealed between them. */
function channel(d: Extract<Diagram, { kind: "secure" }>): Mark[] {
    const w = 104;
    const lx = EDGE;
    const rx = VIEW.w - EDGE - w;
    const leftLines = wrap(d.left.label, capacity(w));
    const rightLines = wrap(d.right.label, capacity(w));
    const h = Math.max(boxHeight(leftLines.length, !!d.left.sub), boxHeight(rightLines.length, !!d.right.sub)) + CHROME + 22;
    const top = (VIEW.h - h) / 2 + 12;
    const cy = top + CHROME + (h - CHROME) / 2; // the pipe meets each end's face, under its title bar
    const p1 = lx + w;
    const p2 = rx;
    const mx = (p1 + p2) / 2;
    const half = 11;
    const topPipe = route([[p1, cy - half], [p2, cy - half]]);
    const bottomPipe = route([[p1, cy + half], [p2, cy + half]]);
    const leftArrow = route([[mx - 22, cy], [p1 + 10, cy]]);
    const rightArrow = route([[mx + 22, cy], [p2 - 10, cy]]);
    return [
        { ...box(lx, top, w, h, d.left, leftLines, 0, "blue"), chrome: true },
        { kind: "wire", d: topPipe.d, geom: topPipe.geom, tone: "ink", at: 2, dur: 3 },
        { kind: "wire", d: bottomPipe.d, geom: bottomPipe.geom, tone: "ink", at: 2.2, dur: 3 },
        { kind: "text", x: mx, y: cy - half - 24, text: d.tunnel, anchor: "middle", variant: "note", at: 3 },
        { kind: "lock", cx: mx, cy, at: 4, dur: 2 },
        { kind: "wire", d: leftArrow.d, geom: leftArrow.geom, tone: "blue", head: { x: p1 + 10, y: cy, angle: LEFT }, at: 5.5, dur: 1.5 },
        { kind: "wire", d: rightArrow.d, geom: rightArrow.geom, tone: "blue", head: { x: p2 - 10, y: cy, angle: RIGHT }, at: 5.5, dur: 1.5 },
        { ...box(rx, top, w, h, d.right, rightLines, 6.5), chrome: true },
    ];
}

function marksFor(d: Diagram): Mark[] {
    switch (d.kind) {
        case "pipeline":
            return snake(d.nodes, false);
        case "loop":
            return snake(d.nodes, true);
        case "graph":
            return zigzag(d.nodes);
        case "stack":
            return layers(d.nodes);
        case "fanout":
            return fan(d);
        case "secure":
            return channel(d);
        default: {
            const never: never = d;
            throw new Error(`No schematic layout for ${JSON.stringify(never)}`);
        }
    }
}

export function layoutDiagram(d: Diagram): Layout {
    const marks = marksFor(d);
    const span = Math.max(...marks.map((m) => m.at + ("dur" in m ? m.dur : 1)));
    return { w: VIEW.w, h: VIEW.h, marks, span };
}

/** Every node in a diagram, in flow order (for its text alternative). */
export function nodesOf(d: Diagram): SchematicNode[] {
    switch (d.kind) {
        case "fanout":
            return [d.source, ...d.agents, d.sink, d.out];
        case "secure":
            return [d.left, { label: d.tunnel }, d.right];
        default:
            return d.nodes;
    }
}

/** A sentence a screen reader can read in place of the drawing. */
export function describe(d: Diagram): string {
    const name = (n: SchematicNode) => (n.sub ? `${n.label} (${n.sub})` : n.label);
    switch (d.kind) {
        case "fanout":
            return `${name(d.source)} fans out to ${d.agents.map(name).join(", ")}, then ${name(d.sink)}, then ${name(d.out)}. ${d.caption}.`;
        case "secure":
            return `${name(d.left)} and ${name(d.right)}, linked by ${d.tunnel}. ${d.caption}.`;
        case "stack":
            return `Layers from the bottom up: ${d.nodes.map(name).join(", ")}. ${d.caption}.`;
        case "loop":
            return `${d.nodes.map(name).join(", then ")}, then back to the start. ${d.caption}.`;
        default:
            return `${d.nodes.map(name).join(", then ")}. ${d.caption}.`;
    }
}
