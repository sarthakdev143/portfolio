// scripts/qa/frames.mjs (run by .github/workflows/og-frames.yml)
// The link-preview cards' backgrounds: each beat of the live dive, with every word and
// control hidden, at the cards' own shape (1200x630, drawn at 2x). Saved as
// public/og/beat-<k>.jpg; lib/og.tsx lays the type over them.
// COVERS="4:unkneel,…" also renders those beats full-screen (1920x1080) as the case
// studies' covers, public/work/<slug>-cover.webp (components/v2/ui/covers.ts).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "public/og";
fs.mkdirSync(OUT, { recursive: true });

const COVERS = (process.env.COVERS || "").split(",").filter(Boolean).map((x) => x.split(":"));
const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
/** The dive at this size, live, with only the water and what's in it showing. */
async function open(viewport, scale) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.error("pageerror", e.message));
    await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
    await page.evaluate(() => sessionStorage.setItem("v2-film", "1"));
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.documentElement.dataset.v2 === "live", null, { timeout: 240000 });
    await page.addStyleTag({
        content: `.v2-track, .v2-chrome, .v2-sound, .v2-cue, .v2-hit, .v2-dive, .v2-plate, .v2-intro { visibility: hidden !important; }
                  html { scrollbar-width: none !important; }`,
    });
    await page.waitForTimeout(5000);
    return { ctx, page };
}
const step = async (page, w, h) => {
    await page.mouse.move(w / 2, h - 70);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(11000); // the move, and the beat's change, without a GPU
};

const { ctx, page } = await open({ width: 1200, height: 630 }, 2);
const n = await page.evaluate(() => document.querySelectorAll(".v2-beat").length);
for (let k = 0; k < n; k++) {
    if (k > 0) await step(page, 1200, 630);
    else await page.waitForTimeout(6000);
    const file = path.join(OUT, `beat-${k}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 84 });
    console.log("saved", file);
}
await ctx.close();

if (COVERS.length) {
    const sharp = (await import("sharp")).default;
    const workDir = process.env.WORK_DIR || "public/work";
    for (const [beat, slug] of COVERS) {
        const { ctx: c, page: p } = await open({ width: 1920, height: 1080 }, 1);
        for (let k = 0; k < Number(beat); k++) await step(p, 1920, 1080);
        const png = await p.screenshot({ type: "png" });
        const file = path.join(workDir, `${slug}-cover.webp`);
        await sharp(png).webp({ quality: 82 }).toFile(file);
        console.log("saved", file);
        await c.close();
    }
}
await browser.close();
