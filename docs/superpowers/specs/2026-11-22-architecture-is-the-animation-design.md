# The architecture is the animation: design

Date: 2026-11-22 · Owner: Sarthak Parulekar · Status: awaiting approval
Branch: `feat/architecture-animation` (off `feat/portfolio-redesign`)
Revision: 3 — after a builder check that returned FAIL on revision 1. Every
structural question it raised is answered below; the six factual errors it
found are corrected in place. Revision 3 records Sarthak's two decisions.
Status: **all design questions closed.** Awaiting approval to plan.

## Intent

The site's headline is "I build things that *run themselves*." The redesign
claims it. This design makes the site *do* it.

The particle swarm already exists as a spike (`components/morph/`, 1,149
lines, promoted from `spike/particle-morph`). Today it morphs into **icons**
of the projects: an inbox for 8x, a record for Downbeat, a magnifier for
OSS-Scout, phones for Doomscroller. Those are metaphors. The site's own
content layer already holds the real thing: `lib/schematic.ts` lays each
project's `Diagram` out into positioned, timed marks, and those four diagrams
are four genuinely different topologies.

So the swarm stops being a mascot and becomes the subject. Each flagship's
scene is **that project's actual architecture, running**: Downbeat's three
on-device models fanning out from one source and reconverging on the
director; OSS-Scout's six gates running in a serpentine; Doomscroller's loop
circulating back on itself; 8x's one path through the agent graph, run 273
times.

**Who it is for:** founders, recruiters and engineers — and the Awwwards
reviewer, who sees ten seconds of it and decides.

**What they should think in ten seconds:** "this person builds real systems,
and this site is one."

## Goals

- **The architecture is the animation.** Each flagship's shape is derived from
  its own `Diagram`, not drawn as a symbol of it.
- **It runs.** Particles travel the wires in the order the diagram says, so the
  scene reads as a machine working, not a shape sitting there.
- **It can be touched.** The cursor is a force on the system: push a node and
  the flow re-routes. No custom cursor, no follower.
- **Proof over prose.** Each scene says one claim, one number, one artifact.
  The long version lives on `/work/<slug>`, which already exists and works.
- **Keep the behaviour.** The check-in's form, conversation, validation and
  Sheet integration, the role paths, the case studies, the SEO, the DM form
  and the terminal easter egg survive. What changes is the check-in's *shell*
  (it stops being a door) and the *length* of the role framing (it is
  compressed, not deleted).
- **Craft over effect.** Type, links and motion are designed, not decorated.

## Non-goals

- No live AI model on the page. Concept D was rejected: it trades craft for
  novelty, and the risk sits in a service rather than in the work.
- No audio as the spine. Concept A was rejected as a spine (see *Approaches*);
  the song stays in the repo and may be used locally.
- No CMS, no accounts, no database, no new routing beyond what exists.
- No walking or bobbing character, and no character in the opening.
- No new dependency. `three`, GSAP, Lenis and the rest are already installed.

## Anti-goals

These count as failure even if the site works:

- **A concept that is only a technique.** Particle morph, letter-by-letter
  reveals, film grain, Instrument Serif and a custom cursor are the standard
  Awwwards kit. Stacking more of them is the "antigravity vibe coded" read
  Sarthak rejected.
- **Icon-as-project.** If a scene could be swapped for another project's and
  nobody would notice, it is decoration and it fails.
- **Any claim the sources don't support.** Every number traces to git history,
  the repos or the resume.
- **Content hidden from crawlers.** The full site stays server-rendered.
- **A slow first paint or janky scroll** on an average laptop.
- **Links that don't look like links.** Affordance before spectacle, always.

## Constraints

- **Stack:** the existing app. Next.js 16.2.6 (App Router, Turbopack),
  React 19.2.4, Tailwind CSS 4, GSAP 3.15 + ScrollTrigger, Lenis, `three`
  0.187. Next 16 has breaking changes; read `node_modules/next/dist/docs/`
  before writing framework code (`AGENTS.md`).
- **Dev machine:** Windows with roughly 1.6 GB of free RAM. One dev server at
  a time, no parallel heavy processes. (This is why the review browser is slow
  and why the background server got reaped mid-session on 15 November.)
- **Baseline:** `feat/portfolio-redesign` — 501 tests passing across 35 files,
  15 reviewed tasks, a11y and perf passes. Verified clean on this branch
  before any of this work began, and re-verified by the builder check.
