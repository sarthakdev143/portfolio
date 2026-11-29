// scripts/qa/lighthouse.mjs (run by .github/workflows/qa.yml)
// Lighthouse for the home page and /about, as a phone and as a desktop. Writes each HTML
// report to $OUT and a table of the scores to the job's page. Never fails the job: the
// home page's performance score is held down by the 3D world being built under its
// loader, by design; the table is for watching trends.
import fs from "node:fs";
import path from "node:path";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "qa-out";
fs.mkdirSync(OUT, { recursive: true });

const rows = [];
for (const p of ["/", "/about"]) {
    for (const form of ["mobile", "desktop"]) {
        const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
        try {
            const config = form === "desktop" ? (await import("lighthouse/core/config/desktop-config.js")).default : undefined;
            const result = await lighthouse(`${BASE}${p}`, { port: chrome.port, output: "html", logLevel: "error" }, config);
            const c = result.lhr.categories;
            const a = result.lhr.audits;
            const name = `lighthouse${p === "/" ? "-home" : p.replace(/\//g, "-")}-${form}.html`;
            fs.writeFileSync(path.join(OUT, name), result.report);
            const s = (k) => Math.round((c[k]?.score ?? 0) * 100);
            rows.push(`| ${p} | ${form} | ${s("performance")} | ${s("accessibility")} | ${s("best-practices")} | ${s("seo")} | ${a["largest-contentful-paint"].displayValue} | ${a["cumulative-layout-shift"].displayValue} |`);
        } catch (e) {
            rows.push(`| ${p} | ${form} | failed: ${String(e).slice(0, 80)} | | | | | |`);
        } finally {
            await chrome.kill();
        }
    }
}
const table = ["## Lighthouse", "", "| Page | As | Perf | A11y | Best pr. | SEO | LCP | CLS |", "|---|---|---|---|---|---|---|---|", ...rows, ""].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, table);
console.log(table);
