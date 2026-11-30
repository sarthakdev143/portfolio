// scripts/qa/dive.mjs (run by .github/workflows/qa.yml)
// Walks the dive one beat at a time on a desktop and a phone viewport and screenshots each
// beat once its change has played; records console errors; checks every link on the home
// page, /about and the case studies. Writes screenshots and qa.json to $OUT and a summary
// to the job's page. Exits non-zero only if the page errors or a link is broken.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "qa-out";
// A preview behind Vercel's login: its bypass secret, sent only to the preview itself.
const BYPASS = process.env.VERCEL_BYPASS && !/^https:\/\/sarthakdev\.vercel\.app$/.test(BASE) ? process.env.VERCEL_BYPASS : "";
const ORIGIN = new URL(BASE).origin;
fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, errors: [], beats: {}, links: { checked: 0, broken: [] } };

const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    // No GPU on the runner: WebGL through SwiftShader (slow, but it draws).
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

async function dive(name, viewport, mobile) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => report.errors.push(`${name} pageerror: ${e.message.slice(0, 240)}`));
    page.on("console", (m) => {
        if (m.type() === "error") report.errors.push(`${name} console: ${m.text().slice(0, 240)}`);
    });
    // Never send the contact form or the visitor log.
    await page.route(/formspree|\/api\/checkin/, (r) => r.abort());
    // Through the preview's login once: Vercel sets a cookie on the preview's domain.
    if (BYPASS) await page.goto(`${BASE}/?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "load", timeout: 90000 });
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
    await page.evaluate(() => sessionStorage.setItem("v2-film", "1")); // past the opening film
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.documentElement.dataset.v2 === "live", null, { timeout: 240000 });
    await page.waitForTimeout(4000);
    const tops = await page.evaluate(() => [...document.querySelectorAll(".v2-beat")].map((s) => s.offsetTop));
    const shots = [];
    for (let k = 0; k < tops.length; k++) {
        if (k > 0) {
            // One beat on: a wheel notch on desktop, the next section on a phone.
            if (mobile) await page.evaluate((y) => window.scrollTo(0, y + 10), tops[k]);
            else {
                await page.mouse.move(viewport.width / 2, viewport.height - 80);
                await page.mouse.wheel(0, 100);
            }
            await page.waitForTimeout(9000); // the move, and the beat's change (slow without a GPU)
        }
        const file = `${name}-${k}.jpg`;
        await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 82 });
        const words = await page.evaluate((k) => document.querySelectorAll(".v2-layer")[k]?.getAttribute("data-state"), k);
        shots.push({ beat: k, file, words });
    }
    report.beats[name] = shots;
    await ctx.close();
}

await dive("desktop", { width: 1280, height: 720 }, false);
await dive("phone", { width: 390, height: 844 }, true);

// The other pages, whole: /about and every case study, on desktop and phone. With reduced
// motion: the case studies' parts rise in on a scroll-driven timeline (view()), so in a
// whole-page capture taken from the top everything below the first screen would still be
// at its start, invisible. Reduced motion shows each page at rest.
const PAGES = ["/about", "/work/oss-scout", "/work/doomscroller", "/work/unkneel", "/work/downbeat", "/work/8x", "/nope-404"];
for (const [name, viewport, mobile] of [["desktop", { width: 1280, height: 720 }, false], ["phone", { width: 390, height: 844 }, true]]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => report.errors.push(`${name} ${page.url()} pageerror: ${e.message.slice(0, 200)}`));
    if (BYPASS) await page.goto(`${BASE}/?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "domcontentloaded", timeout: 90000 });
    for (const p of PAGES) {
        const res = await page.goto(`${BASE}${p}`, { waitUntil: "load", timeout: 90000 });
        if (p !== "/nope-404" && res && res.status() >= 400) report.errors.push(`${name} ${p} answered ${res.status()}`);
        await page.waitForTimeout(2500); // the page's own reveal
        // Reveal-on-scroll sections: bring everything into view once, then back to the top.
        await page.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) {
                window.scrollTo(0, y);
                await new Promise((r) => setTimeout(r, 120));
            }
            window.scrollTo(0, 0);
        });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(OUT, `${name}-page${p.replace(/\//g, "-")}.jpg`), type: "jpeg", quality: 70, fullPage: true });
    }
    await ctx.close();
}

