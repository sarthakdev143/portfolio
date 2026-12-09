// lib/caseStudies.ts
// The long version of each flagship, one page each at /work/<slug>. The home page tells
// the story in a spread per chapter; these pages are what a search for the project (or
// a link someone shares) lands on, so they say plainly what each thing is and go one
// level deeper. Every claim here comes from the verified facts behind the site copy:
// no new numbers, dates or outcomes. Voice: Sarthak's, first person, as on the site.
import { EIGHTX_DIAGRAM, EXPERIENCE_DATA, PROJECTS, UNKNEEL_DIAGRAM } from "./config";
import { DOOMSCROLLER, DOOMSCROLLER_CTA } from "./dive";
import { MERGED, MERGED_COUNT } from "./merged";
import type { FlagshipId } from "./roles";
import type { Diagram } from "./schematic";

export type CaseSection = {
    heading: string;
    paragraphs?: string[];
    /** A list set after the paragraphs; `ordered` for steps that happen in sequence. */
    list?: { items: string[]; ordered?: boolean };
};

export type CaseStudy = {
    slug: FlagshipId;
    /** Display name, brand casing kept ("8x", "OSS-Scout"). */
    name: string;
    /** <title>: at most 60 characters, project first, name last. */
    seoTitle: string;
    /** Meta description: at most 160 characters. */
    description: string;
    /** The mono line over the headline. */
    kicker: string;
    /** The page's <h1>, starting with the project's name; the *starred* phrase is the accent. */
    headline: string;
    lede: string;
    facts: { label: string; value: string }[];
    sections: CaseSection[];
    stack: readonly string[];
    links: { href: string; label: string }[];
    /** For the preview card (opengraph-image): two short lines and a proof line. */
    card: { line1: string; line2: string; proof: string };
};

const project = (slug: string) => {
    const p = PROJECTS.find((x) => x.slug === slug);
    if (!p) throw new Error(`No project "${slug}" in lib/config`);
    return p;
};
const job8x = EXPERIENCE_DATA.find((j) => j.company === "8x")!;

