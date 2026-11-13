# Portfolio Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the template-looking portfolio with a story-driven, print-world site. It has a work-led opening, a character host who runs a check-in, four role-specific paths through the same content, printed-3D flagship chapters, a work index, and a conversational ending.

**Architecture:**
- **Content and data:** all content stays in `lib/config.ts`. Pure modules in `lib/` decide role order, copy, age and check-in validation, and are unit-tested.
- **Rendering:** one server-rendered page holds all content (explorer order) for crawlers. A client `RoleProvider` overlays the opening and check-in, then re-orders the chapters for the chosen role.
- **3D:** vanilla three.js scenes render through one shared halftone/riso post-process. They are mounted lazily by a `SceneCanvas` that leases the single WebGL context.

**Tech Stack:** Next.js 16.2 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP 3.15 + ScrollTrigger, Lenis, three (new), Vitest (new, unit tests).

**Spec:** `docs/superpowers/specs/2026-11-14-portfolio-redesign-design.md`

## Global Constraints

- Next 16 has breaking changes. Read the relevant guide in `node_modules/next/dist/docs/` before writing framework code (route handlers: `01-app/03-api-reference/03-file-conventions/route.md`). `request.geo` no longer exists; read the `x-vercel-ip-country` header.
- **Palette** (no dark mode):
  - paper `#f8ecdf`
  - ink `#171514`
  - riso blue `#2a3cc0`
  - fluorescent orange `#ff5b2e`
  - muted `#6f655c`
- **Fonts** via `next/font/google`: Archivo (display heavy and condensed, about 62–70% width; also the body face), Instrument Serif italic (accent), JetBrains Mono (labels).
- **Opening copy (verbatim):** headline "I build things that *run themselves*." with "run themselves" in Instrument Serif italic, riso blue. Proof line "Full-stack & AI engineer. Four startups in, still shipping."
- **The 273-PR figure must not appear in the opening.** It belongs to the 8x chapter only.
- **Age:** mentioned once, in body-size text in the origins chapter, never as a headline or stat. Only `BIRTH = { year: 2008, month: 5 }` is stored; never the full date.
- **Check-in role note (verbatim):** "Each role gets a different experience of this site. Pick the one that fits you."
- **Role labels:** Founder · Recruiter / Hiring · Engineer · Just exploring.
- **Privacy line (verbatim):** "I use this only to know who's visiting. It's never shared or sold."
- **Character:** appears only in the opening, check-in and ending. No walking, and no SVG displacement or "line boil" filter.
- **No third-party footage.** Doomscroller phones show generated print frames. Downbeat uses only `beyond-the-hours.mp3`, and audio is opt-in.
- `CHECKIN_SHEET_URL` is a server-only env var and must never be sent to the client.
- **WebGL:**
  - DPR capped at 1.5 (1.0 on viewports under 768px).
  - At most one live WebGL context.
  - Each scene lazy-loads near the viewport and is disposed when it leaves.
  - Without WebGL, or with `prefers-reduced-motion`, a still image shows instead.
