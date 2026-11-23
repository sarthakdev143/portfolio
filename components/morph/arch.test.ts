import { describe, expect, test } from "vitest";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { layoutDiagram, sampleWire } from "@/lib/schematic";
import type { BoxMark, Diagram, Layout, WireMark } from "@/lib/schematic";
import { ARCH_HEIGHT, ARCH_SCALE, ARCH_STROKE, ARCH_WIDTH, archShape, seedFor } from "./arch";
import type { Shape } from "./shapes";

const n = 2000;
const layout = layoutDiagram(EIGHTX_DIAGRAM);
const shape = archShape(n, EIGHTX_DIAGRAM, layout, seedFor("8x"));

describe("archShape", () => {
  test("has exactly n particles in three channels", () => {
    expect(shape.pos.length).toBe(n * 3);
    expect(shape.ink.length).toBe(n);
    expect(shape.spin.length).toBe(n);
  });

  test("is deterministic for the same seed", () => {
    const again = archShape(n, EIGHTX_DIAGRAM, layout, seedFor("8x"));
    expect(Array.from(again.pos)).toEqual(Array.from(shape.pos));
  });

  test("different projects get different fields", () => {
    expect(seedFor("8x")).not.toBe(seedFor("downbeat"));
  });

  test("the field stays inside its box, so a narrow phone cannot crop it", () => {
    for (let i = 0; i < shape.pos.length; i += 3) {
      expect(Math.abs(shape.pos[i])).toBeLessThanOrEqual(ARCH_WIDTH / 2 + 1e-6);
      expect(Math.abs(shape.pos[i + 1])).toBeLessThanOrEqual(ARCH_HEIGHT / 2 + 1e-6);
    }
  });

  test("ink separates structure from flow, and both are present", () => {
    const blue = Array.from(shape.ink).filter((v) => v === 0).length;
    const orange = Array.from(shape.ink).filter((v) => v === 1).length;
    expect(blue).toBeGreaterThan(0);
    expect(orange).toBeGreaterThan(0);
  });

  test("every flagship diagram produces a field", () => {
    for (const p of PROJECTS) {
      if (p.tier !== "flagship") continue;
      const s = archShape(500, p.diagram, layoutDiagram(p.diagram), seedFor(p.slug));
      expect(s.pos.length).toBe(500 * 3);
    }
  });

  test("a diagram with no wires still fills its boxes", () => {
    const single: Diagram = { kind: "stack", caption: "one", nodes: [{ label: "only" }] };
    const s = archShape(300, single, layoutDiagram(single), 1);
    expect(s.pos.length).toBe(300 * 3);
    expect(Array.from(s.ink).every((v) => v === 0)).toBe(true);
  });
});

// ── The field is the architecture, not a spray of dots ──────────────────────

/** A layout point's world position: the sheet's centre is the origin. */
const worldX = (x: number) => (x - 180) * ARCH_SCALE;
const worldY = (y: number) => (105 - y) * ARCH_SCALE;

/** How close a particle has to be to a curve to count as riding it (world units). */
const ON_WIRE = 3 * ARCH_SCALE;

/** The budget the site runs the swarm at (components/morph/stage.ts). */
const SHIPPING = 14000;

/** The stream's half-width, in world units: the jitter runs across the wire. */
const HALF_STROKE = (ARCH_STROKE / 2) * ARCH_SCALE;
/**
 * A quarter over the half-stroke, for the sampling error — and well under the
 * 2√2 an axis-aligned jitter of the same size reaches on a diagonal wire.
 */
const SPREAD_LIMIT = 1.25 * HALF_STROKE;

/** How close a point must be to a box's edge to count as meeting it (layout units). */
const EDGE_EPS = 0.5;

const boxesOf = (l: Layout): BoxMark[] => l.marks.filter((m): m is BoxMark => m.kind === "box");
const wiresOf = (l: Layout): WireMark[] => l.marks.filter((m): m is WireMark => m.kind === "wire");

