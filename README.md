# Sarthak Parulekar: portfolio

The source of [sarthakdev.vercel.app](https://sarthakdev.vercel.app): one day on a still lake, dawn to dawn, as you scroll.

- The lake is a single WebGL2 fragment shader (`components/world`): sky, water, ripples, words standing on the horizon and a refracting drop, all ray-traced, with no meshes. Each chapter is an hour of the day: 8x lands 273 drops (one per merged PR), each flagship lights its real architecture as lanterns on the water, the index and the record are read at night, and contact returns to first light.
- A HUD frames it: a tick scrubber, the lake's clock, hairline reticles and synthesized water sounds (muted until you turn them on; Downbeat's chapter plays Sarthak's own track, beat-locked).
- Everything is in the server HTML, so visitors without JavaScript or WebGL2, and crawlers, see the whole page. A terminal easter egg opens with the <kbd>`</kbd> key.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and Lenis, raw WebGL2 for the lake, and tested with Vitest.

## Run it

```bash
npm install
npm run dev     # the dev server, at http://localhost:3000
npm run build   # a production build (then `npm start` to serve it)
npm test        # the unit tests (Vitest)
npm run lint    # ESLint
```

## The visitor log

The contact chapter's visitor log posts to `POST /api/checkin`, which saves each one as a row in a Google Sheet through an Apps Script web app (`scripts/checkin-sheet.gs`). The web app's URL goes in one server-only environment variable:

```
CHECKIN_SHEET_URL=https://script.google.com/macros/s/…/exec
```

Without it the log still answers visitors, but nothing is saved, and the server logs a warning. [docs/CHECKIN_SETUP.md](docs/CHECKIN_SETUP.md) walks through creating the Sheet, deploying the script and checking that rows arrive.

## Search

- Every flagship also has a case study at `/work/<slug>` (`lib/caseStudies.ts`): a static page with its own title, description, preview card and JSON-LD, linked from its chapter.
- `/robots.txt` and `/sitemap.xml` come from `app/robots.ts` and `app/sitemap.ts`. The site-wide JSON-LD (Person, WebSite, ProfilePage) is built in `lib/seo.ts`.
- To prove ownership to Google Search Console and Bing Webmaster Tools, choose the "HTML tag" method in each one. Copy only the `content` value into these optional environment variables in Vercel, then redeploy:

```
GOOGLE_SITE_VERIFICATION=…   # <meta name="google-site-verification" content="…">
BING_SITE_VERIFICATION=…     # <meta name="msvalidate.01" content="…">
```
