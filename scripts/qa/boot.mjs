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
await ctx.close();

// A first visit as a phone, the film included (as Lighthouse sees it): each candidate for the
// largest paint, and when the page's load flags and each beat's words changed, on one clock.
const phone = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p2 = await phone.newPage();
await p2.addInitScript(() => {
    const now = () => Math.round(performance.now());
    window.__lcp = [];
    window.__ev = [];
    new PerformanceObserver((l) => {
        for (const e of l.getEntries()) {
            const el = e.element;
            const where = el ? `${el.closest("section[id]")?.id || el.closest("[id]")?.id || "-"} ${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}` : e.url;
            window.__lcp.push([Math.round(e.startTime), e.size, where, (el?.textContent || "").trim().slice(0, 48)]);
        }
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__ev.push([Math.round(e.startTime), "paint", e.name, ""]);
    }).observe({ type: "paint", buffered: true });
    new MutationObserver((ms) => {
        for (const m of ms) {
            const el = m.target;
            const who = el === document.documentElement ? "html" : el.closest?.("section[id]")?.id || el.id || el.tagName;
            window.__ev.push([now(), who, m.attributeName, el.getAttribute(m.attributeName) ?? "(removed)"]);
        }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-state", "data-v2", "data-v2-film", "data-v2-load", "data-v2-ready"] });
});
if (BYPASS) await p2.goto(`${BASE}/robots.txt?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "load", timeout: 90000 });
await p2.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
let first = { lcp: [], ev: [], live: false };
try {
    await p2.waitForFunction(() => document.documentElement.dataset.v2 === "live", null, { timeout: 240000 });
    await p2.waitForTimeout(4000);
    first.live = true;
} catch {
    // Not live in time: report what happened up to here.
}
first = { ...first, ...(await p2.evaluate(() => ({ lcp: window.__lcp, ev: window.__ev }))) };
await browser.close();

// Each step's own time: from the mark before it.
const steps = boot.map(([label, t], i) => [label, i === 0 ? 0 : t - boot[i - 1][1]]);
const blocked = long.reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
fs.writeFileSync(path.join(OUT, "boot.json"), JSON.stringify({ base: BASE.replace(BYPASS, "***"), steps, long, firstVisit: first }, null, 2));
const timeline = [
    ...first.lcp.map(([t, size, where, text]) => [t, `**LCP candidate** ${where} (${size} px²) "${text}"`]),
    ...first.ev.map(([t, who, attr, val]) => [t, `${who} ${attr} = ${val}`]),
].sort((a, b) => a[0] - b[0]);
const rows = steps.filter(([l, ms]) => ms >= 20 || l.startsWith("programs")).map(([l, ms]) => `| ${l} | ${ms} ms |`);
const summary = [
    "## Boot profile (home page, no GPU)",
    "",
    `Long tasks until live: **${long.length}**, blocking **${blocked} ms** (the part of each over 50 ms); longest ${Math.max(0, ...long.map(([, d]) => d))} ms.`,
    "",
    "| Step (≥ 20 ms) | Took |",
    "|---|---|",
    ...rows,
    "",
    `### First visit as a phone (film included)${first.live ? "" : " — not live within 4 min"}`,
    "",
    "| ms | What |",
    "|---|---|",
    ...timeline.slice(0, 90).map(([t, w]) => `| ${t} | ${w.replace(/\|/g, "/")} |`),
    "",
].join("\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
