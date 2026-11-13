# Portfolio redesign: design

Date: 2026-11-14 · Owner: Sarthak Parulekar · Status: awaiting approval

## Intent

The current site reads as an AI-made template. It uses a buzzword headline ("DISRUPTIVE ARCHITECT"), a fake HUD ("CREATIVE ENGINEER | 18Y/O"), rotated panels that fly in, a curved marquee, and generic dark-with-cyan styling. Sarthak wants it rebuilt at the craft level of studio and Awwwards Site-of-the-Year sites. He named the GTA VI launch site, lusion.co and iventions.com as references.

**Who it is for:** every visitor, especially founders, recruiters and engineers.

**What they should think within ten seconds:** "this is a young, exceptionally talented engineer. I want to work with him, talk to him, and know more."

The references share three traits, and the design follows from them:

1. **Their own material is the hero, never abstract decoration.** Here that material is Sarthak's illustrated character, his real projects and his real numbers.
2. **One bold art direction**, held everywhere.
3. **Cinematic scroll:** pinned scenes, scrubbed sequences, masks and reveals, rather than fade-ins.

## Goals

- **Story first.** A single scrolling story in chapters. The opening is the same for everyone. Then come a check-in, a role-specific path, and a shared ending that invites a conversation.
- **Work-led opening.** The headline is "I build things that run themselves." and the supporting line is "Full-stack & AI engineer. Four startups in, still shipping." Age is not in the opening; it surfaces later, in the origins chapter.
- **Check-in after the hook**, the option chosen as B. The opening plays first, about 10–15 s, then the check-in unlocks the rest of the site.
- **Four role paths.** Every path contains all the content; the order, depth, framing and closing call to action differ.
- **Printed 3D.** One 3D centrepiece per flagship chapter. Each is rendered through a halftone and riso shader so it looks printed, a 2D/3D mix in one style.
- **Visitor data** lands in a Google Sheet owned by Sarthak.
- **Craft details:** micro-interactions throughout, smooth scroll, and reduced-motion and mobile versions that are designed, not merely degraded.

## Non-goals

- No CMS, blog, multi-page routing, user accounts or database.
- No walking or scrolling character. It was tried in a mock, and Sarthak rejected it as attention-hogging and cartoonish.
- No AI-generated photos of Sarthak, and no stock imagery.
- No new analytics beyond the existing Google Analytics and the Sheet.

## Anti-goals (these would count as failure even if the site works)

- Anything that reads as a template or "AI slop": generic dark-with-neon, abstract blobs and spheres, buzzword copy.
- Content hidden from crawlers and link previews. The full site must stay server-rendered under the check-in.
- The character pulling focus while the visitor is reading.
- A slow first paint, or janky scroll on an average laptop.
- Any claim the sources don't support. Every number must trace to git history, the repos, or the resume (see Content sources).

## Constraints

- **Stack:** the existing app, Next.js 16.2 (App Router, Turbopack), React 19, Tailwind CSS 4, GSAP 3.15, Lenis and motion. Next 16 has breaking changes; read `node_modules/next/dist/docs/` before writing framework code (AGENTS.md).
- **New dependency:** `three` for the WebGL scenes. Prefer it without React Three Fiber, for control and bundle size; the builder may choose R3F with a reason.
- **Deploy:** Vercel. Merging to `master` deploys production.
- **Dev machine:** Windows with roughly 1.6 GB of free RAM. Keep dev servers and builds light, and don't run several heavy processes at once.
- **Content source of truth:** `lib/config.ts`, already updated for 8x, iMerit, Downbeat, Doomscroller and OSS-Scout in draft PR #1, which is still unmerged. This branch builds on it.
- **Contact:** the existing Formspree DM endpoint stays the contact mechanism.

## Approaches considered (decided)