- **Targets:** Lighthouse mobile performance ≥ 85, LCP < 2.5 s (the opening's first frame is HTML and CSS), CLS < 0.05.
- **Claims** must match the sources listed in the spec's "Content sources".
- **Low-memory machine (about 1.6 GB free):** never run `next dev` and `next build` at the same time; stop the dev server before a build. Use `npx vitest run` (not watch mode).

## Review Focus

1. **Junk in localStorage** (invalid JSON, an old shape, an unknown role). The visitor should be treated as new, with no crash. Pinned in Task 2 (`loadVisitor` tests).
2. **The Sheet is down, slow or unset at submit.** The visitor must still get in within about 4 s, with the failure logged only server-side. Pinned in Task 2 (`forwardToSheet` timeout/failure tests and the route test).
3. **Unusual but valid input:** a 200-character name, emoji, `name+tag@x.co`, LinkedIn given as `in/foo`, `@foo` or a URL with a query string. These should be accepted, trimmed, capped and canonicalised. Pinned in Task 2 (`validateCheckin`/`normalizeLinkedIn` tests).
4. **Role switch mid-page.** Every role must still see every chapter, in the new order, with ScrollTrigger refreshed (no dead pins). Pinned in Task 1 (`chaptersFor` permutation test), plus the manual check in Task 8.
5. **WebGL unavailable or lost** (old GPU, too many tabs). The still image must show and the page keep working. Pinned in Task 9 (`createLeasePool` and the `canUseWebGL` null-context test).

---

## File structure

| Path | Responsibility |
|---|---|
| `lib/config.ts` (modify) | Content. Add `tier`, a `slug` per project, the PDF research project, `BIRTH`, and the index-only fields. |
| `lib/roles.ts` | `Role`, `ROLES`, `ChapterId`, `CHAPTER_ORDER`, `chaptersFor`, `skillsModeFor`. |
| `lib/age.ts` | `ageOn(date)`. |
| `lib/copy.ts` | Host lines and per-role chapter framing. |
| `lib/checkin/schema.ts` | `CheckinInput`, `normalizeLinkedIn`, `validateCheckin`, `isLikelyBot`. |
| `lib/checkin/sheet.ts` | `buildSheetRow`, `forwardToSheet`. |
| `lib/checkin/visitor.ts` | `Visitor`, `loadVisitor`, `saveVisitor`. |
| `lib/checkin/flow.ts` | `checkinReducer` (the conversational state machine). |
| `app/api/checkin/route.ts` | `POST` handler. |
| `scripts/checkin-sheet.gs`, `docs/CHECKIN_SETUP.md` | The Apps Script and the 5-minute setup guide for Sarthak. |
| `components/print/*` | `Grain`, `RegistrationMark`, `MaskReveal`, `Misregister`, `MagneticButton`, `useReducedMotion`. |
| `components/role/*` | `RoleProvider`/`useRole`, `RoleSwitch`. |
| `components/host/*` | `Host`, `HostBubble`; assets in `public/character/`. |
| `components/opening/Opening.tsx` | The opening sequence. |
| `components/checkin/CheckIn.tsx` | The conversational check-in UI. |
| `components/chapters/*` | `Flagship`, `HowItWorks`, `Career`, `Origins`, `Skills`, `Path`. |
| `components/three/*` | `pipeline.ts` (renderer + print shader), `lease.ts`, `SceneCanvas.tsx`, `scenes/{inbox,waveform,magnifier,phones}.ts` and their pure `*.layout.ts` helpers. |
| `components/work-index/*` | `WorkIndex`, `IndexRow` (reuses `ProjectSchematic`). |
| `components/ending/*` | `Ending`, `DmForm`. |
| `app/page.tsx`, `app/layout.tsx`, `app/globals.css`, `app/opengraph-image.tsx` (modify) | Composition, fonts, tokens, OG image. |
| **Delete** | `components/{HeroSection,CurvedLoop,HUD,ExperienceShowcase,ProjectGallery,ProjectCard,Preloader,ScrollReveal,BlurText,Noise}.tsx` |

Tests live next to their modules as `*.test.ts`.

---

### Task 1: Test harness, roles, age, content tiers

**Files:**
- Modify: `package.json`, `lib/config.ts`
- Create: `vitest.config.ts`, `lib/roles.ts`, `lib/age.ts`
- Test: `lib/roles.test.ts`, `lib/age.test.ts`, `lib/config.test.ts`

**Interfaces:**
- **Produces:**
  - `type Role = "founder" | "recruiter" | "engineer" | "explorer"`
  - `const ROLES: readonly { id: Role; label: string }[]`
  - `type ChapterId = "8x" | "downbeat" | "oss-scout" | "doomscroller" | "career" | "origins" | "index"`
  - `const CHAPTER_ORDER: Record<Role, ChapterId[]>`
  - `chaptersFor(role: Role | null): ChapterId[]` (null → explorer)
  - `skillsModeFor(role: Role | null): "compact" | "full" | "inline"`
  - `ageOn(date: Date): number`
  - In `lib/config.ts`: `BIRTH = { year: 2008, month: 5 } as const`. Each `PROJECTS` entry gains `slug: string` and `tier: "flagship" | "index"`, plus a new PDF research entry.

- [ ] **Step 1:** Add the test harness.
  - Run `npm i -D vitest@3`.
  - Add script `"test": "vitest run"`.
  - Create `vitest.config.ts` with `environment: "node"`, `include: ["**/*.test.ts"]`, `exclude: ["node_modules", ".next", ".claude"]` and alias `"@"` → project root.
- [ ] **Step 2:** Write the failing tests.

```ts
// lib/roles.test.ts
import { ROLES, CHAPTER_ORDER, chaptersFor, skillsModeFor } from "./roles";
const ALL = ["8x","downbeat","oss-scout","doomscroller","career","origins","index"];
test("labels", () => expect(ROLES.map(r => r.label)).toEqual(["Founder","Recruiter / Hiring","Engineer","Just exploring"]));
test("every role sees every chapter exactly once", () => {
  for (const r of ROLES) expect([...chaptersFor(r.id)].sort()).toEqual([...ALL].sort());
});
test("orders from the spec table", () => {
  expect(CHAPTER_ORDER.founder).toEqual(["8x","downbeat","doomscroller","oss-scout","career","origins","index"]);
  expect(CHAPTER_ORDER.recruiter).toEqual(["career","8x","downbeat","oss-scout","doomscroller","origins","index"]);
  expect(CHAPTER_ORDER.engineer).toEqual(["downbeat","8x","oss-scout","doomscroller","index","career","origins"]);
  expect(CHAPTER_ORDER.explorer).toEqual(["origins","downbeat","8x","oss-scout","doomscroller","career","index"]);
});
test("null role falls back to explorer", () => expect(chaptersFor(null)).toEqual(CHAPTER_ORDER.explorer));
test("skills modes", () => {
  expect(skillsModeFor("recruiter")).toBe("full");
  expect(skillsModeFor("engineer")).toBe("inline");
  expect(skillsModeFor("founder")).toBe("compact");
  expect(skillsModeFor(null)).toBe("compact");
});

// lib/age.test.ts
import { ageOn } from "./age";
test("before May of a year", () => expect(ageOn(new Date(2026, 3, 30))).toBe(17));
test("from May of a year", () => expect(ageOn(new Date(2026, 4, 1))).toBe(18));
test("Nov 2026", () => expect(ageOn(new Date(2026, 10, 14))).toBe(18));
test("Oct 2025 (RavWolf start)", () => expect(ageOn(new Date(2025, 9, 1))).toBe(17));

// lib/config.test.ts
import { PROJECTS, BIRTH } from "./config";
// 8x is an experience entry (EXPERIENCE_DATA[0]), not a project, so PROJECTS holds three flagships.
test("flagship projects", () =>
  expect(PROJECTS.filter(p => p.tier === "flagship").map(p => p.slug)).toEqual(["downbeat","doomscroller","oss-scout"]));
test("index holds the seven others", () =>
  expect(PROJECTS.filter(p => p.tier === "index").map(p => p.slug).sort()).toEqual(
    ["pdf-encryption-research","seekcode","sentinel-c2","shadow","toofan-express","wingman","yt-automation-factory"]));
test("ten projects in total", () => expect(PROJECTS).toHaveLength(10));
test("birth stores year and month only", () => expect(Object.keys(BIRTH).sort()).toEqual(["month","year"]));
```

- [ ] **Step 3:** Run `npx vitest run lib`. Expected: FAIL (modules or fields missing).
- [ ] **Step 4:** Implement `lib/roles.ts` and `lib/age.ts`. In `lib/config.ts`:
  - Add `BIRTH`, and `slug`/`tier` on every project.
  - Add a `YT AUTOMATION FACTORY` entry (link `https://github.com/sarthakdev143-lite/ultimate-youtube-automation`, copy from the resume) and a `PDF ENCRYPTION RESEARCH` entry. Its link is `https://github.com/sarthakdev143-lite/pdf-encryption-research`. Its copy is: about 7,000 probes across 6 engines; 3 bugs; headline "medium-severity (self-assessed) ReportLab AES-256 bug: correct password fails in MuPDF, pypdf and pdfminer; fix PR open". It must not be called a confidentiality vulnerability.
  - Give both a `diagram` in the existing `ProjectSchematic` shapes.
- [ ] **Step 5:** Run `npx vitest run lib`. Expected: PASS.
- [ ] **Step 6:** Commit with `feat: roles, age and content tiers with unit tests`.

### Task 2: Check-in domain and API (validation, Sheet, visitor, flow, route)

**Files:**
- Create: `lib/checkin/{schema,sheet,visitor,flow}.ts`, `app/api/checkin/route.ts`, `scripts/checkin-sheet.gs`, `docs/CHECKIN_SETUP.md`
- Test: `lib/checkin/{schema,sheet,visitor,flow}.test.ts`, `app/api/checkin/route.test.ts`

**Interfaces:**
- **Consumes:** `Role`, `ROLES` (Task 1).
- **Produces:**
  - `type CheckinInput = { name: string; email: string; linkedin: string | null; role: Role; reason: string; source: string; honeypot: string; elapsedMs: number }`
  - `normalizeLinkedIn(input: string): { url: string | null } | { error: string }`
  - `validateField(field: "name" | "email" | "linkedin" | "role" | "reason" | "source", value: string): { value: string | null } | { error: string }`. It is the single home of the per-field rules, used by both `validateCheckin` and `checkinReducer`.
  - `validateCheckin(raw: unknown): { ok: true; value: CheckinInput } | { ok: false; errors: Partial<Record<keyof CheckinInput, string>> }`
  - `isLikelyBot(v: CheckinInput): boolean` (honeypot non-empty, or `elapsedMs < 2500`)
  - `type SheetRow = { timestamp: string; name: string; email: string; linkedin: string; role: Role; reason: string; source: string; country: string; referrer: string; userAgent: string }`
  - `buildSheetRow(v: CheckinInput, meta: { at: Date; country: string | null; referrer: string | null; userAgent: string | null }): SheetRow`
  - `forwardToSheet(row: SheetRow, url: string | undefined, fetchImpl?: typeof fetch, timeoutMs?: number): Promise<"sent" | "skipped" | "failed">` (default timeout 4000)
  - `type Visitor = { name: string; role: Role; at: string }`, `VISITOR_KEY = "sp.visitor.v1"`
  - `loadVisitor(storage: Pick<Storage, "getItem"> | null): Visitor | null`
  - `saveVisitor(storage: Pick<Storage, "setItem"> | null, v: Visitor): void` (never throws)
  - `type Step = "name" | "email" | "linkedin" | "role" | "reason" | "source" | "submitting" | "done"`
  - `type CheckinState = { step: Step; answers: Partial<CheckinInput>; error: string | null }`
  - `type CheckinAction = { type: "answer"; value: string } | { type: "skip" } | { type: "back" } | { type: "submitted" } | { type: "failed"; message: string }`
  - `checkinReducer(s: CheckinState, a: CheckinAction): CheckinState`, `initialCheckin: CheckinState`
  - `POST /api/checkin`: JSON body of `CheckinInput` fields → `200 { ok: true }` or `400 { ok: false, errors }`

- [ ] **Step 1:** Write the failing tests (key assertions; add the obvious negatives alongside).

```ts
// schema.test.ts
expect(normalizeLinkedIn("")).toEqual({ url: null });
expect(normalizeLinkedIn("in/sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
expect(normalizeLinkedIn("@sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
expect(normalizeLinkedIn("https://linkedin.com/in/sarthak-parulekar/?utm=x")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
expect(normalizeLinkedIn("https://evil.com/in/x")).toHaveProperty("error");
const base = { name: "  Priya  ", email: "priya+hire@x.co", linkedin: "", role: "founder", reason: "Hiring", source: "LinkedIn", honeypot: "", elapsedMs: 9000 };
expect(validateCheckin(base)).toMatchObject({ ok: true, value: { name: "Priya", linkedin: null } });
expect(validateCheckin({ ...base, name: "x".repeat(200) })).toMatchObject({ ok: true, value: { name: "x".repeat(80) } });
expect(validateCheckin({ ...base, name: "Ana 🚀" })).toMatchObject({ ok: true });
expect(validateCheckin({ ...base, email: "nope" })).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
expect(validateCheckin({ ...base, role: "ceo" })).toMatchObject({ ok: false, errors: { role: expect.any(String) } });
expect(validateCheckin(null)).toMatchObject({ ok: false });
expect(isLikelyBot({ ...(validateCheckin(base) as any).value, honeypot: "x" })).toBe(true);
expect(isLikelyBot({ ...(validateCheckin(base) as any).value, elapsedMs: 900 })).toBe(true);

// sheet.test.ts
const row = buildSheetRow(v, { at: new Date("2026-11-14T10:00:00Z"), country: "IN", referrer: null, userAgent: "UA" });
expect(row).toMatchObject({ timestamp: "2026-11-14T10:00:00.000Z", country: "IN", referrer: "", linkedin: "" });
expect(await forwardToSheet(row, undefined)).toBe("skipped");
expect(await forwardToSheet(row, "https://s", async () => new Response("ok"))).toBe("sent");
expect(await forwardToSheet(row, "https://s", async () => { throw new Error("down"); })).toBe("failed");
expect(await forwardToSheet(row, "https://s", (() => new Promise(() => {})) as any, 50)).toBe("failed"); // timeout

// visitor.test.ts
const mem = (v: string | null) => ({ getItem: () => v });
expect(loadVisitor(null)).toBeNull();
expect(loadVisitor(mem("{not json"))).toBeNull();
expect(loadVisitor(mem(JSON.stringify({ name: "A", role: "ceo", at: "x" })))).toBeNull();
expect(loadVisitor(mem(JSON.stringify({ name: "A", role: "engineer", at: "2026-11-14" })))).toEqual({ name: "A", role: "engineer", at: "2026-11-14" });
expect(() => saveVisitor({ setItem: () => { throw new Error("quota"); } }, { name: "A", role: "founder", at: "t" })).not.toThrow();

// flow.test.ts
let s = checkinReducer(initialCheckin, { type: "answer", value: "Priya" }); expect(s.step).toBe("email");
s = checkinReducer(s, { type: "answer", value: "bad" }); expect(s.step).toBe("email"); expect(s.error).not.toBeNull();
s = checkinReducer(s, { type: "answer", value: "p@x.co" }); expect(s.step).toBe("linkedin");
s = checkinReducer(s, { type: "skip" }); expect(s.step).toBe("role"); expect(s.answers.linkedin).toBeNull();
s = checkinReducer(s, { type: "back" }); expect(s.step).toBe("linkedin");
expect(checkinReducer({ ...initialCheckin, step: "name" }, { type: "skip" }).step).toBe("name"); // name not skippable

// route.test.ts: import { POST } from "./route"; mock global fetch; with CHECKIN_SHEET_URL unset
// → valid body returns 200 {ok:true}; invalid email returns 400; honeypot body returns 200 and fetch not called.
```

- [ ] **Step 2:** Run `npx vitest run lib/checkin app/api`. Expected: FAIL.
- [ ] **Step 3:** Implement the four modules and the route.
  - **Validation rules:**
    - name: trimmed, 1–80 characters (truncate beyond 80).
    - email: ≤ 254 characters, matching `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
    - role: in `ROLES`.
    - reason: ≤ 200 characters.
    - source: ≤ 120 characters.
    - LinkedIn: the host must be `linkedin.com` or `www.linkedin.com` and the path `/in/<handle>`; strip query and fragment.
  - **Route:**
    - Validate the body.
    - If `isLikelyBot`, return `{ ok: true }` without forwarding.
    - Otherwise build the row from the request headers (`x-vercel-ip-country`, `referer`, `user-agent`).
    - Await `forwardToSheet(row, process.env.CHECKIN_SHEET_URL)`, and `console.error` on `"failed"`.
    - Always return 200 for valid input.
  - **`scripts/checkin-sheet.gs`:** `doPost(e)` parses JSON and `appendRow`s the `SheetRow` fields in the type's order, writing the header row if the sheet is empty.
  - **`docs/CHECKIN_SETUP.md`:**
    - Create the sheet.
    - Open Extensions → Apps Script and paste the script.
    - Deploy as a web app, set to "Execute as me" with access for "Anyone".
    - Copy the URL into Vercel as `CHECKIN_SHEET_URL` for Production and Preview.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS.
- [ ] **Step 5:** Commit with `feat(checkin): validation, sheet forwarding, visitor memory, flow and API`.

### Task 3: Print visual system and page skeleton (all content, static)

**Files:**
- Modify: `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/opengraph-image.tsx`
- Create: `components/print/Grain.tsx`, `components/print/RegistrationMark.tsx`, `components/role/RoleProvider.tsx`, `components/role/RoleSwitch.tsx`, `components/chapters/{Path,Flagship,HowItWorks,Career,Origins,Skills}.tsx`, `components/work-index/{WorkIndex,IndexRow}.tsx`, `components/ending/Ending.tsx`, `components/SiteHeader.tsx`, `components/SiteFooter.tsx`
- Delete: the components listed in the file table, except keep `Terminal.tsx`, `ProjectSchematic.tsx` and `SmoothScroll.tsx`.

**Interfaces:**
- **Consumes:** Task 1 (`chaptersFor`, `skillsModeFor`, `PROJECTS`, `EXPERIENCE_DATA`, `ageOn`) and Task 2 (`Visitor`, `loadVisitor`).
- **Produces:**
  - `RoleProvider` and `useRole(): { role: Role | null; visitor: Visitor | null; admitted: boolean; setRole(r: Role): void; admit(v: Visitor): void }`
  - `<Path />` renders `chaptersFor(role)`, each chapter as `<section id={chapterId} data-chapter={chapterId}>`.
  - `<Flagship id: ChapterId>` with slots `scene?: ReactNode` and `howItWorksOpen: boolean`.
  - Tailwind tokens: `--color-paper`, `--color-ink`, `--color-blue`, `--color-orange`, `--color-muted`, and font variables `--font-display`, `--font-serif`, `--font-mono`.

- [ ] **Step 1:** Set the fonts in `layout.tsx`:
  - `Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" })`
  - `Instrument_Serif({ weight: "400", style: ["normal","italic"], variable: "--font-serif" })`
  - `JetBrains_Mono`
  - Remove the `dark` class, `HUD` and `Noise`. Add `<Grain />`. Keep the GA scripts and `SmoothScroll`.
- [ ] **Step 2:** Replace the theme tokens in `globals.css` with the palette. Set `body { background: var(--color-paper); color: var(--color-ink) }`. Drop the shadcn imports if nothing uses them; grep `components/ui` first.
- [ ] **Step 3:** Build the static page.
  - `page.tsx` = `RoleProvider` > `SiteHeader` (name + `RoleSwitch`) > `Path` > `Ending` > `SiteFooter`.
  - Every chapter renders its full text content from config.
    - **8x:** from `EXPERIENCE_DATA[0]`, including the 273/23/4 metrics.
    - **Career:** every role and its dates.
    - **Origins:** Head Boy, school, the internship, and the `ageOn` sentence in body text.
    - **Index:** the seven index projects.
  - This is server-rendered; there is no animation yet.
- [ ] **Step 4:** Restyle the OG image to paper/ink/orange, with the headline "I build things that run themselves." and the name.
- [ ] **Step 5:** Verify.
  - Run `npx vitest run`, then `npm run build`. Expected: both pass.
  - Then `npx next start -p 3123`, and `curl -s localhost:3123 | grep -c 'data-chapter='`. Expected: `7`.
  - Grep the HTML for `273`. It should appear only inside `id="8x"`.
- [ ] **Step 6:** Commit with `feat: print visual system and server-rendered page skeleton`.

### Task 4: Motion primitives and smooth scroll

**Files:**
- Modify: `components/SmoothScroll.tsx`
- Create: `components/print/{useReducedMotion.ts,MaskReveal.tsx,Misregister.tsx,MagneticButton.tsx}`

**Interfaces:**
- **Produces:**
  - `useReducedMotion(): boolean`
  - `<MaskReveal lines={ReactNode[]} as?: "h1"|"h2"|"p" scrub?: boolean>` (each line slides up from its own overflow mask)
  - `<Misregister>`: children rendered three times (ink, blue offset, orange offset) that settle to alignment on enter
  - `<MagneticButton href?: string onClick?>`

- [ ] **Step 1:** Fix `SmoothScroll`. It currently calls `lenis.raf` both from its own `requestAnimationFrame` loop and from the GSAP ticker, which doubles the speed. Keep only the GSAP ticker. Skip Lenis entirely when `useReducedMotion()` is true.
- [ ] **Step 2:** Implement the primitives with GSAP. Each returns static, visible content when reduced motion is on.
- [ ] **Step 3:** Verify with `npm run build` (expected to pass). Then, on `next start`, use the browser tool at 1440×900:
  - Scroll the page and confirm one scroll notch moves about one notch.
  - Emulate `prefers-reduced-motion: reduce` and confirm all text is visible without scrolling animations.
- [ ] **Step 4:** Commit with `feat(print): motion primitives; fix double-driven Lenis`.

### Task 5: Character host

**Files:**
- Create: `components/host/{Host.tsx,HostBubble.tsx,host.ts}`, `public/character/*.webp`
- Test: `components/host/host.test.ts`

**Interfaces:**
- **Produces:**
  - `type HostPose = "idle" | "wave" | "talk" | "think" | "celebrate" | "laptop" | "point"`
  - `type HostFace = "neutral" | "smile" | "laugh" | "surprised" | "wink" | "talking" | "blink" | "curious" | "determined"`
  - `poseSrc(p: HostPose): string` → `/character/g-<pose>.webp`
  - `faceSrc(f: HostFace): string` → `/character/f-<index>.webp`, in the order neutral 0 … determined 8
  - `<Host pose face? size?: "lg" | "md">`
  - `<HostBubble text face onDone? side?: "left" | "right">` (types at about 22 ms per character; the face chip alternates `talking` while typing)

- [ ] **Step 1:** Copy `g-{idle,wave,talk,think,celebrate,laptop,point}.webp` and `f-0..8.webp` from `../../assets-raw/character/mock/` into `public/character/`. That's the repo-relative `Portfolio/assets-raw/character/mock/`. Regenerate with `cut_character.py` if a file is missing.
- [ ] **Step 2:** Write the test: `expect(poseSrc("wave")).toBe("/character/g-wave.webp"); expect(faceSrc("determined")).toBe("/character/f-8.webp"); expect(faceSrc("neutral")).toBe("/character/f-0.webp")`. Run it and see it fail.
- [ ] **Step 3:** Implement.
  - **Pose change:** a 120 ms scale (1.04, 0.96) "pop" with `next/image` (`priority` only for the opening's wave pose).
  - **Breathing:** a CSS keyframe scale of 1.006/1.014 over 3.2 s, from the feet.
  - **No filters.**
  - Under reduced motion, the bubble shows its full text immediately.
- [ ] **Step 4:** Run `npx vitest run components/host`. Expected: PASS.
- [ ] **Step 5:** Commit with `feat(host): character host and typing speech bubble`.

### Task 6: Opening sequence

**Files:**
- Create: `components/opening/Opening.tsx`, `components/print/Preload.tsx`
- Modify: `app/page.tsx`, `lib/copy.ts` (create with `HOST_LINES`)

**Interfaces:**
- **Consumes:** `MaskReveal`, `Misregister` (Task 4), `Host`, `HostBubble` (Task 5), `useRole` (Task 3).
- **Produces:**
  - `HOST_LINES.greeting = "Hey, I'm Sarthak. Before the tour: who's visiting?"`
  - `HOST_LINES.returning = (name: string) => \`Welcome back, ${name}.\``
  - `<Opening onDone: () => void>`

- [ ] **Step 1:** Build the opening.
  - **Preload:** a registration mark that draws in, about 600 ms, CSS only. It is not a progress bar.
  - **Headline:** `MaskReveal` with verbatim copy, then the proof line.
  - **Host:** wave pose with the greeting bubble, appearing after the headline. If a visitor is already stored, use `returning(name)` and call `onDone` right away.
  - **Scroll:** the opening section is pinned for about 100vh of scroll and scrubbed. At the end it calls `onDone`.
  - The first frame is HTML and CSS only, for LCP.
- [ ] **Step 2:** Verify on `next start` with the browser tool:
  - At 1440×900 and 390×844, the headline is readable in the first viewport and the host does not cover it.
  - There is no text overflow on 390.
  - Lighthouse (mobile) shows LCP < 2.5 s.
- [ ] **Step 3:** Commit with `feat(opening): kinetic headline and host greeting`.

### Task 7: Conversational check-in

**Files:**
- Create: `components/checkin/CheckIn.tsx`
- Modify: `app/page.tsx`, `lib/copy.ts` (prompts)

**Interfaces:**
- **Consumes:** `checkinReducer`, `validateCheckin`, `saveVisitor` (Task 2); `useRole().admit` (Task 3); `Host`/`HostBubble` (Task 5).
- **Produces:** the `CHECKIN_PROMPTS` record keyed by `Step`. It holds the prompt copy, the role note (verbatim) on `role`, the privacy line (verbatim) on `name`, the reason choices per role, and the source choices: LinkedIn / GitHub / Referral / Google / Other.

- [ ] **Step 1:** Implement.
  - **Layout:** one question at a time in bubbles beside the host. Use the poses talk, think on validation errors, and celebrate on the role pick and on submit.
  - **Form:** a hidden honeypot input named `company`. `elapsedMs` is measured from when the check-in appears.
  - **Submit:** POST to `/api/checkin`. On a 200 response, or on a network failure (the visitor is still admitted), call `saveVisitor` then `admit`.
  - **Interaction:** Enter submits and Esc goes back. Every input has a visible label. Focus moves to each new question.
  - **Blocking:** the check-in overlays the page after the opening, so the page under it is not scrollable until admitted. Use `getLenis()?.stop()`, then `start()`.
- [ ] **Step 2:** Verify on `next start` with `CHECKIN_SHEET_URL` unset:
  - Complete the check-in by keyboard only. You are admitted, and the server log shows no Sheet call (`skipped`).
  - Reload. You are greeted by name, with no form.
  - Clear storage and enter junk in `sp.visitor.v1`. Reload. The form appears.
- [ ] **Step 3:** Commit with `feat(checkin): conversational host check-in`.

### Task 8: Role paths and chapter copy

**Files:**
- Modify: `lib/copy.ts` (add `CHAPTER_COPY`), `components/chapters/*`, `components/role/RoleSwitch.tsx`
- Test: `lib/copy.test.ts`

**Interfaces:**
- **Consumes:** `chaptersFor`, `skillsModeFor` (Task 1), `useRole` (Task 3).
- **Produces:**
  - `type ChapterCopy = { kicker: string; headline: string; hook: string; proof: string[] }`
  - `CHAPTER_COPY: Record<ChapterId, Record<Role, ChapterCopy>>`
  - `ENDING_LINES: Record<Role, string>`

- [ ] **Step 1:** Write the test.
  - Every `CHAPTER_COPY[chapter][role]` has a non-empty `headline`, `hook` and at least one `proof`.
  - `JSON.stringify(HOST_LINES)` does not contain `"273"`.
  - `CHAPTER_COPY["8x"].founder.proof.join(" ")` contains `"273"`.
  - Run it and see it fail.
- [ ] **Step 2:** Write the copy from the spec's sources, using the per-role framing in the spec ("The path").
  - **Founder:** outcomes and ownership.
  - **Recruiter:** roles, dates, skills, and a resume link in each chapter footer.
  - **Engineer:** `HowItWorks` open by default, plus code links.
  - **Explorer:** narrative.
- [ ] **Step 3:** Wire up `RoleSwitch`. "Viewing as {label} · switch" opens a 4-option menu. Changing the role calls `setRole`, re-renders the `Path`, and calls `ScrollTrigger.refresh()` after layout.
- [ ] **Step 4:** Run `npx vitest run`. Expected: PASS. Then, in the browser, switch roles at mid-page:
  - The order changes per the table.
  - No pinned section is stuck.
  - All seven chapters are present.
- [ ] **Step 5:** Commit with `feat(paths): role-specific chapter order and copy`.

### Task 9: Printed-3D engine and the Downbeat scene

**Files:**
- Create:
  - `components/three/{pipeline.ts,lease.ts,SceneCanvas.tsx,webgl.ts}`
  - `components/three/scenes/{waveform.ts,waveform.layout.ts}`
  - `public/audio/beyond-the-hours.mp3`, `public/audio/beyond-the-hours.beats.json`
  - `public/scenes/downbeat.webp`
- Test: `components/three/{lease,webgl}.test.ts`, `components/three/scenes/waveform.layout.test.ts`

**Interfaces:**
- **Produces:**
  - `canUseWebGL(getContext: (id: "webgl2") => unknown): boolean`
  - `createLeasePool(max = 1): { acquire(id: string, onRevoke: () => void): void; release(id: string): void; active(): string[] }` (acquiring past `max` revokes the oldest)
  - `createPrintPipeline(canvas: HTMLCanvasElement, opts: { dpr: number }): PrintPipeline | null`
  - `type PrintPipeline = { render(scene: THREE.Scene, camera: THREE.Camera): void; setSize(w: number, h: number): void; dispose(): void }`
  - **Print shader uniforms:** `uPaper #f8ecdf`, `uInkA #2a3cc0`, `uInkB #ff5b2e`, `uInk #171514`, `uCell 6.0` (px), `uMisregister vec2(2.0, 1.5)` (px), `uGrain 0.08`
  - `type PrintScene = { mount(p: PrintPipeline, size: { w: number; h: number }): void; update(progress: number, timeSec: number): void; dispose(): void }`
  - `<SceneCanvas load: () => Promise<PrintScene> fallback: string label: string />`. It lazy-mounts at `rootMargin: "50% 0px"`, feeds the ScrollTrigger progress of its parent `section`, and shows `<img src={fallback} alt={label}>` when `!canUseWebGL`, under reduced motion, or after a revoke.
  - `beatEnvelope(timeSec: number, beats: number[], decay = 0.18): number` (0..1; 1 exactly on a beat, decaying exponentially)

- [ ] **Step 1:** Write the tests.

```ts
expect(canUseWebGL(() => null)).toBe(false);
expect(canUseWebGL(() => ({}))).toBe(true);
const pool = createLeasePool(1); const revoked: string[] = [];
pool.acquire("a", () => revoked.push("a")); pool.acquire("b", () => revoked.push("b"));
expect(revoked).toEqual(["a"]); expect(pool.active()).toEqual(["b"]);
pool.release("b"); expect(pool.active()).toEqual([]);
expect(beatEnvelope(0.755, [0.285, 0.755])).toBeCloseTo(1, 5);
expect(beatEnvelope(0.755 + 0.18, [0.285, 0.755])).toBeCloseTo(Math.exp(-1), 2);
expect(beatEnvelope(0.1, [0.285])).toBe(0);
```

- [ ] **Step 2:** Run the tests and see them fail, then implement.
  - **Install:** `npm i three` and `npm i -D @types/three`.
  - **Pipeline:**
    - `WebGLRenderer({ antialias: false, alpha: false })` at `min(devicePixelRatio, 1.5)`, or 1.0 under 768px.
    - Render to a target, then a full-screen quad with the print fragment shader.
    - The shader computes luminance per screen cell → two-ink halftone dots (ink-blue for shadows, orange for a second channel from scene colour), offset by `uMisregister`, over paper with grain.
    - Dispose with `renderer.forceContextLoss()`.
  - **Waveform scene:** a ring of 128 extruded bars scaled by `beatEnvelope` and section energy, slowly rotating, with scroll progress driving the camera dolly.
  - **Audio:** a "Play the song" toggle (the audio element is created on click only). It drives `timeSec` from `audio.currentTime`. Without audio, use a 128 BPM clock.
  - **Assets:** copy `song.mp3` from `D:\Sarthak\Leader\8x\8x-hackathon\t1-sarthakdev143-lite\public\sample\` to `public/audio/beyond-the-hours.mp3`. Write `beats.json` from that repo's `manifest.json` `songMap`, keeping only `bpm`, `beats`, `downbeats` and `sections`.
- [ ] **Step 3:** Run `npx vitest run components/three`. Expected: PASS.
- [ ] **Step 4:** Verify in the browser on `next start`:
  - The Downbeat chapter shows dotted, two-ink geometry.
  - `document.querySelectorAll("canvas").length` is ≤ 1 while scrolling the whole page.
  - Under reduced motion the still shows.
  - Save a 1440-wide screenshot of the scene as `public/scenes/downbeat.webp` (the fallback).
- [ ] **Step 5:** Commit with `feat(three): print pipeline, context lease and Downbeat waveform scene`.

### Task 10: 8x inbox scene

**Files:**
- Create: `components/three/scenes/{inbox.ts,inbox.layout.ts}`, `public/scenes/8x.webp`
- Test: `components/three/scenes/inbox.layout.test.ts`

**Interfaces:**
- **Consumes:** `PrintScene`, `SceneCanvas` (Task 9).
- **Produces:** `inboxLayout(progress: number, count: number): { x: number; y: number; rot: number; opacity: number }[]` (normalised units; the column sits at x = 0).

- [ ] **Step 1:** Write the tests:
  - `inboxLayout(0, 6).every(b => Math.abs(b.x) > 1)` (all start off-stage).
  - `inboxLayout(1, 6).every(b => Math.abs(b.x) < 0.05 && Math.abs(b.rot) < 0.01)`.
  - At p = 1, `y` strictly increases with index.
  - `inboxLayout(0.5, 6)` returns 6 items with opacity in [0, 1].
- [ ] **Step 2:** Run the tests and see them fail. Implement the layout, then the scene: rounded slab bubbles, with category tags appearing past p = 0.7.
- [ ] **Step 3:** Pass the tests. In the browser, check the scene scrubs smoothly and save the `public/scenes/8x.webp` still.
- [ ] **Step 4:** Commit with `feat(three): 8x inbox scene`.

### Task 11: OSS-Scout magnifier scene

**Files:**
- Create: `components/three/scenes/{magnifier.ts,magnifier.layout.ts}`, `public/scenes/oss-scout.webp`
- Test: `magnifier.layout.test.ts`

**Interfaces:**
- **Produces:**
  - `lensAt(progress: number): { x: number; y: number }` (within [-1, 1]²)
  - `bugState(progress: number, i: number, n: number): "hidden" | "found" | "fixed"` (bug `i` is found when the lens passes `i / n`, and fixed 0.1 later)

- [ ] **Step 1:** Write the tests:
  - `bugState(0, 0, 5) === "hidden"`
  - `bugState(0.05, 0, 5) === "found"`
  - `bugState(0.2, 0, 5) === "fixed"`
  - `bugState(1, 4, 5) === "fixed"`
  - `lensAt(p)` stays within bounds for p ∈ {0, 0.5, 1}.
- [ ] **Step 2:** Run the tests and see them fail. Implement it: a code page as text lines on a plane, a lens with a refraction shader, bugs glowing orange then turning ink, and a PR card sliding in at p > 0.9.
- [ ] **Step 3:** Pass the tests, check in the browser, and save the still.
- [ ] **Step 4:** Commit with `feat(three): OSS-Scout magnifier scene`.

### Task 12: Doomscroller phones scene

**Files:**
- Create: `components/three/scenes/{phones.ts,phones.layout.ts}`, `public/scenes/doomscroller.webp`
- Test: `phones.layout.test.ts`

**Interfaces:**
- **Produces:** `fanLayout(progress: number, n: number): { x: number; rot: number; z: number }[]` (at p = 0 all are stacked: x = 0, rot = 0; at p = 1 they spread symmetrically, rot ∈ [-0.35, 0.35] rad, mirrored around the centre).

- [ ] **Step 1:** Write the tests:
  - At p = 0, every x and rot is 0.
  - At p = 1, `rot[0] === -rot[n-1]` and `max |rot| ≤ 0.35`.
  - At p = 1, x increases with index.
- [ ] **Step 2:** Run the tests and see them fail. Implement it: each phone screen is a generated print frame (caption bars, a moving gradient blob, a progress bar), not real footage.
- [ ] **Step 3:** Pass the tests, check in the browser, and save the still.
- [ ] **Step 4:** Commit with `feat(three): Doomscroller phones scene`.

### Task 13: Work index

**Files:**
- Modify: `components/work-index/{WorkIndex,IndexRow}.tsx`, `components/ProjectSchematic.tsx` (restyle to the palette)

**Interfaces:**
- **Consumes:** `PROJECTS` filtered by `tier === "index"` (Task 1), `Diagram` from `ProjectSchematic`.

- [ ] **Step 1:** Implement the rows.
  - **Row content:** number, title in display condensed, hook, stack, and link.
  - **Desktop hover:** a preview card that follows the cursor with spring easing, holding the project's schematic drawing itself (stroke-dashoffset animation).
  - **Mobile:** tapping a row expands it in place to show the schematic.
  - **Copy:** WingMan's copy leads with "real-time AI assistant" and avoids the "invisible to screen-share" pitch.
  - **PDF research:** uses the spec's wording.
- [ ] **Step 2:** Verify in the browser at 1440 and 390:
  - The preview never covers the row's text.
  - The rows are keyboard focusable, and Enter opens the link.
- [ ] **Step 3:** Commit with `feat(index): work index with drawn schematic previews`.

### Task 14: Ending, DM form, footer, terminal easter egg

**Files:**
- Create: `components/ending/DmForm.tsx`
- Modify: `components/ending/Ending.tsx`, `components/SiteFooter.tsx`, `components/Terminal.tsx` (theme to the palette), `app/page.tsx`

**Interfaces:**
- **Consumes:** `ENDING_LINES` (Task 8), `Host` (Task 5), `SITE_CONFIG.resumePath`.
- **Produces:** `<DmForm>`, which posts to `https://formspree.io/f/maeyabko` (the endpoint `Terminal.tsx` uses today) with the same honeypot and validation as the terminal.

- [ ] **Step 1:** Implement.
  - **Ending:** the host in the laptop pose with `ENDING_LINES[role]`, plus email, LinkedIn, `DmForm`, and the resume download.
  - **Footer:** the privacy note (what is stored, where, deletion by email to `SITE_CONFIG.email`) and a small "terminal" link.
  - **Terminal shortcut:** pressing `` ` `` toggles the terminal, but not while focus is in an input.
- [ ] **Step 2:** Verify in the browser:
  - A DM sends against Formspree and shows success. Use a clearly marked test message, and tell Sarthak it was sent.
  - `` ` `` opens the terminal, and `projects` lists all ten projects.
  - The resume link downloads the PDF.
- [ ] **Step 3:** Commit with `feat(ending): conversational ending, DM form, footer and terminal easter egg`.

### Task 15: Mobile, reduced motion and performance pass

**Files:**
- Modify: whatever the audit flags.

- [ ] **Step 1:** Run the audit. On `next start`, run Lighthouse in mobile mode.
  - Record performance, LCP and CLS.
  - Targets: ≥ 85, < 2.5 s, < 0.05.
  - Fix regressions: defer the three chunks with `import()` in `SceneCanvas`, size images, and preload only the opening's fonts.
- [ ] **Step 2:** Do a full walkthrough at 390×844, 768×1024 and 1440×900, both with and without reduced motion, for each of the four roles:
  - All seven chapters are present.
  - There is no horizontal scroll.
  - No text is covered.
  - The scenes, or their stills, show.
- [ ] **Step 3:** Run `npx vitest run` and `npm run lint`. There should be no new lint errors versus the 6 pre-existing ones. Then `npm run build`.
- [ ] **Step 4:** Commit with `perf: mobile, reduced-motion and budget pass`. Push the branch, and open a draft PR that supersedes #1. Include the `CHECKIN_SHEET_URL` setup step in the PR body.
