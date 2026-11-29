// scripts/qa/boot.mjs (run by .github/workflows/qa.yml)
// How the home page spends its main thread while it loads: the scene's own boot marks
// (?probe: each step, and each beat object's build), and every long task the browser
// reports until the dive is live. Written to $OUT/boot.json and the job's summary, so a
// change that makes the load heavier shows up. (No GPU on the runner: compile and first
// draws run in software and are slower than on a real machine; the CPU steps compare.)
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "qa-out";
const BYPASS = process.env.VERCEL_BYPASS && !/^https:\/\/sarthakdev\.vercel\.app$/.test(BASE) ? process.env.VERCEL_BYPASS : "";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]);
    }).observe({ type: "longtask", buffered: true });
    sessionStorage.setItem("v2-film", "1");
});
if (BYPASS) await page.goto(`${BASE}/?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "domcontentloaded", timeout: 90000 });
await page.goto(`${BASE}/?probe`, { waitUntil: "load", timeout: 90000 });
await page.waitForFunction(() => document.documentElement.dataset.v2 === "live", null, { timeout: 240000 });
await page.waitForTimeout(3000);
const { boot, long } = await page.evaluate(() => ({ boot: window.__boot || [], long: window.__long || [] }));
await browser.close();

// Each step's own time: from the mark before it.
const steps = boot.map(([label, t], i) => [label, i === 0 ? 0 : t - boot[i - 1][1]]);
const blocked = long.reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
fs.writeFileSync(path.join(OUT, "boot.json"), JSON.stringify({ base: BASE.replace(BYPASS, "***"), steps, long }, null, 2));
const rows = steps.filter(([, ms]) => ms >= 20).map(([l, ms]) => `| ${l} | ${ms} ms |`);
const summary = [
    "## Boot profile (home page, no GPU)",
    "",
    `Long tasks until live: **${long.length}**, blocking **${blocked} ms** (the part of each over 50 ms); longest ${Math.max(0, ...long.map(([, d]) => d))} ms.`,
    "",
    "| Step (≥ 20 ms) | Took |",
    "|---|---|",
    ...rows,
    "",
].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
