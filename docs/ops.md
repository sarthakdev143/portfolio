# Operations

## The visitor log's rate limit (Vercel Firewall)

`/api/checkin` already refuses more than 5 sign-ins per address per 10 minutes, but that
count lives in each server instance's memory. The real gate is a Vercel Firewall rule,
**live since 2026-11-30** ("Visitor log rate limit": POST /api/checkin, 10 per 600 s per
IP, deny). It was added with the CLI (`vercel firewall rules add …` then `vercel firewall
publish`); to recreate it by hand:

1. Vercel dashboard → the `portfolio` project → **Firewall** → **Configure** → **New Rule**.
2. Name: `checkin rate limit`.
3. If: **Request Path** *equals* `/api/checkin`, **and** **Method** *equals* `POST`.
4. Then: **Rate Limit**: Fixed Window, **10 requests per 600 seconds**, keyed by **IP**,
   action **Deny** (429).
5. **Save**, then **Review Changes** → **Publish**.

## The résumé

`public/Sarthak_Parulekar_Resume.pdf` is built by `python resume/build.py` from
`resume/Sarthak_Parulekar_Resume.docx` (the public copy: no phone number). Its OSS-Scout
line is written from `data/merged-prs.json`; everything else is edited in the .docx. The
merged-PRs workflow rebuilds it whenever the list changes. Needs `lxml` and Chrome.

## Merged PRs

`.github/workflows/update-merged.yml` runs daily (and from the Actions tab: *Run
workflow*). It runs `scripts/merged-prs.mjs`, which writes `data/merged-prs.json`, saves
new org logos to `public/orgs/`, and rebuilds the résumé PDF; it commits to master only
when something changed. To hide a repository, add it to `EXCLUDE` in the script; to give a
PR a plainer title, a quote or the case study's line, add it to `EXTRA` in `lib/merged.ts`.

## Checks run on GitHub, not a laptop

- **CI** (`.github/workflows/ci.yml`): lint, types, tests and a production build on every
  push and pull request.
- **QA** (`.github/workflows/qa.yml`): after every production deploy (or by hand from the
  Actions tab, for any URL), screenshots of each beat of the dive on desktop and phone,
  console errors, every link on the pages, and Lighthouse for the home page and /about.
  Scores land on the run's page; screenshots and reports in its `qa` artifact
  (`gh run download <id> -n qa`). The runners have no GPU: judge looks there, frame times
  on a real machine.
- **Blender** renders (`render-intro.yml`, `render-plates.yml`) and the **merged PRs and
  résumé** (`update-merged.yml`) also run there.
