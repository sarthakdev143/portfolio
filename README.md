# Sarthak Parulekar: portfolio

The source of [sarthakdev.vercel.app](https://sarthakdev.vercel.app), a portfolio set as a print shop: paper, two inks and registration marks.

- A short opening, then a check-in where the host asks who's visiting. Their role (founder, recruiter, engineer, or just exploring) sets the order and framing of the chapters.
- Four flagship chapters (8x, Downbeat, OSS-Scout, Doomscroller), each with a printed 3D scene in three.js. Then Career, Origins, a work index, the skills and a conversational ending with a message form.
- Everything is in the server HTML, so visitors without JavaScript, and crawlers, see the whole page. A terminal easter egg opens with the <kbd>`</kbd> key.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP with ScrollTrigger, Lenis and three.js, and tested with Vitest.

## Run it

```bash
npm install
npm run dev     # the dev server, at http://localhost:3000
npm run build   # a production build (then `npm start` to serve it)
npm test        # the unit tests (Vitest)
npm run lint    # ESLint
```

## Check-ins

The check-in posts to `POST /api/checkin`, which saves each one as a row in a Google Sheet through an Apps Script web app (`scripts/checkin-sheet.gs`). The web app's URL goes in one server-only environment variable:

```
CHECKIN_SHEET_URL=https://script.google.com/macros/s/…/exec
```

Without it the check-in still works and lets visitors in, but nothing is saved, and the server logs a warning. [docs/CHECKIN_SETUP.md](docs/CHECKIN_SETUP.md) walks through creating the Sheet, deploying the script and checking that rows arrive.

## Search

- Every flagship also has a case study at `/work/<slug>` (`lib/caseStudies.ts`): a static page with its own title, description, preview card and JSON-LD, linked from its chapter.
- `/robots.txt` and `/sitemap.xml` come from `app/robots.ts` and `app/sitemap.ts`. The site-wide JSON-LD (Person, WebSite, ProfilePage) is built in `lib/seo.ts`.
- To prove ownership to Google Search Console and Bing Webmaster Tools, choose the "HTML tag" method in each one. Copy only the `content` value into these optional environment variables in Vercel, then redeploy:

```
GOOGLE_SITE_VERIFICATION=…   # <meta name="google-site-verification" content="…">
BING_SITE_VERIFICATION=…     # <meta name="msvalidate.01" content="…">
```