- **Deploy:** Vercel. Merging to `master` deploys production.
- **Content source of truth:** `lib/config.ts`, `lib/copy.ts`,
  `lib/chapterCopy.ts`, `lib/schematic.ts`.
- **Contact:** the existing Formspree DM endpoint stays.
- **Check-in data:** the Google Sheet through `CHECKIN_SHEET_URL`, unchanged.

## Approaches considered

Eight concepts were put to Sarthak (A–H). All eight were about the visual
layer; none of them touched the content model, which is where the real "too
much text" problem lives.

| | Concept | Why not |
|---|---|---|
| A | Cut to the beat — scroll scrubs your own song | Premise is backwards. Scroll speed dictating playback feels like a toy, and scroll-scrubbed audio is hostile on iOS. Invert it — the audio clock leads and scroll moves through the song's *structure* — and it becomes good, but then it is a layer, not the concept. |
| B | The infinite zoom — one camera diving into the next world | Hardest 3D to keep readable, and says least about Sarthak. |
| C | The print run — a riso press in 3D | Doubles down on the print look already in place; the same thing made fancier. |
| D | The site runs itself — a live agent presents you | Boldest, but the risk sits in a live AI service, and "chat with my portfolio" is now a known trope. |
| E | A different film per visitor — role decides the edit | **Rejected as the concept.** Multiplicative: four cuts, four art directions, four chances to be worse than one great cut. And the role check-in lands *after* the opening, so the thing that makes E special is invisible to exactly the audience that awards the site. It is a good *layer* and a bad *spine*. |
| F | 273 in 23 days — the real commit history as a time-lapse | Best proof of the eight, but left as data-viz it goes dry. |
| G | One continuous line, never lifted | Genuinely rare, and the physics would have to be spring-real. But quiet loses to loud on Awwwards. |
| H | The live operations floor — real PR queues and commits | Depends on live public data; Doomscroller's channels are not public. |
| **★** | **The architecture is the animation** | **Chosen.** A concept, not a technique. Uses the whole body of work, needs no new content, and makes the headline true on screen. |

### Why the chosen one

1. **It is a concept, not a technique.** Nobody's portfolio morphs into its own
   architecture. Awwwards rewards a premise, not a shader.
2. **It makes the claim literally true.** "I build things that run themselves"
   is not a slogan the page prints; it is what the page does.
3. **It needs no new content.** The four diagrams already exist in
   `lib/config.ts`; `lib/schematic.ts` already lays them out with timing. The
   work is a second renderer for the same input.
4. **It is honest.** No invented spectacle, no stock footage, no fake numbers.
5. **It makes the cursor meaningful.** A force on a running system, rather
   than a push on a decoration.

## The experience

### The page inventory

The redesign's home page is `Opening → Seam → Path → Seam → Ending`
(`app/page.tsx:22-29`), and `Path` renders **seven** chapters — `8x,
downbeat, oss-scout, doomscroller, career, origins, index` — plus `<Skills/>`
(`components/chapters/Path.tsx:34-47`). The header jumps to `#index`,
`#career`, `#contact` (`components/SiteHeader.tsx:6-10`).

**All of it stays.** The new page is the same page, with the four flagship
sections re-imagined:

```
Opening            the name, held by the swarm
  ↓
8x                swarm scene — the agent graph, run 273 times
downbeat          swarm scene — the fan
oss-scout         swarm scene — the serpentine
doomscroller      swarm scene — the loop
  ↓
career            printed page        (unchanged)
origins           printed page        (unchanged)
index             printed page        (unchanged)
skills            printed page        (unchanged)
  ↓
Ending            contact, links, the DM form, the terminal
```

**One pinned canvas across the four flagship sections.** It is a single
sticky run, not four pins: the canvas holds the swarm while the four
sections scroll past it, and the morph fires as each takes over. The
remaining chapters are ordinary printed sections with no canvas, which is how
the plates behave today. The stage's scene count stays at six
(`stage.ts:10`): the name, four architectures, and the closing shape.

### 0 · The name

The swarm holds **SARTHAK PARULEKAR**, in the print world's two inks. One line
under it: *"Full-stack & AI engineer. Four startups in, still shipping."*