export const CASE_STUDIES: CaseStudy[] = [
    {
        slug: "oss-scout",
        name: "OSS-Scout",
        seoTitle: "OSS-Scout: Test-First Open-Source Agent · Sarthak Parulekar",
        description:
            "OSS-Scout is an AI agent that contributes to open source: it finds real issues, proves each bug with a failing test, fixes it and opens the pull request.",
        kicker: "Case study · Open source · AI agent",
        headline: "OSS-Scout: an AI agent that *fixes open-source bugs.*",
        lede: "OSS-Scout is an AI agent that drives opencode to contribute to open source. It finds an issue nobody has claimed, proves the bug with a failing test, fixes it, checks its own work and opens the pull request, in a draft mode that waits for approval or on autopilot.",
        facts: [
            { label: "What", value: "An AI agent that orchestrates opencode" },
            { label: "Modes", value: "Draft (waits for approval) or autopilot" },
            { label: "Merged", value: `${MERGED_COUNT} PRs: Apache, OWASP, Kornia and more` },
            { label: "Code", value: "Open source on GitHub" },
        ],
        sections: [
            {
                heading: "The pipeline",
                list: {
                    ordered: true,
                    items: [
                        "Discover repos and screen them for maintainer activity, outside-PR merge rate, CI, license and AI policy.",
                        "Pick unclaimed issues, skipping any that are assigned, linked to a PR, claimed or stale.",
                        "Write a failing test first, then a minimal fix, inside a Docker sandbox where the agent has no shell and no web access.",
                        "Pass a verification gate and a separate critic model, which must reach 0.85 confidence.",
                    ],
                },
            },
            {
                heading: "Two modes",
                paragraphs: [
                    "By default it runs in draft mode, where every PR waits in an approval queue and goes out only once it's approved. On autopilot, it runs every day on GitHub Actions and opens pull requests itself.",
                    "Every night an audit re-runs each claim: the fix must still pass, and reverting it must still fail. Any PR that no longer reproduces is closed.",
                ],
            },
            {
                heading: "Merged by maintainers",
                list: {
                    items: MERGED.map((m) => m.caseLine),
                },
            },
        ],
        stack: ["TypeScript", "Bun", "opencode", "Docker", "GitHub API", "GitHub Actions"],
        links: [{ href: project("oss-scout").link, label: "Read the source" }],
        card: { line1: "OSS-SCOUT: AN AGENT", line2: "that fixes bugs.", proof: `${MERGED_COUNT} PRs merged: Apache, OWASP, Kornia.` },
    },
    {
        slug: "doomscroller",
        name: "Doomscroller",
        seoTitle: "Doomscroller: long videos into Shorts · Sarthak Parulekar",
        description:
            "Doomscroller is an AI video SaaS that turns long videos into YouTube Shorts, Reels and TikToks: cut on the sentence, captioned and ready to post.",
        kicker: "Case study · SaaS · Python",
        headline: "Doomscroller: long videos in, *Shorts out.*",
        lede: "Send Doomscroller a podcast, interview, lecture or stream, as a link or a file. It finds the moments worth posting, cuts each one on the sentence, captions it word by word and keeps the speaker in frame, then hands back every Short with its title, description, hashtags, thumbnail and the best times to post it.",
        facts: [
            { label: "What", value: "An AI video SaaS: Shorts, Reels and TikToks from long videos" },
            { label: "Status", value: DOOMSCROLLER.status === "live" ? "Live" : "Waitlist open" },
            { label: "Began as", value: "The pipeline behind my 2 channels, 100k+ views" },
            { label: "Tests", value: "4,000+" },
        ],
        sections: [
            {
                heading: "From a long video to a Short",
                paragraphs: [
                    "AI picks the moments worth posting and cuts each on the sentence; the pauses get tightened and word-level captions are burned in. Captions land in 45 languages, translated when the video is not in the target one. It keeps the speaker in frame for a vertical screen.",
                ],
            },
            {
                heading: "Stories that draw themselves",
                paragraphs: [
                    "The newest mode writes a story and then draws it: the story writer narrates it, the storyboard breaks each phrase into shots, and a 2.5D renderer draws them with a multiplane camera, depth of field, rack focus and captions that sit under the faces. A vision critic then scores three frames per shot against the storyboard, so a shot that does not read gets rewritten instead of shipped.",
                ],
            },
            {
                heading: "Ready to post, by a person or a program",
                paragraphs: [
                    "Every Short comes with its title, description, hashtags, thumbnail and suggested times to post. Paid plans add a REST API and a 5-tool MCP server, so Claude, Cursor and other assistants can send it work too.",
                ],
            },
            {
                heading: "It started on my own channels",
                paragraphs: [
                    "Before it was a product, it ran two YouTube channels on its own: posting on a paced schedule and A/B-testing the posting window, title style, length and format, with a Bayesian model fed by YouTube Analytics deciding what to try next.",
                ],
            },
            {
                heading: "Built to run on its own",
                list: {
                    items: [
                        "Quota guards and takedown-aware pauses",
                        "An installable PWA control panel",
                        "4,000+ automated tests",
                    ],
                },
            },
        ],
        stack: ["Python", "FastAPI", "APScheduler", "FFmpeg", "Deepgram", "Sarvam (Hindi STT)", "YouTube Data & Analytics APIs", "SQLite"],
        links: [
            { href: DOOMSCROLLER.site, label: DOOMSCROLLER_CTA },
            { href: project("doomscroller").link, label: "Read the source" },
        ],
        // Wide capitals: "DOOMSCROLLER" alone already fills most of the line.
        card: { line1: "DOOMSCROLLER:", line2: "videos into Shorts.", proof: "Shorts, Reels, TikTok. API and MCP." },
    },
    {
        // Facts from the unkneel repo (main, 2026-11-29): shared/constants.js (12 players, 60 Hz,
        // 300 ms lag compensation, the five modes), shared/maps/index.js (three selectable maps),
        // shared/weapons.js (eight guns), server/downs.js (Rise), README.md (hosting; accounts:
        // guests by default, Google sign-in, 2026-11-30);
        // 2,700+ tests from its CI run on main.
        slug: "unkneel",
        name: "Unkneel",
        seoTitle: "Unkneel: Multiplayer Browser Shooter · Sarthak Parulekar",
        description:
            "Unkneel is a multiplayer shooter that runs in the browser. Share a link and up to 12 players are in one match in seconds, on a server that runs at 60 Hz.",
        kicker: "Case study · Personal project · Browser game",
        headline: "Unkneel: a 12-player shooter you *join from a link.*",
        lede: "Unkneel is a multiplayer first-person shooter that runs in the browser. One player creates a room and shares the link, and up to 12 players are in the same match a few seconds later: no download, no install. Bots can fill the empty seats, and they step aside when a friend joins.",
        facts: [
            { label: "What", value: "A browser shooter with its own game server" },
            { label: "Players", value: "Up to 12 a room, bots included" },
            { label: "Game", value: "3 maps, 8 guns and 5 modes" },
            { label: "Code", value: "Public on GitHub" },
        ],
        sections: [
            {
                heading: "Rise: down, not out",
                paragraphs: [
                    "Rise is the game's own mode, and the one the Play button starts. A fatal body shot drops you to your knees with your sidearm instead of killing you. Take down an enemy from there and you're back on your feet.",
                    "The other four modes are Team Deathmatch, Free-For-All, Gun Game and Kill Confirmed.",
                ],
            },
            {
                heading: "The server decides",
                paragraphs: [
                    "The server runs every match 60 times a second and decides every hit; the browser never does. Your browser runs the same simulation, so your own moves never wait for the server, and hits are judged where you saw the target, up to 300 ms back.",
                ],
            },
            {
                heading: "A guest first, Google if you like",
                paragraphs: [
                    "Everyone plays as a guest, and all of the game is free. The browser keeps a signed guest token and the server keeps that guest's XP and stats.",
                    "Sign in with Google and your progress follows you to any device (the guest's progress moves into the account once), and you can equip the camos, cards and titles you unlock.",
                ],
            },
            {
                heading: "Host it yourself",
                list: {
                    items: [
                        "One command builds the game and starts the server",
                        "Runs on a home PC through a tunnel, on a small VPS or in Docker",
                        "Accounts and progress in SQLite, built into Node",
                        "2,700+ automated tests",
                    ],
                },
            },
        ],
        stack: ["JavaScript", "three.js", "WebGL 2", "Node.js", "WebSockets", "SQLite", "Vite"],
        links: [
            { href: "https://unkneel.pages.dev", label: "Play it" },
            { href: "https://github.com/sarthakdev143/unkneel", label: "Read the source" },
        ],
        card: { line1: "UNKNEEL: A SHOOTER", line2: "you join by link.", proof: "Up to 12 players. A 60 Hz server. No install." },
    },
    {
        slug: "downbeat",
        name: "Downbeat",
        seoTitle: "Downbeat: In-Browser Music Video Editor · Sarthak Parulekar",
        description:
            "Downbeat cuts raw phone footage into a beat-synced music video entirely in the browser, with on-device Whisper, BlazeFace and CLIP. Built solo.",
        kicker: "Case study · Solo build · 8x Playmakers trial",
        headline: "Downbeat: song in, *music video* out.",
        lede: "Drop in a song and the raw clips on your phone, and Downbeat cuts them into a music video on the beat, entirely in the browser. Footage never leaves the machine. I built it alone for 8x's Playmakers trial, and it's why 8x hired me.",
        facts: [
            { label: "Built", value: "Solo, for 8x's Playmakers trial (Sep to Oct 2026)" },
            { label: "Runs", value: "Entirely in the browser; nothing is uploaded" },
            { label: "First cut", value: "100 to 138 s with 5 clips on a 2012 reference laptop" },
            { label: "Code", value: "Private repository; the app is live" },
        ],
        sections: [
            {
                heading: "It listens first",
                paragraphs: [
                    "Downbeat finds the song's beats, bars and sections in about 3 seconds (2.5 to 3.2 s for a 3 to 3.5 minute song), and scores every shot for blur, shake and exposure.",
                    "Then a deterministic director cuts to the song's structure, so the same inputs always give the same video, and the cuts land on the beat.",
                ],
            },
            {
                heading: "Three models, on the device",
                paragraphs: ["All the AI runs in Web Workers through WebAssembly, on the visitor's own machine:"],
                list: {
                    items: [
                        "Whisper times the lyrics for karaoke lines",
                        "MediaPipe BlazeFace finds faces, and the 9:16 crop follows them",
                        "CLIP (ViT-B/32) tags each shot",
                    ],
                },
            },
            {
                heading: "Graded and exported in the browser",
                paragraphs: [
                    "WebGL2 grades the footage in one of five looks, and WebCodecs exports a frame-exact MP4. The demo track, Beyond the Hours, is a song of my own at 128 BPM.",
                ],
            },
        ],
        stack: project("downbeat").tech,
        links: [{ href: project("downbeat").link, label: "Open the live app" }],
        card: { line1: "DOWNBEAT: SONG IN,", line2: "music video out.", proof: "Cuts on the beat, in your browser." },
    },
    {
        slug: "8x",
        name: "8x",
        seoTitle: "8x Support Platform Case Study · Sarthak Parulekar",
        description:
            "How Sarthak Parulekar took 8x's customer support platform from an email inbox to live chat, a help center and grounded AI: 273 merged PRs in 23 days.",
        kicker: "Case study · Software Engineer · Oct to Nov 2026",
        headline: "8x: the trial became *the job.*",
        lede: "8x hired me out of its Playmakers trial on the strength of Downbeat, then gave me full ownership of its customer support platform: the one inbox behind every 8x play and vertical. When I got it, it was email-only.",
        facts: [
            { label: "Role", value: "Software Engineer (contract, remote)" },
            { label: "When", value: "October to November 2026" },
            { label: "Output", value: "273 merged PRs in 23 days (Oct 20 to Nov 11)" },
            { label: "Languages", value: "English, Portuguese, Spanish and Turkish" },
        ],
        sections: [
            {
                heading: "From an inbox to live chat",
                paragraphs: [
                    "I took support from an email-only inbox to Intercom-style chat.",
                ],
                list: {
                    items: [
                        "An embeddable chat widget, shipped as an installable SDK",
                        "HMAC-signed visitor identity, file uploads, live presence and ratings",
                        "A public, multilingual help center",
                        "Creator-facing copy in English, Portuguese, Spanish and Turkish",
                    ],
                },
            },
            {
                heading: "An AI layer that shows its work",
                paragraphs: [
                    "The AI runs on Gemini. Its reply drafts are grounded in the thread, the help articles and the creator's live account data, and the evidence it used sits beside every draft.",
                ],
                list: {
                    items: [
                        "An answer-quality eval set",
                        "AI intake that gathers missing details before a person sees the ticket",
                        "Per-client daily budgets",
                    ],
                },
            },
            {
                heading: "Hardened for production",
                list: {
                    items: [
                        "Signed webhooks behind an SSRF guard, with a transactional outbox",
                        "Idempotent mail sends",
                        "A nonce-based Content Security Policy",
                        "Data erasure on request",
                        "A rate-limited, read-only MCP server for teammates' AI clients",
                    ],
                },
            },
            {
                heading: "How 273 PRs shipped in 23 days",
                paragraphs: [
                    "I ran delivery as an agentic pipeline: I directed a planner agent that briefed coding agents working in isolated git worktrees. Every merge had to pass green CI, an AI code review and a separate AI security audit.",
                ],
            },
        ],
        stack: job8x.techStack,
        links: [],
        // Brand casing: "8x", never "8X", even in a capitals line.
        card: { line1: "8x: THE TRIAL BECAME", line2: "the job.", proof: "273 merged PRs in 23 days." },
    },
];

export const caseStudyPath = (slug: string) => `/work/${slug}`;

export function caseStudyFor(slug: string): CaseStudy | undefined {
    return CASE_STUDIES.find((c) => c.slug === slug);
}

/** The 2D schematic that stands as a case study's still frame. */
export function diagramFor(slug: string): Diagram {
    if (slug === "8x") return EIGHTX_DIAGRAM;
    if (slug === "unkneel") return UNKNEEL_DIAGRAM;
    return project(slug).diagram;
}

/** The case study after this one, wrapping round, for the "next" link. */
export function nextCaseStudy(slug: string): CaseStudy {
    const i = CASE_STUDIES.findIndex((c) => c.slug === slug);
    return CASE_STUDIES[(i + 1) % CASE_STUDIES.length];
}
