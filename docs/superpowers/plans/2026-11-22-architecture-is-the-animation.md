# The architecture is the animation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home page's printed-3D plates with a particle swarm that morphs into each flagship's real architecture — 8x's agent graph, Downbeat's fan, OSS-Scout's pipeline, Doomscroller's loop — so the site is a running system rather than a description of one.

**Architecture:** `lib/schematic.ts` already lays each project's `Diagram` out into timed marks. A new pure module, `components/morph/arch.ts`, renders that same layout into a 3D particle field: boxes become node clouds, wires become streams that flow in the order the diagram says. The existing WebGL stage (`components/morph/stage.ts`) morphs between six static shape slots; the *sequence* — which shape sits at which scroll position — is read at runtime from the DOM's order of the `[data-scene]` sections, so the swarm follows the re-ordering that `PathOrder` already performs.

**Tech Stack:** Next.js 16.2.6 (App Router, Turbopack), React 19.2.4, TypeScript 5, Tailwind CSS 4, GSAP 3.15 + ScrollTrigger, Lenis, three 0.187, Vitest 3.

**Spec:** `docs/superpowers/specs/2026-11-22-architecture-is-the-animation-design.md` — read it before starting. The plan argues from the spec, so the spec travels with it.

**Working directory:** `D:\Sarthak\Coding\My Codes\Portfolio\portfolio\.claude\worktrees\update-8x` (branch `feat/architecture-animation`).

## Global Constraints

These apply to every task. If a task seems to need an exception, it needs a decision, not an exception.

- **Next.js 16.2.6 has breaking changes.** Read the relevant guide in `node_modules/next/dist/docs/` before writing framework code (`AGENTS.md` says this; it is not optional).
- **No new runtime dependency.** The only packages available are `@studio-freight/lenis`, `clsx`, `gsap`, `next`, `react`, `react-dom`, `tailwind-merge`, `three`.
- **TypeScript 5, `strict`.** No `any`, no `@ts-ignore`, no non-null assertions on values that can be null — use a guard.
- **Tests are Vitest** (`npm test` = `vitest run`). Every task's new tests must pass before its commit, and the full suite must stay at **575 passing across 38 files** or better — the count after Task 6, re-measured on 2026-11-25. It only ever goes up; a task that deletes tests must say so in the plan, out loud.
- **Lint must pass** before every commit: `npm run lint` (ESLint 9 + `eslint-config-next`).
- **One WebGL context on the page.** The new stage replaces the plates' lease pool (`components/three/lease.ts`), which is deleted with the plates.
- **Particle counts:** 30,000 desktop, 14,000 mobile (`stage.ts:392`). **DPR caps:** 1.75 desktop, 1.5 mobile (`stage.ts:396`).
- **Line numbers in this plan are locators, not contracts.** Every `file.ts:NN` was checked against the source on **2026-11-25**, at commit `974b808` — but a task that edits a file moves every line below it, and Task 5 moved `stage.ts` by about a hundred lines and Task 7 by two hundred and sixty. So: **find the thing by what it is, not by where it was.** A line number here is a starting hint; if the hint no longer lands on the right code, trust the description. Where a task *depends* on a line, it names the symbol or the statement, not just the number.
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

1. **A role change while the reader is mid-morph.** The swarm and the chapter order must not disagree: the shape under the viewport is always the chapter under the viewport. → Task 7, *"the shape at the sequence position is the chapter at that DOM position"*.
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
- Modify: `components/morph/stage.ts` — the vertex shader's `main` (`:152-164`, the wake read at `:157`), the pointer input (`:433-442`), the raycaster (`:446-449`) and the per-frame unproject (`:480-488`)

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

  **Correction (fix round, 2026-11-25).** The module gained two more exports, because
  the reference must describe the system the site *runs*:

  ```ts
  export type ForceState = { vx: number; vy: number; ox: number; oy: number };
  export function integrate(state: ForceState, target: ForceOffset, p: ForceParams): ForceState;
  /** One frame of the shipped system: the field is read where the particle *is*. */
  export function step(
    state: ForceState,
    baseX: number, baseY: number, pz: number,
    mx: number, my: number,
    p: ForceParams,
  ): ForceState;
  ```

  **The field is read at the particle's current position, not at its rest place.**
  The GPU has always done this (before the fix round it read `forceAt(vBase.xy + state.zw, …)`; it is now `forceTarget(vBase.xy, state.zw, …)`, and the function itself adds the offset to the base), and it is what
  makes the disturbance a field rather than a shove: the push weakens as the
  particle moves out of reach, and the direction turns with it, so the wake reads
  as a vortex. Measured, for a particle resting one unit from the cursor:

  | | settles at | overshoot | direction |
  |---|---|---|---|
  | the shipped system (field read at the particle) | 0.062172381 | 48.45% of its own settled magnitude | turns 1.913° |
  | a target frozen at the rest place | 0.088129409 | 41.84% of its target | never turns |

  The shipped wake settles **29.45% nearer** than a frozen target would carry it.
  `step` is that loop, in order: sample the field at `base + offset`, then let the
  spring-damper carry it. The GLSL function's signature carries the same truth —
  `vec2 forceTarget(vec2 base, vec2 offset, …)` adds the offset to the base before
  it reads the field — and the force pass hands it `state.zw`.

  **Which configuration those numbers describe.** The scene's scale is **1**, so
  the field's radius is `FORCE.radius` — 1.3 world units — and the particle
  under test rests **one world unit** from the cursor, which is 77% of the
  field's radius, where the falloff has already thinned the push a long way.

  The stage scales the radius with the scene (`radius = uRadius * vScale`), and
  the hero runs at **0.82** while the close runs at **1.1** — so **these are not
  the hero's numbers.** The same particle, at the three scales:

  | scene scale | radius | shipped settles | "nearer" | turn |
  |---|---|---|---|---|
  | 0.82 — the hero | 1.066 | 0.006127 | 14.75% | 0.188° |
  | 1.0 — the reference | 1.300 | 0.062172 | 29.45% | 1.913° |
  | 1.1 — the close | 1.430 | 0.097568 | 30.99% | 3.003° |

  The *direction* of the correction holds at every scale — the wake settles
  nearer than a frozen target, overshoots, and turns — but the absolute figures
  are the reference configuration's. Two things are scale-invariant and worth
  knowing: **the field's shape** (a particle at half the radius is pushed the
  same amount whatever the scene's scale, because the falloff depends only on
  the ratio) and **the size of the push near the cursor** (about 0.64 world
  units, which is 9.2% of the 6.94-unit viewport height — roughly 70 px on a
  900 px screen). The second is the number that decides whether the effect is
  seen at all, and it does not depend on the scene.

  **This is not a detail.** A module that documents the wrong loop is worse than no
  module: the tests were pinning a system the site never ran, and every number
  measured against it was 29% wrong.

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
   - **Radial:** `falloff = 1 - smoothstep(0, p.radius, dist)`, scaled by `p.strength`. The cubic smoothstep — not the linear `1 - dist / p.radius` this bullet originally described. (GLSL leaves `smoothstep` undefined when `edge0 >= edge1`, so it is written the legal way round; `f(1 - u) == 1 - f(u)`, so it is the same curve either way.)
   - **Depth:** scale the radial amount by the particle's **distance from the camera**, so the disturbance covers the same *screen* distance at every depth. `pz` is the particle's z; the camera sits at `z = 11` looking at the origin, so the distance is `(11 - pz)` and the depth factor is `(11 - pz) / 11`. A particle further from the camera needs a **larger** world push to move the same number of pixels, because a world push `d` at distance `D` covers `f·d/D` on screen — so `d ∝ D`. *The brief's prose said "divide by the particle's distance from the camera plane" and "a particle nearer the camera is pushed further in world units"; both contradict the formula the brief itself gives and the test it pins. The formula and the test are the spec.*
   - **Tangential:** add the perpendicular of `d`, `(−dy, dx) / dist`, scaled by `p.swirl` and the same falloff.
   - **Momentum:** the displacement is the *target* offset; the spring and damping terms describe how the particle arrives there. Expose them as `p.spring` and `p.damping`, and integrate in the integrator: `velocity = (velocity + (target - offset) * spring) * damping; offset += velocity`.

     **Correction (fix round, 2026-11-25).** This bullet originally read *"the returned offset is `target * spring`, and the caller integrates `velocity = (velocity + (offset - current) * spring) * damping`"* — which applies the spring **twice**, once in the returned offset and once in the integrator. It is wrong, and the implementer was right to ignore it: the spring appears **exactly once**, in the integrator. `repulsion` returns the **target alone**; `integrate` does the rest.

     The reasoning behind the correction, so it is not re-broken later: in a linear system, applying the spring twice does *not* slow the settling (both forms settle at frame 101) — it divides the wake's **amplitude** by `spring`, so the disturbance would have been sixteen times too small. The spring is not "how hard the particle returns to rest"; it is how much of the gap to the target is closed each frame, and `damping` does the settling.

2. `FORCE` — the tuned constants: `radius: 1.3`, `strength: 0.55`, `swirl: 0.35`, `damping: 0.88`, `spring: 0.06`.

- [ ] **Step 4: Implement the matching GLSL**

In `components/morph/stage.ts`:

1. Replace the block at `:91-93` with the GLSL equivalent of `repulsion`, using `FORCE`'s values as the constants (either as GLSL `const` literals or as uniforms fed from `FORCE` — uniforms are better, so there is one source of truth).
2. Add the momentum: a per-particle velocity needs somewhere to live. **Use a second ping-pong render target** carrying `(velocity, offset)` per particle; each frame the offset is integrated toward the repulsion target with the spring and damping above.
3. Fix the mouse: compute it in **camera space**, exactly. The camera leans (`camera.position.x = cam.x`, `camera.lookAt(0, 0, 0)`, `stage.ts:616-620`), and it **translates and rotates** to keep looking at the origin — so the untilted frame's `pointer.x * halfW` no longer lands under the cursor. Subtract the camera's x and y and it is *still* wrong: that is only a first-order correction for a translation, and the camera also rotates, so the error stays of the order of `cam.x / halfW` (≈ 15% of the half-width, several percent of the screen). **Unproject the pointer through the actual camera instead** — `THREE.Raycaster` is already available through the file's `import * as THREE`: `raycaster.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera)` and then `raycaster.ray.intersectPlane(planeZ0, target)`, where `planeZ0` is a `THREE.Plane` with normal `(0, 0, 1)` at `z = 0`. Feed that world position to `uMouse`. It is exact for any camera state, including the lean, and it costs one raycast per frame.
4. Make the radius proportional to the scene's scale: pass `radius = sceneScale * FORCE.radius` rather than a fixed 1.3. `sceneScale` is the stage's existing per-scene scale uniform, `uScale` — declared as a GLSL uniform at `stage.ts:139` and as a TypeScript uniform at `:470` — whose six values are written by `layout()` at `:551-573`, where the name's fit-to-width scale already sits at `:119`.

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

## Task 6: The six scenes, in a fixed order

The six shapes are **fixed**: the name, the four architectures, the close. The
*sequence* — which shape sits at which scroll position — is not in JS at all:
`PathOrder` already renders the sections in the reader's role order, so the
stage reads the order from the DOM (Task 7). A second copy of the role's order
in a module is exactly the duplication that would let the two drift apart, and
the spec's principle is explicit — *"The architecture is bound to the chapter,
not to a scroll index"* (spec:343).

**Files:**
- Create: `components/morph/scenes.ts`
- Create: `components/morph/scenes.test.ts`

**Interfaces:**
- Consumes: Task 3's `EIGHTX_DIAGRAM`, Task 4's `archShape` and `seedFor`, `PROJECTS` from `@/lib/config`, `layoutDiagram` from `@/lib/schematic`, `FLAGSHIP_IDS` from `@/lib/roles`, `textShape` from `./shapes`.
- Produces:
  ```ts
  // components/morph/scenes.ts
  export const SCENE_COUNT = 6;
  /** The shape index for each section's data-scene value. */
  export function shapeIndexFor(scene: string): number;
  export function sceneShapes(n: number, fontFamily: string): Shape[];
  ```
  `sceneShapes` returns exactly six shapes, in this **fixed** order:
  `[0]` the name (`textShape`, two lines "SARTHAK" / "PARULEKAR"),
  `[1]` 8x, `[2]` Downbeat, `[3]` OSS-Scout, `[4]` Doomscroller,
  `[5]` the close — which is the name shape again, so the site ends where it began.

  `shapeIndexFor(scene)` maps a section's `data-scene` value to its shape index:
  `hero → 0`, `8x → 1`, `downbeat → 2`, `oss-scout → 3`, `doomscroller → 4`,
  `close → 5`. **It throws on an unknown value** rather than returning a wrong
  index silently.

  The *sequence* — which shape sits at which scroll position — is read from the
  DOM order of the `[data-scene]` sections (Task 7).

