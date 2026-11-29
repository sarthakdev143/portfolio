// scripts/merged-prs.mjs
// Fetches the pull requests Sarthak has had merged into other people's repositories and
// writes them to data/merged-prs.json, which the site reads at build time (lib/dive.ts:
// the About list, the Proof rock, the counts and star totals, the case study, llms.txt and
// the structured data). Run daily by .github/workflows/update-merged.yml, which commits the
// file when it changed; Vercel then redeploys.
//
// Each org's logo (its GitHub avatar) is saved to public/orgs/<owner>.png the first time.
// On any API failure it exits non-zero without writing, so the site keeps the last list.
//
// Usage: GITHUB_TOKEN=... node scripts/merged-prs.mjs   (a token is optional locally)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AUTHOR = "sarthakdev143-lite";
/** Repositories never shown (personal or practice repos, not open-source contributions). */
const EXCLUDE = new Set(["preetimeena2702-commits/augment-skills-academy"]);
/** Below this many stars a repository is left out (it isn't really a public project). */
const MIN_STARS = 20;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "data", "merged-prs.json");
const orgsDir = path.join(root, "public", "orgs");

const headers = { Accept: "application/vnd.github+json", "User-Agent": "portfolio-merged-prs", "X-GitHub-Api-Version": "2022-11-28" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api(url) {
    const res = await fetch(url.startsWith("http") ? url : `https://api.github.com/${url}`, { headers });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    return res.json();
}

/** Stars to the precision the site shows (85,511 → 85,500), so the file only changes
 *  (and the site only redeploys) when a shown number would. */
const rounded = (n) => (n >= 1000 ? Math.round(n / 100) * 100 : n);

const q = encodeURIComponent(`is:pr is:merged author:${AUTHOR} -user:${AUTHOR}`);
const found = await api(`search/issues?q=${q}&per_page=100`);
if (found.incomplete_results) throw new Error("GitHub's search came back incomplete; keeping the last list");

const repos = new Map();
const prs = [];
for (const item of found.items) {
    const full = item.repository_url.replace("https://api.github.com/repos/", "");
    if (EXCLUDE.has(full)) continue;
    if (!repos.has(full)) repos.set(full, await api(item.repository_url));
    const repo = repos.get(full);
    if (repo.private || repo.stargazers_count < MIN_STARS) continue;
    const pr = await api(item.pull_request.url);
    if (!pr.merged_at) continue;
    const owner = repo.owner.login;
    const logo = `/orgs/${owner.toLowerCase()}.png`;
    const file = path.join(root, "public", logo);
    if (!fs.existsSync(file)) {
        const img = await fetch(`${repo.owner.avatar_url}${repo.owner.avatar_url.includes("?") ? "&" : "?"}s=128`);
        if (!img.ok) throw new Error(`logo ${img.status} for ${owner}`);
        fs.mkdirSync(orgsDir, { recursive: true });
        fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
        console.log(`saved ${logo}`);
    }
    prs.push({
        owner,
        repo: repo.full_name,
        number: pr.number,
        title: pr.title,
        href: pr.html_url,
        merged: pr.merged_at.slice(0, 10),
        mergedBy: pr.merged_by?.login ?? "",
        stars: rounded(repo.stargazers_count),
        logo,
    });
}
// Biggest projects first; the same project's PRs newest first.
prs.sort((a, b) => b.stars - a.stars || b.merged.localeCompare(a.merged));

const json = JSON.stringify(prs, null, 2) + "\n";
const before = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
if (json === before) console.log(`unchanged: ${prs.length} merged PRs`);
else {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json);
    console.log(`wrote ${prs.length} merged PRs to data/merged-prs.json`);
}
