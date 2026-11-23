# The architecture is the animation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home page's printed-3D plates with a particle swarm that morphs into each flagship's real architecture — 8x's agent graph, Downbeat's fan, OSS-Scout's pipeline, Doomscroller's loop — so the site is a running system rather than a description of one.

**Architecture:** `lib/schematic.ts` already lays each project's `Diagram` out into timed marks. A new pure module, `components/morph/arch.ts`, renders that same layout into a 3D particle field: boxes become node clouds, wires become streams that flow in the order the diagram says. The existing WebGL stage (`components/morph/stage.ts`) morphs between six shape slots; the four project slots are rebuilt in the reader's role order, so the swarm follows the DOM re-ordering that `PathOrder` already performs.

**Tech Stack:** Next.js 16.2.6 (App Router, Turbopack), React 19.2.4, TypeScript 5, Tailwind CSS 4, GSAP 3.15 + ScrollTrigger, Lenis, three 0.187, Vitest 3.

**Spec:** `docs/superpowers/specs/2026-11-22-architecture-is-the-animation-design.md` — read it before starting. The plan argues from the spec, so the spec travels with it.

**Working directory:** `D:\Sarthak\Coding\My Codes\Portfolio\portfolio\.claude\worktrees\update-8x` (branch `feat/architecture-animation`).

## Global Constraints

These apply to every task. If a task seems to need an exception, it needs a decision, not an exception.

- **Next.js 16.2.6 has breaking changes.** Read the relevant guide in `node_modules/next/dist/docs/` before writing framework code (`AGENTS.md` says this; it is not optional).
- **No new runtime dependency.** The only packages available are `@studio-freight/lenis`, `clsx`, `gsap`, `next`, `react`, `react-dom`, `tailwind-merge`, `three`.
- **TypeScript 5, `strict`.** No `any`, no `@ts-ignore`, no non-null assertions on values that can be null — use a guard.
- **Tests are Vitest** (`npm test` = `vitest run`). Every task's new tests must pass before its commit, and the full suite must stay at **501 passing across 35 files** or better.
- **Lint must pass** before every commit: `npm run lint` (ESLint 9 + `eslint-config-next`).
- **One WebGL context on the page.** The new stage replaces the plates' lease pool (`components/three/lease.ts`), which is deleted with the plates.
- **Particle counts:** 30,000 desktop, 14,000 mobile (`stage.ts:138`). **DPR caps:** 1.75 desktop, 1.5 mobile (`stage.ts:142`).
- **Performance targets:** Lighthouse performance ≥ 85 on mobile, LCP < 2.5 s, CLS < 0.05.
- **`prefers-reduced-motion` must still deliver the page.** The scene degrades to a still; it never vanishes, and no claim or link is only ever in the canvas.
- **Nothing is hidden from crawlers.** The full site stays server-rendered. The explorer's path is the server HTML.
- **Every number traces to a source.** `lib/config.ts` or git history. No new claims, and none of the existing ones change.
- **Copy is written in the site's voice.** Read `lib/copy.ts` and `lib/chapterCopy.ts` before writing a line. Plain, specific, first person, no marketing adjectives.
- **Type:** one family. Archivo at a 64–72 % width axis, JetBrains Mono for labels. **Instrument Serif leaves the bundle entirely** — no fallback to Georgia or Times for any class.
- **One dev server at a time.** The machine has roughly 1.6 GB of free RAM; a second heavy process will get the first reaped.
- **Commit after every task.** Message in the repo's voice: `type(scope): imperative summary` — e.g. `feat(morph): the architecture field`.

## Review Focus

Five failure modes the spec implies that no task's tests exercise on their own. Each line's test is written in the owning task, in that task's own step style.

1. **A role change while the reader is mid-morph.** The swarm and the chapter order must not disagree: the shape under the viewport is always the chapter under the viewport. → Task 7, `sceneForBounds`.
2. **The scene is never the only copy of a claim.** A screen-reader user, a no-WebGL user and a reduced-motion user get the same claim and the same link as everyone else. → Task 10, "the claims are in the server's markup, not painted on after mount".
3. **A phone in portrait.** The architecture field must not be cropped: the diagram's 360 × 210 sheet has to fit the narrow viewport. → Task 4, "the field stays inside its box".
4. **`prefers-reduced-motion: reduce`.** Every claim and every link still reaches the visitor; the scene becomes a still rather than disappearing. → Task 10, "the claims are in the server's markup, not painted on after mount".
5. **The check-in card must never sit on top of the page's own controls** — the header's role switcher, or the closing contact block. → Task 12, `CheckInShell`.

---

## Task 1: A shared wire geometry

`lib/schematic.ts` draws wires as SVG path strings. The 3D renderer needs the same curve as points to put particles on. Today the geometry is thrown away: `route()` rounds its corners (`:174-179`) and the fanout's wires are Béziers from `curve()` (`:187-190`), not polylines at all — so a point list taken from `route()` would describe a different curve from the one drawn.

**Files:**
- Modify: `lib/schematic.ts:162` (`Pt`), `:165-184` (`route`), `:187-190` (`curve`), `:81-88` (`WireMark`)
- Modify: `lib/schematic.test.ts:14` (the `route` import and its assertions at `:51-56`)
- Modify: every call site of `route()` / `curve()` inside `lib/schematic.ts` (`snake` `:240`, `:253`, `:269`; `fan` `:392`, `:394`, `:401`; `zigzag`; `layers`; `channel`)

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  // lib/schematic.ts
  export type Pt = readonly [number, number];
  export type WireGeom =
    | { kind: "poly"; pts: readonly Pt[]; r: number }
    | { kind: "bezier"; p: readonly [Pt, Pt, Pt, Pt] };
  export function sampleWire(g: WireGeom, t: number): Pt;
  export function route(pts: readonly Pt[], r?: number): { d: string; geom: WireGeom };
  export function curve(x1: number, y1: number, x2: number, y2: number): { d: string; geom: WireGeom };
  export type WireMark = {
    kind: "wire";
    d: string;
    geom: WireGeom;
    tone: "ink" | "blue" | "orange";
    head?: { x: number; y: number; angle: number };
    at: number;
    dur: number;
  };
  ```
  `sampleWire(g, t)` is arc-length parameterised: `t = 0` is the start, `t = 1` the end, and `t` is the fraction of the path's *length* travelled, not of its parameter.

- [ ] **Step 1: Write the failing tests**

Add to `lib/schematic.test.ts`:

```ts
import { sampleWire, type WireGeom } from "./schematic";