- [ ] **Step 1: Write the failing tests**

Create `components/morph/scenes.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/scenes.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement**

In `components/morph/scenes.ts`:

1. `SCENE_COUNT = 6`.
2. `sceneShapes(n, fontFamily)` — build the six shapes in the **fixed** order: the name via `textShape(n, ["SARTHAK", "PARULEKAR"], fontFamily, 9.2, 5)`; 8x via `archShape(n, EIGHTX_DIAGRAM, layoutDiagram(EIGHTX_DIAGRAM), seedFor("8x"))`; Downbeat, OSS-Scout and Doomscroller the same way, from `PROJECTS` by slug; the close as a second copy of the name shape.

   The seed is the project's slug, never its slot — so the same project draws the same field wherever it sits.
3. `shapeIndexFor(scene)` — the map above. It **throws** on a value it does not know, rather than returning a wrong index silently.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/scenes.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/morph/scenes.ts components/morph/scenes.test.ts
git commit -m "feat(morph): six scenes, in a fixed order"
```

---

## Task 7: The stage follows the reader's order

The spec is explicit (spec:343-355):

> **The architecture is bound to the chapter, not to a scroll index.**
> - The stage keeps six static shapes (the name, four architectures, the
>   closing shape). The shape *data* never changes.
> - The mapping from scroll position to shape is computed at runtime by
>   reading the DOM order of the `[data-scene]` sections. Because `PathOrder`
>   already reorders those sections per role, the swarm follows for free.
> - The shader's shape selection becomes a uniform pair (`uShapeA`, `uShapeB`)
>   indexing into the existing shape array, instead of a baked per-vertex
>   attribute pair picked by a compile-time index.
> - On a role change the reader's place is held (`RoleSwitch` already does
>   this), the sections re-order, and the scroll→shape mapping is recomputed
>   alongside the existing `remeasureSoon()` re-measure.

So the stage keeps **six static shapes**, built once. What changes on a role
change is the **sequence** — the mapping from scroll position to shape — and
that is read from the DOM.

*(The spec's phrasing is "a uniform pair (`uShapeA`, `uShapeB`)". The mechanism
below is one `uOrder[6]` array indexed by the segment — the same idea, a
uniform-selected shape instead of a baked per-vertex attribute pair, at the
granularity that lets the whole order live in one place.)*

*This task originally had the stage rebuild all six shape buffers on a role
change. That rebuilt ~2.2 MB of Float32Arrays plus four `archShape` passes on
the main thread, and kept a second copy of the role order in JS — the drift
this whole branch has been removing. The spec wins.*

