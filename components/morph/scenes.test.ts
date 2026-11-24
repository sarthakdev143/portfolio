import { afterEach, describe, expect, test, vi } from "vitest";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { layoutDiagram } from "@/lib/schematic";
import { FLAGSHIP_IDS } from "@/lib/roles";
import { archShape, seedFor } from "./arch";
import { SCENE_COUNT, shapeIndexFor, sceneShapes } from "./scenes";

// The name is sampled from a canvas (`textShape`, components/morph/shapes.ts:118)
// and the test environment has none: `vitest.config.ts:6` is `environment: "node"`,
// with no jsdom and no `canvas` package. A fake canvas is enough — these tests are
// about the count, the fixed order, the close matching the name and determinism,
// NOT about the *form* of the name. The fake is not a behaviour and must not be
// mistaken for one.
function fakeCanvas() {
  const ctx = {
    font: "",
    fillStyle: "",
    textBaseline: "",
    measureText: () => ({ width: 100 }),
    fillText: () => {},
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
    fakeCanvas();
    const s = sceneShapes(500, "Archivo");
    expect(Array.from(s[5].pos)).toEqual(Array.from(s[0].pos));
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