| Decision | Options weighed | Chosen and why |
|---|---|---|
| Visual direction | Dark particle "Signal"; light editorial "Paper"; gradient "Ember" | **None.** Sarthak called all three generic; they were the same template with abstract objects. **Replaced by the print world** that the character art already established. |
| Hero imagery | A photo/video shoot; a coded vector avatar; treated photos (halftone, cut-out, ASCII) | **An AI-generated character sheet from his photo**, in an ink-and-riso style, cut out and animated in code. A shoot was too much effort; the coded avatar looked like clip art. |
| Character role | Walking narrator; docked companion; host only; drop it | **Host only:** the opening greeting, the check-in, and the ending. |
| Check-in timing | Hard gate first; after the hook; soft gate with skip | **After the hook:** the visitor is impressed before being asked. |
| Data storage | Email per visitor (Formspree); database plus `/admin`; Google Sheet | **Google Sheet**, via an Apps Script web app. |
| Role tailoring | Same site; light tailoring; separate paths | **Separate paths.** All content in each, with different order, depth, framing and ending. |
| Age in the opening | Age-led; work-led | **Work-led.** Age appears later. |
| Flagships | 4 or 5 deep chapters | **Four:** 8x, Downbeat, OSS-Scout, Doomscroller. Everything else goes in the index. |

## The experience

### 0. Opening (same for everyone, about 10–15 s)