**Files:**
- Create: `components/morph/stage.test.ts`
- Modify: `components/morph/stage.ts` — `:14-97` (the shared `morph` GLSL: `stateUv` at `:38-42`, `shapeAt` at `:47-60`, `morphPosition` at `:64-96`), `:107-129` (the force pass's GLSL: `forceTarget` at `:112-122`, `stepForce` at `:124-128`), `:131-165` (the vertex shader: `inkAt` at `:143-150`, `main` at `:152-164`), `:167-182` (the fragment shader), `:185-203` (the force pass's vertex shader), `:205-233` (the force pass's fragment shader, `main` at `:221-231`), `:235-239` (the `Stage` type), `:250-270` (`createStage` and the six shapes), `:272-317` (the geometry and its attributes), `:319-353` (the uniforms at `:319`, the force uniforms at `:336`), `:405-428` (`layout()`), `:432-449` (the pointer and the raycaster), `:456-510` (the loop), `:512-526` (the returned API)
- Modify: `components/morph/MorphExperience.tsx` (read the DOM's order; call `setSceneOrder` and `snapTo`)

**Interfaces:**
- Consumes: Task 6's `sceneShapes` and `shapeIndexFor`, Task 4's `ARCH_WIDTH` and `ARCH_HEIGHT`.
- Produces:
  ```ts
  // components/morph/stage.ts
  export type Stage = {
      setTarget(p: number): void;
      /** The shape index at each position of the sequence, in DOM order. */
      setSceneOrder(order: number[]): void;
      /** Jump to a position immediately, instead of easing toward it. */
      snapTo(p: number): void;
      dispose(): void;
  };
  ```
  `setSceneOrder` writes the six entries into the stage's `uOrder` uniform.
  `snapTo(p)` sets `uProgress` **immediately**, rather than easing toward it —
  the loop eases at `k = 1 - exp(-dt * 4.5)` (`stage.ts:462`), and a role
  change while the reader is mid-morph must not fly through an intermediate scene.

- [ ] **Step 1: Write the failing tests**

The stage needs WebGL, so the testable seams are the shape→attribute mapping
and the scroll→sequence mapping. Extract both into pure helpers in
`components/morph/stage.ts`:

```ts
export function shapeAttributes(shapes: Shape[]): {
  pos: Float32Array[]; ink: Float32Array[]; spin: Float32Array;
};

/** Which position in the sequence the reader is looking at, from the measured bounds. */
export function sceneForBounds(bounds: number[], y: number, vh: number): number;

/** The shape index at each position of the sequence, read from the DOM's scene values. */
export function orderFromScenes(scenes: readonly string[]): number[];
```

`sceneForBounds` is the scroll mapping currently inlined at
`MorphExperience.tsx:111` — the sum of `smooth(b - 1.25 * vh, b + 0.3 * vh, y)`
over the bounds. Extract it verbatim. It stays the **scroll → sequence
position** helper it is: the disagreement a role change creates lives in the
*order*, not in the scalar, so the test that matters is the one on the order.

`orderFromScenes` is what `MorphExperience` feeds to `setSceneOrder`: it maps
each `[data-scene]` value to its shape index with `shapeIndexFor`, in document
order.

Then test it in `components/morph/stage.test.ts`:

```ts
import { afterEach, describe, expect, test, vi } from "vitest";
import { shapeIndexFor, sceneShapes } from "./scenes";
import { orderFromScenes, sceneForBounds, shapeAttributes } from "./stage";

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
});

describe("sceneForBounds", () => {
  const bounds = [1000, 2000, 3000, 4000, 5000];

  test("before the first bound it is position 0", () => {
    expect(sceneForBounds(bounds, 0, 800)).toBe(0);
  });

  test("past a bound it has advanced by one", () => {
    expect(sceneForBounds(bounds, 2100, 800)).toBe(2);
  });

  test("it never runs past the last position", () => {
    expect(sceneForBounds(bounds, 99999, 800)).toBe(bounds.length);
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
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run components/morph/stage.test.ts`
Expected: FAIL — `shapeAttributes`, `sceneForBounds` and `orderFromScenes` are not exported.

- [ ] **Step 3: Implement**

1. **The shader holds the sequence.** Add `uniform int uOrder[6];` to the **shared `morph` chunk** (`stage.ts:132`, the declaration at `:142`), not to the vertex shader alone, and make the two blended shapes `shapeAt(uOrder[seg])` and `shapeAt(uOrder[seg + 1])` instead of `shapeAt(seg)` and `shapeAt(seg + 1)`. `inkAt` follows the same order (`inkAt(uOrder[seg])`).

   **The uniform must be declared in `morph`, and the force pass must be given it.** `morph` is interpolated into *both* programs — the render vertex shader (`stage.ts:258`) and the force pass's vertex shader (`:321`) — and `morphPosition` → `shapeAt` is called from both. If `uOrder` were declared only in the render's shader, the force pass would compile without it, and `forceUniforms` (`:479-494`) mirrors the shared uniforms **by reference** (`uOffset` at `:485`, `uScale` at `:486`) — so it must gain `uOrder: uniforms.uOrder` as well.

   **What happens if this is missed:** three.js uploads only the uniforms a program actually declares. A declared-but-never-uploaded `uniform int uOrder[6]` keeps the GL default of **0**, so the force pass would compute every particle's wake against **shape 0 — the name** — in all six scenes: the base would be the name's, the radius the name's, and the disturbance would land in the wrong place with the wrong size. It is silent: no console error, and nothing in the suite covers it. **This is the one thing in Task 7 that a reviewer must check by hand.**

   The per-shape `uScale[i]` and `uOffset[i]` arrays stay indexed by **shape**, not by position — they describe where a shape sits, and a shape does not move when the sequence re-orders.

   *The shader is GLSL ES 1.00 (`attribute` / `varying`, `stage.ts:264-268`), and `shapeAt(int i)` already indexes `uScale[i]` and `uOffset[i]` by `int` — which GLSL ES 1.00 allows for uniform arrays in a vertex shader. So the order array is `int`, not `float`.*

   **The ink and spin keep their shape indices.** The per-shape `ink` and `spin` arrays are re-packed into the geometry's existing two attributes — `aInkA` and `aInkB`, packed from `shapes[i].ink` (`stage.ts:421`), with `aSpin` taken from one shape's `spin` (`:431`). `inkAt(int i)` stays the **six-way `if` chain over shape indices** it is today (`stage.ts:274-280`), because GLSL ES 1.00 forbids indexing an *attribute* array with a non-constant expression — only *uniform* arrays may be indexed dynamically. `inkAt(uOrder[seg])` therefore works because `uOrder` is a uniform and `inkAt` reads it as an argument; a reader who instead bound `aInk0..aInk5` and wrote `inkAt(uOrder[seg])` would not compile.

2. **The per-index special cases go.** `shapeAt()`'s vinyl spin and galaxy rotation (`stage.ts:172`) were properties of the old icon shapes; the new shapes are the name and four diagrams, and they behave the same way.

3. **`createStage` builds the six shapes once.** `n` is computed inside `createStage` (`stage.ts:392`, `small ? 14000 : 30000`) and is not exported. The stage calls `sceneShapes(n, fontFamily)` itself, so `n` is already in scope — **the shapes must carry exactly that particle count**, the count the geometry draws: the draw count comes from the `position` attribute (`stage.ts:417`), so a mismatch would draw fewer particles than the buffers hold.

4. **No buffer is ever replaced.** There is no `setShapes` and no attribute swap, so there is nothing to dispose. (three 0.187's `BufferAttribute.dispose()` is documented "Available only in WebGPURenderer" — `node_modules/three/src/core/BufferAttribute.js:691-698` — and the WebGL path frees attribute buffers only through `geometry.dispose()`, so disposing an attribute would not have freed it anyway.)

5. **The stage's API** — as in Interfaces above. `setSceneOrder(order)` writes the six entries into the stage's `uOrder` uniform. `snapTo(p)` sets `uProgress` to `p` immediately, instead of easing toward it.

   **`snapTo` must move the target as well as the progress.** The loop eases `uProgress` toward `target` every frame (`stage.ts:462-464`), so a `snapTo` that set only `uProgress` would be undone on the very next frame — the swarm would ease straight back to where it was. `snapTo(p)` sets **both**: `uProgress.value = p` *and* `target = p`.

6. **One constant for the scene count.** The stage exports `SCENES = 6` (`stage.ts:10`) and Task 6 exports `SCENE_COUNT = 6` (`components/morph/scenes.ts`). **Two constants for one fact is how they drift.** The stage imports `SCENE_COUNT` from `./scenes` and uses it; `SCENES` goes.

7. **The project slots fit the architecture sheet.** The project slots' scale (written in `layout()`, `stage.ts:420-423`) is still sized for the old ~3.6 × 5.6 icon plates (`components/morph/shapes.ts:7-8`), but the architecture sheet is **3.6 × 2.1** world units (`components/morph/arch.ts:16-18`). At 1440 × 900 (`halfH = tan(17.5°) * 11 = 3.47`) the old scale is 0.99, so the sheet would render 3.57 × 2.08 world units ≈ **30% of the 6.94-unit viewport height**, where the plates filled ≈80%. A hero that is a third of the height is not a hero.

   Replace it with the sheet's own box, preserving its aspect, and let it grow:

   ```ts
   // scale the project slots to the architecture sheet's own box
   sc[i] = Math.min((halfW * 0.92) / ARCH_WIDTH, (2 * halfH * 0.8) / ARCH_HEIGHT);
   ```

   The `min(1, …)` cap goes: the sheet is vector-like content, and scaling it is just zooming the drawing. On a 16:9 desktop this is `min(1.577, 2.643) = 1.577`, so the sheet renders **5.68 × 3.31 world units — 46% of the screen's width and 48% of its height** — a wide band in the right half, beside the words, in place of the old tall plate. On a phone the width constraint binds and the sheet is 46% of the screen's width. **The old plate on a phone was 92%** (`stage.ts` before `974b808`: `Math.min(1, (2 * halfW * 0.92) / 6.4, …)` — a 6.4-unit shape at 92% of the width; that line is gone now), so on a phone the sheet is **half** the old plate's width, and on a desktop it is 46% where the old plate was 30% of the height.

   **The project slots' offsets are unchanged** — `off[i].set(halfW * 0.4, …)` — so the band sits where the plate sat. The composition is the same shape of composition; only the proportions change.

8. **The close is the name shape again.** `sc[5]` was sized for the old galaxy (9 units wide); the close is now the name, so **it is scaled exactly as the name is**:

   ```ts
   // The close is the name, so it is the name's scale.
   sc[5] = sc[0];
   ```

   The name's scale is `sc[0] = Math.min(0.82, (2 * halfW * 0.86) / 9.2)` (`stage.ts:417`) — the fit-to-width rule that has been tuned for the name. **One expression, not two:** writing a third variant of "the name's width" here is how the close ends up a different size from the name it is. `off[5]` is unchanged (`stage.ts:414`), so the close still sits lower and further back and reads as *settling*.

   A test must pin it: `sc[5] === sc[0]` for the same viewport, at two widths.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/stage.test.ts` then `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Wire the role change in `MorphExperience.tsx`**

`MorphExperience` does **not** read the role — it takes **no** `role` prop and calls no `useRole()` (see Task 8's correction). It does not need the role for the order either: **the order comes from the DOM**, which is `PathOrder`'s own output.

Read the `[data-scene]` sections in document order and call
`stage.setSceneOrder(orderFromScenes(scenes))` — where each section's
`data-scene` value goes through `shapeIndexFor`. On a role change the sections
re-order, `remeasureSoon()` re-measures
(`components/chapters/HowItWorks.tsx:22`), and the order is recomputed
**alongside** it. No data is rebuilt: the six shapes stay exactly as they were.

**The sections are re-queried, not captured.** Today the component takes them
once, at mount: `gsap.utils.toArray<HTMLElement>("[data-scene]", root)`
(`MorphExperience.tsx:89`). That array is then *stale*: `PathOrder` re-orders the
**same elements** on a role change (`components/chapters/PathOrder.tsx:30` →
`remeasureSoon()`), so the array's order is the mount-time order while the
elements themselves have moved — and `measure()` (`:94-96`) would build the
bounds in that stale order. That is exactly the drift the spec forbids (spec:347-349,
353-355): the swarm would show the chapter that *was* under the viewport.

So the order is read from the **live** DOM, at the same moment the bounds are
measured:

```ts
// The live DOM, every time: PathOrder re-orders the same elements on a role change.
const scenes = Array.from(root.querySelectorAll<HTMLElement>("[data-scene]"));
```

and the order and the bounds are recomputed together, never one without the
other. `orderFromScenes` then maps each `data-scene` value through
`shapeIndexFor` — **which throws on a value it does not know**, so `data-scene`
must land only on the six scene-bearing sections (the opening, the four
flagships and the close) and never on `career`, `origins` or `index`.

**Snap, don't fly.** A role change while the reader is mid-morph must not fly
through an intermediate scene. After the order changes, compute the reader's
position in the *new* sequence (`sceneForBounds(bounds, window.scrollY, vh)`)
and call `stage.snapTo(p)` — not `setTarget(p)`, which would ease there.

`uProgress` still runs over the *sequence*, so the scroll machinery at
`MorphExperience.tsx:111` barely changes.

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
- Create: `components/morph/MorphExperience.test.ts` — **`.test.ts`, not `.test.tsx`** (see Step 1)
- Modify: `components/morph/morph.css` (the `.mx-cursor` rules only)
- Modify: `app/page.tsx:23-29` (mount the stage once, around the page's content)
- Modify: `components/ending/Ending.tsx:17` (the `<section id="contact">` the close's `data-scene` marker goes on — the marker does not exist yet; this task adds it)
- Modify: `lib/copy.ts` (the scene copy, moved out of the prototype)

**Not modified: `app/proto/page.tsx`.** See the correction below — the component
has no role dependency, so the prototype needs no `RoleProvider`.

**Interfaces:**
- Consumes: Task 6's `sceneShapes`, Task 7's `Stage`.
- Produces:
  ```ts
  // components/morph/MorphExperience.tsx
  export default function MorphExperience({ children }: { children?: React.ReactNode }): React.ReactElement;
  ```
  `children` is **optional**: `app/proto/page.tsx:11` renders `<MorphExperience />`
  with no children, and `next.config.ts` sets no `ignoreBuildErrors`, so a
  required `children` would be a type error `next build` raises. (Task 11
  deletes the proto page, but Task 8's own commit must leave the branch
  buildable.)

  The component renders the canvas and the page's content inside one root, and observes every `[data-scene]` section inside that root.

  **Correction (2026-11-24, after Task 7's review): the swarm does not call `useRole()`.** This section originally said the
  component "reads the role itself from `useRole()` — it takes **no** `role` prop". Task 7 built something better, and this
  section has not caught up with it. The order is read **from the DOM**, which is `PathOrder`'s own output:
  `components/morph/scenes.ts:7-11` says it outright — the sequence "is not here and **must not be** … `PathOrder` renders the
  chapters in the reader's role order, so the stage reads the order from the DOM at runtime (Task 7). A second copy of the
  role's order in a module is exactly the duplication that would let the two drift apart."

  The re-measure on a role change already works without `useRole()`: `PathOrder` calls `remeasureSoon()` when the role changes
  (`components/chapters/PathOrder.tsx:30`), which calls `ScrollTrigger.refresh()` (`components/chapters/HowItWorks.tsx:27`),
  and the component's `measure()` is bound to ScrollTrigger's `refresh` event (`MorphExperience.tsx:115`). Reading the role as
  well would create **two** sources of order, and the one thing this design must not allow is the swarm disagreeing with
  `PathOrder`. The DOM cannot disagree with itself.

  Two consequences, and they replace the "**`/proto` has no `RoleProvider`**" paragraph this section used to carry:
  **`app/proto/page.tsx` is not modified at all**, and the test does **not** wrap its render in a `RoleProvider`. The latter is
  not a simplification — a bare render proves the component has no role dependency, and if a later change adds `useRole()` the
  render throws and the test fails.

  **Task 8 keeps Task 7's mechanism.** Task 7 put the order wiring in this same component and this same effect: `setSceneOrder`,
  `snapTo`, `orderFromScenes`, and the re-measure on a role change. Task 8 rewrites the component, and a brief that does not
  mention them lets an implementer drop the mechanism **silently** — the swarm would keep the old order and the branch would
  still build and pass. So Task 8's rewrite carries all of it forward: the live re-query of the `[data-scene]` sections,
  `setSceneOrder(orderFromScenes(...))` on every order change, and `snapTo(p)` after one.

  **And that live re-query already exists.** The step 5 text below used to warn that `gsap.utils.toArray("[data-scene]", root)`
  captures the sections once at mount. That was true before Task 7 and is false now: `MorphExperience.tsx:93` is
  `const sceneSections = (): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>("[data-scene]"))`, called inside
  `measure()`. Preserve it; do not reintroduce a captured array.

  **The stage is configured with whatever scenes exist — and that may be fewer than six.** Task 8 adds only the ending's `data-scene="close"`; the opening's `"hero"` arrives in Task 9 and the four flagships' in Task 10. So at Task 8's own commit the page has **one** `[data-scene]` section, and at Task 9's, **two**. `setSceneOrder` must therefore accept a short order and **pad it to six with the identity order** (`[0, 1, 2, 3, 4, 5]`), so the stage is always configured with six entries and the positions the page has not filled yet show the shapes they would have had. Without that, `uOrder[1..5]` would keep the GL default of 0 and `shapeAt(uOrder[seg + 1])` would read out of bounds. The padding is the identity order rather than zeros, so an unfilled position shows its own shape and not the name.

  That behaviour is **already pinned** — `components/morph/stage.test.ts:111` (`expect(paddedOrder([5])).toEqual([5, 1, 2, 3, 4, 5])`), with `:112` for the empty order, `:118` for the length, `:125-127` for the invalid indices and `:188-189` for the uniform's six entries. Do not write a second copy of that test.

- [ ] **Step 1: Write the failing test**

Create `components/morph/MorphExperience.test.ts` — **`.test.ts`, not
`.test.tsx`**: `vitest.config.ts:7` collects only `**/*.test.ts`, so a `.tsx`
test file is never run at all. The house pattern for a React component is
`createElement` from `react` plus `renderToStaticMarkup` from `react-dom/server`
(`components/print/reveal.test.ts` is the example) — no JSX, no jsdom, no
config change.

**The render is NOT wrapped in `RoleProvider`** — that is the point. The component has no role dependency (see the correction
above), so a bare render proves it: if a later change adds `useRole()`, the render throws and the test fails.

```ts
import { describe, expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MorphExperience from "./MorphExperience";

describe("MorphExperience", () => {
  const html = renderToStaticMarkup(
    createElement(
      MorphExperience,
      null,
      createElement("section", { "data-scene": "hero" }, "the name"),
    ),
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

  test("the canvas is behind the page, not over it", () => {
    // A z-0 canvas paints over every word of the page. A negative z-index puts
    // it behind the content and above the paper background.
    expect(html).toMatch(/<canvas[^>]*class="[^"]*-z-/);
  });
});
```

The claims and the case-study links are **not** tested here: they live in the chapters, and Task 10 owns them.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/morph/MorphExperience.test.ts`
Expected: FAIL — the component takes no children and renders a custom cursor.

- [ ] **Step 3: Implement**

1. The component takes `children` and renders them inside a root `<div>` that also holds the canvas. The canvas sits behind the content (`position: fixed`, **negative** z-index) and fades in.

   **The canvas takes a negative z-index, not a low positive one** (correction, 2026-11-24). The prototype's `z-0` is wrong for the real page. The canvas is **opaque** — `alpha: false` and `setClearColor(PAPER, 1)` (`components/morph/stage.ts:558-560`), with `PAPER = "#f8ecdf"` (`stage.ts:552`), the same value as `--color-paper` (`app/globals.css:9`) — so it paints a solid paper sheet, not a transparent overlay. The page's content does not sit above a `z-0` canvas: `.opening` is `position: relative` with `z-index: auto` (`app/globals.css:508`), which creates **no** stacking context, so its text paints in the in-flow steps, and `SiteFooter` is static (`components/SiteFooter.tsx:22`). A `position: fixed; z-index: 0` canvas paints in the root stacking context's *positioned-descendants* step, **after** the in-flow text — it would cover every word of the site.

   So: the canvas is `fixed inset-0` with a **negative** z-index (`-z-10`). It then paints above the page's paper background (`body { background: var(--color-paper) }`, `app/globals.css:55-56`, which propagates to the root canvas and is painted first) and below every word. Two conditions go with it: the root `<div>` must keep `position: relative` with **no** z-index (a z-index there would trap the canvas inside it and it would cover the footer), and nothing else needs a z-index — `SiteHeader` (`sticky top-0 z-40`, `components/SiteHeader.tsx:17`), the check-in (`position: fixed; z-index: 50`, `app/globals.css:887-891`) and the paper grain (`z-index: 60`, `app/globals.css:2371`) are already above it. The riso plates (deleted in Task 11, still present here) are `absolute inset-0` with `mix-blend-mode: multiply` — positioned, so they paint above the canvas and still blend with the swarm behind them.
2. **Delete the custom cursor** — the block at `:182-197`, the element at `:210` (`<div ref={cursorRef} className="mx-cursor" />`), the `cursorRef` at `:67`, and the `.mx-cursor` rules in `morph.css` (`:58-86`). The cursor is now the swarm's response to the pointer.
3. **Delete the letter-by-letter reveal** — the `Letters` component at `:51-62` and the stagger at `:148` (and its exit twin at `:154`). The reveal is the Awwwards cliché the spec rejects.
4. **Delete the running head and the scene nav.** The header at `:212-220` is a `fixed inset-x-0 top-0 z-30` head (the name and a "Let's talk" mailto), and `app/page.tsx:20` already renders `<SiteHeader />` — after the rewrite there would be two overlapping fixed z-30 heads. The "Where you are" nav at `:222-232` is built on `SCENES` and the `active` state, so it goes with them (and with the `active` state at `:68` and the `setActive` call at `:126`). Check `morph.css` for rules that belonged to them: it has none today — both are Tailwind utilities — while the `.mx-cursor` rules do go, with the cursor (above).

   **`SITE_CONFIG` goes with the head.** The import at `:10` is used only by the header (`:215-216`), the hero's "Full-stack & AI engineer · Indore, India" line (`:239`) and the close's mailto/resume/socials (`:307-315`). Once the head and the sections go, the import is unused — and `@typescript-eslint/no-unused-vars` is a **warning** in `eslint-config-next`'s TypeScript config, so `eslint .` still exits 0 and the stale import would survive the lint gate silently. Remove it. The `useState` import goes with the nav's `active` state, and `fmt` (`:49`) with the stat counter.

   `morph.css` keeps everything except the `.mx-cursor` rules: `.mx-title`, `.mx-tagline`, `.mx-line`, `.mx-statnum` and `.mx-scroll-cue` are the scene's own type, and Task 10 re-uses them for the flagship chapters.
5. **The component stops rendering the sections.** Today `MorphExperience` renders the canvas *and* the six `<section data-scene>` blocks (`:235`, `:260-291`, `:294`). In the new page the sections belong to `Path`/`PathOrder` (Task 10), the opening (Task 9) and the ending, because a role re-orders them in the DOM and the swarm has to follow. The component keeps the observer and keeps the **live re-query** (see the correction above — `sceneSections()` at `:93`, called from `measure()` at `:101`; do not reintroduce a captured array).

   **The hero's reveal goes with it, and it has to.** `:160` does
   `const hero = root.querySelector<HTMLElement>("[data-scene='hero']")!;` and
   `:161` then reads `hero.querySelectorAll(...)`. The opening's
   `data-scene="hero"` arrives in **Task 9** — so at Task 8's own commit that
   query returns `null`, the `!` lies, and `:161` throws a `TypeError` inside the
   async IIFE (`:79-180`), which has **no `.catch()`**: `ScrollTrigger.refresh()`
   (`:179`) never runs and the page's scroll never drives the swarm. It is also a
   `!` on a nullable value, which plan:21 forbids.

   So the whole hero block (`:159-167` — the words rising in and the hero copy
   leaving on scroll) goes with the sections it animated. **The rewritten
   component must not assume any `[data-scene]` section exists at all**: at Task
   8's commit there is one (the ending's), at Task 9's there are two, and at
   Task 10's there are six. Anything that assumes six is a bug in Task 8.

   The same applies to the close's reveal (`:169-177`): it is driven by
   `root.querySelector("[data-scene='close']")!` (`:170`), and the ending's marker
   is added by **this** task, so it may or may not be there yet — query it, and
   skip the block if it is not.

   **The ScrollTrigger `refresh` listener must be removed on cleanup** (correction, 2026-11-24). `:115` calls
   `ScrollTrigger.addEventListener("refresh", measure)` **outside** the `ctx.add(() => {…})` block that starts at `:117`.
   gsap's context tracks the animations and ScrollTriggers created inside it; it does not track global event listeners.
   `ScrollTrigger.addEventListener` pushes onto a module-level array (`node_modules/gsap/ScrollTrigger.js:2291-2294`) with a
   matching `ScrollTrigger.removeEventListener` (`:2296-2300`) that nothing calls. So on unmount the listener survives, holding
   a closure over a disposed stage, and every later refresh calls `measure()` on it. Under React's StrictMode (the development
   default) the effect mounts, unmounts and mounts again — two listeners and two WebGL contexts where one is wanted. The cleanup
   (`:199-204`) must call `ScrollTrigger.removeEventListener("refresh", measure)`.
6. `app/page.tsx` mounts it once, around the page's content:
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
7. The prototype's local `SCENES` array (`:18-47`) must not stay a private copy of the site's words. Move it into `lib/copy.ts` so there is one copy of the site's copy, and export it as `SCENES` — an array of `{ id, name, line, stat, href }` — because Task 10's test reads the scene's own copy from there. The `Scene` type (`:16`) and the `Stat` type (`:15`) move with it.

   **Where each field comes from** (correction, 2026-11-24 — the rule is one fact, one place):

   | Field | Source |
   |---|---|
   | `id` | the flagship's slug — `"8x"`, `"downbeat"`, `"oss-scout"`, `"doomscroller"` |
   | `name` | `CASE_STUDIES[].name` (`lib/caseStudies.ts:49, 122, 173, 232`) — brand casing is deliberate; do not re-type it |
   | `line` | the diagram's **caption** — `EIGHTX_DIAGRAM.caption` (`lib/config.ts:359`) and `PROJECTS[i].diagram.caption` (`lib/config.ts:137, 161, 183`) |
   | `href` | `caseStudyPath(slug)` (`lib/caseStudies.ts:282`) → `/work/<slug>` |
   | `stat` | written in `lib/copy.ts`, with the number traced to a source (below) |

   **The scene's one line is the diagram's caption**, not a line from `lib/chapterCopy.ts`. The scene *is* the architecture — that is the whole concept — and the caption is the one line the site already writes about that architecture, in the same object as the diagram the swarm draws, so the scene's text and the swarm's geometry cannot drift apart. It also agrees with the chapter's own framing in the same words: Downbeat's caption "3 on-device models · nothing uploaded" beside the founder's headline "Three models. *Zero uploads.*"; OSS-Scout's "failing test first · claims re-verified" beside the engineer's "Failing test *first.*" The prototype's invented lines ("Song in. Music video out. Nothing leaves your browser.", "Hired out of a trial. Handed the whole support platform.") had no such source and are dropped.

   **The four numbers all trace** — every number on this site has a source:

   | Scene | Number and label | Traces to |
   |---|---|---|
   | 8x | `273` · "merged PRs in 23 days" | `lib/config.ts:43-44` (`EXPERIENCE_DATA[0].metrics`); `lib/chapterCopy.ts:38`; `lib/caseStudies.ts:59` |
   | Downbeat | `~3` `s` · "to find every beat" | `lib/caseStudies.ts:139` — "in about 3 seconds (2.5 to 3.2 s for a 3 to 3.5 minute song)" |
   | OSS-Scout | `OWASP` · "merged upstream" | `lib/config.ts:178` — "Its PRs have gone to OWASP … and the first is merged at OWASP." |
   | Doomscroller | `1,100` `+` · "automated tests" | `lib/config.ts:156` — "1,100+ tests" |

   The prototype's shape for these is `{ to, prefix?, suffix?, text?, label }`: `text` is the string form (`"OWASP"`), `prefix`/`suffix` wrap a number (`"~"`, `" s"`, `"+"`), and `to` is `0` when `text` carries the number.

   `lib/copy.ts` may import `lib/config.ts` and `lib/caseStudies.ts`: there is no cycle — `lib/config.ts` imports only `type { Diagram }` from `lib/schematic.ts`, `lib/caseStudies.ts` imports only config and roles, and neither imports `lib/copy.ts`.
8. The three parts of the page mark their scene sections, and between them they make the six the stage expects: the opening marks `data-scene="hero"` (Task 9), the path's four flagship sections mark their own ids (Task 10), and the ending marks `data-scene="close"`. Add the ending's marker in `components/ending/Ending.tsx:17` in this task, since the close scene is defined here — **without it the stage finds only five `[data-scene]` sections**.

   *The scene's copy becoming real text wherever the section lives — the chapter title, the one line, the number, the label and a link to the case study — is Task 10's work, not this task's.*

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/morph/MorphExperience.test.ts` then `npx vitest run`
Expected: PASS.

Also run, one at a time: `npm run lint`, `npx tsc --noEmit`, `npm run build`. All three must exit 0. `tsc` is a real gate here: the plan forbids `any`, `@ts-ignore`, `@ts-expect-error` and non-null assertions on nullable values, and the compiler is the only thing that enforces it.

- [ ] **Step 5: Verify in the browser**

**This is not optional.** The canvas covers the page if the stacking is wrong, and nothing in the test suite can see that.

Run the dev server, then drive headless Chrome with the scripts already in `.superpowers/sdd/2026-11-22-architecture-is-the-animation/` — `scenes.mjs` loads the page over CDP and writes a PNG per scene, `png.mjs` is a dependency-free PNG decoder for reading pixels back. The Chrome invocation that has already worked here:

```
chrome --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --remote-debugging-port=9223 --window-size=1440,900
```

What to confirm: **the page's words are visible** (a screenshot of `/` showing the opening's copy and the chapter text — if the canvas is over them the page is a sheet of paper with a swarm on it, which is the failure this step exists to catch); the swarm is there, with no console errors; the ending's close is found. One machine constraint: the page runs on SwiftShader, so it draws at a few frames per second. That is the renderer, not the site.

**If Chrome cannot run on this machine**, say so plainly in the report and mark this step **NOT DONE**. Do not silently skip it, and do not claim you saw something you did not see.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add components/morph/MorphExperience.tsx components/morph/MorphExperience.test.ts components/morph/morph.css components/ending/Ending.tsx lib/copy.ts app/page.tsx
git commit -m "feat(morph): the scene is the claim, not a picture of one"
```

**`git add` names every file the task touches** — including `app/page.tsx` (the stage is mounted there). `app/proto/page.tsx` is **not** in the list: it is not touched (the component has no role dependency).

---

## Task 9: The opening holds the name

**Files:**
- Modify: `components/opening/Opening.tsx` (the host goes, and its `rules` imports with it; the `greeting` prop goes with it)
- Modify: `components/opening/OpeningFlow.tsx:7` (the `lockPageScroll` import), `:11` (the `greetingFor` import), `:44` (the `visitor` in the `useRole()` destructure), `:59` (the lock call), `:85` (the greeting)
- Modify: `app/globals.css` — the opening's host rules and its two-column sheet (see Step 3.5)
- Modify: `lib/copy.ts:65-71` (the `HOST_LINES` export) and `lib/copy.test.ts:78-90,301-306` (its tests)
- Create: `components/opening/opening.test.ts`
- Delete: `components/opening/rules.ts` and `components/opening/rules.test.ts`

**Interfaces:**
- Consumes: Task 8's `MorphExperience`.
- Produces: no new exported names; the opening's behaviour changes in one way — the character no longer greets, and the check-in no longer locks the scroll.

- [ ] **Step 1: Write the failing test**

Create `components/opening/opening.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The scroll lock is applied by a call, not by a flag, so the honest assertion
// in a node environment is that the call is not there.
const flow = readFileSync(join(process.cwd(), "components/opening/OpeningFlow.tsx"), "utf8");

describe("the opening", () => {
  test("the page is scrollable before the check-in is answered", () => {
    expect(flow).not.toContain("lockPageScroll");
  });
});
```

**There is no flag to assert.** `components/opening/rules.ts` has no `rules()`
function, and this task does not add one: a boolean nothing reads is not a
behaviour, and asserting it would be asserting a constant.

**The eight existing tests in `components/opening/rules.test.ts` are not
replaced by this block — they are deleted with `rules.ts` itself** (Step 3).
This block is *added*, in a file of its own.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/opening/opening.test.ts`
Expected: FAIL — `OpeningFlow.tsx` still imports and calls `lockPageScroll`.

- [ ] **Step 3: Implement**

1. `components/opening/OpeningFlow.tsx`: delete the `lockPageScroll` import (`:7`) and the call at `:59` (`useEffect(() => (open ? lockPageScroll() : undefined), [open]);`). The page is scrollable from the first paint; the check-in is offered, not imposed.
2. The opening's section carries `data-scene="hero"`, so the page's single swarm stage (Task 8) treats it as the name scene. **The opening does not mount a canvas** — the one stage lives in `app/page.tsx`.
3. The opening renders the name held by the swarm, with the site's headline beneath it.
4. **The character host does not appear in the opening.** Remove it from `Opening.tsx` — it stays in the check-in and the ending (spec:198-200) — and take its `rules` imports with it (`Opening.tsx:14`). That import line goes entirely: `BUBBLE_AFTER_HOST_MS`, `bubbleLine`, `entranceClock` and the `Greeting` type are all the host's.
   `OpeningFlow.tsx:85` no longer computes a greeting: drop the `greetingFor` import at `:11` and the `greeting` prop.
   **And rewrite the comment at `Opening.tsx:29`**, which names `rules.ts` and `greetingFor` — the module this task deletes. A comment that points at a file that no longer exists is how the next reader goes looking for it.
5. **`OpeningFlow.tsx:44` destructures `visitor` only for `greetingFor`.** With that gone, `visitor` is unused — destructure `admitted` alone (`const { admitted } = useRole();`), or `npm run lint` reports an unused binding. (`@typescript-eslint/no-unused-vars` is a *warning* in `eslint-config-next`'s TypeScript config, so `eslint .` still exits 0 — which is exactly why it has to be caught here rather than by the lint step.)
6. **The returning visitor's early finish goes with the greeting, and nothing is lost.** `Opening.tsx:98-101` fired `finish()` at once for a returning visitor. That branch was already unobservable, and the plan says why rather than dropping it quietly:
   - a returning visitor is `admitted` in the **same commit** that sets `visitor` (`RoleProvider.tsx:67` sets `{ visitor: v, admitted: true }` together), so `OpeningFlow.tsx:57`'s `open` was already false for them, with or without the early `finish()`;
   - the early `finish()`'s only other effect is `data-opening` (`Opening.tsx:229`), and **nothing reads `data-opening`** — the whole repository has exactly one occurrence of the string, the one that sets it.

   So the branch, the `returning` variable and the `greeting.kind === "returning"` check all go, and the page behaves exactly as before.
7. **`lib/copy.ts`'s `HOST_LINES` goes too.** Its only consumer was `bubbleLine` (`rules.ts:50-52`); the check-in speaks through `CHECKIN_PROMPTS` and the ending through `ENDING_LINES`, and both keep their host (spec:198-200). So `HOST_LINES` (`lib/copy.ts:65-71`) and its tests are deleted with it — **six assertions in five test cases**, naming the three strings that are removed: `"Hey, I'm Sarthak. Before the tour: who's visiting?"`, `"Welcome back, {name}."` and `"Good to meet you, {name}. The tour starts below."` (`HOST_LINES.returning` and `.met` are functions of the first name, so the strings are the two templates).
   - `describe("HOST_LINES")` (`lib/copy.test.ts:78-90`) — **gone**, three tests.
   - `describe("HOST_LINES and the 8x number")` (`lib/copy.test.ts:301-306`) — **gone**, one test. (Its claim still holds about the copy that remains: `OPENING_COPY`'s own "no 273" check at `:103` stays.)
   - `lib/copy.test.ts:104` — the second assertion of the OPENING_COPY test *"keeps the 8x PR count out of the opening"* goes; the test and its first assertion (`:103`) stay. **Do not delete the test**: `OPENING_COPY` is still copy that must not carry 273.

   **Every other copy in `lib/copy.ts` stays**, including `CHECKIN_PROMPTS` and `ENDING_LINES`.
8. **`app/globals.css` loses the host's rules, and the sheet loses its second column.** With the host gone, `.opening-body` has one child, and the grid that seated him beside the copy now reserves a column for nobody. The changes:
   - **Delete** `.opening-host` (`:612-619`, and its two overrides at `:670-672` and `:700-702`), `.opening-figure` (`:622-627`, `:715-717`, `:721-723`, `:785-787`), `.opening-bubble` (`:630-637`, `:674-676`), `.opening-bubble-in` (`:789-792`), `@keyframes opening-host-in` (`:828-841`) and `@keyframes opening-bubble-in` (`:842-852`).
   - **Keep** `--ground` on `.opening-body` (`:538`) — the scroll cue shares it (`.opening-cue`'s `bottom` is the same `clamp`, and `.opening-copy`'s landscape padding at `:705-707` is `calc(var(--ground) + 18px)`). The cue stays. **But rewrite its comment**: it reads *"he stands this far up, level with the scroll cue"*, and there is no longer a he. The value stays; the sentence does not.
   - **Keep** `.opening-host`'s comment above it? No — it goes with the rule.
   - **The intro/scrub comment at `:503-504` changes**: `intro: .mask-line-inner, .opening-in, .opening-figure, .opening-bubble-in` becomes `intro: .mask-line-inner, .opening-in`. Those two entries named the host's two CSS entrances, and both entrances are gone.
   - **`.opening-body`'s grid becomes one column.** The `@media (min-width: 1024px)` block (`:658-677`) sets `grid-template-columns: minmax(0, 1fr) clamp(300px, 24vw, 380px)` — two columns for copy and host. Delete that `grid-template-columns` (and `column-gap`, which only separated them); the copy then spans the sheet. The headline's size does not change: `.opening-title`'s `font-size` is `min(19.2cqi, 19.5svh, 210px)`, and the `svh` term already bound on a desktop (210px), so a wider `cqi` changes nothing there. The same goes for the landscape block at `:692-708`: drop its `grid-template-columns` and `column-gap`, keep `.opening-copy`'s `padding-bottom`.
   - **`.opening-body` keeps its two rows?** No — with one child, `grid-template-rows: auto minmax(0, 1fr)` would put the copy in the `auto` row and leave the `1fr` row empty. Make it `grid-template-rows: minmax(0, 1fr)` **with `align-items: end`**, so the copy sits at the foot of the sheet, under the swarm's name, with the cue below it.

     **`align-items`, not `align-content`.** With a single `minmax(0, 1fr)` row the row already fills the container, so `align-content` has nothing to distribute and is a **no-op** — the copy would stretch to the top of the sheet, which is the opposite of what this task wants. `align-items` is the property that aligns the item *within* its row, and it is what the desktop block (`:663`) and the landscape block (`:697`) already use. The base rule at `:537-545` has **no `align-items` at all**, so it must gain one.

     **The copy needs room for the cue**: give `.opening-copy` a `padding-bottom` that clears the cue at every width (`clamp(44px, 7svh, 64px)`), because the cue is `position: absolute` at the sheet's bottom-left and the copy is now above it.

   **This layout is a decision, and this is the decision:** the swarm's name takes the upper half of the sheet, the DOM headline and proof sit at its foot, and the scroll cue stays at the bottom-left under them. Nothing else about the opening moves.

**`rules.ts` goes with the host.** `greetingFor`, `bubbleLine` and `entranceClock` are used only by the opening's host (`OpeningFlow.tsx:11,85` and `Opening.tsx:14,117,253`), and `BUBBLE_AFTER_HOST_MS` and `HOST_IN_DELAY_MS` only by that host's entrance. With the host gone, `components/opening/rules.ts` has **no production consumer at all**, so both `rules.ts` and `rules.test.ts` are deleted — **the ten tests** go with the code they test, out loud, not silently.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/opening/` then `npx vitest run`
Expected: PASS. **The count falls by thirteen, and only by thirteen.** The branch carries **575 tests across 38 files** after Task 6; this task removes `rules.test.ts`'s **ten** tests and `HOST_LINES`'s **four**, and adds `opening.test.ts`'s **one**:

- `components/opening/rules.test.ts` — **ten** `it(` blocks, all of which test the host's greeting, its bubble and its entrance. They go with the code they test.
- `lib/copy.test.ts` — `describe("HOST_LINES")` (`:78-90`, three tests) and `describe("HOST_LINES and the 8x number")` (`:301-306`, one test). Four tests, six assertions. The second assertion of the OPENING_COPY test at `:104` goes too, but that test stays.

575 − 10 − 4 + 1 = **562 across 38 files**. If the count falls by more, something else was deleted by accident — find it before committing.

- [ ] **Step 5: Lint and commit**

```bash
npm run lint
git add components/opening/ app/globals.css lib/copy.ts lib/copy.test.ts
git commit -m "feat(opening): the name, held by the swarm"
```

**`git add` names every file the task touches.** `git add components/opening/` alone would leave `app/globals.css` and the two copy files behind, and the next task would find a half-applied opening.

---

## Task 10: The flagship chapters become swarm scenes

**Files:**
- Modify: `components/chapters/Path.tsx:5-8` (the four plate imports), `:26-42` (the `SCENES` map)
- Modify: `components/chapters/PathOrder.tsx:73-78` (the `data-scene` on the `<section>`)
- Modify: `components/chapters/Flagship.tsx:60-75` (8x's `how`), `:92-99` (the props), `:137-139` (the scene slot)
- Modify: `components/chapters/HowItWorks.tsx`
- Create: `components/chapters/Flagship.test.ts`

**Interfaces:**
- Consumes: Task 8's `SCENES` in `lib/copy.ts`, Task 3's `EIGHTX_DIAGRAM`.
- Produces: no new exported names.

- [ ] **Step 1: Write the failing test**

Create `components/chapters/Flagship.test.ts` — **`.test.ts`, not `.test.tsx`**:
`vitest.config.ts:7` collects only `**/*.test.ts`, so a `.tsx` test file is
never run at all. Use `createElement` from `react` plus `renderToStaticMarkup`
from `react-dom/server` — no JSX, no jsdom, no config change.

The render must be wrapped in `RoleProvider`: `Flagship` renders `ChapterNo`,
the `RoleCopy` islands and `HowItWorks`, all of which call `useRole()`, and
`useRole()` throws `"useRole() must be used inside <RoleProvider>"`
(`components/role/RoleProvider.tsx:102`).

**`<Flagship id="8x" />` — there is no `role` prop.** `Flagship` takes
`{ id: FlagshipId; scene?: ReactNode }` (`components/chapters/Flagship.tsx:92-99`),
and the role is read, not passed: `RoleProvider` already wraps the page, and
adding a `role` prop would give the site a second source of truth for it.

```ts
import { describe, expect, test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import RoleProvider from "@/components/role/RoleProvider";
import { EIGHTX_DIAGRAM } from "@/lib/config";
import { SCENES } from "@/lib/copy";
import Flagship from "./Flagship";

const render = (id: "8x" | "downbeat" | "oss-scout" | "doomscroller") =>
  renderToStaticMarkup(createElement(RoleProvider, null, createElement(Flagship, { id })));

const sceneFor = (id: string) => SCENES.find((s) => s.id === id)!;

describe("Flagship", () => {
  test("the 8x scene renders the agent graph's steps as text", () => {
    const html = render("8x");
    const nodes = "nodes" in EIGHTX_DIAGRAM ? EIGHTX_DIAGRAM.nodes : [];
    for (const n of nodes) expect(html).toContain(n.label);
  });

  test("a flagship scene carries the scene's own copy in the markup", () => {
    // The scene's own words, read from lib/copy.ts — not the chapter's framing,
    // which is already in the DOM. Downbeat has no metrics of its own in the
    // chapter, so this can only be true if the scene's copy reached the DOM.
    const html = render("downbeat");
    const scene = sceneFor("downbeat");
    expect(html).toContain(scene.stat.label);
  });

  test("the claims are in the server's markup, not painted on after mount", () => {
    // a visitor without WebGL, with reduced motion, or on a screen reader
    // gets exactly what everyone else gets
    const html = render("8x");
    const scene = sceneFor("8x");
    expect(html).toContain(scene.stat.label);
    expect(html).toMatch(new RegExp(`href="${scene.href}"`));
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/chapters/Flagship.test.ts`
Expected: FAIL — 8x has no diagram, and no scene copy is rendered.

- [ ] **Step 3: Implement**

1. **The `data-scene` goes on the `<section>`.** The sections are rendered by `components/chapters/PathOrder.tsx:73-78` — not by `Flagship.tsx` and not by `Path.tsx` — so that is where the attribute belongs:
   ```tsx
   <section
     id={id}
     data-chapter={id}
     data-scene={isFlagship(id) ? id : undefined}
     ...
   >
   ```
   The stage measures whatever matches `[data-scene]` as `offsetTop + offsetHeight`
   (`MorphExperience.tsx:95`), so an inner element would be measured instead of
   the section. `isFlagship` is exported from `@/lib/roles`.
2. **`Flagship` renders the scene's copy itself** — the title, the one line, the number, the label and a link to the case study — in the slot the plate used to fill (`:137-139`). The scene's copy comes from `lib/copy.ts` (Task 8) and the chapter's role framing from `lib/chapterCopy.ts`; the two must say the same thing, and the scene's numbers are the project's real numbers.
3. The `scene` prop (`:92-99`) held the plate; with the plates gone it goes, and with it `Path.tsx`'s `SCENES` map (`:26-42`) and the four plate imports (`:5-8`). **Task 11's prerequisite:** the plates' imports must already be gone before `components/three/` is deleted.
4. In `Flagship.tsx`, the 8x branch (`:60-75`, which reads `EXPERIENCE_DATA[0]`) gains its diagram from `EIGHTX_DIAGRAM` — and not merely a `diagram`: 8x's `how` object is `{ paragraphs: [], list: internals }` (`:73`), with **no `steps` key**, so `Steps` never renders. It must gain
   ```ts
   how: { paragraphs: [], list: internals, steps: stepsOf(EIGHTX_DIAGRAM), caption: EIGHTX_DIAGRAM.caption },
   ```
   The other three already get `steps: stepsOf(p.diagram)` and `caption: p.diagram.caption` (`:88`).
5. **The scene's text is in the DOM, not only in the canvas.** Every claim, every number and the case-study link are real HTML.
6. **`Path` does not mount a canvas** — the one stage lives in `app/page.tsx`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/chapters/Flagship.test.ts` then `npx vitest run`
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
- Delete: `components/three/` in full — 28 files: `SceneCanvas.tsx`, `pipeline.ts`, `handround.ts`, `lease.ts`, `webgl.ts`, `Plate.tsx`, and `components/three/scenes/` (18 files, 2,586 lines). **Eight of them are test files, carrying 116 tests** (measured 2026-11-25).
- Delete: `app/proto/page.tsx`
- Modify: `components/chapters/Path.tsx:5-8` (the four plate imports), `:26-42` (the `SCENES` map)
- Modify: `app/globals.css` — the plate styles
- Modify: `components/morph/shapes.ts` — the five old icon shapes, and the helpers only they used

**Prerequisite — Task 10.** Task 10 replaces `Path.tsx`'s `SCENES` map's plate
components with the swarm, and removes the four plate imports at `Path.tsx:5-8`
(`DoomscrollerPlate`, `DownbeatPlate`, `InboxPlate`, `OssScoutPlate`). **By the
time this task runs, those imports must already be gone** — otherwise
`git rm -r components/three` leaves a dangling import and the build breaks.

**Prerequisite — Task 7.** Task 7 rewrites `stage.ts` to build its six shapes
from `sceneShapes` (`components/morph/scenes.ts`) instead of importing the old
icon shapes. **By the time this task runs, `stage.ts` must no longer import
`inboxShape`, `vinylShape`, `magnifierShape`, `phonesShape` or `galaxyShape`** —
they are the plates' own drawings, in particle form, and the swarm draws the
*architectures* now. Step 4 deletes them.

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Verify nothing references the plates**

Run: `grep -rn "components/three\|from \"@/components/three" --include=*.ts --include=*.tsx --exclude-dir=node_modules --exclude-dir=.next .`
Expected: no hits outside `components/three/` itself. (The `--exclude-dir`
flags matter: without them the grep scans the whole tree, `node_modules`
included.)

**The only production importer is `components/chapters/Path.tsx:5-8`** — verified
2026-11-25. `components/work-index/SchematicCard.tsx` does **not** reference a
plate, so it is not a file this task touches; do not edit it.

- [ ] **Step 2: Delete the files**

```bash
git rm -r components/three app/proto
```

- [ ] **Step 3: Remove the plate styles**

Delete the plate-specific rules from `app/globals.css`. **There are no plate
classes in `globals.css`** — the plates styled themselves with Tailwind
utilities, so there is nothing to delete by class name. **Do not touch
`.preload-plate*` or `.halftone`**: `.preload-plate` (`app/globals.css:442-445`),
`.preload-plate-orange` (`:447-451`) and `.preload-plate-blue` (`:453-457`) are
live styles of `components/print/Preload.tsx:18-19`, and `.halftone` (`:327`) is
used by the live `components/chapters/Flagship.tsx:255,259`.

**Keep** the type tokens, the colour tokens and the print styles.

- [ ] **Step 4: Delete the old icon shapes**

`components/morph/shapes.ts` still holds the five drawings that the plates
were: `inboxShape` (8x), `vinylShape` (Downbeat), `magnifierShape` (OSS-Scout),
`phonesShape` (Doomscroller) and `galaxyShape` (the close). Since Task 7, the
stage builds its six shapes from `sceneShapes` — the name and the four
*architectures* — and none of these five is called any more.

Delete: `inboxShape`, `vinylShape`, `magnifierShape`, `phonesShape`,
`galaxyShape`, and the module-private helpers only they used — `roundRectEdge`,
`roundRectFill`, `rot2`, `tilt`, `turned` and `TAU`. (`TAU` is used only by
`roundRectEdge` and the five shapes; `build`, `Part`, `Rng`, `seeded`, the
`Shape` type and `textShape` all stay — `textShape` is the name's shape, and
`arch.ts` imports `seeded` and the `Shape` type from here.)

**Update the file's header comment.** It opens *"The forms the particle field
takes, one per scene"* and describes shapes "drawn about 6 wide and 5 tall" —
the old plates' proportions. The file now holds the name's shape and the
primitives it is built from. Say what the file actually is.

**One house-rule violation in this file, fixed here because this task already
edits it.** `shapes.ts:119` reads
`const ctx = canvas.getContext("2d", { willReadFrequently: true })!;` — a
non-null assertion on a value that can be null, which plan:21 forbids.
`getContext` returns `null` when the context cannot be created, and the caller
would then fail with "cannot read properties of null" instead of saying what
went wrong. Replace it with a guard that throws a message naming the problem:

```ts
const ctx = canvas.getContext("2d", { willReadFrequently: true });
if (!ctx) throw new Error("textShape: no 2d context — the canvas could not give one");
```

(`textShape` is the only thing that needs a canvas, and it is the only caller.
Task 6's test stubs a canvas with `vi.stubGlobal("document", …)`; the stub
always returns a context, so the guard never fires in the suite.)

- [ ] **Step 5: Run the tests and the build**

Run: `npx vitest run` then `npm run build`
Expected: all tests pass; the build succeeds with no unresolved import.

**The count falls by 116, and only by 116.** `components/three` carries eight
test files — `handround.test.ts`, `lease.test.ts`, `webgl.test.ts`, and
`scenes/{inbox,magnifier,math,phones,waveform}.layout.test.ts` — with 116 tests
between them (measured 2026-11-25). They go with the code they test. This is a
real loss of coverage, and the plan says so rather than letting the number
move quietly: **every one of those 116 tests covers a plate's own drawing or a
WebGL lease that the branch no longer has**, and their replacements are the
swarm's own tests — `arch.test.ts` (Task 4) for the architectures and
`force.test.ts` (Task 5) for the field.

Nothing else changes the count. If it falls by more, find out why before
committing.

- [ ] **Step 6: Lint and commit**

```bash
npm run lint
git add -A
git commit -m "chore: delete the printed plates and their scaffolding"
```

---

## Task 12: The check-in becomes a card

**Files:**
- Create: `components/checkin/CheckInShell.tsx`
- Create: `components/checkin/CheckInShell.test.ts`
- Modify: `components/checkin/CheckIn.tsx:224-229` (the portal root and the dialog attributes), `:119` (the inert call), `:54-60` (the props)
- Modify: `app/globals.css` — the check-in's styles become a corner card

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
  export default function CheckInShell(props: CheckInShellProps): React.ReactElement;
  ```

  `React.ReactElement`, not `JSX.Element`: `@types/react` 19.2.14 keeps the `JSX` namespace inside `declare namespace React` and declares no global `JSX`, so under `strict` a `JSX.Element` return type is *"Cannot find namespace 'JSX'"* and the build fails.

  `CheckIn` keeps its props `{ onCheckedIn, onClose }` and renders `CheckInShell` inside its portal.

- [ ] **Step 1: Write the failing test**

`CheckIn` renders through a portal, so `renderToStaticMarkup` cannot see it. Split the **shell** out — that is the part with the decisions in it — and test the shell.

Create `components/checkin/CheckInShell.test.ts` — **`.test.ts`, not `.test.tsx`**: `vitest.config.ts:7` collects only `**/*.test.ts`, so a `.tsx` test file is never run at all. Use `React.createElement` — no JSX, no jsdom, no config change.

**The dialog attributes live on the portal root**, at
`components/checkin/CheckIn.tsx:227-228` — not on the shell. A test that renders
only the shell never reaches them, so it cannot fail for the condition it names.
The test therefore asserts the shell *and* reads the portal root's source:

```ts
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CheckInShell from "./CheckInShell";

// `role="dialog"` and `aria-modal="true"` are on the portal root, in CheckIn.tsx
// (`:227-228`), and a portal cannot be server-rendered — so the shell is
// rendered and the portal root is read.
const checkin = readFileSync(join(process.cwd(), "components/checkin/CheckIn.tsx"), "utf8");

const html = renderToStaticMarkup(
  createElement(CheckInShell, { titleId: "t", onClose: () => {} }, createElement("form")),
);

describe("CheckInShell", () => {
  test("it is a dismissible card, not a modal dialog", () => {
    expect(html).not.toContain('aria-modal="true"');
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain("checkin-card");
  });

  test("the portal root is not a dialog either", () => {
    expect(checkin).not.toContain('role="dialog"');
    expect(checkin).not.toContain('aria-modal="true"');
  });

  test("it can be closed without answering", () => {
    expect(html).toContain("checkin-close");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/checkin/CheckInShell.test.ts`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Implement**

1. Create `components/checkin/CheckInShell.tsx`: a card container with the title, the children, and a close button (`checkin-close`). **No `aria-modal`, no `role="dialog"`, no focus trap** — it is a card on the page, so the visitor can scroll past it, tab past it, and close it with `Escape`.
2. `CheckIn.tsx` renders `CheckInShell` inside its existing portal, and drops the `inertOutside(...)` call (`:119`). The portal itself stays — a card still needs to escape the chapter's stacking context. **The portal root loses `role="dialog"` and `aria-modal="true"`** (`:227-228`) — they are what make the check-in a modal, and a card is not a modal.
3. **The card must never sit over the page's own controls.** It never sits over the header's role switcher (the header is at the top; the card is at the bottom). For the closing contact block, the mechanism is explicit: **the card is dismissed when the `#contact` section enters the viewport** — an `IntersectionObserver` on `#contact`, which calls `onClose()`. *The ending's own layout does not reserve the space: `.ending-body` (`app/globals.css:1958`) is a two-column grid with the DM form in the right column, and nothing in it reserves room for a card. With the scroll lock gone (Task 9) the reader can scroll to the ending with the card open, so the card has to leave on its own.*
4. **The CSS scope — all of it.** A corner card means rewriting: `.checkin` (`:887-893` — `position: fixed; inset: var(--header-h) 0 0 0; z-index: 50; background: var(--color-paper)`, a full-screen opaque overlay), `.checkin-scroll` (`:895-899`), `.checkin-sheet` (`:901-906`, and its `grid-template-rows` at `:904`), `.checkin-body` (`:921-933`, a two-column grid with `--host-h` / `--fig-w`, and its `grid-template-columns` at `:925`), and the desktop layout block at `:967-972` (inside `@media (min-width: 1024px)`).
5. `scrollLock.ts` is **not modified and not deleted** — `components/Terminal.tsx:20` still imports `inertOutside` and `lockPageScroll`. The check-in never called the lock: the caller was `components/opening/OpeningFlow.tsx:59`, removed in Task 9.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run components/checkin/` then `npx vitest run`
Expected: PASS — including the existing `scrollLock.test.ts` (14 tests) and `conversation.test.ts` (24 tests), which must not change.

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
import { CHAPTER_ORDER, ROLES } from "./roles";

describe("CHAPTER_COPY hooks are one sentence", () => {
  test("no hook runs past 30 words", () => {
    for (const id of CHAPTER_ORDER.explorer) {
      for (const role of ROLES.map((r) => r.id)) {
        const hook = CHAPTER_COPY[id][role].hook;
        const words = hook.trim().split(/\s+/).length;
        expect(words).toBeLessThanOrEqual(30);
      }
    }
  });

  test("no hook contains a full stop in the middle", () => {
    for (const id of CHAPTER_ORDER.explorer) {
      for (const role of ROLES.map((r) => r.id)) {
        const hook = CHAPTER_COPY[id][role].hook;
        // a sentence, not a raw full stop: "0.85", "2.2M" and "B.Tech" are
        // claims, not sentences, and must not be edited to satisfy this
        expect((hook.match(/[.!?](?=\s|$)/g) ?? []).length).toBeLessThanOrEqual(1);
      }
    }
  });
});
```

**`CHAPTER_ORDER.explorer`, not `CHAPTER_ORDER`.** `lib/roles.ts:12` is
`export const CHAPTER_ORDER: Record<Role, ChapterId[]>` — iterating the record
yields its four *values*, so `id` would be a `ChapterId[]`, and
`CHAPTER_COPY[id]` would be a type error and a runtime `TypeError`. The
explorer's list is all seven chapters, and it is the idiom already used at
`lib/copy.test.ts:111`.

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
- Modify: `lib/schematic.ts:108` (`TextMark.variant`) and `:551` (the `"serif"` variant on the "×N" mark)
- Modify: `components/ProjectSchematic.tsx:122` (the variant → class mapping)
- Modify: `lib/schematic.house.ts:73` (the `variant !== "serif"` filter)
- Modify: `components/morph/morph.css:39-46` (`.mx-line`)
- Modify: `components/host/HostBubble.tsx:122` (the inline `fontFamily`)
- Modify: `lib/og.tsx:49,55,130-133` (the OG card's Instrument Serif)
- Modify: `components/SiteFooter.tsx:79` (the font credit)
- Modify: `components/terminal/commands.ts:138` (the font credit)

**Interfaces:**
- Consumes: nothing.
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

**Everywhere the serif still lives.** Beyond `app/layout.tsx:17-22` and the four CSS rules, the serif survives in three more places, and they are easy to miss:

- `components/morph/morph.css:39-46` — `.mx-line { font-family: var(--font-serif), serif; }`. Once `--font-serif` is dropped, `var(--font-serif)` is undefined and the declaration is invalid at computed-value time.
- `components/host/HostBubble.tsx:122` — inline `fontFamily: "var(--font-serif)"`.
- `lib/og.tsx:49,55,130-133` — `googleFont("Instrument+Serif:ital@1")`, and the OG card's second line set in Instrument Serif italic. **The serif would not leave the project** without this, and Step 4's bundle check would pass anyway, because this font is fetched at runtime from Google Fonts rather than bundled.

1. `app/layout.tsx`: remove the Instrument Serif `next/font` import and the `--font-serif` variable.
2. `app/globals.css`: remove `--font-serif` (`:31`). Re-set `.t-accent`, `.t-signature`, `.sch-serif` and `.dm-sent-line` in the grotesque.
   - **`.t-accent` becomes the misregistered outline — hand-rolled in CSS.** The accent phrase is set in Archivo, `font-stretch` matching its context, with the riso-blue layer offset a few pixels behind the ink layer: a misregistered outline built from the ink colour and a small offset. **Do not use `components/print/Misregister.tsx`** — it is a React component that renders `<span class="misreg">` and settles plates with GSAP, and `.t-accent` is a CSS class on `<em>` at **seven sites in six files** — `components/ending/Ending.tsx:28`, `components/checkin/CheckIn.tsx:259`, `components/chapters/Skills.tsx:18`, `components/chapters/Framing.tsx:30`, `components/morph/MorphExperience.tsx:235,289`, `components/opening/Opening.tsx:63`. Wrapping every accent in `<Misregister>` would be a component change across six files and a GSAP dependency in server-rendered copy; the CSS route is the smaller one. Because `.t-accent` is one global class, **none of those six files needs to change** — the CSS rule covers all seven sites.
   - `.t-signature` (the flagship kicker word) takes the mono treatment it needs as a kicker, not a serif italic.
3. `components/morph/morph.css:39-46`: `.mx-line` loses the serif and takes the display face.
4. `components/host/HostBubble.tsx:122`: the inline `fontFamily` becomes the display face.
5. `lib/og.tsx:49,55,130-133`: the OG card no longer names Instrument Serif. Drop the `googleFont("Instrument+Serif:ital@1")` fetch, the `Instrument Serif` font entry, and set the card's second line in the grotesque.
6. `lib/schematic.ts`: drop `"serif"` from `TextMark.variant` (`:108`) and change the `"serif"` variant at `:551` to `variant: "note"`.
7. `components/ProjectSchematic.tsx:122`: the mapping loses the serif branch.
8. `lib/schematic.house.ts:73`: **this** is where the `variant !== "serif"` filter lives — `lib/schematic.test.ts:95` is an unrelated comment, and editing the named file would leave the exclusion in place silently. The filter loses its serif exclusion.
9. **The two font credits are now false, and are re-set.** `components/SiteFooter.tsx:79` says *"Set in Archivo, Instrument Serif & JetBrains Mono"*, and `components/terminal/commands.ts:138` has `["Type", "Archivo, Instrument Serif, JetBrains Mono"]`. Both name a font the site no longer loads. Re-set them to the fonts the site actually uses — **this is the one place where a string on the site changes, and the plan's appendix records it as an exception.**
10. **Re-run the sheet's own rules.** The "×N" mark changes from `variant: "serif"` to `"note"`, and it was previously *exempt* from the sheet-clearance and same-baseline rules — `expectTextClear` filters on `variant !== "serif"` (`lib/schematic.house.ts:73`), so the mark was never checked. Now it is, and it may not fit. Re-run `expectTextClear` (`lib/schematic.house.ts:72`, used at `lib/schematic.test.ts:414,495` and `lib/config.test.ts:75`) against the `stack` diagram (`lib/config.ts:218-231` — "shadow", four layers) and fix the mark's placement if it does not fit.

- [ ] **Step 4: Verify the font is really gone**

Run: `grep -rn "Instrument\|font-serif\|sch-serif\|t-signature" --include=*.ts --include=*.tsx --include=*.css --exclude-dir=node_modules --exclude-dir=.next .`
Expected: no font-family references to the serif remain. (`.t-signature` as a *class name* may stay if it is re-set in the grotesque — but it must no longer reference a serif family.)

Then: `npm run build`, and check `.next/static` for the serif's woff2. Expected: absent.

**And the runtime fetch.** The bundle check alone is not enough — `lib/og.tsx` fetched the serif from Google Fonts at runtime, so a build without it would still show a serif card. Confirm the grep above finds no `Instrument` in `lib/og.tsx`, and that the generated OG card's second line is set in the grotesque.

- [ ] **Step 5: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add app/layout.tsx app/globals.css lib/schematic.ts lib/schematic.house.ts lib/og.tsx components/ProjectSchematic.tsx components/morph/morph.css components/host/HostBubble.tsx components/SiteFooter.tsx components/terminal/commands.ts
git commit -m "feat(type): the serif leaves; the accent is misregistered instead"
```

---

## Task 15: Links look like links

**Files:**
- Modify: `app/globals.css` — the link styles: `.link-rule` (`:313-325`), `.ending-link` (`:2027`), `.idx-link` (`:1681-1690`, `:1843-1851`)

**Interfaces:**
- Consumes: nothing.
- Produces: no new exported names.

**The scope is the site's content links**: `.link-rule` (used at
`components/chapters/Flagship.tsx:171`, `components/chapters/RoleFoot.tsx:35`,
`components/checkin/CheckIn.tsx:533`, `components/ending/DmForm.tsx:211`,
`components/ending/Ending.tsx:36,42`,
`components/morph/MorphExperience.tsx:203,271,300,303`,
`components/SiteFooter.tsx:27,41,63`), `.ending-link`, and **`.idx-link`** —
which today sets `text-decoration: none` (`app/globals.css:1684`) and draws an
overlay `::after` instead (`:1847-1851`). `.idx-link` is the one link that
currently does not look like a link, and it is in scope.

- [ ] **Step 1: Write the failing test**

Create `components/print/linkStyle.test.ts`:

```ts
import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

describe("links", () => {
  test("a link's underline is drawn, not a background hack", () => {
    // the underline is a real underline on the link rule itself
    expect(css).toMatch(/\.link-rule[^{]*\{[^}]*text-decoration:\s*underline/);
    // and it is not faked with a background image
    expect(css).not.toMatch(/\.link-rule[^{]*\{[^}]*background-image/);
  });

  test("the underline has one size, and the link rules use it", () => {
    expect(css).toMatch(/--link-underline:\s*[\d.]+[a-z]*;/);
    // used, not merely declared
    expect(css).toContain("var(--link-underline)");
  });
});
```

**There is no "a link has a visible underline rule" assertion.** `text-decoration:
underline` already appears six times in `globals.css` today — `.link-rule`
(`:314`), `button.checkin-key` (`:1235`), `.checkin-more` (`:1285`),
`.dm-again` (`:2306`), `.term-link` (`:2517`), `.foot-terminal-word` (`:2772`) —
so that assertion passes today and cannot fail for the condition it names. Only
the discriminating assertions are kept.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run components/print/linkStyle.test.ts`
Expected: FAIL — `--link-underline` does not exist, and `.link-rule` has no underline of its own.

- [ ] **Step 3: Implement**

A link looks like **type pressed into the sheet**:

1. **A real underline.** `text-decoration: underline` on the link rule, with `text-decoration-thickness` and `text-underline-offset` so it reads as a pressed rule rather than a browser default. The rule is visible at rest and deepens on hover. **Not** a `background-image: linear-gradient(...)` fake — the test names what this is, and a background image is the hack it rules out.
2. The ink darkens where the press is deepest — the underline is the riso blue, offset a pixel down from the text, so the link reads as *pressed* rather than *glowing*.
3. `--link-underline` is declared once in `:root` and **used** by the link rules, so the underline has one size across the site.
4. Focus is visible: `:focus-visible` gets a 2 px blue outline (`:70` already sets `outline: 2px solid var(--color-blue)` — keep that).
5. **No waveform, no ripple, no blob.** A link must look like a link before it does anything.
6. `.idx-link` stops hiding its underline: it sets `text-decoration: none` (`:1684`) and draws an overlay `::after` (`:1847-1851`) — it gets the same rule as every other content link.

**What is not in scope.** `components/print/MagneticButton.tsx` styles `.btn-ink`
**buttons** (`Flagship.tsx:157`, `CheckIn.tsx:407`, `DmForm.tsx:199`), not
content links — the pressed-ink treatment it carries does not live there.
`components/print/Misregister.tsx` is a React component, not a style helper: it
cannot be "consumed" from CSS.

- [ ] **Step 4: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add app/globals.css components/print/linkStyle.test.ts
git commit -m "feat(print): links look like type pressed into the sheet"
```

---

## Task 16: The still frame and the case studies

**Files:**
- Modify: `lib/caseStudies.ts:33` (the `image` field), `:110-115`, `:162-167`, `:221-226`, `:270-275` (the four `image` objects)
- Modify: `lib/caseStudies.test.ts:35-40` (the test that asserts the deleted art exists)
- Modify: `app/work/[slug]/page.tsx:55` (the `wide` derivation), `:84-99` (the hero figure and its caption)
- Modify: `lib/seo.ts:124` (the Article JSON-LD's image)
- Delete: `public/scenes/*.webp`
- Modify: `components/case/` if it renders the old art — `components/case/CaseHeader.tsx` renders no art, so nothing there changes

**Interfaces:**
- Consumes: `components/ProjectSchematic.tsx` — the still **is** the 2D schematic.
- Produces: no new exported names. `CaseStudy` loses its `image` field.

**One text alternative, chosen explicitly.** The schematic already carries one:
`components/ProjectSchematic.tsx:180-181` renders `role="img"` and
`aria-label={describe(diagram)}` — the generated sentence from
`lib/schematic.ts:684-697`, describing the drawing that is actually shown. So
the case study's own `alt` string is **retired with the webp**: keeping it would
leave two competing alternatives for the same image, one of them about a plate
that no longer exists. `image.alt` is dropped, and `image.src` /
`image.width` / `image.height` go with it.

- [ ] **Step 1: Write the failing test**

**Rewrite `lib/caseStudies.test.ts:35-40`** — the file exists, and it carries
this assertion:

```ts
it("prints a still that exists, with real alt text", () => {
  for (const c of CASE_STUDIES) {
    expect(existsSync(join(process.cwd(), "public", c.image.src)), c.image.src).toBe(true);
    expect(c.image.alt.length).toBeGreaterThan(40);
  }
});
```

Deleting `public/scenes/*.webp` fails it, and `c.image` is going away entirely,
so the assertion is **rewritten**, not left to rot:

```ts
import { describe, expect, test } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CASE_STUDIES, diagramFor } from "./caseStudies";
import { describe as describeDiagram } from "@/lib/schematic";

describe("case studies", () => {
  test("the old plate art is gone", () => {
    expect(existsSync(join(process.cwd(), "public", "scenes"))).toBe(false);
  });

  test("the still frame is the schematic, so a case study carries no plate image", () => {
    for (const cs of CASE_STUDIES) {
      expect("image" in cs).toBe(false);
    }
  });

  test("the schematic's own sentence is the text alternative", () => {
    for (const cs of CASE_STUDIES) {
      const alt = describeDiagram(diagramFor(cs.slug));
      expect(alt.length, cs.slug).toBeGreaterThan(40);
      expect(alt, cs.slug).toMatch(/\w/);
    }
  });
});
```

**There is no "every alt text says what the diagram shows" assertion.** The old
one asserted `length > 40`, which already holds for all four current alts
(117–193 characters) and duplicated `lib/caseStudies.test.ts:39-40` — it could
not fail for the condition it names.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/caseStudies.test.ts`
Expected: FAIL — `public/scenes/` still exists, and every case study still carries an `image`.

- [ ] **Step 3: Implement**

1. The still frame is the **server-rendered 2D `ProjectSchematic`**, which already exists and is already the work index's card. It doubles as the accessible text equivalent and the no-WebGL fallback. Use it as the case-study hero instead of the `.webp`.
2. **The diagram for a case study**: `EIGHTX_DIAGRAM` for 8x, the project's own `diagram` for the other three. Add an exported `diagramFor(slug: string): Diagram` to `lib/caseStudies.ts` (it already reads `PROJECTS` and `EXPERIENCE_DATA` from `./config`; it will need `EIGHTX_DIAGRAM` too).
3. **`CaseStudy.image` goes** (`:33`), and with it the four `image` objects (`:110-115`, `:162-167`, `:221-226`, `:270-275`). The alt string goes with the webp — the schematic's generated sentence is the alternative.
4. **`app/work/[slug]/page.tsx`:**
   - `:55` — `wide` came from `c.image.width > c.image.height`. It now comes from the schematic's own box: `layoutDiagram(diagram).w > layoutDiagram(diagram).h` — true for every diagram today, since the sheet is 360 × 210.
   - `:84-99` — the `<figure>` renders `<ProjectSchematic diagram={diagramFor(c.slug)} />` instead of the `<Image src={c.image.src} …>`, and the `<figcaption>` stops saying *"Plate {no} · {c.name}, printed"* — the word "Plate" names art that no longer exists.
5. **`lib/seo.ts:124`** — the Article JSON-LD's `image` was `${SITE_CONFIG.url}${c.image.src}`, and it would 404 once the webp is gone. It becomes the case study's own preview card: `${SITE_CONFIG.url}${caseStudyPath(c.slug)}/opengraph-image` — the route `app/work/[slug]/opengraph-image.tsx` already serves, and it uses `printedCard(c.card)`, not the webp. (If Next's hashed metadata URL is needed, use the same URL it writes into the page's `og:image` meta tag.)
6. Delete `public/scenes/*.webp`.
7. `app/work/[slug]/opengraph-image.tsx` renders no art from `public/scenes` — it uses `printedCard(c.card)` — so it needs no change. `components/case/CaseHeader.tsx` renders no art either.

- [ ] **Step 4: Run the tests, lint and commit**

```bash
npx vitest run
npm run lint
git add lib/caseStudies.ts lib/caseStudies.test.ts lib/seo.ts components/case/ public/scenes/ app/work/
git commit -m "feat(case): the still is the schematic; the old art is gone"
```

---

## Task 17: Whole-branch verification

**Files:**
- No source changes unless a check finds a problem.

- [ ] **Step 1: The full suite**

Run: `npx vitest run`
Expected: every test passes, none skipped, and **no count below the count at the start of Task 17**, minus the tests the plan says it deletes. Record that count first: the branch carried **575 tests across 38 files** after Task 6 (re-measured), so "no count below 501" is trivially satisfied and proves nothing. Two tasks delete tests on purpose, and both say so: **Task 9** removes `rules.test.ts`'s ten and `HOST_LINES`'s four, and adds one — thirteen in all — and **Task 11** removes the plates' 116, across eight files. 575 − 13 − 116 = **446** is the count the branch should carry at the end — check the arithmetic against what the suite actually says, and if it differs, find which task took a test nobody declared.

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

**And the five things this branch changed, that the checks above do not cover:**

- **The serif (Task 14).** Instrument Serif is absent from the built CSS and from `.next/static` — *and* the runtime Google Fonts fetch in `lib/og.tsx` is gone, which the bundle check alone would not catch. And the accent, the flagship kicker and the schematic caption still read: the accent is a misregistered outline now, not a serif italic.
- **The links (Task 15).** Every content link looks like a link — `.link-rule`, `.ending-link` and `.idx-link` all show a real underline. Task 15's own test only greps the CSS, so this has to be looked at.
- **The copy (Task 13).** **A word count check.** The target is the spec's: the page lands around **450–500 words**, against roughly **2,600** today (spec:480-481, 560). Strip the tags from the home page's server HTML and count the words. And check that **no number changed**: diff `lib/config.ts` against the branch's base and confirm no figure moved.
- **The still frame (Task 16).** The case-study hero *is* the schematic; `/scenes/*.webp` returns 404; the alt is the schematic's own sentence; and `lib/seo.ts`'s JSON-LD image still resolves.
- **One context.** There is exactly **one WebGL context** on the page and exactly one swarm: the plates' lease pool is gone, and nothing else opens a context.
- **The cursor's force (Task 5) — the one thing the maths cannot settle.** Everything about the field is pinned by tests, and **none of it had been seen** — until 2026-11-24, when the swarm's shader turned out not to compile at all (Task 7's `textureLod` fix), and this check was run for the first time. Move the pointer across the name and across a diagram, slowly, and check three things:
  1. **The disturbance reads as a vortex, not as a wobble.** The wake should trail the pointer and curl around it — the direction turns because the field is read where the particle *is*, not where it rests. A wake that merely pushes sideways is the field reading at the rest place.
  2. **It is the right size.** A particle beside the cursor is pushed about 0.64 world units, which is 9.2% of the viewport's height — roughly 70 px on a 900 px screen. If the disturbance is invisible, the push is too small; if it tears the shape apart, the falloff is too wide.
  3. **It settles.** Move the pointer away and the shape comes back, without ringing.

   **Checked on 2026-11-24, at commit `974b808`** — headless Chrome on a
   software rasteriser; the frames and the scripts that made them are in the
   ledger's folder.

   1. **A vortex, not a wobble — yes.** With the pointer parked on the name, the
      ink opens a hole exactly at the pointer and the letter's arms are dragged
      *around* it: the top arm of the "E" curls up and left, the middle arm is
      carried round the hole's right side as a thin arc. During a sweep the wake
      trails the pointer, and the swept line smears while the untouched line
      above stays crisp.
   2. **The right size — yes, and the number is settled.** The measured radial
      push was 34 px on a 749 px viewport, which looked too small. The reason is
      the renderer: the page was drawing at **4.8 fps**, and the force's spring
      is a per-frame recurrence with no `dt` in it, so its response is measured
      in *frames*, not seconds. Driven from the shipped `force.ts`, the system
      settles at **0.512–0.517 world units** at the name's scale — **66–67 px on
      a 900 px screen**, which is this plan's "roughly 70 px". The 34 px was the
      transient, about five frames after the pointer parked. On a real GPU at
      60 fps the same sixty frames are one second.
   3. **It settles.** After the pointer leaves, the measured radial displacement
      is −2 px at 1.6 s and 0 px at 4.6 s, and the letters read crisp again.

   **What is still open:** the GLSL has never been compiled by a hardware
   driver — this machine has none — so the settled push is computed from the
   shipped constants rather than photographed. And the settle time is
   frame-rate dependent by construction: a slow device shows a slower
   disturbance.
- **The sheet's new proportions (Task 7).** The architecture is 46% of the screen's width and 48% of its height on a desktop — a wide band in the right half, beside the words. If it reads as a small drawing floating in the middle, the scale is wrong. And the four diagrams must be legible at 390 px: the sheet is 46% of the width on a phone, which is half the old plate's width.
- **The opening's one-column sheet (Task 9).** With the host gone, the opening is: the swarm's name in the upper half, the site's headline and proof at its foot, the scroll cue at the bottom-left under them. The copy must not collide with the cue, and the name must not sit behind the headline.

- [ ] **Step 4: Reduced motion**

DevTools → Rendering → *"Emulate CSS `prefers-reduced-motion`: reduce`"*, then reload — one click, and it drives the same media query the OS setting does. (The OS route works too: Windows Settings → Accessibility → Visual effects → Animation effects → off, then reload.)

Expected: the scene is a still, every claim and link is present, nothing flickers.

- [ ] **Step 5: No-WebGL**

Two ways; either is enough:

- launch Chrome with the flag — Chrome **is** installed at `C:\Program Files\Google\Chrome\Application\chrome.exe`, and needs the path and the flag:
  ```powershell
  & 'C:\Program Files\Google\Chrome\Application\chrome.exe' --disable-3d-apis http://localhost:3000
  ```
- or override `HTMLCanvasElement.prototype.getContext` before the page loads, so every `getContext("webgl2")` returns null.

Expected: the 2D schematic stands in for each scene; no claim is missing.

- [ ] **Step 6: Performance**

**Stop the dev server first.** The plan allows one server at a time, and the machine has roughly 1.6 GB of free RAM — a second heavy process will get the first reaped.

```bash
npm run build
npm run start -- -p 3000
```

Then, in another shell:

```bash
npx lighthouse http://localhost:3000 --preset=perf --output=html --output-path=./lighthouse-mobile.html
```

`--preset=perf` is Lighthouse's **mobile** performance profile; `--form-factor=mobile --screenEmulation.mobile` is the explicit equivalent. `lighthouse` is **not** a project dependency and `node_modules/lighthouse` is absent, so `npx` downloads it on the first run — that needs a network.

Expected: performance ≥ 85, LCP < 2.5 s, CLS < 0.05.

- [ ] **Step 7: Commit**

Only if a check found a problem:

```bash
git add -A
git commit -m "chore: whole-branch verification"
```

**No `--allow-empty`.** The Files line says "No source changes unless a check finds a problem", so when the checks pass there is nothing to commit, and an empty commit buys nothing.

---

## Appendix: what this plan does not do

- It does not merge to `master` or deploy. PR #2 (`feat/portfolio-redesign`) is still a draft, and this branch is a new direction. Merging is Sarthak's call, after he has seen it.
- It does not touch `public/audio/beyond-the-hours.mp3` or the beat map. The song stays in the repo and is not the site's spine.
- It does not add a dependency, a CMS, a database, an account system or a route.
- It does not change a single number, claim or link on the site — with one exception: the two strings that name the site's fonts (`components/SiteFooter.tsx:79` and `components/terminal/commands.ts:138`) stop naming Instrument Serif, because the serif leaves (Task 14).