No character. No preloader bar. The name forms out of the swarm itself.

### 1 · The check-in

**Decided: the check-in no longer blocks the page.** It arrives **while the
swarm holds the name**, as a dismissible card, and the page scrolls on
underneath whether or not it is answered. If a role is given, the path
re-orders and re-frames. If not, the explorer path plays, and the header's
role switcher (`components/role/RoleSwitch.tsx`) becomes the way to change
role afterwards.

**What this costs, precisely.** The redesign's `CheckIn.tsx:52` said it
literally — *"No skip: it is the door."* Reversing that touches the shell,
not the machine:

| Kept | Changed |
|---|---|
| `lib/checkin/` — schema, sheet, flow, visitor (608) | `aria-modal` and `inertOutside` come off the check-in |
| `conversation.ts` and its tests (319) | the full sheet becomes a corner card |
| `scrollLock.ts` and its tests (284) — **the terminal still needs both** | `OpeningFlow.tsx` stops calling `lockPageScroll` |
| `CheckInPrefetch.tsx` (29) | |
| `app/api/checkin` (203) | |

`CheckIn.tsx` itself (576) is edited: the form, the validation, the host
bubble and the conversation stay; the portal, the focus trap and the
scroll-lock call go. `scrollLock.ts` is **not** deleted — `components/Terminal.tsx:20`
imports `inertOutside` and `lockPageScroll`, and the terminal is a
deliberate full-screen modal where locking the scroll is correct.

The character host stays, because a face earns its place by turning a form
into a conversation — but only here and in the ending. Not in the opening,
where the swarm does the work.

### 2 · The four architectures

Each flagship is one scene, one claim, one number.

| Chapter | Architecture | Diagram kind | What the swarm does |
|---|---|---|---|
| **8x** | One path through the agent graph, run 273 times | `graph` (zigzag) | Six stations — plan, worktree, CI, AI review, security audit, merge — with the number **273** counting the passes |
| **Downbeat** | One source, three on-device models, one director | `fanout` | Particles leave the source, split three ways, reconverge on the director |
| **OSS-Scout** | Six gates in a serpentine | `pipeline` | `snake()` lays these out **three across, then a carriage return** into the second row — a 3×2 grid, not a left-to-right run. The stream moves through them in order and each gate lights as a particle passes. |
| **Doomscroller** | Clip, caption, approve, post, learn — and back to clip | `loop` | A closed circuit circulating, with the return lane down the left edge visible |

Each scene carries a kicker, one line, one number (273 · ~3 s · OWASP ·
1,100+) and the reader's three short proof lines.

### 3 · The close

"Four startups in. Still shipping." Then email, resume, GitHub, LinkedIn, and
the DM form. The terminal easter egg survives.

## How the architecture becomes the animation

### The pipeline

`lib/schematic.ts` already does the hard half. `layoutDiagram(d: Diagram)`
returns `{ w, h, marks, span }`, where each `Mark` is a `box`, `wire`, `text`,
`frame` or `lock`, and carries `at` and `dur` — *when* it happens, in steps.
`components/ProjectSchematic.tsx` draws that in 2D SVG.

The new work is a **second renderer for the same input**: a `Diagram` becomes a
3D particle field.

```
lib/config.ts          Diagram data (existing)
      │
      ▼
lib/schematic.ts       layoutDiagram() → Layout { marks, span }   (existing)
      │
      ├──────────────► components/ProjectSchematic.tsx   (2D SVG, existing)
      │
      ▼
components/morph/arch.ts   archShape() → Shape { pos, ink, ... }   (new)
      │
      ▼
components/morph/stage.ts   one WebGL stage, morphing between shapes (existing, amended)
```

### The shared geometry: a path sampler, not a point list

*Revision 1 said `WireMark` gains `pts: Pt[]` — the same points `route()`
was given. The builder check showed that cannot work, and it is right:*

- **The fanout wires are not `route()`'s.** `lib/schematic.ts:392` and `:394`
  build them with `curve()` (`:187-190`), a cubic Bézier. Downbeat *is* the
  fanout, so the flagship fan scene would get no point list at all.
- **`route()` rounds its corners** (`:174-179`, asserted by
  `lib/schematic.test.ts:51-56`). A particle stream on raw points would cut
  the corners the SVG draws, and the two renderers would visibly disagree.