// Without WebGL (a policy, a privacy setting, a broken driver): the dive must still go live,
// flat, with the hero's words in, not hang on the loader or come up empty.
{
    const flatBrowser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-3d-apis"] });
    const ctx = await flatBrowser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => report.errors.push(`no-webgl pageerror: ${e.message.slice(0, 200)}`));
    await page.route(/formspree|\/api\/checkin/, (r) => r.abort());
    if (BYPASS) await page.goto(`${BASE}/robots.txt?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "load", timeout: 90000 });
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
    const t = Date.now();
    try {
        await page.waitForFunction(
            () => {
                const d = document.documentElement.dataset;
                return d.v2 === "live" && "v2Flat" in d && document.querySelector(".v2-layer")?.getAttribute("data-state") === "in";
            },
            null,
            { timeout: 60000 },
        );
        report.noWebgl = { live: true, seconds: Math.round((Date.now() - t) / 1000) };
        await page.waitForTimeout(2500);
    } catch {
        report.noWebgl = { live: false };
        report.errors.push("no-webgl: the dive didn't go live, flat, within 60 s");
    }
    await page.screenshot({ path: path.join(OUT, "no-webgl-0.jpg"), type: "jpeg", quality: 80 });
    await flatBrowser.close();
}

// Links: every href on the pages, once each.
const pages = ["/", "/about", "/work/oss-scout", "/work/doomscroller"];
const hrefs = new Set();
{
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    if (BYPASS) await page.goto(`${BASE}/?x-vercel-protection-bypass=${BYPASS}&x-vercel-set-bypass-cookie=true`, { waitUntil: "domcontentloaded", timeout: 90000 });
    for (const p of pages) {
        await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        for (const h of await page.$$eval("a[href]", (as) => as.map((a) => a.href))) hrefs.add(h);
    }
    await ctx.close();
}
await browser.close();
for (const h of hrefs) {
    if (!/^https?:/.test(h) || h.includes("#") && new URL(h).origin === new URL(BASE).origin && new URL(h).pathname === "/") continue;
    let status = 0;
    try {
        const own = new URL(h).origin === ORIGIN;
        const headers = { "User-Agent": "Mozilla/5.0 (portfolio QA)", ...(own && BYPASS ? { "x-vercel-protection-bypass": BYPASS } : {}) };
        const r = await fetch(h, { redirect: "follow", headers });
        status = r.status;
    } catch {
        status = -1;
    }
    report.links.checked++;
    // LinkedIn answers bots with 999, or 429 when they ask again: neither is a broken link.
    // Unkneel's game server runs on my PC: while it's off its address answers 503 ("is
    // restarting"), which the site itself shows as "Server offline". Not broken either.
    const expected = ((status === 999 || status === 429) && h.includes("linkedin.com")) || (status === 503 && new URL(h).host === "unkneel.pages.dev");
    if ((status < 200 || status >= 400) && !expected) report.links.broken.push({ href: h, status });
}

// Never let the bypass secret into the artifact or the summary (both public on this repo).
const scrub = (t) => (BYPASS ? t.split(BYPASS).join("***") : t);
fs.writeFileSync(path.join(OUT, "qa.json"), scrub(JSON.stringify(report, null, 2)));
const summary = [
    `## QA · ${BASE}`,
    "",
    `- Console / page errors: **${report.errors.length}**${report.errors.length ? "\n" + report.errors.map((e) => `  - ${e}`).join("\n") : ""}`,
    `- Links checked: ${report.links.checked}, broken: **${report.links.broken.length}**${report.links.broken.map((b) => `\n  - ${b.status} ${b.href}`).join("")}`,
    `- Beats captured: desktop ${report.beats.desktop?.length ?? 0}, phone ${report.beats.phone?.length ?? 0} (screenshots in the \`qa\` artifact)`,
    `- Without WebGL: ${report.noWebgl?.live ? `live, flat, in ${report.noWebgl.seconds} s` : "**did not go live**"}`,
    "",
];
const text = scrub(summary.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
console.log(text);
process.exit(report.errors.length || report.links.broken.length ? 1 : 0);
