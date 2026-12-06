// lib/merged.ts
// The pull requests merged into other people's open-source projects. The list itself comes
// from GitHub: scripts/merged-prs.mjs writes data/merged-prs.json, and a daily workflow
// (.github/workflows/update-merged.yml) commits it when something changed, so a new merge
// shows up on the site within a day. What only a person can add is kept here: an org's
// short name, a plainer title than the commit-style one, a maintainer's words, the line
// the case study uses. Anything new from GitHub works without it.
import fetched from "@/data/merged-prs.json";
import orgNames from "@/data/orgs.json";

export type MergedPR = {
    org: string;
    logo: string;
    repo: string;
    stars: string;
    title: string;
    href: string;
    merged: string;
    /** The maintainer who merged it. */
    mergedBy: string;
    quote?: { text: string; by: string };
    /** The OSS-Scout case study's one line for it. */
    caseLine: string;
};

type Fetched = {
    owner: string;
    repo: string;
    number: number;
    title: string;
    href: string;
    merged: string;
    mergedBy: string;
    stars: number;
    logo: string;
};

/** Orgs' short names, by GitHub owner (data/orgs.json, shared with the résumé's build);
 *  anything else shows its owner's login. */
const ORG: Record<string, string> = orgNames;

/** Per PR, by its repo and number: a plain title, the maintainer's words, the case
 *  study's line. Keyed by the PR itself rather than by its link, so this copy survives the
 *  link changing (a pull request taken down with its account leaves its commit behind). */
const EXTRA: Record<string, { title?: string; quote?: { text: string; by: string }; caseLine?: string }> = {
    "career-ops-hq/career-ops#7607": {
        title: "Fix the filter audit so each company is checked against its own title filter",
        caseLine: "career-ops: each company's rows checked against its own title filter",
    },
    "kornia/kornia#6809": {
        title: "Fix the default histogram bandwidth when explicit centers are given",
        quote: { text: "Thanks, both points are addressed.", by: "ducha-aiki, approving the PR" },
        caseLine: "Kornia: the default histogram bandwidth with explicit centers",
    },
    "TabularisDB/tabularis#1597": {
        title: "Resolve native Windows ARM64 plugin downloads",
        quote: { text: "That's a nice touch for something none of us can easily run natively.", by: "debba, maintainer" },
        caseLine: "Tabularis: the right plugin builds for Windows ARM64",
    },
    "neomjs/neo#22569": {
        title: "Make calendar week numbers follow the local day and each row's own ISO week",
        caseLine: "Neo.mjs: calendar week numbers that follow the local day",
    },
    "apache/amoro#4507": {
        title: "Preserve projection and watermark when a Flink log source is copied",
        quote: { text: "LGTM", by: "czy006, maintainer" },
        caseLine: "Apache Amoro: projection and watermark kept when a Flink log source is copied",
    },
    "OWASP/cve-lite-cli#1534": {
        title: "Reject a flag-like value passed to --ca-cert",
        quote: { text: "Checked it on the built CLI and every bad input exits with the error. Approved.", by: "sonukapoor, maintainer" },
        caseLine: "OWASP cve-lite-cli: a flag-like value rejected for --ca-cert",
    },
    "OWASP/OWASP-Hunting#98": {
        title: "Index payloads that start with #",
        quote: { text: "LGTM", by: "0x5t4l1n, maintainer" },
        caseLine: "OWASP-Hunting: payloads that start with # indexed",
    },
};

/** "fix(cli): reject a thing (#12)" or "[ABC-1][x] Do a thing" → "Reject a thing" / "Do a thing". */
export function plainTitle(raw: string): string {
    const t = raw
        .replace(/^(\[[^\]]*\]\s*)+/, "")
        .replace(/^[a-z]+(\([^)]*\))?!?:\s*/i, "")
        .replace(/\s*\(#\d+\)\s*$/, "")
        .trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
}

/** 85500 → "85.5k", 3300 → "3.3k", 808 → "808". */
export function starCount(n: number): string {
    return n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

const orgOf = (owner: string) => ORG[owner] ?? owner;

export const MERGED: MergedPR[] = (fetched as Fetched[]).map((f) => {
    const x = EXTRA[`${f.repo}#${f.number}`] ?? {};
    const org = orgOf(f.owner);
    const title = x.title ?? plainTitle(f.title);
    return {
        org,
        logo: f.logo,
        repo: f.repo,
        stars: starCount(f.stars),
        title,
        href: f.href,
        merged: f.merged,
        mergedBy: f.mergedBy,
        ...(x.quote ? { quote: x.quote } : {}),
        caseLine: x.caseLine ?? `${org}: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
    };
});

/** How many merged, and the stars of the projects they're in (each project once). */
export const MERGED_COUNT = MERGED.length;
const starsByRepo = new Map((fetched as Fetched[]).map((f) => [f.repo, f.stars]));
export const MERGED_STARS = `${Math.round([...starsByRepo.values()].reduce((a, b) => a + b, 0) / 1000)}k★`;

/**
 * The Proof rock's five names, one per org: Apache and OWASP first (the beat's words name
 * them), then the biggest of the rest by stars. Apache is an umbrella, so it's named with
 * its project ("APACHE AMORO").
 */
const PINNED = ["apache", "OWASP"];
export const ROCK_NAMES: string[] = (() => {
    const byOwner = new Map<string, Fetched>();
    for (const f of fetched as Fetched[]) if (!byOwner.has(f.owner)) byOwner.set(f.owner, f); // biggest first
    const name = (f: Fetched) => (f.owner === "apache" ? `APACHE ${f.repo.split("/")[1]}` : orgOf(f.owner)).toUpperCase().slice(0, 14);
    const pinned = PINNED.filter((o) => byOwner.has(o)).map((o) => byOwner.get(o)!);
    const rest = [...byOwner.values()].filter((f) => !PINNED.includes(f.owner));
    return [...pinned, ...rest].slice(0, 5).map(name);
})();
