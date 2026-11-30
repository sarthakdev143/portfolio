// scripts/qa/lighthouse.mjs (run by .github/workflows/qa.yml)
// Lighthouse for the home page, /about and a case study, as a phone and as a desktop, on
// production and on previews. Writes each HTML report to $OUT and a table of the scores to the
// job's page. The home page runs three times and the median (by performance) is kept: its
// score moves a lot between runs. Never fails the job; the table is for watching trends.
//
// A preview sits behind Vercel's login. Chrome first opens the preview's robots.txt with the
// automation bypass, which sets a cookie on that domain only (and loads no script or shader),
// and Lighthouse then keeps cookies (disableStorageReset) instead of sending the secret as a
// header with every request, third parties included. Nothing else is cached by then, so it
// is still a first visit. The reports are scrubbed of the secret before they're written.
import fs from "node:fs";
import path from "node:path";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "qa-out";
const BYPASS = process.env.VERCEL_BYPASS && !/^https:\/\/sarthakdev\.vercel\.app$/.test(BASE) ? process.env.VERCEL_BYPASS : "";
const scrub = (t) => (BYPASS ? t.split(BYPASS).join("***") : t);
fs.mkdirSync(OUT, { recursive: true });

const PAGES = ["/", "/about", "/work/oss-scout"];
const RUNS = (p) => (p === "/" ? 3 : 1);
const host = new URL(BASE).host;

async function once(url, form) {
    const chrome = await chromeLauncher.launch({
        chromeFlags: ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        ...(BYPASS ? { startingUrl: `${BASE}/robots.txt?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true` } : {}),
    });
    try {
        if (BYPASS) await new Promise((r) => setTimeout(r, 4000)); // the cookie lands
        const config = form === "desktop" ? (await import("lighthouse/core/config/desktop-config.js")).default : undefined;
        const flags = { port: chrome.port, output: "html", logLevel: "error", ...(BYPASS ? { disableStorageReset: true } : {}) };
        const result = await lighthouse(url, flags, config);
        const lhr = result.lhr;
        // Behind the login, Lighthouse would happily score Vercel's sign-in page instead.
        const reached = new URL(lhr.finalDisplayedUrl).host === host && lhr.audits["http-status-code"]?.score === 1;
        if (!reached) throw new Error(`didn't reach the page (ended at ${new URL(lhr.finalDisplayedUrl).host})`);
        return { lhr, report: scrub(result.report) };
    } finally {
        await chrome.kill();
    }
}

const rows = [];
for (const p of PAGES) {
    for (const form of ["mobile", "desktop"]) {
        try {
            const runs = [];
            for (let i = 0; i < RUNS(p); i++) runs.push(await once(`${BASE}${p}`, form));
            runs.sort((a, b) => (a.lhr.categories.performance?.score ?? 0) - (b.lhr.categories.performance?.score ?? 0));
            const { lhr, report } = runs[Math.floor(runs.length / 2)];
            const c = lhr.categories;
            const a = lhr.audits;
            const name = `lighthouse${p === "/" ? "-home" : p.replace(/\//g, "-")}-${form}.html`;
            fs.writeFileSync(path.join(OUT, name), report);
            const s = (k) => Math.round((c[k]?.score ?? 0) * 100);
            const all = runs.length > 1 ? ` (${runs.map((r) => Math.round((r.lhr.categories.performance?.score ?? 0) * 100)).join(", ")})` : "";
            const v = (k) => a[k]?.displayValue ?? "";
            rows.push(`| ${p} | ${form} | ${s("performance")}${all} | ${s("accessibility")} | ${s("best-practices")} | ${s("seo")} | ${v("first-contentful-paint")} | ${v("largest-contentful-paint")} | ${v("total-blocking-time")} | ${v("cumulative-layout-shift")} |`);
        } catch (e) {
            rows.push(`| ${p} | ${form} | failed: ${scrub(String(e)).slice(0, 100)} | | | | | | | |`);
        }
    }
}
const table = [
    `## Lighthouse · ${BASE}`,
    "",
    ...(BYPASS ? ["(A preview: Vercel marks previews noindex, so SEO reads lower here than on production.)", ""] : []),
    "| Page | As | Perf | A11y | Best pr. | SEO | FCP | LCP | TBT | CLS |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, scrub(table));
console.log(scrub(table));
