// components/morph/scenes.ts
// The six shapes the swarm holds, in a **fixed** order: the name, the four
// flagships' architectures, the close.
//
// The *sequence* — which shape sits at which scroll position — is not here and
// must not be: `PathOrder` renders the chapters in the reader's role order, so
// the stage reads the order from the DOM at runtime (Task 7). A second copy of
// the role's order in a module is exactly the duplication that would let the
// two drift apart. The principle is explicit — "the architecture is bound to
// the chapter, not to a scroll index" (spec:343). What is fixed here is only
// the shape *data*: which six forms exist, and what each one draws.
//
// Pure: no DOM, no WebGL, no Math.random, no clock. Every random number comes
// from a seed — the name's own seed, and a flagship's slug — so the same
// project draws the same field in every slot and every role. The one impure
// call is `textShape`, which samples the name from a canvas.

import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { FLAGSHIP_IDS, type FlagshipId } from "@/lib/roles";
import { layoutDiagram, type Diagram } from "@/lib/schematic";
import { archShape, seedFor } from "./arch";
import { textShape, type Shape } from "./shapes";

/** How many shapes the swarm holds: the name, the four flagships, the close. */
export const SCENE_COUNT = 6;

/** The name, as it is set: two lines, in the site's display face. */
const NAME_LINES = ["SARTHAK", "PARULEKAR"];
/**
 * How wide the name is drawn, in world units.
 *
 * It is also the rule the name's scale is fitted to — the stage imports it from
 * here, so the box the scale reserves for the name and the width the name is
 * drawn to cannot drift apart.
 */
export const NAME_WIDTH = 9.2;
/** The name's seed: the same number every visit, so the name never changes. */
const NAME_SEED = 5;

/**
 * The scene count and the flagship list must agree: the six scenes are the
 * name, one shape per flagship, and the close. If a fifth flagship ever joins
 * `FLAGSHIP_IDS`, the scene count has to be reconsidered with it — so the
 * mismatch is a loud failure here, not a silent wrong index at runtime.
 */
function assertSceneCount(): void {
    const needed = FLAGSHIP_IDS.length + 2;
    if (needed !== SCENE_COUNT) {
        throw new Error(`the ${FLAGSHIP_IDS.length} flagships need ${needed} scenes, but SCENE_COUNT is ${SCENE_COUNT}`);
    }
}

/**
 * A flagship's diagram.
 *
 * "8x" is not a project — it is an experience entry — so its diagram lives
 * beside `PROJECTS`, not in it (lib/config.ts:353-357). The other three are
 * projects, found by slug.
 */
function diagramFor(slug: string): Diagram {
    if (slug === "8x") return EIGHTX_DIAGRAM;
    const project = PROJECTS.find((p) => p.slug === slug);
    if (!project) throw new Error(`no project with the slug "${slug}"`);
    return project.diagram;
}

/** Is this scene one of the four flagships? */
function isFlagship(scene: string): scene is FlagshipId {
    return (FLAGSHIP_IDS as readonly string[]).includes(scene);
}

// ── The shapes ───────────────────────────────────────────────────────────────

/**
 * The six shapes, in the fixed order: the name, then one architecture per
 * flagship, then the close.
 *
 * The flagship slots follow `FLAGSHIP_IDS` — the canonical list of the four,
 * and the same order the brief fixes here. The close is the name again, so the
 * site ends where it began.
 */
export function sceneShapes(n: number, fontFamily: string): Shape[] {
    assertSceneCount();
    // Build the name once and reuse the immutable buffers for the close (scene 5)
    // so the 2D canvas rasterization and shuffle only run once per page load.
    const name = textShape(n, NAME_LINES, fontFamily, NAME_WIDTH, NAME_SEED);
    return [
        name,
        ...FLAGSHIP_IDS.map((id) => {
            const diagram = diagramFor(id);
            // The seed is the slug, never the slot: the same project draws the
            // same field wherever it sits.
            return archShape(n, diagram, layoutDiagram(diagram), seedFor(id));
        }),
        name,
    ];
}

/**
 * Same six shapes as `sceneShapes`, yielding a macrotask between each shape so
 * mobile CPUs never block the main thread for one long task during WebGL warmup.
 */
export async function sceneShapesAsync(n: number, fontFamily: string): Promise<Shape[]> {
    assertSceneCount();
    const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    const name = textShape(n, NAME_LINES, fontFamily, NAME_WIDTH, NAME_SEED);
    const flagships: Shape[] = [];
    for (const id of FLAGSHIP_IDS) {
        await tick();
        const diagram = diagramFor(id);
        flagships.push(archShape(n, diagram, layoutDiagram(diagram), seedFor(id)));
    }
    return [name, ...flagships, name];
}

// ── The mapping ──────────────────────────────────────────────────────────────

/**
 * The shape index for a section's `data-scene` value.
 *
 * This is the shape, not the position: the position comes from the DOM. It
 * throws on a value it does not know, rather than handing back a wrong index
 * that would quietly put the wrong architecture under the reader.
 */
export function shapeIndexFor(scene: string): number {
    assertSceneCount();
    if (scene === "hero") return 0;
    if (scene === "close") return SCENE_COUNT - 1;
    if (isFlagship(scene)) return FLAGSHIP_IDS.indexOf(scene) + 1;
    throw new Error(`no shape for the scene "${scene}"`);
}
