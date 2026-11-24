import type { ChapterId, Role } from "./roles";

// ── The role paths ────────────────────────────────────────────────────────────
//
// Every role reads every chapter; what changes is the order (lib/roles.ts) and the
// framing here. Founders get outcomes and ownership, recruiters get roles, dates and
// stacks, engineers get the internals (with "How it works" already open), and explorers
// get the story. The explorer's framing is also what crawlers and link previews read
// (no role yet), so it always says plainly what each thing is.
//
// Its own module (not lib/copy) so it can load on its own: the server HTML and the
// page's first payload carry only the explorer's framing, and the other roles' arrive
// with lib/roleCopy when they're needed (components/chapters/roleCopyStore).
//
// What the chapters print around this framing (the 8x byline and numbers, the project
// write-ups, the career rows, the education card) comes from lib/config.ts, so the
// framing points at it rather than repeating it. The 8x numbers (273 / 23 days / 4
// languages) stay in the 8x chapter; age is said once, in the origins body, never here.

export type ChapterCopy = {
    /** A short mono line set with the headline: what this chapter is, for this reader. */
    kicker: string;
    /** The display headline. The one phrase in *stars* is set as the serif accent. */
    headline: string;
    /** The lede: one sentence in Sarthak's voice. */
    hook: string;
    /** Short proof lines, set in mono capitals. */
    proof: string[];
};