- **`Pt` is module-private** (`:162`), so "`pts: Pt[]`" names a type no
  consumer can name.

**The mechanism, corrected:** every wire carries the geometry of the path
that is actually drawn, and one shared function samples it.

```ts
// lib/schematic.ts
export type Pt = readonly [number, number];

export type WireGeom =
  | { kind: "poly"; pts: readonly Pt[]; r: number }   // route(): straight runs + rounded corners
  | { kind: "bezier"; p: readonly [Pt, Pt, Pt, Pt] };  // curve(): cubic Bézier

export function sampleWire(g: WireGeom, t: number): Pt;  // arc-length parameterised
```

`route()` and `curve()` grow a sibling that returns the geometry alongside
the path string; `WireMark` gains `geom: WireGeom`; the SVG renderer keeps
using `d`, the 3D renderer uses `sampleWire`. Both now describe the same
curve, and the rounding matches because the sampler reproduces the arcs the
SVG draws. `lib/schematic.ts` keeps its pure, testable character, and both
renderers share one geometry. This is the one place the shared module is
edited, and it is edited with tests.

### The new module

`components/morph/arch.ts` exports:

```ts
export function archShape(n: number, d: Diagram, layout: Layout): Shape
```

- **Box marks** become dense clouds filling the box's footprint, with a small
  z-jitter so the field has depth rather than being a decal.
- **Wire marks** become streams along the wire, sampled with `sampleWire`.
  Particles travel it in the order the diagram says, so the machine visibly
  runs in sequence.
- **Ink** is structural, not temporal: **riso blue for the structure (the
  nodes), fluo orange for the flow (the wires).** *Revision 1 said orange
  meant "the part that is moving right now", which the existing contract
  cannot express — `Shape.ink` is a static per-particle 0/1
  (`components/morph/shapes.ts:10-14`), uploaded once as `aInkA`/`aInkB`
  (`stage.ts:162-176`) and mixed in the shader (`stage.ts:99`). Structure
  versus flow is the honest version of that idea and needs no new
  attribute.*

### The 8x diagram

8x is not a `PROJECTS` entry — it is `EXPERIENCE_DATA[0]`, which is why
`lib/config.test.ts:3` says "PROJECTS holds three flagships". It needs a
`Diagram` of its own, added to `lib/config.ts` as a separate export
(`EIGHTX_DIAGRAM`), referenced by the 8x chapter and deliberately **not** a
`PROJECTS` entry, so the work index is unaffected.

Its `kind` is `"graph"`, whose `zigzag` layout already reads as "a path
through a graph" rather than a conveyor. Six nodes, with labels short enough
for `zigzag`'s fixed 92-unit pill and its 10-character capacity:
**plan · worktree · ci · ai review · sec audit · merge**.

`zigzag` has never been used with six nodes — the only existing `graph` user
is seekcode, with three — and its 52-unit spacing puts each edge's ends
inside the neighbouring pill (`lib/schematic.ts:284`, `:299-302`). **`zigzag`
gets a spacing and pill-width fix so a six-node graph lays out cleanly.** That
is the second and last change to `lib/schematic.ts`, and it comes with tests.

**Bonus.** 8x is the one flagship with no `Diagram` today, so it is also the
one flagship whose "How it works" panel has no numbered step list —
`Flagship.tsx` builds that list from the diagram via `stepsOf()`. Giving 8x a
diagram gives it its steps too, for free and in the same voice as the other
three.

### How a role re-orders the swarm

*Revision 1 did not answer this. It must.*

Today a role re-orders the DOM: `components/chapters/PathOrder.tsx:70-81`
maps `chaptersFor(role)` to `<section id={id} data-chapter={id}>`, with
`data-flip` mirroring alternating flagships. The swarm, by contrast, is
driven by a scalar: `stage.ts:292-294` `setTarget(p)` clamps to
`0..SCENES-1`, and `MorphExperience.tsx:109-113` maps `window.scrollY` to `p`
through a fixed array of section offsets. A fixed index cannot follow a
reordered DOM.

**The architecture is bound to the chapter, not to a scroll index.**

- The stage keeps six static shapes (the name, four architectures, the
  closing shape). The shape *data* never changes.
- The mapping from scroll position to shape is computed at runtime by
  reading the DOM order of the `[data-scene]` sections. Because `PathOrder`
  already reorders those sections per role, the swarm follows for free.
