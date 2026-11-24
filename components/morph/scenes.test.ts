import { afterEach, describe, expect, test, vi } from "vitest";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { layoutDiagram } from "@/lib/schematic";
import { FLAGSHIP_IDS } from "@/lib/roles";
import { archShape, seedFor } from "./arch";
import { NAME_WIDTH, SCENE_COUNT, shapeIndexFor, sceneShapes, sceneShapesAsync } from "./scenes";

// The name is sampled from a canvas (`textShape`, components/morph/shapes.ts:118)
// and the test environment has none: `vitest.config.ts:6` is `environment: "node"`,
// with no jsdom and no `canvas` package. A fake canvas is enough — these tests are
// about the count, the fixed order, the close matching the name and determinism,
// NOT about the *form* of the name. The fake is not a behaviour and must not be
// mistaken for one.
//
// `drawn`, when it is given, collects the lines the fake was asked to write. The
// name's text is private to the module (`NAME_LINES`), so it is pinned by what the
// fake was asked to draw — a behaviour, not a constant compared with itself.
function fakeCanvas(drawn?: string[]) {
  const ctx = {
    font: "",
    fillStyle: "",
    textBaseline: "",
    measureText: () => ({ width: 100 }),
    fillText: (line: string) => {
      drawn?.push(line);
    },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4).fill(255),
    }),
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  vi.stubGlobal("document", { createElement: () => canvas });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// "8x" is not a project — it is an experience entry, so its diagram lives
// beside `PROJECTS`, not in it (lib/config.ts:353-357). The other three
// flagships are projects, found by slug.
//
// A guard, not a non-null assertion: the house rule (plan:21) forbids `!` on
// a value that can be null, and `PROJECTS.find` returns `undefined` when the
// slug is wrong — which is exactly when a test wants to hear about it.
const diagramFor = (slug: string) => {
  if (slug === "8x") return EIGHTX_DIAGRAM;
  const project = PROJECTS.find((x) => x.slug === slug);
  if (!project) throw new Error(`no project with the slug "${slug}"`);
  return project.diagram;
};

describe("sceneShapes", () => {
  test("there are six scenes: name, four flagships, close", () => {
    fakeCanvas();
    expect(sceneShapes(500, "Archivo").length).toBe(SCENE_COUNT);
  });

  test("every shape carries the number of particles it was asked for", () => {
    // The morph maps particle i of one shape to particle i of the next, and the
    // draw count comes from the position attribute — so a shape that is short
    // draws fewer particles than the buffers hold, and nothing else says so.
    fakeCanvas();
    const shapes = sceneShapes(500, "Archivo");
    for (const s of shapes) {
      expect(s.pos.length).toBe(500 * 3);
      expect(s.ink.length).toBe(500);
      expect(s.spin.length).toBe(500);
    }
  });

  test("the name is the name", () => {
    // The name's lines are private to the module, so the text is pinned by
    // behaviour: what the fake canvas was asked to write. The name is rasterized
    // once and shared with the close, so the drawn lines hold the two lines.
    const drawn: string[] = [];
    fakeCanvas(drawn);
    sceneShapes(50, "Archivo");
    expect([...new Set(drawn)]).toEqual(["SARTHAK", "PARULEKAR"]);
  });

  test("sceneShapesAsync produces the exact same six shapes as sceneShapes", async () => {
    fakeCanvas();
    const sync = sceneShapes(200, "Archivo");
    const asyncShapes = await sceneShapesAsync(200, "Archivo");
    expect(asyncShapes).toHaveLength(sync.length);
    for (let i = 0; i < sync.length; i++) {
      expect(Array.from(asyncShapes[i].pos)).toEqual(Array.from(sync[i].pos));
      expect(Array.from(asyncShapes[i].ink)).toEqual(Array.from(sync[i].ink));
      expect(Array.from(asyncShapes[i].spin)).toEqual(Array.from(sync[i].spin));
    }
  });

  test("the name is drawn in a box 9.2 world units wide", () => {
    // Two facts, pinned apart. The constant: the width the plan asks for. The
    // drawing: the box the name is drawn into, measured on the particles.
    //
    // The bound names the number itself, not `NAME_WIDTH` — a bound that moved
    // with the constant would move with the drawing and say nothing. This pins
    // the box the name fills, NOT the width of the letters: in a browser the
    // canvas is as wide as the measured text, so the glyphs are narrower than
    // the box; under the fake the name fills the box.
    expect(NAME_WIDTH).toBe(9.2);
    fakeCanvas();
    const name = sceneShapes(2000, "Archivo")[0];
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < name.pos.length; i += 3) {
      const x = name.pos[i];
      if (x < min) min = x;
      if (x > max) max = x;
    }
    const extent = max - min;
    // The lower bound: the name fills its box — sampled, so it approaches the
    // box from below rather than hitting it. The upper bound: the box plus the
    // one-in-eight orange misprint, which is drawn 0.06 to the right of the box
    // (`shapes.ts:157`), so the shape's extent overhangs it by that much — and
    // by no more.
    expect(extent).toBeGreaterThan(9.2 * 0.97);
    expect(extent).toBeLessThan(9.2 + 0.06);
  });

  test("the four flagships sit in FLAGSHIP_IDS order", () => {
    fakeCanvas();
    const s = sceneShapes(500, "Archivo");
    FLAGSHIP_IDS.forEach((id, i) => {
      const d = diagramFor(id);
      const own = archShape(500, d, layoutDiagram(d), seedFor(id));
      expect(Array.from(s[i + 1].pos)).toEqual(Array.from(own.pos));
    });
  });

  test("the close is the name again", () => {
    // All three channels, not only the positions: the close is the name.
    fakeCanvas();
    const s = sceneShapes(500, "Archivo");
    expect(Array.from(s[5].pos)).toEqual(Array.from(s[0].pos));
    expect(Array.from(s[5].ink)).toEqual(Array.from(s[0].ink));
    expect(Array.from(s[5].spin)).toEqual(Array.from(s[0].spin));
  });

  test("the same project draws the same field wherever it sits", () => {
    // the seed comes from the slug, never from the slot
    fakeCanvas();
    const s = sceneShapes(500, "Archivo");
    const direct = archShape(500, EIGHTX_DIAGRAM, layoutDiagram(EIGHTX_DIAGRAM), seedFor("8x"));
    expect(Array.from(s[1].pos)).toEqual(Array.from(direct.pos));
  });

  test("is deterministic", () => {
    fakeCanvas();
    const a = sceneShapes(300, "Archivo");
    const b = sceneShapes(300, "Archivo");
    expect(Array.from(a[1].pos)).toEqual(Array.from(b[1].pos));
  });
});

describe("shapeIndexFor", () => {
  test("every scene the site uses has a shape", () => {
    expect(shapeIndexFor("hero")).toBe(0);
    expect(shapeIndexFor("8x")).toBe(1);
    expect(shapeIndexFor("downbeat")).toBe(2);
    expect(shapeIndexFor("oss-scout")).toBe(3);
    expect(shapeIndexFor("doomscroller")).toBe(4);
    expect(shapeIndexFor("close")).toBe(5);
  });

  test("an unknown scene throws rather than returning a wrong index", () => {
    expect(() => shapeIndexFor("nope")).toThrow();
  });
});
