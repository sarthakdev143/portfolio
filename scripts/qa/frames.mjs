// scripts/qa/frames.mjs (run by .github/workflows/og-frames.yml)
// The link-preview cards' backgrounds: each beat of the live dive, with every word and
// control hidden, at the cards' own shape (1200x630, drawn at 2x). Saved as
// public/og/beat-<k>.jpg; lib/og.tsx lays the type over them.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL || "https://sarthakdev.vercel.app").replace(/\/$/, "");
const OUT = process.env.OUT || "public/og";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
await page.goto(`${BASE}/`, { waitUntil: "load", timeout: 90000 });
await page.evaluate(() => sessionStorage.setItem("v2-film", "1"));
await page.reload({ waitUntil: "load" });
await page.waitForFunction(() => document.documentElement.dataset.v2 === "live", null, { timeout: 240000 });
// Only the water and what's in it.
await page.addStyleTag({
    content: `.v2-track, .v2-chrome, .v2-sound, .v2-cue, .v2-hit, .v2-dive, .v2-plate, .v2-intro { visibility: hidden !important; }
              html { scrollbar-width: none !important; }`,
});
await page.waitForTimeout(5000);
const n = await page.evaluate(() => document.querySelectorAll(".v2-beat").length);
for (let k = 0; k < n; k++) {
    if (k > 0) {
        await page.mouse.move(600, 560);
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(11000); // the move, and the beat's change, without a GPU
    } else await page.waitForTimeout(6000);
    const file = path.join(OUT, `beat-${k}.jpg`);
    await page.screenshot({ path: file, type: "jpeg", quality: 84 });
    console.log("saved", file);
}
await browser.close();
