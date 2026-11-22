import { describe, expect, test } from "vitest";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { layoutDiagram, sampleWire } from "@/lib/schematic";
import type { BoxMark, Diagram, Layout, WireMark } from "@/lib/schematic";
import { ARCH_HEIGHT, ARCH_SCALE, ARCH_WIDTH, archShape, seedFor } from "./arch";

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

const boxesOf = (l: Layout): BoxMark[] => l.marks.filter((m): m is BoxMark => m.kind === "box");
const wiresOf = (l: Layout): WireMark[] => l.marks.filter((m): m is WireMark => m.kind === "wire");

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
    const orange = Array.from(shape.ink).filter((v) => v === 1).length;
    expect(orange).toBeGreaterThanOrEqual(wiresOf(layout).length);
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
