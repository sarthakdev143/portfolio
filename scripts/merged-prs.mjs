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
// The list is a union of what GitHub's search finds and what the last run found, so a
// handle GitHub stops searching (it refuses with "the listed users cannot be searched")
// costs the site nothing: the proof section keeps the PRs it already had.
//
// Usage: GITHUB_TOKEN=... node scripts/merged-prs.mjs   (a token is optional locally)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The accounts whose merged PRs count as upstream work. "sarthakdev143" is the live
 *  profile; "sarthakdev143-lite" is the handle those same contributions were made under,
 *  which GitHub no longer lets anyone search, so it is tried and skipped, not trusted. */
const AUTHORS = ["sarthakdev143", "sarthakdev143-lite"];
/** Repositories never shown (personal or practice repos, not open-source contributions). */
const EXCLUDE = new Set(["preetimeena2702-commits/augment-skills-academy"]);
/** Below this many stars a repository is left out (it isn't really a public project). */
const MIN_STARS = 20;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "data", "merged-prs.json");
const orgsDir = path.join(root, "public", "orgs");

const headers = { Accept: "application/vnd.github+json", "User-Agent": "portfolio-merged-prs", "X-GitHub-Api-Version": "2022-11-28" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

/** Fetches JSON. A missing resource is an answer, not a failure: a PR deleted upstream
 *  or a repository gone private must not abort the run. */
async function apiIfThere(url) {
    const res = await fetch(url.startsWith("http") ? url : `https://api.github.com/${url}`, { headers });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    return res.json();
}

/** The link a merged PR should point at. GitHub takes a pull request down when the
 *  account that opened it is flagged for spam, but the commit it merged stays in the
 *  upstream repository, so the link falls back to that commit: the code is still there,
 *  still upstream, still provably merged. */
async function linkFor(full, number, pr) {
    if (pr) return pr.html_url;
    const q = encodeURIComponent(`repo:${full} "(#${number})"`);
    let found;
    try {
        found = await apiIfThere(`search/commits?q=${q}&per_page=5`);
    } catch (e) {
        console.warn(`no commit link for ${full}#${number}: ${e.message}`);
        return null;
    }
    // A squash merge ends the message with "(#12)"; a merge commit says "Merge pull
    // request #12 from ...". Both are the same PR, so both count.
    const mentions = new RegExp(`(^|[^\\d])#${number}(?!\\d)`);
    const hit = found?.items?.find((c) => mentions.test(c.commit?.message ?? ""));
    if (!hit) console.warn(`no commit mentions ${full}#${number}`);
    return hit ? hit.html_url : null;
}

/** Stars to the precision the site shows (85,511 → 85,500), so the file only changes
 *  (and the site only redeploys) when a shown number would. */
const rounded = (n) => (n >= 1000 ? Math.round(n / 100) * 100 : n);

/** The repositories behind the PRs, fetched once each. A repository that cannot be read
 *  comes back as null, which leaves its PRs exactly as they were. */
const repos = new Map();
async function repo(full) {
    if (!repos.has(full)) repos.set(full, await apiIfThere(`repos/${full}`));
    return repos.get(full);
}

/** The user's own repositories are not upstream contributions. */
const isOwn = (login) => AUTHORS.includes(String(login).toLowerCase());

/** The PRs GitHub's search returns, from every handle it is willing to search. */
const found = [];
for (const author of AUTHORS) {
    const q = encodeURIComponent(`is:pr is:merged author:${author}`);
    const res = await fetch(`https://api.github.com/search/issues?q=${q}&per_page=100`, { headers });
    if (res.status === 422) {
        console.warn(`skipped ${author}: GitHub will not search that handle`);
        continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} searching ${author}`);
    const body = await res.json();
    if (body.incomplete_results) throw new Error("GitHub's search came back incomplete; keeping the last list");
    found.push(...body.items);
}

/** The list as it stands: the site's proof section keeps it, whatever the search says. */
const previous = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : [];
const entries = new Map();
const key = (p) => `${p.repo}#${p.number}`;

for (const p of previous) {
    if (EXCLUDE.has(p.repo)) continue;
    const r = await repo(p.repo);
    if (!r) { entries.set(key(p), p); continue; } // unreadable now: keep what the site has
    if (r.private || r.stargazers_count < MIN_STARS) continue;
    if (isOwn(r.owner.login)) continue;
    const pr = await apiIfThere(`repos/${p.repo}/pulls/${p.number}`);
    const href = (await linkFor(p.repo, p.number, pr)) ?? p.href;
    entries.set(key(p), { ...p, href, stars: rounded(r.stargazers_count) });
}

for (const item of found) {
    const full = item.repository_url.replace("https://api.github.com/repos/", "");
    if (EXCLUDE.has(full)) continue;
    const r = await repo(full);
    if (!r) continue;
    if (r.private || r.stargazers_count < MIN_STARS) continue;
    if (isOwn(r.owner.login)) continue;
    const pr = await apiIfThere(item.pull_request.url);
    if (!pr || !pr.merged_at) continue;
    const owner = r.owner.login;
    const logo = `/orgs/${owner.toLowerCase()}.png`;
    const file = path.join(root, "public", logo);
    if (!fs.existsSync(file)) {
        const img = await fetch(`${r.owner.avatar_url}${r.owner.avatar_url.includes("?") ? "&" : "?"}s=128`);
        if (!img.ok) throw new Error(`logo ${img.status} for ${owner}`);
        fs.mkdirSync(orgsDir, { recursive: true });
        fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
        console.log(`saved ${logo}`);
    }
    entries.set(`${full}#${pr.number}`, {
        owner,
        repo: r.full_name,
        number: pr.number,
        title: pr.title,
        href: pr.html_url,
        merged: pr.merged_at.slice(0, 10),
        mergedBy: pr.merged_by?.login ?? "",
        stars: rounded(r.stargazers_count),
        logo,
    });
}

// Biggest projects first; the same project's PRs newest first.
const prs = [...entries.values()];
prs.sort((a, b) => b.stars - a.stars || b.merged.localeCompare(a.merged));

const json = JSON.stringify(prs, null, 2) + "\n";
const before = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
if (json === before) console.log(`unchanged: ${prs.length} merged PRs`);
else {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json);
    console.log(`wrote ${prs.length} merged PRs to data/merged-prs.json`);
}
