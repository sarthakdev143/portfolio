# The architecture is the animation: design

Date: 2026-11-22 · Owner: Sarthak Parulekar · Status: awaiting approval
Branch: `feat/architecture-animation` (off `feat/portfolio-redesign`)

## Intent

The site's headline is "I build things that *run themselves*." The redesign
claims it. This design makes the site *do* it.

The particle swarm already exists as a spike (`components/morph/`, 1,240 lines,
promoted from `spike/particle-morph`). Today it morphs into **icons** of the
projects: an inbox for 8x, a record for Downbeat, a magnifier for OSS-Scout,
phones for Doomscroller. Those are metaphors. The site's own content layer
already holds the real thing: `lib/schematic.ts` lays each project's `Diagram`
out into positioned, timed marks, and those four diagrams are four genuinely
different topologies.

So the swarm stops being a mascot and becomes the subject. Each flagship's
scene is **that project's actual architecture, running**: Downbeat's three
on-device models fanning out from one source and reconverging on the director;
OSS-Scout's six gates running left to right; Doomscroller's loop circulating
back on itself; 8x's one path through the agent graph, run 273 times.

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
- **Proof over prose.** The home page says one claim, one number and one
  artifact per project. The long version lives on `/work/<slug>`, which
  already exists and already works.
- **Keep the behaviour.** The check-in, role paths, case studies, SEO, DM form
  and terminal easter egg survive intact.
- **Craft over effect.** Type, links and motion are designed, not decorated.

## Non-goals

- No live AI model on the page. Concept D was rejected: it trades craft for
  novelty, and the risk sits in a service rather than in the work.
- No audio as the spine. Concept A was rejected as a spine (see *Approaches*),
  though the song stays in the repo and may be used locally.
- No CMS, no accounts, no database, no multi-page routing.
- No walking or bobbing character, and no character in the opening.
- No new analytics beyond the existing Google Analytics and the check-in Sheet.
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

- **Stack:** the existing app. Next.js 16.2 (App Router, Turbopack), React 19,
  Tailwind CSS 4, GSAP 3.15 + ScrollTrigger, Lenis, `three`. Next 16 has
  breaking changes; read `node_modules/next/dist/docs/` before writing
  framework code (`AGENTS.md`).
- **Dev machine:** Windows with roughly 1.6 GB of free RAM. One dev server at
  a time, no parallel heavy processes. (This is why the review browser is slow
  and why the background server got reaped mid-session on 15 November.)
- **Baseline:** `feat/portfolio-redesign` — 501 tests passing across 35 files,
  15 reviewed tasks, a11y and perf passes. Verified clean on this branch
  before any of this work began.
- **Deploy:** Vercel. Merging to `master` deploys production.
- **Content source of truth:** `lib/config.ts`, `lib/copy.ts`,
  `lib/chapterCopy.ts`, `lib/schematic.ts`.
- **Contact:** the existing Formspree DM endpoint stays.
- **Check-in data:** the Google Sheet through `CHECKIN_SHEET_URL`, unchanged.

## Approaches considered

Eight concepts were put to Sarthak (A–H). All eight were about the visual
layer; none of them touched the content model, which is where the real
"too much text" problem lives.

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

### 0 · The name

The swarm holds **SARTHAK PARULEKAR**, in the print world's two inks. One line
under it: *"Full-stack & AI engineer. Four startups in, still shipping."*

No character. No preloader bar. The name forms out of the swarm itself.

### 1 · The check-in

**Where it sits is the one structural decision Sarthak must confirm** — see
*Open questions*.

The recommended position: the check-in arrives **while the swarm holds the
name**, as a small printed card, and the page scrolls on underneath whether or
not it is answered. If a role is given, the path re-orders and re-frames. If
not, the explorer path plays. The character host stays, because a face
earns its place by turning a form into a conversation — but only here and in
the ending.

### 2 · The four architectures

Each flagship is one scene, one claim, one number.