- The shader's shape selection becomes a uniform pair (`uShapeA`,
  `uShapeB`) indexing into the existing shape array, instead of a baked
  per-vertex attribute pair picked by a compile-time index.
- On a role change the reader's place is held (`RoleSwitch` already does
  this), the sections re-order, and the scroll→shape mapping is recomputed
  alongside the existing `remeasureSoon()` re-measure.

### Motion and choreography

- The swarm holds a shape; scroll scrubs the morph, as it does today.
- The morph between two architectures is the *peel*: each particle leaves at
  its own moment (`aRand`), so the shape comes apart and re-forms rather than
  sliding.
- Within a shape, particles flow along wires continuously. The flow rate is
  tied to the mark's `at`/`dur`, so the order of work is the order of motion.
- One WebGL context. The plates' lease pool (`components/three/lease.ts`)
  already caps live contexts at one (`createLeasePool(1)`); with the plates
  gone, the pool goes with them.

## The physics: a force on a system

The spike's hover was unsatisfying, and the reason is in the code.
`components/morph/stage.ts:91`:

```glsl
vec2 d = p.xy - uMouse;
float dist = length(d);
p.xy += (d / max(dist, 0.0001)) * smoothstep(1.3, 0.0, dist) * 0.55 * uMouseOn;
```

Four faults:

1. **Depth mismatch.** `uMouse` is computed on the z = 0 plane
   (`stage.ts:270-273`), but `p.xy` is each particle's own world position at
   its own z. A particle at z = −3 gets the same world push as one at z = 0,
   so on screen the disturbance does not sit under the cursor — it lands
   wherever the z = 0 slice falls. **Fix:** scale the displacement by depth,
   or repel in clip space.
2. **No momentum.** The displacement is a pure function of the cursor's
   *current* position, recomputed every frame. Particles snap straight back.
   It is a positional hack, not a simulation. **Fix:** give each particle a
   velocity and integrate a spring toward rest, so the wake trails and
   settles.
3. **Purely radial.** A hole punched in a shape reads as a hole. Real
   disturbance has a vortex. **Fix:** add the perpendicular component of `d`,
   so it reads as fluid.
4. **The camera leans.** `stage.ts:278-282` sets `camera.position.x = cam.x`,
   so the camera translates while `uMouse` stays in a camera-relative frame
   computed from `pointer.x * halfW`. Even with 1–3 fixed, the disturbance
   would sit off the cursor. **Fix:** compute the mouse in camera space.

Also: `smoothstep(1.3, 0.0, dist)` is in world units, and the scene's scale
differs by viewport (`stage.ts:225-233` — roughly 0.46 on mobile against
0.99 on desktop), so the disturbance covers about twice as much of the shape
on a phone. **Fix:** make the radius proportional to the scene's scale.

**And the behaviour changes with the concept.** If the swarm is a running
system, the cursor is not a cursor — it is a hand on the machine. Dragging
pushes flow off its path and the system re-routes around it. The physics gets
a *reason* to exist, which is why it will read as physical rather than as a
magnet effect.

## Typography and links

**Type.** One family, two widths, plus mono for labels. Archivo already is
the right choice at a 64–72 % width axis (`font-stretch` in `app/globals.css`)
— push it, do not dilute it.

