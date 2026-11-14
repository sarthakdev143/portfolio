// lib/caseStudies.ts
// The long version of each flagship, one page each at /work/<slug>. The home page tells
// the story in a spread per chapter; these pages are what a search for the project (or
// a link someone shares) lands on, so they say plainly what each thing is and go one
// level deeper. Every claim here comes from the verified facts behind the site copy:
// no new numbers, dates or outcomes. Voice: Sarthak's, first person, as on the site.
import { EXPERIENCE_DATA, PROJECTS } from "./config";
import type { FlagshipId } from "./roles";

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
    /** The page's <h1>, starting with the project's name; the *starred* phrase is the serif accent. */
    headline: string;
    lede: string;
    facts: { label: string; value: string }[];
    sections: CaseSection[];
    stack: readonly string[];
    image: { src: string; width: number; height: number; alt: string };
    links: { href: string; label: string }[];
    /** For the preview card (opengraph-image): two short lines and a proof line. */
    card: { line1: string; line2: string; proof: string };
};

const project = (slug: string) => {
    const p = PROJECTS.find((x) => x.slug === slug);
    if (!p) throw new Error(`No project "${slug}" in lib/config`);
    return p;
};
const job8x = EXPERIENCE_DATA[0];

export const CASE_STUDIES: CaseStudy[] = [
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
        image: {
            src: "/scenes/8x.webp",
            width: 1323,
            height: 992,
            alt: "Chat bubbles printed in blue halftone, settled into a single inbox column, each ticket stamped with an orange category tag.",
        },
        links: [],
        // Brand casing: "8x", never "8X", even in a capitals line.
        card: { line1: "8x: THE TRIAL BECAME", line2: "the job.", proof: "273 merged PRs in 23 days." },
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
        image: {
            src: "/scenes/downbeat.webp",
            width: 917,
            height: 1104,
            alt: 'A vinyl record printed in blue and orange halftone, ringed by the bars of a waveform: "Beyond the Hours", the song Downbeat was built around.',
        },
        links: [{ href: project("downbeat").link, label: "Open the live app" }],
        card: { line1: "DOWNBEAT: SONG IN,", line2: "music video out.", proof: "Cuts on the beat, in your browser." },
    },
    {
        slug: "oss-scout",
        name: "OSS-Scout",
        seoTitle: "OSS-Scout: Test-First Open-Source Agent · Sarthak Parulekar",
        description:
            "OSS-Scout runs open-source contributions as a pipeline: it finds unclaimed issues, proves each fix with a failing test in a sandbox and waits for approval.",
        kicker: "Case study · Open source · opencode plugin",
        headline: "OSS-Scout: fixes that *prove themselves.*",
        lede: "OSS-Scout is an opencode plugin that runs my open-source contributions as a pipeline. It finds an issue nobody has claimed, proves the fix with a failing test first, and by default waits for my approval before a pull request goes out.",
        facts: [
            { label: "What", value: "An opencode plugin" },
            { label: "Default", value: "Every PR waits for my approval" },
            { label: "Merged", value: "OWASP cve-lite-cli" },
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
                heading: "A human at the gate",
                paragraphs: [
                    "By default, every PR waits in an approval queue, and I approve each one by quoting its digest. In autopilot mode it runs daily on GitHub Actions instead.",
                    "Every night an audit re-runs each claim: the fix must still pass, and reverting it must still fail. Any PR that no longer reproduces is closed.",
                ],
            },
            {
                heading: "Where its PRs went",
                list: {
                    items: [
                        "OWASP: cve-lite-cli (merged)",
                        "Wagtail: wagtail-ai",
                        "Rocket.Chat: the JS SDK",
                        "djangoproject.com",
                        "ReportLab (mirror)",
                        "OWASP-Hunting",
                    ],
                },
            },
        ],
        stack: ["TypeScript", "Bun", "opencode", "Docker", "GitHub API", "GitHub Actions"],
        image: {
            src: "/scenes/oss-scout.webp",
            width: 1323,
            height: 992,
            alt: "A magnifying glass printed in blue halftone over a page of abstract code: five fixed lines each carry an orange tick in the margin, and a pull request card with an orange check sits in the corner.",
        },
        links: [{ href: project("oss-scout").link, label: "Read the source" }],
        card: { line1: "OSS-SCOUT: FIXES THAT", line2: "prove themselves.", proof: "Merged at OWASP: cve-lite-cli." },
    },
    {
        slug: "doomscroller",
        name: "Doomscroller",
        seoTitle: "Doomscroller: Autonomous YouTube Shorts · Sarthak Parulekar",
        description:
            "Doomscroller turns long videos into captioned YouTube Shorts and runs several channels unattended, A/B-testing what to post with a Bayesian model.",
        kicker: "Case study · Personal project · Python",
        headline: "Doomscroller: a Shorts studio that *runs itself.*",
        lede: "Doomscroller watches a long video, picks the moments worth keeping, captions them word by word and posts them across several YouTube channels, unattended. Then it reads the analytics to decide what to try next.",
        facts: [
            { label: "What", value: "A Python service and a phone-installable control panel" },
            { label: "Runs", value: "Several YouTube channels, unattended" },
            { label: "Tests", value: "1,100+" },
            { label: "Code", value: "Open source on GitHub" },
        ],
        sections: [
            {
                heading: "From a long video to a Short",
                paragraphs: [
                    "AI picks the best moments, the pauses get tightened, and word-level captions are burned in, from Deepgram, with Hindi via Sarvam.",
                ],
            },
            {
                heading: "A growth loop that learns",
                paragraphs: [
                    "It posts on a paced schedule and keeps A/B-testing the posting window, title style, length and format, with a Bayesian model fed by YouTube Analytics deciding what to try next.",
                ],
            },
            {
                heading: "Built to run without me",
                list: {
                    items: [
                        "Quota guards and takedown-aware pauses",
                        "An installable PWA control panel",
                        "1,100+ automated tests",
                    ],
                },
            },
        ],
        stack: ["Python", "FastAPI", "APScheduler", "FFmpeg", "Deepgram", "YouTube Data & Analytics APIs", "SQLite"],
        image: {
            src: "/scenes/doomscroller.webp",
            width: 923,
            height: 1110,
            alt: "Five phones printed in blue halftone, fanned out like a hand of cards. Each screen plays a generated Short: a soft orange shape, two lines of captions with the spoken word in orange, and a progress bar.",
        },
        links: [{ href: project("doomscroller").link, label: "Read the source" }],
        // Wide capitals: "DOOMSCROLLER" alone already fills most of the line.
        card: { line1: "DOOMSCROLLER:", line2: "posts, then learns.", proof: "1,100+ tests. Several channels." },
    },
];

export const caseStudyPath = (slug: string) => `/work/${slug}`;

export function caseStudyFor(slug: string): CaseStudy | undefined {
    return CASE_STUDIES.find((c) => c.slug === slug);
}

/** The case study after this one, wrapping round, for the "next" link. */
export function nextCaseStudy(slug: string): CaseStudy {
    const i = CASE_STUDIES.findIndex((c) => c.slug === slug);
    return CASE_STUDIES[(i + 1) % CASE_STUDIES.length];
}