| Chapter | Architecture | Diagram kind | What the swarm does |
|---|---|---|---|
| **8x** | One path through the agent graph, run 273 times | `graph` (zigzag) | Six stations — planner, worktree, CI, AI review, security audit, merge — with the number **273** counting the passes |
| **Downbeat** | One source, three on-device models, one director | `fanout` | Particles leave the source, split three ways, reconverge on the director |
| **OSS-Scout** | Screen, pick, fix, verify, critic, PR | `pipeline` | A stream runs left to right through six gates; each gate lights as a particle passes |
| **Doomscroller** | Clip, caption, approve, post, learn — and back to clip | `loop` | A closed circuit circulating, with the return lane visible |

Each scene carries exactly three things: a title, one line, one number
(273 · ~3 s · OWASP · 1,100+). The whole page is about 60 words, against
about 2,600.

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

### The new module

`components/morph/arch.ts` exports:

```ts
export function archShape(n: number, d: Diagram, layout: Layout): Shape
```

- **Box marks** become dense clouds filling the box's footprint, with a small
  z-jitter so the field has depth rather than being a decal.
- **Wire marks** become streams along the wire's polyline. Particles travel it
  in the order the diagram says, so the machine visibly runs in sequence.
- **Ink** follows the print world: riso blue for structure, fluo orange for
  the part that is moving right now.

### One change to the shared layout engine

`WireMark` currently carries only the SVG path string `d`. The 3D renderer
needs the point list. `route(pts, r)` already receives the points and throws
them away, so this is a small, well-tested addition: **`WireMark` gains
`pts: Pt[]`**, the same points `route()` was given. `d` is still produced for
the SVG renderer. `lib/schematic.ts` keeps its pure, testable character, and
both renderers now share one geometry.

### The 8x diagram

8x is not a `PROJECTS` entry — it is `EXPERIENCE_DATA[0]`, which is why
`lib/config.test.ts` says "PROJECTS holds three flagships". It needs a
`Diagram` of its own. It is added to `lib/config.ts` as a separate export
(`EIGHTX_DIAGRAM`), referenced by the 8x chapter and deliberately **not** a
`PROJECTS` entry, so the work index is unaffected.

Its `kind` is `"graph"`, whose `zigzag` layout already reads as "a path
through a graph" rather than a conveyor. Six nodes: planner, worktree, CI,
AI review, security audit, merge.

### Motion and choreography

- The swarm holds a shape; scroll scrubs the morph, as it does today.
- The morph between two architectures is the *peel*: each particle leaves at
  its own moment (`aRand`), so the shape comes apart and re-forms rather than
  sliding.
- Within a shape, particles flow along wires continuously. The flow rate is
  tied to the mark's `at`/`dur`, so the order of work is the order of motion.
- One WebGL context only, as today.

## The physics: a force on a system

The spike's hover was unsatisfying, and the reason is in the code.
`components/morph/stage.ts:91`:

```glsl
vec2 d = p.xy - uMouse;
float dist = length(d);
p.xy += (d / max(dist, 0.0001)) * smoothstep(1.3, 0.0, dist) * 0.55 * uMouseOn;
```

Three faults:

1. **Depth mismatch.** `uMouse` is computed on the z = 0 plane
   (`stage.ts:272`), but `p.xy` is each particle's own world position at its
   own z. A particle at z = −3 gets the same world push as one at z = 0, so on
   screen the disturbance does not sit under the cursor — it lands wherever
   the z = 0 slice falls. **Fix:** scale the displacement by depth, or repel
   in clip space.
2. **No momentum.** The displacement is a pure function of the cursor's
   *current* position, recomputed every frame. Particles snap straight back.
   It is a positional hack, not a simulation. **Fix:** give each particle a
   velocity and integrate a spring toward rest, so the wake trails and
   settles.
3. **Purely radial.** A hole punched in a shape reads as a hole. Real
   disturbance has a vortex. **Fix:** add the perpendicular component of `d`,
   so it reads as fluid.

Also: `smoothstep(1.3, 0.0, dist)` is in world units, so the disturbance is a
different fraction of the shape on a phone than on a desktop. **Fix:** make
the radius proportional to the scene's scale.

**And the behaviour changes with the concept.** If the swarm is a running
system, the cursor is not a cursor — it is a hand on the machine. Dragging
pushes flow off its path and the system re-routes around it. The physics gets
a *reason* to exist, which is why it will read as physical rather than as a
magnet effect.