- **Instrument Serif leaves the bundle entirely.** Revision 1 only said the
  accent phrase stops being serif; the builder check was right that the serif
  runs deeper than that. It is declared at `app/layout.tsx:17-22` and used by
  `.t-accent` (`app/globals.css:175-181`), **`.t-signature`** (`:189-195`,
  the flagship kicker word), **`.sch-serif`** (`:1601-1605`, the 2D
  schematic's caption) and **`.dm-sent-line`** (`:2285-2290`). All four are
  re-set in the grotesque.
  *Consequence:* `lib/schematic.ts:352` emits `variant: "serif"`, and
  `components/ProjectSchematic.tsx:122` maps that variant to the class, so
  `TextMark.variant` loses its serif case. That is part of the same change.
- The accent phrase ("run themselves") is set in the **same** grotesque, in
  outline, with the riso-blue layer misregistered a few pixels behind the
  ink layer. The accent comes from the *print treatment*, not from a
  different typeface — more coherent with a print world, and more
  distinctive than any serif.
- JetBrains Mono stays for labels. It is already the right voice for
  technical marks.

**Links.** The opposite of magic: a link looks like **type pressed into the
sheet**. A real underline that draws on, ink that darkens where the press is
deepest, and the existing magnetic behaviour from
`components/print/MagneticButton.tsx`. A link must look like a link before it
does anything.

**Motion.** The letter-by-letter reveal at
`components/morph/MorphExperience.tsx:135` is the current Awwwards cliché.
If anything reveals letter by letter, it lands **on a beat**, once, as a
signature — not on every project title.

**No custom cursor.** `components/morph/MorphExperience.tsx:169-184` is
deleted.

## The content model

The loudest complaint about the previous site was "there is a lot of fucking
text", and the spike fixed it by **cutting the page from about 2,600 words of
prose to about 90**, not by animating them.

*Measured:* the prototype shows 90 words of visible copy. The redesign's copy
modules (`lib/copy.ts` + `lib/chapterCopy.ts` + `lib/config.ts`) hold 3,808
words of strings, of which roughly 2,600 are readable prose — the rest is
tech-stack lists and URLs.

**The rule:** one claim, one number, one artifact per scene; the long version
lives on `/work/<slug>`.

**And the role decides which claim and which number.** The role framing
(`lib/chapterCopy.ts` — 1,931 words across 7 chapters × 4 roles) is the
redesign's best writing and the thing Sarthak asked for first. **Decided: it
stays, compressed.**

`ChapterCopy` is `{ kicker, headline, hook, proof }`. The compression is one
change to one field:

| Field | Now | After |
|---|---|---|
| `kicker` | short mono line | unchanged |
| `headline` | the display phrase; the `*stars*` phrase is the accent | unchanged in words; the accent is now the misregistered outline, not the serif |
| `hook` | **"a sentence or two in Sarthak's voice"** | **one sentence** |
| `proof` | three short mono capital lines | unchanged |

One role prints at a time, so the page carries one role's framing across
seven chapters — roughly 300 words of framing, and about 450–500 words on the
page in total, against roughly 2,600 today. The role changes *which* claim,
*which* number and *which* proof lines each scene shows; it does not change
the shape of the scene.

Nothing is deleted: `lib/chapterCopy.ts`, `lib/chapterFeet.ts`,
`lib/roleCopy.ts`, `components/chapters/RoleCopy.tsx`, `RoleFoot.tsx` and
`roleCopyStore.ts` all stay, along with their tests and the on-demand
per-role fetch. `lib/copy.test.ts` and `lib/roleCopy.test.ts` keep their
`CHAPTER_COPY` blocks; only the hooks are re-written shorter.

## Performance and accessibility

- One WebGL context. DPR capped at 1.5 on mobile, 1.75 on desktop — the
  spike's current values (`stage.ts:142`), kept as the target.
- The swarm's first frame is HTML and CSS; the canvas fades in.
- Under `prefers-reduced-motion`, the scenes become stills in the same print
  style and the morphs become fades.
- **The still is the server-rendered 2D `ProjectSchematic`.** It already
  exists, it is already the work index's card, and it doubles as the text
  equivalent the accessibility section needs. *The old
  `public/scenes/*.webp` plate art and its four alt strings
  (`lib/caseStudies.ts:110-115`, `:162-167`, `:221-226`, `:270-275`) depict
  the deleted plates, so they are replaced by the schematic and a real
  description of what it shows.*
- Mobile: fewer particles (14,000 rather than 30,000 — the spike's current
  values, `stage.ts:138`), no scroll pinning where it fights touch
  scrolling, real HTML text at readable sizes.
- Targets: Lighthouse performance ≥ 85 on mobile, LCP < 2.5 s, CLS < 0.05.
- Keyboard: the scene is decorative and never holds focus. Every scene has a
  text equivalent in the HTML.

## What survives, what is edited, what is replaced

Measured on `feat/architecture-animation`; includes test files. This is an
inventory of the modules that matter for scope, not a partition of every file
in the repo.

**Survives untouched (~7,800 lines):**

| | Lines |
|---|---|
| Check-in: conversation, scroll lock, prefetch, validation, Sheet, API | 1,443 |
| Terminal (`components/Terminal.tsx` + `components/terminal/`) | 946 |
| Ending and DM form | 355 |
| Role switch, provider, paths | 292 |
| Case studies and SEO | 446 |
| Content: config, copy, chapter copy, schematic | 1,351 |
| Work index, header, footer, analytics | 851 |
| Character host | 429 |
| Print components (MagneticButton, MaskReveal, Misregister, Seam) | 555 |
| `ProjectSchematic` — the 2D renderer | 183 |
| Routes: layout, home, the case-study pages, robots, sitemap, OG | 353 |

**Edited (~3,500 lines):** `app/globals.css` (2,421 — the type system
changes, the plate styles go), `lib/schematic.ts` (449 — the wire sampler,
the `zigzag` fix, `TextMark.variant`), `lib/chapterCopy.ts` (291 — the hooks
re-written shorter), `components/checkin/CheckIn.tsx` (576 — the shell
becomes a dismissible card; the form stays).

**Rewritten (~6,400 lines):** `components/three/scenes` (2,586 — the four
printed plates), `components/three` core (1,126 — `SceneCanvas` 380,
`pipeline` 243, `handround` 91, `lease` 36, `webgl` 30, `Plate` 29; all of it
existed only to serve the plates, and the new stage replaces the per-plate
canvas), `components/morph` (1,149 — amended, not discarded),
`components/opening` (425), `components/chapters` (1,075 — restructured
around the new scenes), `app/proto` (10).

So: the behaviour layer survives and it is the part that was tested. The
printed-3D plates are deleted. The work index's 2D `ProjectSchematic` cards
stay: they are the hover previews, and they are already right.

## Decisions taken

The builder check raised nine questions. Seven were answerable from the
design and the repo, and are answered in place above. Two were Sarthak's,
and both are now decided.

1. **The role framing survives, compressed.** `hook` goes from a sentence or
   two to one sentence; `kicker`, `headline` and `proof` are unchanged. The
   page lands around 450–500 words, and the role still decides what each
   scene says.
2. **The check-in stops blocking the page.** It becomes a dismissible card
   that arrives over the name while the swarm holds it. The page scrolls
   underneath; the role is applied if given, and the header's role switcher
   becomes the way to change role afterwards.

Both decisions push the same way: **the work is the argument, so nothing
should stand between the visitor and it.** The check-in is offered, not
imposed; the copy is short enough to read without scrolling for it; and the
role still does its job, because it changes what is said rather than whether
something is said.

No design question is open. The plan can be written.

## Calls made while writing this (check these)

- **The spike is promoted, not discarded.** `spike/particle-morph` stays a
  labelled throwaway branch; its engine is cherry-picked into
  `feat/architecture-animation` as the substrate for the real thing.
- **The shared geometry is a path sampler, not a point list.** `WireMark`
  gains `geom`, `Pt` is exported, and `sampleWire` is the one way both
  renderers read a wire.
- **`lib/schematic.ts` stays pure.** No DOM, no WebGL. Two changes to it:
  the sampler, and `zigzag`'s spacing for a six-node graph.
- **`EIGHTX_DIAGRAM` is a separate export**, not a `PROJECTS` entry, so the
  work index does not change.
- **The printed-3D plates are deleted**, not kept alongside.
- **Ink is structural** — blue for nodes, orange for wires — because the
  existing `Shape` contract cannot express time-varying ink.
- **One claim, one number, one artifact** per scene.
- **The accent comes from misregistration, not a serif**, and the serif
  leaves the bundle entirely.
- **The cursor is a force.** No follower, no ring, no blend mode.
- **The still is the 2D schematic**, and the old plate art and its alt text
  go with the plates.
- **The check-in is offered, not imposed** (Sarthak's decision). The shell
  changes; the form, the conversation, the validation, the Sheet integration
  and the host bubble stay.
- **The role framing is compressed, not deleted** (Sarthak's decision). One
  field changes: `hook`, from a sentence or two to one sentence.

## Left to the builder

- The exact particle allocation between boxes and wires, and the flow speed
  along each wire.
- The z-depth treatment: how far the field sits off the page, and how the
  camera moves.
- The easing and timing of the morph.
- How the scene's still frame is rendered for reduced motion and no WebGL.
- The exact copy per scene, drafted from the verified sources in the site's
  voice.
- The mobile particle count and scene simplification.
- Whether the flow highlight on the currently-moving wire is worth a time
  varying ink attribute.
