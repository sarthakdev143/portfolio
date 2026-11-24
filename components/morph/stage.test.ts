import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ARCH_HEIGHT, ARCH_WIDTH } from "./arch";
import { NAME_WIDTH, SCENE_COUNT, shapeIndexFor, sceneShapes } from "./scenes";
import {
    createProgress,
    morph,
    orderFromScenes,
    paddedOrder,
    sceneForBounds,
    sceneScales,
    shapeAttributes,
    stageUniforms,
    viewportHalves,
} from "./stage";

// The name is sampled from a canvas and the test environment has none
// (`vitest.config.ts:6` is `environment: "node"`). See Task 6 for the fake —
// these tests are about the counts and the order, not about the name's form.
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

describe("shapeAttributes", () => {
  test("one position array per shape, plus one ink array per shape", () => {
    fakeCanvas();
    const a = shapeAttributes(sceneShapes(200, "Archivo"));
    expect(a.pos.length).toBe(6);
    expect(a.ink.length).toBe(6);
    expect(a.pos[0].length).toBe(200 * 3);
    expect(a.ink[0].length).toBe(200);
  });

  test("every shape carries the same number of particles", () => {
    // The draw count comes from the `position` attribute, so a shape that is short
    // would draw fewer particles than the others hold.
    fakeCanvas();
    const a = shapeAttributes(sceneShapes(200, "Archivo"));
    for (const p of a.pos) expect(p.length).toBe(200 * 3);
    for (const i of a.ink) expect(i.length).toBe(200);
  });
});

describe("sceneForBounds", () => {
  const bounds = [1000, 2000, 3000, 4000, 5000];

  test("before the first bound it is position 0", () => {
    expect(sceneForBounds(bounds, 0, 800)).toBe(0);
  });

  test("past a bound it has advanced by one", () => {
    // The sum of the smoothsteps is a float — 1.983 at this scroll position — so
    // it is the *position* that has advanced, which is what the swarm rounds to.
    expect(Math.round(sceneForBounds(bounds, 2100, 800))).toBe(2);
  });

  test("it never runs past the last position", () => {
    expect(sceneForBounds(bounds, 99999, 800)).toBe(bounds.length);
  });

  test("the curve itself is pinned, not only the positions it rounds to", () => {
    // A different overlap rounds to the same integers, so the positions above
    // cannot tell it: the value between them has to be pinned on its own.
    expect(sceneForBounds(bounds, 2100, 800)).toBeCloseTo(1.9830989224933706, 10);
  });
});

describe("the scene order", () => {
  // The engineer's path puts Downbeat before 8x; the recruiter's puts 8x first.
  const engineer = ["hero", "downbeat", "8x", "oss-scout", "doomscroller", "close"];
  const recruiter = ["hero", "8x", "downbeat", "oss-scout", "doomscroller", "close"];

  test("the order comes from the DOM, so a role change re-orders the swarm for free", () => {
    expect(orderFromScenes(engineer)).toEqual([0, 2, 1, 3, 4, 5]);
    expect(orderFromScenes(recruiter)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(orderFromScenes(engineer)).not.toEqual(orderFromScenes(recruiter));
  });

  test("the shape at the sequence position is the chapter at that DOM position", () => {
    const order = orderFromScenes(engineer);
    const bounds = [1000, 2000, 3000, 4000, 5000];
    for (let i = 0; i < bounds.length; i++) {
      const pos = Math.round(sceneForBounds(bounds, bounds[i] - 400, 800));
      // the chapter under the viewport is the chapter whose shape is on screen
      expect(order[pos]).toBe(shapeIndexFor(engineer[i]));
    }
  });

  test("a scene the site does not know throws rather than shifting the order", () => {
    expect(() => orderFromScenes(["hero", "career"])).toThrow();
  });
});

describe("the order the stage is given", () => {
  test("a short order is padded with the identity order, so an unfilled position shows its own shape", () => {
    // Task 8's page has one scene; Task 9's has two. The uniform always holds six.
    expect(paddedOrder([5])).toEqual([5, 1, 2, 3, 4, 5]);
    expect(paddedOrder([])).toEqual([0, 1, 2, 3, 4, 5]);
    expect(paddedOrder([0, 2, 1, 3, 4, 5])).toEqual([0, 2, 1, 3, 4, 5]);
  });

  test("it is always six entries long", () => {
    for (const order of [[], [3], [0, 1], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]]) {
      expect(paddedOrder(order).length).toBe(6);
    }
  });

  test("an index that is not a shape's index throws", () => {
    // The shader would read uScale[i] and uOffset[i] out of bounds — undefined
    // behaviour, and silent — so the order says no here rather than passing it on.
    expect(() => paddedOrder([6])).toThrow();
    expect(() => paddedOrder([-1])).toThrow();
    expect(() => paddedOrder([1.5])).toThrow();
  });

  test("a shape's own index is accepted", () => {
    expect(paddedOrder([5, 0, 4, 1, 3, 2])).toEqual([5, 0, 4, 1, 3, 2]);
  });
});