export const CHAPTER_COPY: Record<ChapterId, Record<Role, ChapterCopy>> = {
    "8x": {
        founder: {
            kicker: "Full ownership · Oct to Nov 2026",
            headline: "Handed a platform. *Owned it* end to end.",
            hook: "8x hired me out of its Playmakers trial and gave me full ownership of its support platform, then an email-only inbox for every 8x play and vertical.",
            proof: [
                "273 merged PRs in 23 days",
                "Email-only inbox to live chat and a help center",
                "Every merge: green CI, AI code review, AI security audit",
            ],
        },
        recruiter: {
            kicker: "Hired out of the Playmakers trial",
            headline: "From trial to *full ownership.*",
            hook: "I came in through 8x's Playmakers trial on the strength of Downbeat, and was given full ownership of its customer support platform: one inbox for every 8x play and vertical.",
            proof: [
                "273 merged PRs, Oct 20 to Nov 11 2026",
                "Next.js 16, TypeScript, Prisma, PostgreSQL",
                "Gemini, MCP, Playwright, Sentry",
            ],
        },
        engineer: {
            kicker: "Agentic delivery · gated merges",
            headline: "Every merge, *three gates.*",
            hook: "The whole support stack was mine: widget, visitor identity, inbox, help center, the AI layer and the hardening under it.",
            proof: [
                "Green CI, AI code review, AI security audit",
                "HMAC-signed identity, uploads, live presence",
                "AI intake asks for missing details first",
            ],
        },
        explorer: {
            kicker: "Where the trial led",
            headline: "The trial became *the job.*",
            hook: "Downbeat got me hired out of 8x's Playmakers trial, and 8x handed me its customer support platform to rebuild: the inbox behind every play.",
            proof: [
                "273 merged PRs in 23 days",
                "Creator copy in English, Portuguese, Spanish, Turkish",
                "Live chat, ratings and a help center",
            ],
        },
    },

    downbeat: {
        founder: {
            kicker: "Solo build · 8x Playmakers trial",
            headline: "Built solo. *Got me hired.*",
            hook: "Downbeat cuts a song and raw phone footage into a beat-synced music video entirely in the browser, and building it alone for 8x's Playmakers trial got me hired.",
            proof: [
                "First cut in 100 to 138 s (5 clips, 2012 laptop)",
                "Cuts land on the beat",
                "Footage never leaves the machine",
            ],
        },
        recruiter: {
            kicker: "Solo project · live in the browser",
            headline: "Song in, *music video* out.",
            hook: "My entry to 8x's Playmakers trial, built solo, and the reason 8x hired me: a browser app that cuts raw phone footage into a music video on the song's beat.",
            proof: [
                "Next.js, TypeScript, WebGL2, WebCodecs",
                "On-device AI: Whisper, BlazeFace, CLIP",
                "Live: try it in your browser",
            ],
        },
        engineer: {
            kicker: "Client-side only · Web Workers + WASM",
            headline: "Three models. *Zero uploads.*",
            hook: "Footage never leaves the machine: analysis, three models, the grade and export run client-side, with a deterministic director so the same inputs always give the same video.",
            proof: [
                "Beats, bars and sections in about 3 s",
                "Every shot scored for blur, shake, exposure",
                "Face-tracked 9:16 crop via BlazeFace",
            ],
        },
        explorer: {
            kicker: "A song of my own",
            headline: "A music video, *on the beat.*",
            hook: "Downbeat cuts a song and raw phone clips into a music video right in your browser, and the demo track, Beyond the Hours, is one of mine.",
            proof: ["Lyrics timed for karaoke lines", "The crop follows faces", "Cuts land on the beat"],
        },
    },

    "oss-scout": {
        founder: {
            kicker: "Automation with a human gate",
            headline: "Fixes that *prove themselves.*",
            hook: "OSS-Scout runs my open-source pipeline: it finds an unclaimed issue, proves the fix with a failing test, and by default waits for my approval before opening a PR.",
            proof: [
                "Merged at OWASP (cve-lite-cli)",
                "PRs opened at Wagtail, Rocket.Chat, djangoproject.com",
                "A nightly audit closes PRs that stop reproducing",
            ],
        },
        recruiter: {
            kicker: "Personal project · TypeScript, Bun, Docker",
            headline: "Open source, *run as a pipeline.*",
            hook: "An opencode plugin I built that screens repos, picks unclaimed issues and writes a tested fix in a sandbox, with every PR waiting for my approval by default.",
            proof: [
                "Merged at OWASP (cve-lite-cli)",
                "PRs opened at Wagtail, Rocket.Chat, djangoproject.com",
                "Autopilot runs daily on GitHub Actions",
            ],
        },
        engineer: {
            kicker: "Sandboxed agent · critic model",
            headline: "Failing test *first.*",
            hook: "The fix agent runs in a no-shell, no-web Docker sandbox, a separate critic model must reach 0.85 confidence, and by default I approve each PR by quoting its digest.",
            proof: [
                "Skips issues that are assigned, claimed or stale",
                "Nightly: the fix must pass, its revert must fail",
                "Screens repos for CI, license and AI policy",
            ],
        },
        explorer: {
            kicker: "Open source, with a gatekeeper",
            headline: "It finds the bug. *I sign off.*",
            hook: "OSS-Scout finds unclaimed open-source issues, proves each fix with a test, waits by default for my OK before opening a pull request, and re-checks old fixes every night.",
            proof: [
                "Merged at OWASP: cve-lite-cli",
                "Fixes written in a sandbox: no shell, no web",
                "PRs that stop reproducing get closed",
            ],
        },
    },

    doomscroller: {
        founder: {
            kicker: "Runs unattended",
            headline: "A Shorts studio that *runs itself.*",
            hook: "Doomscroller turns long videos into captioned Shorts, posts them across several YouTube channels on a paced schedule, and learns from its own analytics what to post next.",
            proof: [
                "Several channels, with quota guards and takedown-aware pauses",
                "Experiments with post timing, titles, length, format",
                "1,100+ automated tests",
            ],
        },
        recruiter: {
            kicker: "Personal project · Python, FastAPI",
            headline: "Long videos in, *Shorts* out.",
            hook: "A Python service I built that cuts long videos into captioned Shorts and runs several YouTube channels, deciding what to post with a Bayesian model fed by YouTube Analytics.",
            proof: [
                "Python, FastAPI, APScheduler, FFmpeg, SQLite",
                "Deepgram captions, Hindi via Sarvam",
                "1,100+ tests",
            ],
        },
        engineer: {
            kicker: "Scheduler · Bayesian A/B · quota guards",
            headline: "It A/B-tests *its own posts.*",
            hook: "Built in Python on FastAPI, APScheduler, FFmpeg and SQLite, with word-level Deepgram captions (Sarvam for Hindi) and a Bayesian model fed by YouTube Analytics picking what to try next.",
            proof: ["Quota guards, takedown-aware pauses", "1,100+ tests", "Installable PWA control panel"],
        },
        explorer: {
            kicker: "Hands off",
            headline: "It posts, then *it learns.*",
            hook: "Doomscroller watches long videos, picks moments worth keeping, captions them word by word and posts to several YouTube channels, then reads analytics to decide what to try next.",
            proof: ["Captions in Hindi too", "Pauses itself around takedowns", "Run from a phone-installable app"],
        },
    },

    career: {
        founder: {
            kicker: "Four teams in just over a year",
            headline: "Seven accounts, *four timezones.*",
            hook: "I went from an internship to founding engineer owning delivery end to end across seven enterprise accounts at Augment Infotech, then GenAI quality work at iMerit and 8x's platform.",
            proof: [
                "Ad exchange at 15,000 to 20,000 QPS",
                "Translation inside Outlook for Samsung SDS",
                "Copilot Studio agent for the American College of Radiology",
            ],
        },
        recruiter: {
            kicker: "Four roles · Oct 2025 to now",
            headline: "The record, *newest first.*",
            hook: "Software Engineer at 8x (contract, Oct to Nov 2026), AI Quality Analyst at iMerit since September 2026, founding engineer at Augment Infotech, and frontend intern at RavWolf.",
            proof: [
                "Indore · worked remote and on-site",
                "Founding engineer: 7 accounts, 4 timezones",
                "B.Tech, IoT & Cybersecurity, 2026 to 2030",
            ],
        },
        engineer: {
            kicker: "Go, Java, Spring Boot, Next.js",
            headline: "Ad exchange to *AI evals.*",
            hook: "Real-time backends, enterprise APIs and AI integration at Augment; GenAI evaluation at iMerit; a whole platform at 8x.",
            proof: [
                "15,000 to 20,000 QPS at P90 ≤ 250 ms",
                "Spring Boot modules with JWT/OAuth2 and RBAC",
                "10-point rubrics: groundedness, correctness, tone",
            ],
        },
        explorer: {
            kicker: "Oct 2025 to now",
            headline: "From intern to *founding engineer.*",
            hook: "It began with an internship at an early-stage AI startup, then a founding-engineer seat in Indore with clients in four timezones, GenAI quality work at iMerit, and 8x.",
            proof: [
                "RavWolf, Augment Infotech, iMerit, 8x",
                "Remote, then on-site, then remote again",
                "Seven enterprise accounts at Augment",
            ],
        },
    },

    origins: {
        founder: {
            kicker: "Leadership, early",
            headline: "Leading started *at school.*",
            hook: "Peers and faculty elected me Head Boy at Little Wonders Convent School in Indore, a role I held while working an internship and shipping side projects.",
            proof: ["Elected by peers and faculty, not appointed", "Student council and internship, same year"],
        },
        recruiter: {
            kicker: "Education & honours",
            headline: "Education *and honours.*",
            hook: "The short version: Head Boy at school, Class XII done in 2026, a B.Tech under way, and work alongside all of it.",
            proof: ["Elected Head Boy by peers and faculty", "1st place, inter-school debate and extempore"],
        },
        engineer: {
            kicker: "Where the habit started",
            headline: "Shipping *since school.*",
            hook: "I balanced school, an internship and side projects all at once, before starting a B.Tech in IoT & Cybersecurity that runs to 2030.",
            proof: ["Head Boy and intern, same year", "Side projects shipped alongside"],
        },
        explorer: {
            kicker: "Where it started",
            headline: "Head Boy and intern, *at once.*",
            hook: "It started in Indore, at Little Wonders Convent School, where peers and faculty elected me Head Boy to lead the student council.",
            proof: ["Internship and side projects after school", "Prizes on stage too, from debate to dancing"],
        },
    },

    index: {
        founder: {
            kicker: "Seven more builds",
            headline: "Everything *else.*",
            hook: "Seven more things I built: a language model from scratch, a newsroom run by AI agents, a coding agent, and a fuzzing harness that found a real bug in ReportLab.",
            proof: [
                "ReportLab AES-256 bug, fix PR open upstream",
                "A newsroom that lays itself out",
                "About 800 ms to first token (WingMan)",
            ],
        },
        recruiter: {
            kicker: "Seven more builds · each with its stack",
            headline: "Everything *else.*",
            hook: "Seven more projects, from Electron and PyTorch to CrewAI, Nim and Playwright, each with its stack and a link to the code.",
            proof: ["A transformer built from scratch in PyTorch", "Security research: about 7,000 probes, 3 bugs"],
        },
        engineer: {
            kicker: "Seven builds · source linked",
            headline: "Seven builds, *read the code.*",
            hook: "A 2.2M-parameter transformer written from scratch and CPU-trained, a chat model turned coding agent with tree-sitter, and a harness that ran about 7,000 probes across six PDF engines.",
            proof: [
                "No HuggingFace anywhere in SHADOW",
                "Safe rename, test, commit (SeekCode)",
                "ReportLab AES-256 bug, fix PR open",
            ],
        },
        explorer: {
            kicker: "Odds and ends",
            headline: "Everything *else.*",
            hook: "Seven more builds, from a language model written from scratch to a newsroom run by AI agents.",
            proof: [
                "A newspaper that lays itself out",
                "A language model trained on a CPU",
                "A ReportLab bug that gets the right password rejected",
            ],
        },
    },
};
