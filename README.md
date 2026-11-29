# Sarthak Parulekar: portfolio

The source of [sarthakdev.vercel.app](https://sarthakdev.vercel.app): one dive, from the
surface to the seabed, as you scroll.

- **The dive** is a single fixed three.js scene (`components/v2`). Each scroll gesture moves
  one beat: the trident (a Blender-rendered opening film, then a real-time model) leads
  past a cracked tablet sealing in gold (OSS-Scout), a school of fish forming a reel
  (Doomscroller), an arena igniting (Unkneel), a rock tunnel with a skylight for each job
  (Experience), a rock face with the names of the projects my code is merged into, and
  the seabed (Contact).
- **Everything readable is in the server HTML**, so visitors without WebGL, and crawlers,
  get the whole page. `/about` holds the detail; each flagship has a case study at
  `/work/<slug>`. A terminal easter egg opens with the <kbd>`</kbd> key.
- **It keeps itself current**: merged pull requests are fetched from GitHub daily, and the
  résumé PDF is rebuilt from the same data.

Built with Next.js 16 (App Router), React 19, TypeScript, three.js and Lenis; Blender (on
GitHub Actions) for the film, the trident's detail and the backdrops; tested with Vitest.

## Where things are

| | |
|---|---|
| The page and its beats | `app/page.tsx`, `components/v2/` (Stage: scroll; scene: the world; beats/: one object per beat; poses: the camera path) |
| Copy and data | `lib/dive.ts` (the dive and /about), `lib/config.ts`, `lib/caseStudies.ts`, `lib/merged.ts` + `data/merged-prs.json` |
| The résumé | `resume/` (the .docx source and its build); served as `public/Sarthak_Parulekar_Resume.pdf` |
| Blender | `scripts/blender/`, `scripts/plates/` (run by the render workflows) |
| How it's run | [docs/ops.md](docs/ops.md) |

## Checks and builds run on GitHub

Nothing heavy runs on a laptop. Every push gets lint, types, tests and a production build
(`ci.yml`); every production deploy is screenshotted beat by beat on desktop and phone,
link-checked and scored by Lighthouse (`qa.yml`); the site is pinged every 30 minutes
(`uptime.yml`); code scanning (`codeql.yml`) and dependency updates (Dependabot) run
weekly. [docs/ops.md](docs/ops.md) explains each, and the firewall rule on the visitor log.

To work on it locally:

```bash
npm install
npm run dev     # http://localhost:3000
```

## Settings (Vercel environment variables)

```
NEXT_PUBLIC_SITE_URL=https://…    # the site's address, when it moves to its own domain
CHECKIN_SHEET_URL=https://script.google.com/macros/s/…/exec   # the visitor log's Sheet
GOOGLE_SITE_VERIFICATION=…        # optional: Search Console's HTML-tag value
BING_SITE_VERIFICATION=…          # optional: Bing Webmaster Tools' value
```

Without `CHECKIN_SHEET_URL` the visitor log still answers visitors but saves nothing (the
server logs a warning); [docs/CHECKIN_SETUP.md](docs/CHECKIN_SETUP.md) walks through the
Sheet and its script.