- A short preload: paper texture and an ink-registration mark. It must not be a progress-bar cliché.
- **Kinetic type reveal.** "I build things that *run themselves*." is set in huge condensed type, with the italic serif phrase in riso blue. Lines are masked in, with misregistered colour layers settling into alignment.
- **The character host enters.** It is a pose swap with eased scale and offset, not a walk. He waves, and a speech bubble types: "Hey, I'm Sarthak. Before the tour: who's visiting?"
- **Proof line:** "Full-stack & AI engineer. Four startups in, still shipping." The 273-PR figure is *not* in the opening (Sarthak's explicit request). It lives inside the 8x chapter.
- Scrolling during the opening scrubs the reveal. The check-in docks when the opening ends.

### 1. Check-in (the host asks)

A conversation in speech bubbles, one question at a time, with the character beside it:

1. Name (required).
2. Email (required, validated).
3. LinkedIn URL (optional; accept bare profile handles too).
4. "I'm a…": Founder / Recruiter or hiring / Engineer / Just exploring. The note reads: "Each role gets a different experience of this site. Pick the one that fits you."
5. "What brings you here?" Short choices per role plus "Other" with a text field.
6. "How did you find me?" LinkedIn / GitHub / Referral / Google / Other.

**Behaviour:**

- The host's pose and expression change per answer. The pose set is idle, wave, talk, think and celebrate, with the face chip from the expression sheet.
- **Submit:** a `POST /api/checkin` route handler validates the data with a honeypot plus a timing check. It adds a server timestamp, the country from Vercel geo headers, the referrer, the user agent and the role. It forwards the row to the Apps Script URL in `CHECKIN_SHEET_URL` (server-only env), and never exposes that URL to the client.
- **Failure:** if the Sheet is down or unset, the visitor still gets in, and the error is logged server-side.
- **Returning visitors:** a returning visitor on the same browser is recognised via localStorage (try/catch) and greeted by name. They skip the form.
- **Switching paths:** a "Viewing as Founder · switch" control in the header changes the path at any time without re-asking.
- **Accessibility:** the check-in is keyboard-operable, labelled, and works with reduced motion.
- **SEO:** content below is server-rendered and present in HTML for crawlers and link previews. The check-in overlays it client-side.

### 2. The path (role-specific order and framing; all content in every path)

Chapters, with the default order per role:

| Chapter | Founder | Recruiter | Engineer | Explorer |
|---|---|---|---|---|
| 8x platform (flagship) | 1 | 2 | 2 | 3 |
| Downbeat (flagship) | 2 | 3 | 1 | 2 |
| OSS-Scout (flagship) | 4 | 4 | 3 | 4 |
| Doomscroller (flagship) | 3 | 5 | 4 | 5 |
| Career: four startups, roles, timeline | 5 | 1 | 6 | 6 |
| Origins: school, Head Boy, internship, age | 6 | 6 | 7 | 1 |
| Index: everything else | 7 | 7 | 5 | 7 |
| Skills | compact | full table | inline per project | compact |

**Framing per role:**
- **Founder:** outcomes, speed, ownership ("handed a platform, owned it end to end").
- **Recruiter:** roles, dates, skills, availability, and a one-tap resume in every chapter footer.
- **Engineer:** architecture, the "how it works" panels open by default, code links.
- **Explorer:** narrative tone.

**Flagship chapter anatomy:**
- A pinned scene with the printed-3D centrepiece scrubbed by scroll.
- A headline, a one-line hook, two or three proof points with numbers, the stack, links, and a "How it works" panel (expanded for engineers).

**Printed-3D centrepieces**, all in the same shader: halftone dots, two inks, misregistration, paper grain.
- **8x:** chat bubbles fly in from the edges and assemble into an inbox column. Tickets sort into categories as you scroll.
- **Downbeat:** a waveform ring or vinyl that pulses to "Beyond the Hours". The audio is opt-in via a "play" toggle. Cuts flash on the beats.
- **OSS-Scout:** a magnifier lens sweeps across a page of code. Bugs light up orange, then turn into a green "fixed" check, and a PR card slides out.
- **Doomscroller:** a fanned stack of phones, each showing a Short. Scrolling deals them out like cards.

**The index ("everything else"):** WingMan, SeekCode, SHADOW, Toofan Express, YT Automation Factory, SentinelC2 and PDF Encryption Research.
- Each is a full-width row: number, title, one-liner and stack.
- **Hover (desktop):** a print-style preview and a small 2D interaction rebuilt from today's `ProjectSchematic` diagrams, such as the pipeline drawing itself.
- **Tap (mobile):** the row expands in place.
- **WingMan** stays in the index, not a flagship. Its "invisible to screen-share" framing could put off the recruiters this site is courting.
- **PDF Encryption Research:** about 7,000 probes across six PDF engines, three bugs found. The headline is a medium-severity, self-assessed ReportLab AES-256 bug where the correct password fails in MuPDF, pypdf and pdfminer, with a fix PR open upstream. It must not be called a confidentiality vulnerability.

### 3. Ending (shared)

- The host sits with his laptop ("Let's talk"), with the closing line written for the visitor's role.
- **Actions:** email, LinkedIn, an inline DM form (the existing Formspree endpoint, upgraded from the terminal form) and a resume download (`/Sarthak_Parulekar_Resume.pdf`).
- The terminal easter egg survives as a hidden extra: a key command, plus a small link in the footer.

## Visual system

- **World:** a print shop. The motifs are paper, ink, registration marks, halftone, slight misregistration and crop marks. It is derived from the character art, which is already ink-and-riso.
- **Colour:**
  - Paper `#f8ecdf` (matches the character art's paper), ink `#171514`, riso blue `#2a3cc0`, fluorescent orange `#ff5b2e`, muted `#6f655c`.
  - There is no dark mode. The print world is the brand; the builder may add a "night press" variant later.
- **Type:**
  - Display: Archivo, heavy and condensed (variable width around 62–70%).
  - Accent: Instrument Serif italic.
  - Labels: JetBrains Mono.
  - Body: Archivo regular.
  - All from Google Fonts via `next/font`.
- **Texture:** a fixed paper-grain overlay with multiply blending at about 18% opacity, plus subtle crop marks at section seams.
- **Motion:**
  - Lenis smooth scroll and GSAP ScrollTrigger for pins and scrubs.
  - Masked line reveals for headlines.
  - Ink-registration "settle" on colour layers.
  - Magnetic primary buttons, hover offsets with swapped shadow colours (as in the mock), and a custom cursor only where it adds meaning (the 3D scenes and the index previews).
- **Character use:**
  - Only the opening, check-in and ending.
  - Poses swap with eased transforms.
  - A gentle breathing loop; no displacement or "line boil" filter (it caused a visible box artefact).
  - The expression chip sits inside the speech bubble.
  - Assets: transparent WebP cut-outs from `assets-raw/character/` (13 source images: 11 poses, a turnaround and a 3×3 expression sheet). The cut-out script exists (`cut_character.py`).

## Performance and accessibility

- **WebGL budget:**
  - Each centrepiece lazy-loads when its chapter nears the viewport, and is disposed when far away.
  - Device pixel ratio is capped at 1.5, and lower on mobile.
  - Only one WebGL context is alive at a time; scenes share a single renderer if feasible.
- **Fallbacks:** under `prefers-reduced-motion`, or without WebGL, each scene shows a pre-rendered still in the same print style, and the reveals become simple fades.
- **Mobile:** the same story, with simplified scenes (fewer elements, no scroll pinning where it fights touch scrolling). Text stays real HTML at readable sizes.
- **Targets:** Lighthouse performance ≥ 85 on mobile, LCP under 2.5 s (the opening's first frame is HTML and CSS, not WebGL), and CLS under 0.05.

## Content sources (claims must match)

- `lib/config.ts` on this branch: roles, projects and skills.
- `Sarthak_Parulekar_Resume.pdf`.
- **8x:** 273 merged PRs, Oct 20 to Nov 11 2026 (git, `8xsocial/8x-csp` origin/main). Sarthak has 8x's OK to publish the detail.
- **Downbeat:** its README and `docs/eval.md`. Its song and clips are in `public/sample/` of the hackathon repo, and the song is Sarthak's own track.
- **OSS-Scout:** PRs at OWASP (cve-lite-cli, merged), Wagtail, Rocket.Chat, djangoproject.com, ReportLab and OWASP-Hunting, each carrying the disclosure line.
- **Doomscroller:** its README (1,166 tests).
- **PDF research:** the README and `findings/LOG.md` of `sarthakdev143-lite/pdf-encryption-research`.

## Setup Sarthak must do (one time)

1. Create a Google Sheet. Paste the Apps Script the builder provides, deploy it as a web app, and set `CHECKIN_SHEET_URL` in Vercel (Production and Preview).
2. Merge draft PR #1, or let this branch's PR supersede it.

## Calls made while writing this (check these)

- **Full replacement.** The old components (HeroSection, CurvedLoop, HUD, ExperienceShowcase, ProjectGallery, ProjectCard, Preloader) are removed, not kept alongside. `ProjectSchematic`'s diagram data is reused in the index previews. The terminal is kept as an easter egg.
- **Privacy line in the check-in:** "I use this only to know who's visiting. It's never shared or sold." It links to a short privacy note in the footer that says what is stored, where, and how to ask for deletion by email.
- **No third-party footage.** The Doomscroller phones show printed, generated frames (caption bars, motion), not clips cut from other creators' videos. Downbeat uses only Sarthak's own song, not the sample's stock clips.
- **No skip on the check-in**, as chosen: it is option B, not the soft gate. Visitors without JavaScript, and crawlers, still see the full content.
- **Age, kept low-key** (Sarthak: "don't highlight age much"). It is mentioned once, in the origins chapter, in body-size text, never as a headline or stat: for example, "…while still in school (17), Head Boy by day…". It is computed from the birth year and month (May 2008) so it never goes stale. Only the year and month are stored in the public repo, not the full date of birth. For reference: 17 during the RavWolf internship, the Head Boy year and the start at Augment; 18 at 8x.

## Left to the builder

- Exact copy per role. Draft it from the sources above in the site's voice: confident, plain, no buzzwords.
- Scene-level 3D modelling and shader parameters, and the easing and timing curves.
- Component and file structure, how the role paths are encoded (a data-driven chapter order in config is suggested), and test approach.
- The preloader design within the print world, and the exact layout of index rows.