## Typography and links

**Type.** One family, two widths, plus mono for labels. Archivo already is
the right choice at a 62–70 % width axis — push it, do not dilute it.

- **Instrument Serif goes.** It is the single loudest "college student"
  signal in the type system.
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
text", and the spike fixed it by **deleting 2,540 words**, not by animating
them. That decision is now explicit and survives every chapter:

- **Home:** one claim, one number, one artifact per project. ~60 words total.
- **`/work/<slug>`:** the long version, already built, already server-rendered,
  already in the sitemap, already carrying its own JSON-LD.
- **Check-in and role copy** stay as they are. They are already tight.

## Performance and accessibility

- One WebGL context, as today. DPR capped at 1.5 on mobile, 1.75 on desktop.
- The swarm's first frame is HTML and CSS; the canvas fades in.
- Under `prefers-reduced-motion`, the scenes become stills in the same print
  style and the morphs become fades.
- Without WebGL, each scene shows its printed still.
- Mobile: fewer particles (14,000 rather than 30,000), no scroll pinning
  where it fights touch scrolling, real HTML text at readable sizes.
- Targets: Lighthouse performance ≥ 85 on mobile, LCP < 2.5 s, CLS < 0.05.
- Keyboard: the scene is decorative and never holds focus. Every scene has a
  text equivalent in the HTML.

## What survives and what is replaced

**Survives untouched (~4,400 lines, tested):**

| | Lines |
|---|---|
| Check-in: form, conversation, scroll lock, API | 1,411 |
| Terminal easter egg | 439 |
| Ending and DM form | 355 |
| Role paths and role copy | 292 |
| Case studies and SEO | 417 |
| Content: config, copy, chapter copy, schematic | 1,351 |
| Index, header, footer, analytics | ~700 |

**Replaced (~5,200 lines):** `components/three/scenes` (2,586),
`components/morph` (1,149 — amended, not discarded), `components/opening`
(425), `components/chapters` (1,075, restructured around the new scenes).

The printed-3D plates are deleted. The work index's 2D `ProjectSchematic`
cards stay: they are the hover previews, and they are already right.

## Open questions

These are for Sarthak, not for the builder. They are the decisions this
design cannot make on his behalf.

1. **Does the check-in still gate the page?** The redesign chose a hard gate
   after the opening. This design recommends making it **soft** — the page
   scrolls regardless, and the role is applied if given. Reason: an Awwwards
   reviewer who lands on a form will not reach the work, and the work is the
   whole argument. Cost: it reverses a decision made earlier, and the
   role-path feature loses some of its force. (Sarthak's call.)
2. **Does the host stay?** Recommended: yes, in the check-in and the ending
   only; no character in the opening, where the swarm does the work.
3. **Is the song used at all?** It stays in the repo either way. If it plays
   at all, it is opt-in and never the spine.

## Calls made while writing this (check these)

- **The spike is promoted, not discarded.** `spike/particle-morph` stays a
  labelled throwaway branch; its engine is cherry-picked into
  `feat/architecture-animation` as the substrate for the real thing.
- **`WireMark` gains `pts`.** One shared geometry for both renderers.
- **`EIGHTX_DIAGRAM` is a separate export**, not a `PROJECTS` entry, so the
  work index does not change.
- **`lib/schematic.ts` stays pure.** No DOM, no WebGL. The 3D renderer is a
  separate module that consumes `Layout`.
- **The printed-3D plates are deleted**, not kept alongside. Full
  replacement, as in the previous redesign.
- **One claim, one number, one artifact** per chapter on the home page.
- **The accent comes from misregistration, not a serif.**
- **The cursor is a force.** No follower, no ring, no blend mode.

## Left to the builder

- The exact particle allocation between boxes and wires, and the flow speed
  along each wire.
- The z-depth treatment: how far the field sits off the page, and how the
  camera moves.
- The colour split between static structure and moving parts.
- The easing and timing of the morph.
- How the scene's still frame is rendered for reduced motion and no WebGL.
- The exact copy per scene, drafted from the verified sources in the site's
  voice.
- The mobile particle count and scene simplification.