describe("the scales", () => {
  test("the close is the name, so it is scaled exactly as the name is", () => {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      const sc = sceneScales(w, h);
      expect(sc[5]).toBe(sc[0]);
    }
  });

  test("the projects fit the architecture sheet's own box", () => {
    const w = 1440;
    const h = 900;
    const { halfW, halfH } = viewportHalves(w, h);
    const sc = sceneScales(w, h);
    for (let i = 1; i <= 4; i++) {
      expect(sc[i] * ARCH_WIDTH).toBeLessThanOrEqual(2 * halfW * 0.92 + 1e-9);
      expect(sc[i] * ARCH_HEIGHT).toBeLessThanOrEqual(2 * halfH * 0.8 + 1e-9);
    }
  });

  test("the name's scale is fitted to the width the name is drawn to", () => {
    // One fact, one place: the width the name is *drawn* to is the width its
    // scale is fitted to, so the name cannot leave the margin it is fitted to.
    expect(NAME_WIDTH).toBe(9.2);
    // A small screen, where the width is the rule and not the 0.82 cap.
    const w = 390;
    const h = 844;
    const { halfW } = viewportHalves(w, h);
    expect(sceneScales(w, h)[0] * NAME_WIDTH).toBeCloseTo(2 * halfW * 0.86, 10);
  });
});

// ── The wiring: from the seams into the running stage ───────────────────────
// The suite above pins the pure seams. These pin the lines that carry them
// into the shaders and into the loop — the ones a reviewer used to have to
// check by hand.

describe("the uniforms the two passes share", () => {
    test("the force pass reads the render pass's order, by reference", () => {
        // The same *object*, not an equal one: a copy is a second order, and the
        // force would compute every particle's wake against shape 0 — the name —
        // in all six scenes, with nothing to say so.
        const { uniforms, forceUniforms } = stageUniforms();
        expect(forceUniforms.uOrder).toBe(uniforms.uOrder);
        expect(forceUniforms.uScale).toBe(uniforms.uScale);
        expect(forceUniforms.uOffset).toBe(uniforms.uOffset);
        expect(forceUniforms.uProgress).toBe(uniforms.uProgress);
    });

    test("the order uniform holds six entries, the identity order to begin with", () => {
        const { uniforms } = stageUniforms();
        expect(uniforms.uOrder.value).toHaveLength(SCENE_COUNT);
        expect(uniforms.uOrder.value).toEqual(paddedOrder([]));
    });
});

describe("the shared shader chunk", () => {
    test("it declares the order, and reads it", () => {
        // The chunk is interpolated into both programs: it is the one place the
        // order is declared, and the one place morphPosition reads it.
        expect(morph).toMatch(/uniform\s+int\s+uOrder\[\s*6\s*\]/);
        expect(morph).toMatch(/uOrder\[\s*seg\s*\]/);
    });

    test("reduced motion zeroes uScatter and silences the idle breath term", () => {
        // When prefers-reduced-motion is set, uScatter is 0 and the idle breath
        // term scales by uScatter so particles hold a calm still frame.
        const normal = stageUniforms();
        expect(normal.uniforms.uScatter.value).toBe(1);
        expect(normal.forceUniforms.uScatter).toBe(normal.uniforms.uScatter);

        const reduced = stageUniforms(createProgress(), { reducedMotion: true });
        expect(reduced.uniforms.uScatter.value).toBe(0);
        expect(reduced.forceUniforms.uScatter.value).toBe(0);

        expect(morph).toMatch(/0\.018\s*\*\s*uScatter\s*\*\s*vec3/);

        // The wake RGBA float texture holds (vx, vy, ox, oy), so its clear color must
        // carry alpha 0 — otherwise every particle starts with oy = 1 and oscillates.
        const source = readFileSync(path.resolve(__dirname, "stage.ts"), "utf8");
        expect(source).toContain("renderer.setClearColor(0x000000, 0)");
    });
});

describe("the progress", () => {
    test("a snap moves the progress and the target together", () => {
        // The loop eases the progress towards the target every frame, so a snap
        // that moved only the progress would be undone on the next frame.
        const progress = createProgress();
        progress.snap(3);
        expect(progress.value).toBe(3);
        expect(progress.target).toBe(3);
    });

    test("a target is where the swarm is heading, not where it is", () => {
        const progress = createProgress();
        progress.setTarget(4);
        expect(progress.value).toBe(0);
        expect(progress.target).toBe(4);
    });

    test("the loop eases the swarm towards the target", () => {
        const progress = createProgress();
        progress.setTarget(4);
        progress.ease(0.5);
        expect(progress.value).toBe(2);
        progress.ease(0.5);
        expect(progress.value).toBe(3);
    });

    test("the stage's progress uniform is the progress's own", () => {
        // One place the swarm's place in the sequence lives: a snap moves the
        // uniform both shaders read, not a copy of it.
        const progress = createProgress();
        const { uniforms, forceUniforms } = stageUniforms(progress);
        expect(uniforms.uProgress).toBe(progress.uniform);
        expect(forceUniforms.uProgress).toBe(progress.uniform);
        progress.snap(2);
        expect(uniforms.uProgress.value).toBe(2);
    });

    test("it stays inside the stage's range of places", () => {
        const progress = createProgress();
        progress.snap(99);
        expect(progress.value).toBe(SCENE_COUNT - 1);
        progress.setTarget(-4);
        expect(progress.target).toBe(0);
    });
});
