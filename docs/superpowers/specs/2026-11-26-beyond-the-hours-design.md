# Beyond the Hours — portfolio redesign

Branch `feat/still-water`, cut from `f193ed9` (the last verified baseline). Replaces
attempts 2–4 (`d392d27`, `57541ff`, `0176398`), which stay on `feat/glacial-monolith`.

## Intent

Sarthak wants a portfolio that holds its own next to igloo.inc, aristidebenoist.com and
lusion.co without cloning any of them, and he wants it finished, not drafted for review.
All four earlier attempts failed in the first still frame. They tried to fake art
direction with primitive geometry: neon wireframes, a pipe-cross clone, stacked
chamfered slabs, and Canvas2D bars and circles. The hard bar is that every frame has to
read as a photograph of a real place, and none of it can be procedural programmer art.

## The idea

One world, a still lake in fog, rendered by a single full-screen scene shader.
There are no meshes. Everything is ray-traced analytically, so it stays optically
consistent:

- **Sky:** a gradient with low-sun glow, cloud streaks and a horizon haze band.
- **Water plane:** Fresnel reflections, a swell and up to 32 analytic ripple packets.
  The cursor leaves a wake (Lusion: cursor-reactive, physically grounded).
- **Monuments:** words set in condensed display type, standing on the horizon as
  vertical planes textured from a canvas. They are reflected in the water, softened by
  height fog, and they sink into and rise out of the lake to change from one chapter to
  the next (Igloo: seamless transitions within one world).
- **A floating water drop:** an analytic ellipsoid with two refractions. Like a real
  macro drop, it shows the scene inverted, monument letters included.
- **Finish:** grain, vignette and ACES.

Scrolling passes one day over the lake, which is where the name comes from. It is also
the title of Sarthak's own song, which ships in `/public/audio`. The sequence runs dawn,
day, dusk, night, then dawn again. Light chapters take the Igloo and Lusion tonal
register; the night chapters are Aristide's dark minimalism.

## Chapters (one continuous scroll)

| # | Chapter | Sky | Monument | World event (scrubbed, deterministic) | DOM |
|---|---|---|---|---|---|
| 0 | Hero | dawn | SARTHAK (tracked wide) | the drop floats and drips; the cursor leaves a wake | wordmark, one-line statement, live HUD |
| 1 | 8x | morning | 273 | the drop falls; 273 drops land over the chapter, one per merged PR (ring buffer of 32; a HUD counter carries the number) | role, period, highlights, metrics, case-study link |
| 2–4 | Flagships: Downbeat, Doomscroller, OSS-Scout | day to dusk | the project's proof (`0 B`, `1,100+`, `OWASP`) with a HUD note; the name is the page title | the real `diagram` nodes are laid out on the water; a pulse travels the pipeline and each node fires a drop; crosshair, number and hairline labels are projected from 3D; with sound on, Downbeat's drops land on the real beats of *Beyond the Hours* (`beats.json`) | index/total, title, hook, stack, links, case study |
| 5 | Index | night | the hovered project's name rises | its nodes fire | Aristide list of the other 7 projects, which expand inline |
| 6 | Record | night | each company in turn (8x, iMerit, AUGMENT, RAVWOLF) | sticky, one role per step: its lantern lights; on Augment's step its three accounts light around it; a coda step for school, honours, tools | the role in view |
| 7 | Contact | pre-dawn to dawn | HELLO, answering the hero | a new drop forms where the first one hung | "Let's talk", email, links; the message form and the visitor log open in a sheet; footer |

## HUD (fixed, crisp, restrained)

- **Top left:** the wordmark.
- **Top centre:** a 33-tick Aristide scrubber. It is draggable, has a proximity wave, and
  shows a `02 ▭ 08` chapter counter.
- **Top right:** the nav and the Sound toggle.
- **Bottom left:** the chapter caption.
- **Bottom right:** lake time, a clock driven by scroll (`06:12 · dawn` to `23:40 · night`).
- **Reticle:** hairline corner brackets lock onto hovered targets.
- **Changes:** HUD text changes use a short scramble decode.
- **Ink:** the HUD's ink colour follows the sky.

## Audio (muted by default)

- A synthesized water plink plays for each landing, panned by screen x and rate-limited.
- Scrubber ticks.
- With sound on in the Downbeat chapter, *Beyond the Hours* fades in.

## Real content only

- Copy comes from `lib/config.ts` and `lib/caseStudies.ts`, verified facts only.
- No invented metrics, and no per-day PR distribution: the counter shows only
  totals (273 and 23).

## Constraints

- **Target machine:** Intel HD 4000, measured at about 37 fps at full 1440×900 in the
  spike. That calls for adaptive internal resolution (0.6–1.0 scale), DPR capped at 1.5,
  rendering paused when hidden, and a mobile scale of about 0.6.
- **Graceful fallbacks:**
  - No WebGL2: a CSS gradient plus a DOM monument word.
  - `prefers-reduced-motion`: no Lenis, no scramble, a static world with no ambient
    ripples.
- **Console:** zero errors and zero warnings. The engine is raw WebGL2 with no
  `THREE.Clock`; three.js is removed if nothing else uses it.
- **Quality gates:**
  - vitest, eslint `--max-warnings=0`, tsc and `next build` all clean.
  - 0 px horizontal overflow on desktop and mobile.
  - A screenshot review on the real GPU.

## Preserved

- `/work/[slug]`: restyled into the same world, with a light editorial page and a still
  monument header.
- `/api/checkin` and `lib/checkin/*`.
- The `lib/dm` DM form.
- The backtick terminal. It is decoupled from `RoleProvider`, because `/work/*` had no
  provider and the terminal would crash there.
- SEO JSON-LD, the sitemap, robots, and OG images (restyled).

## Retired (with their tests)

- Print-shop chapters, morph swarm, opening, role switching and reordering, the
  illustrated host character, the work-index cards, the ending, and `public/character`.
- About 3,000 lines of legacy `globals.css`, rewritten from scratch.
- The tests that pin legacy CSS (`Flagship.test.ts`, `CheckInShell.test.ts`,
  `linkStyle.test.ts`) go with the code they test.

## Approaches considered

1. **Meshes plus PBR materials in three.js** (sculptural objects, glass or metal). This
   is what attempts 2–4 did. It is hard to make look non-procedural without authored
   assets, and it is heavy on an HD 4000.
2. **An image gallery of per-project artwork** in GLSL planes. There is no real project
   photography (the READMEs have only badges), so this collapses into abstract
   placeholders, which is how attempt 4 failed.
3. **Chosen: an analytic scene shader for one world.** It is photographic by
   construction because the optics are real, it is cheap, and it is original. It turns
   real data (273, beat times, architectures) into choreography.

## Left to the builder

Exact palettes per time of day, the scroll lengths of each chapter, the node layouts
per diagram kind, and the mobile layout, all tuned by screenshot.