/** Is the point on the edge of the box? The layout's wires meet boxes on their edges. */
const onEdge = (b: BoxMark, x: number, y: number): boolean => {
  const inX = x >= b.x - EDGE_EPS && x <= b.x + b.w + EDGE_EPS;
  const inY = y >= b.y - EDGE_EPS && y <= b.y + b.h + EDGE_EPS;
  const side = Math.abs(x - b.x) <= EDGE_EPS || Math.abs(x - (b.x + b.w)) <= EDGE_EPS;
  const cap = Math.abs(y - b.y) <= EDGE_EPS || Math.abs(y - (b.y + b.h)) <= EDGE_EPS;
  return (side && inY) || (cap && inX);
};

/**
 * The rule, restated: a wire is flow when one of its ends lies on a box's edge.
 * A wire that meets no box is an annotation, and a diagram with fewer than two
 * boxes has nothing to flow between.
 */
const flowOf = (l: Layout): WireMark[] => {
  const boxes = boxesOf(l);
  if (boxes.length < 2) return [];
  return wiresOf(l).filter((w) => {
    const from = sampleWire(w.geom, 0);
    const to = sampleWire(w.geom, 1);
    return boxes.some((b) => onEdge(b, from[0], from[1]) || onEdge(b, to[0], to[1]));
  });
};

/** The world points a wire's curve passes through. */
const worldCurveOf = (w: WireMark): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const p = sampleWire(w.geom, t);
    out.push([worldX(p[0]), worldY(p[1])]);
  }
  return out;
};

/** A wire's length, walked along its curve. */
const wireLength = (w: WireMark): number => {
  let len = 0;
  let prev = sampleWire(w.geom, 0);
  for (let i = 1; i <= 64; i++) {
    const p = sampleWire(w.geom, i / 64);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }
  return len;
};

/** How many of a field's flow particles ride a given wire. */
const flowOn = (s: Shape, w: WireMark): number => {
  const curve = worldCurveOf(w);
  let hits = 0;
  for (let i = 0; i < s.ink.length; i++) {
    if (s.ink[i] !== 1) continue;
    const x = s.pos[i * 3];
    const y = s.pos[i * 3 + 1];
    if (curve.some(([px, py]) => Math.hypot(x - px, y - py) <= ON_WIRE)) hits++;
  }
  return hits;
};

/** A wire's curve, densely sampled, in world units. */
const polylineOf = (w: WireMark, steps = 256): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const p = sampleWire(w.geom, i / steps);
    out.push([worldX(p[0]), worldY(p[1])]);
  }
  return out;
};

/** The distance from a point to a polyline — the point to the nearest segment. */
const distanceTo = (x: number, y: number, line: [number, number][]): number => {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / len2, 0), 1) : 0;
    const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    if (d < best) best = d;
  }
  return best;
};