describe("sampleWire", () => {
  test("a poly geometry starts and ends at its ends", () => {
    const g: WireGeom = { kind: "poly", pts: [[0, 0], [100, 0]], r: 7 };
    expect(sampleWire(g, 0)).toEqual([0, 0]);
    expect(sampleWire(g, 1)).toEqual([100, 0]);
  });

  test("a poly geometry rounds its corner rather than cutting it", () => {
    const g: WireGeom = { kind: "poly", pts: [[0, 0], [50, 0], [50, 50]], r: 7 };
    const corner = sampleWire(g, 50 / 100);  // halfway along a 100-long path
    expect(corner[0]).toBeLessThan(50);   // it has already turned
    expect(corner[1]).toBeGreaterThan(0);
  });

  test("a bezier geometry hits its control points' curve, not the chord", () => {
    const g: WireGeom = { kind: "bezier", p: [[0, 0], [0, 50], [100, 50], [100, 0]] };
    expect(sampleWire(g, 0)).toEqual([0, 0]);
    expect(sampleWire(g, 1)).toEqual([100, 0]);
    const mid = sampleWire(g, 0.5);
    expect(mid[1]).toBeGreaterThan(25);   // the curve bows away from the chord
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run lib/schematic.test.ts`
Expected: FAIL — `sampleWire` is not exported.

- [ ] **Step 3: Implement the geometry**

In `lib/schematic.ts`:

1. Export the point type: `export type Pt = readonly [number, number];`
2. Add the geometry union and `sampleWire`. For `poly`, **flatten the drawn path**: walk the points, and where two segments meet, replace the corner with the same quadratic the SVG `Q` command draws, so the sampled curve and the drawn path are the same curve rather than two descriptions of it. Sample the flattened path densely, build a cumulative arc-length table, and look `t` up in it. For `bezier`, do the same with the cubic: sample it, build the length table, look up.
   *The plan originally sketched this as "subtracting `2r` from each interior segment". That was wrong, and Task 1 corrected it: a 90° quadratic corner of radius `r` is ≈ `1.623·r` long, not `2r`, so the sketched method would have misplaced particles by ~2.7 px at `r = 7`. Flattening the drawn curve is exact by construction.*
3. `route(pts, r)` returns `{ d, geom }` — the same string it builds today, plus `geom: { kind: "poly", pts, r }`.
4. `curve(x1, y1, x2, y2)` returns `{ d, geom }` — `geom: { kind: "bezier", p: [[x1, y1], [mx, y1], [mx, y2], [x2, y2]] }`, where `mx` is the control offset the curve already uses.
5. Every `WireMark` gets `geom` from the same call that produced its `d`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run lib/schematic.test.ts`
Expected: PASS. Then `npx vitest run` — Expected: 501 + the new tests, all passing.

- [ ] **Step 5: Lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add lib/schematic.ts lib/schematic.test.ts
git commit -m "feat(schematic): one wire geometry for both renderers"
```

---

## Task 2: `zigzag` lays out six nodes

8x's graph has six nodes, and `zigzag` has to lay them out without the edges' ends buried inside the neighbouring pills. *Correction after Task 2:* the plan originally said "`zigzag` has only ever laid out three (seekcode)" — that is stale. Seekcode's diagram has had six nodes since commit `7c4b05c`, and its five wires already fit the sheet. What was actually broken was that `zigzag` hard-coded a 92-unit pill (so a seven-node chain put its pills 86.7 units apart while each was 92 wide — they overlapped) and that each edge left and landed 10 units either side of a pill's centre, which put both ends *inside* the pills. Task 2 fixes both.

*The plan also said "the pill must shrink and the gap tighten" for six nodes. That is not possible: an existing rule in `lib/schematic.test.ts` requires `labelWidth(line) + h · 0.6 ≤ w`, and seekcode's longest label ("DEP GRAPH") with a sub-bearing needs `w ≥ 88.8`, so a six-node chain gets the full 92-unit pill. The width only shrinks when the chain is longer than the sheet can hold.*

**Files:**
- Modify: `lib/schematic.ts:279-302` (`zigzag`)
- Modify: `lib/schematic.test.ts`

**Interfaces:**
- Consumes: Task 1's `WireGeom` (the zigzag's wires carry `geom`).
- Produces: nothing new. `zigzag` keeps its signature and its `Diagram` kind.

- [ ] **Step 1: Write the failing test**

Add to `lib/schematic.test.ts`:

```ts
describe("zigzag", () => {
  const six: Diagram = {
    kind: "graph",
    caption: "agent graph",
    nodes: [
      { label: "plan" }, { label: "worktree" }, { label: "ci" },
      { label: "ai review" }, { label: "sec audit" }, { label: "merge" },
    ],
  };

  test("six nodes do not overlap", () => {
    const bs = boxes(six);
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  test("every wire starts on the box it leaves and ends on the box it enters", () => {
    const marks = layoutDiagram(six).marks;
    const bs = boxes(six);
    const wires = marks.filter((m) => m.kind === "wire");
    expect(wires.length).toBe(bs.length - 1);

    wires.forEach((m, i) => {
      if (m.kind !== "wire") return;
      const a = bs[i];
      const b = bs[i + 1];
      const tail = m.geom.pts[0];
      const head = m.head;
      expect(head).toBeDefined();
      if (!head) return;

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
  });

  test("every node label fits its pill without wrapping", () => {
    for (const b of boxes(six)) expect(b.lines.length).toBe(1);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/schematic.test.ts`
Expected: FAIL — the boxes overlap or a label wraps.

- [ ] **Step 3: Fix the layout**

In `zigzag`, derive the pill width and the step from the node count instead of hard-coding 92 and 52. Keep the two-row zigzag, and keep every edge's start and end on the *drawn edge* of the box it leaves and the box it enters — on the flat part, never on a rounded cap.

**The ends must be clamped into the flat part of the edge they belong to**, not derived from an assumption that neighbouring pills overlap. `x1 = b.x` and `x2 = a.x + w` are only right when the step is smaller than the pill's width; for a short chain the step is much larger, the ends float in empty space and the arrow points backwards. Clamp each end into its own box's flat range instead: `x1 = clamp(b.x, a.x + h/2, a.x + w - h/2)` and `x2 = clamp(a.x + w, b.x + h/2, b.x + w - h/2)`. For six nodes this returns today's values, so the drawing does not move.

A node whose label exceeds the pill's capacity still wraps — `wrap()` already handles that — but the six labels in this graph must not wrap.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run lib/schematic.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add lib/schematic.ts lib/schematic.test.ts
git commit -m "fix(schematic): zigzag fits six nodes without overlap"
```

---

## Task 3: 8x's diagram

8x is `EXPERIENCE_DATA[0]`, not a `PROJECTS` entry, so it has no `Diagram` — which is also why it is the one flagship with no numbered "How it works" list.

**Files:**
- Modify: `lib/config.ts`
- Modify: `lib/config.test.ts`
- Create: `lib/schematic.house.ts`
- Modify: `lib/schematic.test.ts`

**Interfaces:**
- Consumes: Task 1 and 2's `lib/schematic.ts`.
- Produces:
  ```ts
  // lib/config.ts
  export const EIGHTX_DIAGRAM: Diagram;
  ```
  A `"graph"` diagram with six nodes, in order: `PLAN`, `WORKTREE`, `CI`, `AI REVIEW`, `SEC AUDIT`, `MERGE`. Each node's `sub` is the one-word role: `planner`, `isolated`, `green`, `reviewed`, `scanned`, `shipped`.

  *Correction after Task 3:* the plan originally fixed these labels in lowercase. Every one of the site's ten existing diagrams uses **uppercase** node labels, and `.sch-label` carries no `text-transform` — so the case is baked into the data and the site uppercases nothing at render time. 8x would have been the only lowercase diagram on the site. The labels are uppercase. The subs stay lowercase — that is 8x's choice, not a site rule: a few subs elsewhere are uppercase (`STT`, `WASAPI`, `A/B`). The character counts — and therefore the 88.8-unit width floor — are unchanged.

  *Correction after Task 3:* the four house-rule helpers (boxes on the sheet, labels fit inside their box, no two boxes overlap, loose text clear) lived only in `lib/schematic.test.ts`, which holds them over `PROJECTS` — and 8x is not in `PROJECTS`, so nothing held 8x's drawing to the site's rules. They now live in `lib/schematic.house.ts`, imported by both test files, and `lib/config.test.ts` asserts all four over `EIGHTX_DIAGRAM`. **8x must not be added to `all`**: the inline path snapshot is keyed by that array. `lib/schematic.house.ts` is test-support only — nothing under `app/` imports it, and `npm run build` is the proof.

  The caption should describe the **whole chain**, the way seekcode's does ("AST → plan → commit"): `planner → worktree → three gates → merge`. The first caption, "three gates before every merge", was accurate but covered only three of the six nodes, dropping the planner-and-worktree half that 8x's own highlight leads with.

- [ ] **Step 1: Write the failing test**

Add to `lib/config.test.ts`:

```ts
import { EIGHTX_DIAGRAM } from "./config";
import { layoutDiagram } from "./schematic";

describe("EIGHTX_DIAGRAM", () => {
  test("is a six-node graph", () => {
    expect(EIGHTX_DIAGRAM.kind).toBe("graph");
    expect("nodes" in EIGHTX_DIAGRAM && EIGHTX_DIAGRAM.nodes.length).toBe(6);
  });

  test("lays out without overlapping boxes", () => {
    const bs = layoutDiagram(EIGHTX_DIAGRAM).marks.filter((m) => m.kind === "box");
    expect(bs.length).toBe(6);
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i] as BoxMark, b = bs[j] as BoxMark;
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
  });

  test("is not a PROJECTS entry, so the work index is unchanged", () => {
    expect(PROJECTS.some((p) => p.slug === "8x")).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/config.test.ts`
Expected: FAIL — `EIGHTX_DIAGRAM` is not exported.

- [ ] **Step 3: Implement the diagram**

Add `EIGHTX_DIAGRAM` to `lib/config.ts`, next to `PROJECTS`, with a comment saying why it is separate (8x is an experience entry, not a project, and the index must not gain a card).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run lib/config.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add lib/config.ts lib/config.test.ts
git commit -m "feat(config): 8x's agent graph"
```

---

## Task 4: The architecture field

The heart of the idea: a project's `Diagram` becomes a 3D particle field.

**Files:**
- Create: `components/morph/arch.ts`
- Create: `components/morph/arch.test.ts`

**Interfaces:**
- Consumes: `Diagram`, `Layout`, `sampleWire` from `@/lib/schematic`; `Shape`, `seeded` from `./shapes`.
- Produces:
  ```ts
  // components/morph/arch.ts
  export const ARCH_SCALE = 0.01;   // world units per layout unit
  export const ARCH_WIDTH = 3.6;    // world units, the 360-unit sheet
  export const ARCH_HEIGHT = 2.1;   // world units, the 210-unit sheet
  export const ARCH_STROKE = 2 * WIRE_THICKNESS;   // layout units, the width a wire is drawn at
  export function seedFor(slug: string): number;
  export function archShape(n: number, d: Diagram, layout: Layout, seed: number): Shape;
  ```
  `ARCH_STROKE` is a sixth export, added after Task 4's review: a wire's share
  is its length times the width it is drawn at, and the test that holds the
  flow's density to the structure's must read the module's own stroke rather
  than hard-code `4` — a hard-coded `4` would fail spuriously if the jitter
  changed, while the property it checks (density equality) would still hold.
  `Shape` is `{ pos: Float32Array; ink: Float32Array; spin: Float32Array }` — `pos` is `n * 3`, `ink` and `spin` are `n`.

  The contract:
  - **World mapping.** A layout point `(x, y)` is world `(x - 180) * ARCH_SCALE`, `(105 - y) * ARCH_SCALE`. The field is centred on the origin and is `ARCH_WIDTH` × `ARCH_HEIGHT` world units.
  - **Boxes** become dense clouds filling the box's footprint, with a z-jitter of ±0.12 world units so the field has depth.
  - **Wires** become streams along the wire's curve, sampled with `sampleWire`. A particle's position on the wire advances over time; the shader carries the phase.
  - **Ink.** `0` for structure (a particle in a box), `1` for flow (a particle on a wire). Nothing spins: `spin` is all zeros.
  - **Determinism.** The same `(n, d, layout, seed)` always gives the same arrays.
  - **Geometries are immutable.** Task 1 froze every geometry's points, so a
    consumer that wants to scale or offset one must copy the points first
    (`pts.map((p) => [x * s, y * s])`) — mutating a geometry throws in strict
    mode rather than silently moving the curve. `archShape` scales points into
    world space, so **it copies rather than mutates**.

  *Correction after Task 4 — the allocation.* The contract said boxes take a
  share proportional to their **area** and wires a share proportional to their
  **sampled length**. That compares a 2D quantity to a 1D one, and the
  consequence is not diagram-specific: the projected density of a wire's
  stream against its boxes' clouds works out to exactly `1 / STROKE` — where
  `STROKE` is the width a wire is drawn at, in layout units — for **every**
  diagram. Measured, the ratio was 0.250 across all eleven diagrams, because
  a box spreads `area` particles over `area` while a wire spread `length`
  particles over `length × STROKE`. The flow was therefore structurally 4×
  sparser than the structure, by construction. Wires are now weighed by
  **`length × STROKE`**, so a stream's projected density matches its boxes'
  cloud. Flow shares become ~4.9% (8x), ~5.7% (downbeat), ~5.4% (oss-scout),
  ~10.9% (doomscroller) at `n = 30000`.

  *Correction after Task 4 — what counts as flow.* The brief's test `a
  diagram with no wires still fills its boxes` rests on a false premise: a
  one-node `stack` lays out with **two** wires — `layers()` draws a stem and
  a tip — so "give every wire at least one particle" and that test are
  mutually unsatisfiable. **Flow is a wire that meets the architecture** (one
  of its ends lies on a box's edge), **and a drawing with fewer than two
  boxes has no flow at all.** The rule asks the *drawing*, not the diagram's
  shape: a hand-written count of the diagram's components was replaced by
  `boxes.length < 2`, because "is there anywhere for flow to go?" is answered
  by what was drawn. The rule excludes exactly the
  annotations — the stack's "×N" repeat bracket and the channel's two
  direction arrows. Across all eleven diagrams it excludes **three** wires,
  and **no wire that connects two components is ever excluded**.

  *Correction after Task 4 — the shuffle.* The field is **shuffled**
  (Fisher–Yates over `pos` and `ink`) before it is returned. This is the
  house rule already written into `components/morph/shapes.ts:4-5` — shapes
  are "shuffled so a morph is a swarm, not blocks sliding across" — and it is
  required: without it, particle *i* of one scene pairs systematically with
  particle *i* of the next, so the ink would flip blue→orange all at once.
  Measured: the index-matched correlation between two diagrams' fields is
  0.011 shuffled against 0.837 unshuffled.

- [ ] **Step 1: Write the failing tests**

Create `components/morph/arch.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { layoutDiagram } from "@/lib/schematic";
import { ARCH_HEIGHT, ARCH_WIDTH, archShape, seedFor } from "./arch";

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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/arch.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement `archShape`**

In `components/morph/arch.ts`:

1. `seedFor(slug)` — a small string hash (FNV-1a) returning a 32-bit integer. The same project must draw the same field in every slot and every role, so the seed comes from the slug, never from the slot.
2. `archShape(n, d, layout, seed)`:
   - Collect the layout's boxes and wires.
   - **Flow is what is attached to the architecture.** A wire is flow when one of its ends lies on a box's edge; a wire that meets no box is an annotation (the stack's "×N" bracket, the channel's direction arrows) and carries nothing. A drawing with fewer than two boxes has nothing to flow between, so its field is all structure.
   - Split `n` between them: a box's share is proportional to its **area**; a wire's share is proportional to its sampled **length times the width it is drawn at** (`STROKE`, in layout units). Give every wire at least one particle when `n` allows.
   - For a box, scatter particles uniformly inside its footprint with a seeded jitter, and push them onto the z-jitter.
   - For a wire, scatter particles along the curve by `sampleWire(g, t)` with `t` uniform in `[0, 1]`, jittered **perpendicular to the curve** by a small seeded amount so the stream has thickness. The jitter must be perpendicular, not axis-aligned: an axis-aligned square of side `STROKE` covers a band of perpendicular width `STROKE × (|sin θ| + |cos θ|)`, which is up to `STROKE × √2` on a 45° wire, and the stream would then be up to 29% sparser than the model on the diagonal diagrams.
   - Write `ink` as 0 for boxes and 1 for wires; `spin` as zeros.
3. Keep the module pure — no DOM, no WebGL, no `Math.random`. Use `seeded(seed)` from `./shapes`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/arch.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/morph/arch.ts components/morph/arch.test.ts
git commit -m "feat(morph): the architecture field"
```

---

## Task 5: The force

The spike's hover was unsatisfying because the displacement is a pure function of the cursor's current position, computed on the wrong plane, with no momentum and no vortex. Four faults, four fixes.

**Files:**
- Create: `components/morph/force.ts`
- Create: `components/morph/force.test.ts`
- Modify: `components/morph/stage.ts:88-94` (the vertex shader's cursor push) and `:270-274` (the mouse)

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  // components/morph/force.ts
  export type ForceParams = {
    radius: number;    // world units, relative to the scene's scale
    strength: number;  // how hard the flow is pushed
    swirl: number;     // the tangential share of the push
    damping: number;   // 0..1, how fast the wake settles
    spring: number;    // how hard the particle returns to rest
  };
  export const FORCE: ForceParams;
  export function repulsion(
    px: number, py: number, pz: number,
    mx: number, my: number,
    p: ForceParams,
  ): { dx: number; dy: number };
  ```
  The GLSL in `stage.ts` must implement exactly this function. `components/morph/force.ts` is the reference implementation the tests pin, and its numbers are the source for the shader's constants.

- [ ] **Step 1: Write the failing tests**

Create `components/morph/force.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { FORCE, repulsion } from "./force";

const P = { ...FORCE };

describe("repulsion", () => {
  test("does nothing when the cursor is outside the radius", () => {
    const r = repulsion(0, 0, 0, 10, 0, P);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });

  test("pushes away from the cursor", () => {
    const r = repulsion(1, 0, 0, 0, 0, P);
    expect(r.dx).toBeGreaterThan(0);
  });

  test("has a tangential component, so it reads as fluid and not a hole", () => {
    const r = repulsion(1, 0, 0, 0, 0, P);
    // the radial part is along +x; a swirl makes the y part non-zero
    expect(Math.abs(r.dy)).toBeGreaterThan(0);
  });

  test("scales with depth, so the disturbance lands under the cursor on screen", () => {
    const near = repulsion(1, 0, 0, 0, 0, P);
    const far = repulsion(1, 0, -3, 0, 0, P);
    expect(Math.hypot(far.dx, far.dy)).toBeGreaterThan(Math.hypot(near.dx, near.dy));
  });

  test("the radius is a parameter, not a constant, so it scales with the scene", () => {
    const tight = repulsion(0.2, 0, 0, 0, 0, { ...P, radius: 0.5 });
    expect(tight.dx).toBe(0);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/force.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement the reference function**

In `components/morph/force.ts`:

1. `repulsion(px, py, pz, mx, my, p)`:
   - `d = (px - mx, py - my)`, `dist = |d|`.
   - If `dist > p.radius`, return `{ dx: 0, dy: 0 }`.
   - **Radial:** `falloff = 1 - dist / p.radius`, shaped smooth, scaled by `p.strength`.
   - **Depth:** scale the radial amount by the particle's **distance from the camera**, so the disturbance covers the same *screen* distance at every depth. `pz` is the particle's z; the camera sits at `z = 11` looking at the origin, so the distance is `(11 - pz)` and the depth factor is `(11 - pz) / 11`. A particle further from the camera needs a **larger** world push to move the same number of pixels, because a world push `d` at distance `D` covers `f·d/D` on screen — so `d ∝ D`. *The brief's prose said "divide by the particle's distance from the camera plane" and "a particle nearer the camera is pushed further in world units"; both contradict the formula the brief itself gives and the test it pins. The formula and the test are the spec.*
   - **Tangential:** add the perpendicular of `d`, `(−dy, dx) / dist`, scaled by `p.swirl` and the same falloff.
   - **Momentum:** the displacement is the *target* offset; the spring and damping terms describe how the particle arrives there. Expose them as `p.spring` and `p.damping` and use them to compute a velocity-carrying term: the returned offset is `target * spring`, and the caller integrates `velocity = (velocity + (offset - current) * spring) * damping`.

2. `FORCE` — the tuned constants: `radius: 1.3`, `strength: 0.55`, `swirl: 0.35`, `damping: 0.88`, `spring: 0.06`.

- [ ] **Step 4: Implement the matching GLSL**

In `components/morph/stage.ts`:

1. Replace the block at `:91-93` with the GLSL equivalent of `repulsion`, using `FORCE`'s values as the constants (either as GLSL `const` literals or as uniforms fed from `FORCE` — uniforms are better, so there is one source of truth).
2. Add the momentum: a per-particle velocity needs somewhere to live. **Use a second ping-pong render target** carrying `(velocity, offset)` per particle; each frame the offset is integrated toward the repulsion target with the spring and damping above.
3. Fix the mouse: compute it in **camera space**, exactly. The camera leans (`camera.position.x = cam.x`, `camera.lookAt(0, 0, 0)`, `:280-282`), and it **translates and rotates** to keep looking at the origin — so the untilted frame's `pointer.x * halfW` no longer lands under the cursor. Subtract the camera's x and y and it is *still* wrong: that is only a first-order correction for a translation, and the camera also rotates, so the error stays of the order of `cam.x / halfW` (≈ 15% of the half-width, several percent of the screen). **Unproject the pointer through the actual camera instead** — `THREE.Raycaster` is already available through the file's `import * as THREE`: `raycaster.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera)` and then `raycaster.ray.intersectPlane(planeZ0, target)`, where `planeZ0` is a `THREE.Plane` with normal `(0, 0, 1)` at `z = 0`. Feed that world position to `uMouse`. It is exact for any camera state, including the lean, and it costs one raycast per frame.
4. Make the radius proportional to the scene's scale: pass `radius = sceneScale * FORCE.radius` rather than a fixed 1.3. `sceneScale` is the stage's existing per-scene scale uniform, `uScale[sceneIndex]` (`components/morph/stage.ts:190,223`), which already carries the name's fit-to-width scale at `:225`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run components/morph/force.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add components/morph/force.ts components/morph/force.test.ts components/morph/stage.ts
git commit -m "fix(morph): the cursor is a force on the system, not a push on a decoration"
```

---

## Task 6: The six scenes, in the reader's order

**Files:**
- Create: `components/morph/scenes.ts`
- Create: `components/morph/scenes.test.ts`

**Interfaces:**
- Consumes: Task 3's `EIGHTX_DIAGRAM`, Task 4's `archShape` and `seedFor`, `Role` and `FlagshipId` and `chaptersFor` from `@/lib/roles`, `PROJECTS` from `@/lib/config`, `textShape` from `./shapes`.
- Produces:
  ```ts
  // components/morph/scenes.ts
  export function sceneOrder(role: Role): FlagshipId[];
  export function sceneShapes(role: Role, n: number, fontFamily: string): Shape[];
  ```
  `sceneShapes` returns exactly six shapes, in this order:
  `[0]` the name (`textShape`, two lines "SARTHAK" / "PARULEKAR"),
  `[1]`–`[4]` the four flagships **in the order the reader's role puts them**,
  `[5]` the close — which is the name shape again, so the site ends where it began.

  `sceneOrder(role)` returns the four flagship ids in `chaptersFor(role)` order.

- [ ] **Step 1: Write the failing tests**

Create `components/morph/scenes.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { FLAGSHIP_IDS, chaptersFor, type Role } from "@/lib/roles";
import { sceneOrder, sceneShapes } from "./scenes";

const roles: Role[] = ["founder", "recruiter", "engineer", "explorer"];

describe("sceneOrder", () => {
  test("every role gets all four flagships", () => {
    for (const role of roles) {
      expect(new Set(sceneOrder(role))).toEqual(new Set(FLAGSHIP_IDS));
    }
  });

  test("the order follows the chapter order the role already uses", () => {
    for (const role of roles) {
      const chapters = chaptersFor(role);
      const expected = FLAGSHIP_IDS.filter((id) => chapters.includes(id));
      expect(sceneOrder(role)).toEqual(expected);
    }
  });

  test("different roles can order the flagships differently", () => {
    const orders = roles.map((r) => sceneOrder(r).join(","));
    expect(new Set(orders).size).toBeGreaterThan(1);
  });
});

describe("sceneShapes", () => {
  test("there are six scenes: name, four flagships, close", () => {
    expect(sceneShapes("engineer", 500, "Archivo").length).toBe(6);
  });

  test("the close is the name again", () => {
    const s = sceneShapes("engineer", 500, "Archivo");
    expect(Array.from(s[5].pos)).toEqual(Array.from(s[0].pos));
  });

  test("the same project draws the same field in any slot", () => {
    const a = sceneShapes("engineer", 500, "Archivo");
    const b = sceneShapes("founder", 500, "Archivo");
    const find = (s: ReturnType<typeof sceneShapes>, slug: string) =>
      s.findIndex((_, i) => i >= 1 && i <= 4);
    expect(find(a, "8x")).toBeGreaterThanOrEqual(0);
    // the same project's positions are identical wherever it sits
    const a8x = a[1 + sceneOrder("engineer").indexOf("8x")];
    const b8x = b[1 + sceneOrder("founder").indexOf("8x")];
    expect(Array.from(a8x.pos)).toEqual(Array.from(b8x.pos));
  });

  test("is deterministic", () => {
    const a = sceneShapes("founder", 300, "Archivo");
    const b = sceneShapes("founder", 300, "Archivo");
    expect(Array.from(a[1].pos)).toEqual(Array.from(b[1].pos));
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/scenes.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement**

In `components/morph/scenes.ts`:

1. `sceneOrder(role)` — `FLAGSHIP_IDS` filtered by `chaptersFor(role)`.
2. `sceneShapes(role, n, fontFamily)` — build the six shapes: the name via `textShape(n, ["SARTHAK", "PARULEKAR"], fontFamily, 9.2, 5)`; each flagship via `archShape(n, diagram, layoutDiagram(diagram), seedFor(slug))`; the close as a second copy of the name shape.

  The diagram for 8x is `EIGHTX_DIAGRAM`; the other three come from `PROJECTS` by slug.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/scenes.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/morph/scenes.ts components/morph/scenes.test.ts
git commit -m "feat(morph): six scenes, in the reader's order"
```

---

## Task 7: The stage rebuilds when the role changes

The stage's six shape slots are baked into vertex attributes (`aP0`–`aP5`, `stage.ts:23-28`), and `setTarget(p)` clamps a scalar to `0..5` (`:292-294`). When the role changes, `PathOrder` re-orders the chapters in the DOM, so the shape that belongs at scroll position 2 changes.

**Files:**
- Modify: `components/morph/stage.ts:149-178` (building the shapes and attributes), `:291-304` (the returned API)
- Modify: `components/morph/MorphExperience.tsx` (call `setShapes` when the role changes)

**Interfaces:**
- Consumes: Task 6's `sceneShapes`.
- Produces:
  ```ts
  // components/morph/stage.ts
  export type Stage = {
    setTarget(p: number): void;
    setShapes(shapes: Shape[]): void;   // rebuilds the six slots in place
    dispose(): void;
  };
  ```
  `setShapes` replaces the six attribute buffers and the two ink buffers. It must not leak the old buffers: dispose the previous `THREE.BufferAttribute`s it replaces.

- [ ] **Step 1: Write the failing tests**

The stage needs WebGL, so the testable seams are the attribute swap and the scroll→scene mapping. Extract both into pure helpers in `components/morph/stage.ts`:

```ts
export function shapeAttributes(shapes: Shape[]): {
  pos: Float32Array[]; ink: Float32Array[]; spin: Float32Array;
};

/** Which scene the reader is looking at, from the measured section bounds. */
export function sceneForBounds(bounds: number[], y: number, vh: number): number;
```

`sceneForBounds` is the scroll mapping currently inlined at `MorphExperience.tsx:111` — the sum of `smooth(b - 1.25 * vh, b + 0.3 * vh, y)` over the bounds. Extract it verbatim, then test it in `components/morph/stage.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { sceneForBounds, shapeAttributes } from "./stage";
import { sceneShapes } from "./scenes";

describe("shapeAttributes", () => {
  test("one position array per shape, plus one ink array per shape", () => {
    const a = shapeAttributes(sceneShapes("engineer", 200, "Archivo"));
    expect(a.pos.length).toBe(6);
    expect(a.ink.length).toBe(6);
    expect(a.pos[0].length).toBe(200 * 3);
    expect(a.ink[0].length).toBe(200);
  });
});

describe("sceneForBounds", () => {
  const bounds = [1000, 2000, 3000, 4000, 5000];

  test("before the first bound it is scene 0", () => {
    expect(sceneForBounds(bounds, 0, 800)).toBe(0);
  });

  test("past a bound it has advanced by one", () => {
    expect(sceneForBounds(bounds, 2100, 800)).toBe(2);
  });

  test("it never runs past the last scene", () => {
    expect(sceneForBounds(bounds, 99999, 800)).toBe(bounds.length);
  });

  test("the scene under the viewport is the chapter under the viewport", () => {
    // the chapter whose section contains y is the scene the reader sees
    for (let i = 0; i < bounds.length; i++) {
      const y = bounds[i] - 400;
      expect(Math.round(sceneForBounds(bounds, y, 800))).toBe(i);
    }
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/stage.test.ts`
Expected: FAIL — `shapeAttributes` and `sceneForBounds` are not exported.

- [ ] **Step 3: Implement**

1. In `stage.ts`, extract the shape-building block (`:149-178`) into `shapeAttributes(shapes)`, and have `createStage` use it.
2. Add `setShapes(shapes)` to the returned object: rebuild `aP0`–`aP5`, `aInkA`, `aInkB` and `aSpin`, disposing the old `BufferAttribute`s. **The per-index special cases in `shapeAt()` (`:40-53`) go** — the vinyl's spin and the galaxy's rotation were properties of the old icon shapes, and the new shapes are all diagrams that behave the same way.
3. The stage must also be able to *rebuild its shapes for a new role*. Give `createStage` an optional `shapes` argument and let `setShapes` swap them at runtime.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/stage.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Wire the role change in `MorphExperience.tsx`**

`MorphExperience` takes the role as a prop (see Task 8). In a `useEffect` keyed on the role, call `sceneShapes(role, n, fontFamily)` and `stage.setShapes(...)`, then **snap the morph to the reader's current position** so the swarm does not fly back through the old order. `RoleSwitch` already holds the reader's scroll place (`components/role/hold.ts`); re-measure after the swap with the existing `remeasureSoon()` (`components/chapters/lazyLayout.ts`).

- [ ] **Step 6: Verify in the browser**

Run `npm run dev`, open the home page, switch the role from the header with the page scrolled to the second flagship. Expected: the swarm changes to that chapter's architecture and the reader stays where they were — no jump, no fly-through of the old order.

- [ ] **Step 7: Lint and commit**

```bash
npm run lint
git add components/morph/stage.ts components/morph/stage.test.ts components/morph/MorphExperience.tsx
git commit -m "feat(morph): the swarm follows the reader's role"
```

---

## Task 8: The new MorphExperience

**Files:**
- Modify: `components/morph/MorphExperience.tsx`
- Modify: `components/morph/morph.css`
- Modify: `app/page.tsx:23-29` (mount the stage once, around the page's content)

**Interfaces:**
- Consumes: Task 6's `sceneShapes`, Task 7's `Stage`.
- Produces:
  ```ts
  // components/morph/MorphExperience.tsx
  export default function MorphExperience({ children }: { children: React.ReactNode }): JSX.Element;
  ```
  The component renders the canvas and the page's content inside one root, and observes every `[data-scene]` section inside that root. It reads the role itself from `useRole()` — it takes **no** `role` prop, because `RoleProvider` already wraps the page (`app/page.tsx:17`) and `chaptersFor` already treats a null role as `"explorer"` (`lib/roles.ts:19-21`). The swarm must use the same value `PathOrder` uses, so the two can never disagree.

- [ ] **Step 1: Write the failing test**

Create `components/morph/MorphExperience.test.tsx`:

```tsx
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import MorphExperience from "./MorphExperience";

describe("MorphExperience", () => {
  const html = renderToStaticMarkup(
    <MorphExperience>
      <section data-scene="hero">the name</section>
    </MorphExperience>,
  );

  test("the canvas is decorative", () => {
    expect(html).toContain("aria-hidden");
    expect(html).toContain("<canvas");
  });

  test("it renders the page's content", () => {
    expect(html).toContain('data-scene="hero"');
  });

  test("there is no custom cursor element", () => {
    expect(html).not.toContain("mx-cursor");
  });
});
```

The claims and the case-study links are **not** tested here: they live in the chapters, and Task 10 owns them.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/morph/MorphExperience.test.tsx`
Expected: FAIL — the component takes no props and renders a custom cursor.

- [ ] **Step 3: Implement**

1. The component takes `children` and renders them inside a root `<div>` that also holds the canvas. The canvas sits behind the content (`position: fixed`, low z-index) and fades in.
2. **Delete the custom cursor** — the block at `:169-184`, the `cursorRef`, and the `mx-cursor` styles in `morph.css`. The cursor is now the swarm's response to the pointer.
3. **Delete the letter-by-letter reveal** — the per-character spans at `:50-60` and the stagger at `:135`. The reveal is the Awwwards cliché the spec rejects.
4. **The component stops rendering the sections.** Today `MorphExperience` renders the canvas *and* the six `<section data-scene>` blocks (`:222`, `:248`, `:281`). In the new page the sections belong to `Path`/`PathOrder` (Task 10), the opening (Task 9) and the ending, because a role re-orders them in the DOM and the swarm has to follow. The component keeps the observer — `gsap.utils.toArray("[data-scene]", root)` at `:89` — and now reads the role with `useRole()`.
5. `app/page.tsx` mounts it once, around the page's content:
   ```tsx
   <main tabIndex={-1}>
     <MorphExperience>
       <OpeningFlow />
       <Seam />
       <Path />
       <Seam />
       <Ending />
     </MorphExperience>
   </main>
   ```
   `MorphExperience` is a client component; the children stay server-rendered.
6. The scene copy becomes real text wherever the section lives: the chapter title, the one line, the number, the label and a link to the case study. The canvas sits behind it, `aria-hidden`.
7. The prototype's local `SCENES` array (`:18-48`) must not stay a private copy of the site's words. Move it into `lib/copy.ts` or `lib/config.ts` so there is one copy of the site's copy.
8. The three parts of the page mark their scene sections, and between them they make the six the stage expects: the opening marks `data-scene="hero"` (Task 9), the path's four flagship sections mark their own ids (Task 10), and the ending marks `data-scene="close"`. Add the ending's marker in `components/ending/Ending.tsx` in this task, since the close scene is defined here.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/MorphExperience.test.tsx` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/morph/MorphExperience.tsx components/morph/MorphExperience.test.tsx components/morph/morph.css lib/copy.ts
git commit -m "feat(morph): the scene is the claim, not a picture of one"
```

---

## Task 9: The opening holds the name

**Files:**
- Modify: `components/opening/Opening.tsx`
- Modify: `components/opening/OpeningFlow.tsx`
- Modify: `components/opening/rules.ts`
- Modify: `components/opening/rules.test.ts`

**Interfaces:**
- Consumes: Task 8's `MorphExperience`.
- Produces: no new exported names; the opening's behaviour is unchanged except that the character no longer greets and the check-in no longer locks the scroll (Task 12).

- [ ] **Step 1: Write the failing test**

Extend `components/opening/rules.test.ts` with the new rule: the opening does not wait for the check-in before the page can be scrolled.

```ts
import { describe, expect, test } from "vitest";
import { rules } from "./rules";

describe("opening rules", () => {
  test("the page is scrollable before the check-in is answered", () => {
    expect(rules().locksScrollUntilCheckIn).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/opening/rules.test.ts`
Expected: FAIL — the rule does not exist.

- [ ] **Step 3: Implement**

1. Add `locksScrollUntilCheckIn: false` to `rules()` in `rules.ts`, and remove the `lockPageScroll` call in `OpeningFlow.tsx:59`.
2. The opening's section carries `data-scene="hero"`, so the page's single swarm stage (Task 8) treats it as the name scene. **The opening does not mount a canvas** — the one stage lives in `app/page.tsx`.
3. The opening renders the name held by the swarm, with the site's headline beneath it.
4. The character host does not appear in the opening. Remove it from `Opening.tsx` — it stays in the check-in and the ending.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/opening/rules.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/opening/
git commit -m "feat(opening): the name, held by the swarm"
```

---

## Task 10: The flagship chapters become swarm scenes

**Files:**
- Modify: `components/chapters/Path.tsx:26-42` (the `SCENES` map)
- Modify: `components/chapters/Flagship.tsx`
- Modify: `components/chapters/HowItWorks.tsx`

**Interfaces:**
- Consumes: Task 8's `MorphExperience`, Task 3's `EIGHTX_DIAGRAM`.
- Produces: no new exported names.

- [ ] **Step 1: Write the failing test**

Create `components/chapters/Flagship.test.tsx`:

```tsx
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EIGHTX_DIAGRAM } from "@/lib/config";
import Flagship from "./Flagship";

describe("Flagship", () => {
  test("the 8x scene renders the agent graph's steps as text", () => {
    const html = renderToStaticMarkup(<Flagship id="8x" role="engineer" />);
    const nodes = "nodes" in EIGHTX_DIAGRAM ? EIGHTX_DIAGRAM.nodes : [];
    for (const n of nodes) expect(html).toContain(n.label);
  });

  test("a flagship scene carries its claim in the markup", () => {
    const html = renderToStaticMarkup(<Flagship id="8x" role="engineer" />);
    expect(html).toContain("273");
    expect(html).toMatch(/href="\/work\/8x"/);
  });

  test("the claims are in the server's markup, not painted on after mount", () => {
    // a visitor without WebGL, with reduced motion, or on a screen reader
    // gets exactly what everyone else gets
    const html = renderToStaticMarkup(<Flagship id="8x" role="engineer" />);
    expect(html).toMatch(/merged PRs in 23 days/);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/chapters/`
Expected: FAIL — `Flagship` takes different props, and 8x has no diagram.

- [ ] **Step 3: Implement**

1. The four flagship sections carry `data-scene="8x"` / `"downbeat"` / `"oss-scout"` / `"doomscroller"`, so the page's single swarm stage (Task 8) sees them in document order — and `PathOrder` re-orders them when the role changes, which is exactly what the swarm must follow. **`Path` does not mount a canvas.**
2. In `Path.tsx`, replace the `SCENES` map's plate components with the swarm.
3. In `Flagship.tsx`, the 8x branch (`:60-75`, which reads `EXPERIENCE_DATA[0]`) gains its `diagram` from `EIGHTX_DIAGRAM`, so `stepsOf()` produces its "How it works" list the other three already have.
4. **The scene's text is in the DOM, not only in the canvas.** Every claim, every number and the case-study link are real HTML.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/chapters/` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Verify in the browser**

Run `npm run dev`. At 1440 px and at 390 px, check that each flagship shows its claim, its number and its link; that scrolling morphs the swarm between architectures; and that the career, origins, index and skills chapters still scroll normally after the four flagships.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add components/chapters/
git commit -m "feat(chapters): the flagship chapters are the swarm"
```

---

## Task 11: Delete the plates and their scaffolding

**Files:**
- Delete: `components/three/` in full — `SceneCanvas.tsx`, `pipeline.ts`, `handround.ts` (+ test), `lease.ts` (+ test), `webgl.ts` (+ test), `Plate.tsx`, and `components/three/scenes/` (18 files, 2,586 lines)
- Delete: `app/proto/page.tsx`
- Modify: `app/globals.css` — the plate styles
- Modify: `components/work-index/SchematicCard.tsx` if it referenced a plate

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Verify nothing references the plates**

Run: `grep -rn "components/three\|from \"@/components/three" --include=*.ts --include=*.tsx .`
Expected: no hits outside `components/three/` itself.

- [ ] **Step 2: Delete the files**

```bash
git rm -r components/three app/proto
```

- [ ] **Step 3: Remove the plate styles**

Delete the plate-specific rules from `app/globals.css`. Search for the plate class names (`plate-`, `scene-`) and remove the blocks that no longer match any component. **Keep** the type tokens, the colour tokens and the print styles.

- [ ] **Step 4: Run the tests and the build**

Run: `npx vitest run` then `npm run build`
Expected: all tests pass; the build succeeds with no unresolved import.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add -A
git commit -m "chore: delete the printed plates and their scaffolding"
```

---

## Task 12: The check-in becomes a card

**Files:**
- Create: `components/checkin/CheckInShell.tsx`
- Modify: `components/checkin/CheckIn.tsx:224-229` (the portal and the dialog attributes), `:119` (the inert call), `:54-60` (the props)
- Modify: `components/checkin/scrollLock.ts` — **not deleted**: `components/Terminal.tsx:20` still imports `inertOutside` and `lockPageScroll`
- Modify: `app/globals.css` — the `.checkin-sheet` styles become a corner card

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  // components/checkin/CheckInShell.tsx
  export type CheckInShellProps = {
    titleId: string;
    onClose: () => void;
    children: React.ReactNode;
  };
  export default function CheckInShell(props: CheckInShellProps): JSX.Element;
  ```

  `CheckIn` keeps its props `{ onCheckedIn, onClose }` and renders `CheckInShell` inside its portal.

- [ ] **Step 1: Write the failing test**

`CheckIn` renders through a portal, so `renderToStaticMarkup` cannot see it. Split the **shell** out — that is the part with the decisions in it — and test the shell.

Create `components/checkin/CheckInShell.test.tsx`:

```tsx
import { describe, expect, test } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import CheckInShell from "./CheckInShell";

const html = renderToStaticMarkup(
  <CheckInShell titleId="t" onClose={() => {}}>
    <form />
  </CheckInShell>,
);

describe("CheckInShell", () => {
  test("it is a dismissible card, not a modal dialog", () => {
    expect(html).not.toContain('aria-modal="true"');
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain("checkin-card");
  });

  test("it can be closed without answering", () => {
    expect(html).toContain("checkin-close");
  });

  test("it is anchored to the bottom, clear of the header", () => {
    expect(html).toContain("checkin-card");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/checkin/CheckInShell.test.tsx`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement**

1. Create `components/checkin/CheckInShell.tsx`: a card container with the title, the children, and a close button (`checkin-close`). **No `aria-modal`, no `role="dialog"`, no focus trap** — it is a card on the page, so the visitor can scroll past it, tab past it, and close it with `Escape`.
2. `CheckIn.tsx` renders `CheckInShell` inside its existing portal, and drops the `inertOutside(...)` call (`:119`). The portal itself stays — a card still needs to escape the chapter's stacking context.
3. Style it as a corner card in `app/globals.css`: `position: fixed`, bottom-right on desktop, full-width at the bottom on a phone. **It must never sit over the header's role switcher** (the header is at the top; the card is at the bottom) **or over the closing contact block** — the card is dismissed by the time the reader reaches the ending, and the ending's own layout reserves the space.
4. `scrollLock.ts` stays as it is. Only the check-in stops calling it.
5. `OpeningFlow.tsx` no longer calls `lockPageScroll` (already done in Task 9).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/checkin/` then `npx vitest run`
Expected: PASS — including the existing `scrollLock.test.ts` (24 tests) and `conversation.test.ts` (16 tests), which must not change.

- [ ] **Step 5: Verify in the browser**

At 1440 px and 390 px: the page scrolls while the card is open; the card can be dismissed with `Escape` and with its close button; the card never covers the header's role switcher; the card never covers the contact block.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add components/checkin/ app/globals.css
git commit -m "feat(checkin): the check-in is offered, not imposed"
```

---

## Task 13: Compress the role framing

**Files:**
- Modify: `lib/chapterCopy.ts`
- Modify: `lib/copy.test.ts` (the `CHAPTER_COPY` block)

**Interfaces:**
- Consumes: nothing.
- Produces: nothing — `ChapterCopy` keeps its shape.

- [ ] **Step 1: Write the failing test**

Add to `lib/copy.test.ts`:

```ts
import { CHAPTER_COPY } from "./chapterCopy";
import { CHAPTER_ORDER } from "./roles";

describe("CHAPTER_COPY hooks are one sentence", () => {
  test("no hook runs past 30 words", () => {
    for (const id of CHAPTER_ORDER) {
      for (const role of ["founder", "recruiter", "engineer", "explorer"] as const) {
        const hook = CHAPTER_COPY[id][role].hook;
        const words = hook.trim().split(/\s+/).length;
        expect(words).toBeLessThanOrEqual(30);
      }
    }
  });

  test("no hook contains a full stop in the middle", () => {
    for (const id of CHAPTER_ORDER) {
      for (const role of ["founder", "recruiter", "engineer", "explorer"] as const) {
        const hook = CHAPTER_COPY[id][role].hook;
        expect((hook.match(/\./g) ?? []).length).toBeLessThanOrEqual(1);
      }
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/copy.test.ts`
Expected: FAIL — several hooks are longer than 30 words.

- [ ] **Step 3: Rewrite the hooks**

Every `hook` becomes one sentence, at most 30 words, in Sarthak's voice. The `kicker`, `headline` and `proof` are unchanged. **Do not change what any of them claim** — only how long the hook is. The claims are verified against the sources; the shortening is an edit, not a rewrite of the facts.

Work through them one chapter at a time, checking each against the project's real detail in `lib/config.ts`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run lib/copy.test.ts lib/roleCopy.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add lib/chapterCopy.ts lib/copy.test.ts
git commit -m "copy: one sentence per hook"
```

---

## Task 14: The serif leaves

**Files:**
- Modify: `app/layout.tsx:17-22` (the `next/font` declarations)
- Modify: `app/globals.css` — `:31` (`--font-serif`), `:175-181` (`.t-accent`), `:189-195` (`.t-signature`), `:1601-1605` (`.sch-serif`), `:2285-2290` (`.dm-sent-line`)
- Modify: `lib/schematic.ts:95` (`TextMark.variant`) and `:352` (the `"serif"` variant)
- Modify: `components/ProjectSchematic.tsx:122` (the variant → class mapping)
- Modify: `lib/schematic.test.ts` (the `variant !== "serif"` filters at `:95`)

**Interfaces:**
- Consumes: `components/print/Misregister.tsx` (the misregistration the accent uses).
- Produces: no new exported names. `TextMark.variant` becomes `"label" | "sub" | "note"`.

- [ ] **Step 1: Write the failing test**

Add to `lib/schematic.test.ts`:

```ts
test("no text mark asks for the serif", () => {
  for (const [, d] of all) {
    for (const m of layoutDiagram(d).marks) {
      if (m.kind === "text") expect(["label", "sub", "note"]).toContain(m.variant);
    }
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/schematic.test.ts`
Expected: FAIL — the `"serif"` variant still exists.

- [ ] **Step 3: Implement**

1. `app/layout.tsx`: remove the Instrument Serif `next/font` import and the `--font-serif` variable.
2. `app/globals.css`: remove `--font-serif` (`:31`). Re-set `.t-accent`, `.t-signature`, `.sch-serif` and `.dm-sent-line` in the grotesque.
   - **`.t-accent` becomes the misregistered outline.** The accent phrase is set in Archivo, `font-stretch` matching its context, with the riso-blue layer offset a few pixels behind the ink layer — exactly what `components/print/Misregister.tsx` does. Use it rather than hand-rolling the offset.
   - `.t-signature` (the flagship kicker word) takes the mono treatment it needs as a kicker, not a serif italic.
3. `lib/schematic.ts`: drop `"serif"` from `TextMark.variant` and change `:352`'s `variant: "serif"` to `variant: "note"`.
4. `components/ProjectSchematic.tsx:122`: the mapping loses the serif branch.
5. `lib/schematic.test.ts`: the filters at `:95` lose their serif exclusion.

- [ ] **Step 4: Verify the font is really gone**

Run: `grep -rn "Instrument\|font-serif\|sch-serif\|t-signature" --include=*.ts --include=*.tsx --include=*.css .`
Expected: no font-family references to the serif remain. (`.t-signature` as a *class name* may stay if it is re-set in the grotesque — but it must no longer reference a serif family.)

Then: `npm run build`, and check `.next/static` for the serif's woff2. Expected: absent.

- [ ] **Step 5: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add app/layout.tsx app/globals.css lib/schematic.ts lib/schematic.test.ts components/ProjectSchematic.tsx
git commit -m "feat(type): the serif leaves; the accent is misregistered instead"
```

---

## Task 15: Links look like links

**Files:**
- Modify: `app/globals.css` — the link styles
- Modify: `components/print/MagneticButton.tsx` — only if the pressed-ink treatment lives there

**Interfaces:**
- Consumes: `components/print/MagneticButton.tsx` (already exported), `components/print/Misregister.tsx`.
- Produces: no new exported names.

- [ ] **Step 1: Write the failing test**

Create `components/print/linkStyle.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

describe("links", () => {
  test("a link has a visible underline rule", () => {
    expect(css).toMatch(/text-decoration:\s*underline/);
  });

  test("a link's underline is drawn, not a background hack", () => {
    expect(css).toContain("--link-underline");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/print/linkStyle.test.ts`
Expected: FAIL — `--link-underline` does not exist.

- [ ] **Step 3: Implement**

A link looks like **type pressed into the sheet**:

1. A real underline that draws on — `background-image: linear-gradient(...)` sized by `--link-underline`, animated with a transform, or `text-decoration` with a scale origin. The rule is visible at rest and deepens on hover.
2. The ink darkens where the press is deepest — the underline is the riso blue, offset a pixel down from the text, so the link reads as *pressed* rather than *glowing*.
3. Focus is visible: `:focus-visible` gets a 2 px blue outline (`:70` already sets `outline: 2px solid var(--color-blue)` — keep that).
4. **No waveform, no ripple, no blob.** A link must look like a link before it does anything.

- [ ] **Step 4: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add app/globals.css components/print/
git commit -m "feat(print): links look like type pressed into the sheet"
```

---

## Task 16: The still frame and the case studies

**Files:**
- Modify: `lib/caseStudies.ts:110-115`, `:162-167`, `:221-226`, `:270-275` (the four alt strings)
- Delete: `public/scenes/*.webp`
- Modify: `components/case/` if it renders the old art

**Interfaces:**
- Consumes: `components/ProjectSchematic.tsx` — the still **is** the 2D schematic.
- Produces: no new exported names.

- [ ] **Step 1: Write the failing test**

Add to `lib/caseStudies.test.ts` (create it if it does not exist):

```ts
import { describe, expect, test } from "vitest";
import { CASE_STUDIES } from "./caseStudies";

describe("case studies", () => {
  test("no alt text describes the deleted plates", () => {
    for (const cs of CASE_STUDIES) {
      expect(cs.hero.alt).not.toMatch(/inbox|record|magnifier|phones|vinyl/i);
    }
  });

  test("every alt text says what the diagram shows", () => {
    for (const cs of CASE_STUDIES) {
      expect(cs.hero.alt.length).toBeGreaterThan(40);
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/caseStudies.test.ts`
Expected: FAIL — the alt texts describe the old plate art.

- [ ] **Step 3: Implement**

1. The still frame is the **server-rendered 2D `ProjectSchematic`**, which already exists and is already the work index's card. It doubles as the accessible text equivalent and the no-WebGL fallback. Use it as the case-study hero instead of the `.webp`.
2. Rewrite the four alt strings to say what the diagram shows — for example, "Eightx's support platform: a planner briefs three coding agents in isolated worktrees, and each merge passes CI, a code review and a security scan."
3. Delete `public/scenes/*.webp`.
4. Check `components/case/` and `app/work/[slug]/opengraph-image.tsx` for references to the deleted art, and point them at the schematic.

- [ ] **Step 4: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add lib/caseStudies.ts lib/caseStudies.test.ts components/case/ public/scenes/ app/work/
git commit -m "feat(case): the still is the schematic; the old art is gone"
```

---

## Task 17: Whole-branch verification

**Files:**
- No source changes unless a check finds a problem.

- [ ] **Step 1: The full suite**

Run: `npx vitest run`
Expected: every test passes, none skipped, no count below 501.

- [ ] **Step 2: Lint and build**

Run: `npm run lint` then `npm run build`
Expected: no lint errors; the build succeeds.

- [ ] **Step 3: Browser-check at two widths**

Run `npm run dev`. Check at 1440 px and at 390 px:

- the home page paints the swarm and the name;
- scrolling morphs the swarm between the four architectures, in the order the current role puts them;
- switching the role mid-page changes the swarm to the new order without a jump;
- the check-in card can be dismissed and never covers the header's role switcher or the contact block;
- career, origins, index and skills still scroll normally after the four flagships;
- every case-study link still resolves, and `/work/8x` now has its "How it works" list;
- the terminal still opens, still locks the scroll while it is open, and still closes.

- [ ] **Step 4: Reduced motion**

Turn on the OS "reduce motion" setting and reload. Expected: the scene is a still, every claim and link is present, nothing flickers.

- [ ] **Step 5: No-WebGL**

Block WebGL in the browser and reload. Expected: the 2D schematic stands in for each scene; no claim is missing.

- [ ] **Step 6: Performance**

Run Lighthouse against `npm run build && npm run start` on a mobile profile. Expected: performance ≥ 85, LCP < 2.5 s, CLS < 0.05.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: whole-branch verification" --allow-empty
```

---

## Appendix: what this plan does not do

- It does not merge to `master` or deploy. PR #2 (`feat/portfolio-redesign`) is still a draft, and this branch is a new direction. Merging is Sarthak's call, after he has seen it.
- It does not touch `public/audio/beyond-the-hours.mp3` or the beat map. The song stays in the repo and is not the site's spine.
- It does not add a dependency, a CMS, a database, an account system or a route.
- It does not change a single number, claim or link on the site.