describe("the field is the architecture", () => {
  test("a different seed draws a different field", () => {
    const other = archShape(n, EIGHTX_DIAGRAM, layout, seedFor("downbeat"));
    expect(Array.from(other.pos)).not.toEqual(Array.from(shape.pos));
  });

  test("the same project draws the same field from a fresh layout", () => {
    const fresh = archShape(n, EIGHTX_DIAGRAM, layoutDiagram(EIGHTX_DIAGRAM), seedFor("8x"));
    expect(Array.from(fresh.pos)).toEqual(Array.from(shape.pos));
    expect(Array.from(fresh.ink)).toEqual(Array.from(shape.ink));
  });

  test("every structure particle sits inside a box", () => {
    const boxes = boxesOf(layout);
    let checked = 0;
    for (let i = 0; i < n; i++) {
      if (shape.ink[i] !== 0) continue;
      checked++;
      const x = shape.pos[i * 3];
      const y = shape.pos[i * 3 + 1];
      const inside = boxes.some(
        (b) =>
          x >= worldX(b.x) - 1e-5 &&
          x <= worldX(b.x + b.w) + 1e-5 &&
          y >= worldY(b.y + b.h) - 1e-5 &&
          y <= worldY(b.y) + 1e-5,
      );
      expect(inside).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });

  test("every flow particle rides a wire", () => {
    const curves = wiresOf(layout).map(worldCurveOf);
    let checked = 0;
    for (let i = 0; i < n; i++) {
      if (shape.ink[i] !== 1) continue;
      checked++;
      const x = shape.pos[i * 3];
      const y = shape.pos[i * 3 + 1];
      const nearest = Math.min(
        ...curves.map((c) => Math.min(...c.map(([px, py]) => Math.hypot(x - px, y - py)))),
      );
      expect(nearest).toBeLessThanOrEqual(ON_WIRE);
    }
    expect(checked).toBeGreaterThan(0);
  });

  test("every wire of the architecture gets at least one particle", () => {
    // Each wire is checked on its own curve, so four empty wires and one
    // crowded wire cannot pass. The field is built twice: at the budget above
    // every wire's share is several particles, and at a budget small enough
    // that the minimum-one rule is the only thing giving a wire its particle.
    for (const budget of [n, 30]) {
      const s = archShape(budget, EIGHTX_DIAGRAM, layout, seedFor("8x"));
      const flow = flowOf(layout);
      expect(flow.length).toBeGreaterThan(0);
      for (const w of flow) {
        expect(flowOn(s, w)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  test("the stream spreads across the wire, not across the axes", () => {
    // A pen of constant width draws a constant-width line whatever angle it is
    // drawn at, so a particle on a wire lies within the stroke of that wire's
    // curve. An axis-aligned jitter would spread the stream across the axes
    // instead, and reach 2√2 across a 45° wire.
    const s = archShape(SHIPPING, EIGHTX_DIAGRAM, layout, seedFor("8x"));
    const curves = flowOf(layout).map((w) => polylineOf(w));
    let checked = 0;
    for (let i = 0; i < SHIPPING; i++) {
      if (s.ink[i] !== 1) continue;
      checked++;
      const x = s.pos[i * 3];
      const y = s.pos[i * 3 + 1];
      const nearest = Math.min(...curves.map((c) => distanceTo(x, y, c)));
      expect(nearest).toBeLessThanOrEqual(SPREAD_LIMIT);
    }
    expect(checked).toBeGreaterThan(0);
  });

  test("a stream is as dense as the cloud it runs through", () => {
    // A box is weighed by its area and a wire by the area it is drawn over, so
    // the flow's projected density matches the structure's.
    // 8x is not a PROJECTS entry — it is an experience entry — so it is walked
    // here too.
    // The band is held at the budget the site runs the swarm at: at a small
    // budget the rounding of the split is a large share of the flow's own,
    // and the ratio would be held to a rounding artefact rather than to the
    // rule.
    for (const p of [...PROJECTS, { slug: "8x", diagram: EIGHTX_DIAGRAM }]) {
      const lay = layoutDiagram(p.diagram);
      const s = archShape(SHIPPING, p.diagram, lay, seedFor(p.slug));
      const flow = flowOf(lay);
      const orange = Array.from(s.ink).filter((v) => v === 1).length;
      const blue = SHIPPING - orange;
      expect(flow.length).toBeGreaterThan(0);
      const streamArea = flow.reduce((t, w) => t + wireLength(w) * ARCH_STROKE, 0);
      const cloudArea = boxesOf(lay).reduce((t, b) => t + b.w * b.h, 0);
      const ratio = (orange / streamArea) / (blue / cloudArea);
      expect(Number.isFinite(ratio)).toBe(true);
      expect(ratio).toBeGreaterThan(0.9);
      expect(ratio).toBeLessThan(1.1);
    }
  });

  test("the field stays inside the sheet for every project", () => {
    for (const p of PROJECTS) {
      const s = archShape(600, p.diagram, layoutDiagram(p.diagram), seedFor(p.slug));
      for (let i = 0; i < s.pos.length; i += 3) {
        expect(Math.abs(s.pos[i])).toBeLessThan(ARCH_WIDTH / 2 - 1e-4);
        expect(Math.abs(s.pos[i + 1])).toBeLessThan(ARCH_HEIGHT / 2 - 1e-4);
      }
    }
  });
});
