import type { CheckinInput } from "@/lib/checkin/schema";
import type { Step } from "@/lib/checkin/flow";
import type { SheetRow } from "@/lib/checkin/sheet";
import type { ChapterId, Role } from "@/lib/roles";

// The site's spoken copy, in one place so the words can be checked against the spec.
// Opening (Task 6), check-in (Task 7), the role paths' chapter framing and closing
// lines (Task 8), and the ending, its message form and the privacy note (Task 14).
// Every claim traces to lib/config.ts or the verified fact sheet.

/** The first word of a name: how the host addresses someone ("Priya Sharma" → "Priya"). */
export function firstName(name: string | null | undefined): string {
    return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** ["a", "b", "c"] → "a, b and c". */
export function listJoin(items: readonly string[]): string {
    if (items.length <= 1) return items[0] ?? "";
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ── Privacy ───────────────────────────────────────────────────────────────────
//
// What the site keeps, said once. The check-in's "What's stored?" and the footer's
// privacy note both print these sentences, so they can't drift apart.

/**
 * Every column the check-in writes to the Sheet (SheetRow in lib/checkin/sheet.ts), in
 * plain words. Typed against SheetRow, so a new column can't be stored without being said.
 */
export const STORED_FIELDS: Record<keyof SheetRow, string> = {
    name: "name",
    email: "email",
    linkedin: "LinkedIn if you gave one",
    role: "role",
    reason: "why you're here",
    source: "how you found me",
    timestamp: "the time",
    country: "your country as my host sees it",
    // The page's document.referrer, sent with the check-in: the outside page that linked
    // here (often just its site, e.g. linkedin.com), or nothing for a direct visit.
    referrer: "the page that linked you here (if any)",
    userAgent: "your browser",
};

/** What the visitor typed or picked, and what the server adds to it. Together: every column. */
export const STORED_ANSWERS = ["name", "email", "linkedin", "role", "reason", "source"] as const satisfies readonly (keyof SheetRow)[];
export const STORED_META = ["timestamp", "country", "referrer", "userAgent"] as const satisfies readonly (keyof SheetRow)[];

export const PRIVACY = {
    /** The Sheet: every column, in words. */
    stored: `The check-in saves your answers (${listJoin(STORED_ANSWERS.map((k) => STORED_FIELDS[k]))}) to a private Google Sheet I own, along with ${listJoin(STORED_META.map((k) => STORED_FIELDS[k]))}.`,
    /** localStorage (lib/checkin/visitor.ts: name, role, at). */
    browser: "Your name, role and check-in time also stay in this browser, so the site can greet you next time.",
    /** The DM form and the terminal's `dm` (lib/dm.ts). */
    message: "A message you send from this page goes to my inbox through Formspree, with the name and email you give it.",
    /** The Google tag in app/layout.tsx. */
    analytics: "Google Analytics counts visits, with its own cookies.",
    never: "None of it is shared or sold.",
    /** Followed by the email address, then a full stop. */
    deletion: "To have any of it deleted, email",
} as const;

/** What the host says in the opening. */
export const HOST_LINES = {
    greeting: "Hey, I'm Sarthak. Before the tour: who's visiting?",
    returning: (name: string) => `Welcome back, ${name}.`,
    /** After a check-in on this visit, when the sheet lifts and the opening shows again. */
    met: (name: string) => `Good to meet you, ${name}. The tour starts below.`,
} as const;

/** The check-in sheet's headline, set like the opening's: display line, serif accent.
 *  It picks up the host's opening question, and is reprinted with their name at the end. */
export const CHECKIN_TITLE = {
    lead: "Who’s",
    accent: "visiting?",
    done: (name: string) => ({ lead: "Hi,", accent: `${name}.` }),
} as const;

type Answers = Partial<CheckinInput>;
type Ask = (answers: Answers) => string;
/** Every step says something; questions add their labels and choices. */
type StepCopy = { ask: Ask; [more: string]: unknown };

/** The host's reaction to a role, said before he asks what brings them here. */
const ROLE_REACTION: Record<Role, string> = {
    founder: "A founder, nice.",
    recruiter: "Thanks for stopping by.",
    engineer: "Ah, one of us.",
    explorer: "Wander all you like.",
};

/**
 * The check-in, one question per step, in the host's voice. Each question has what
 * he asks (`ask`, which can use earlier answers) and the visible label of the answer.
 * Choice lists end with "Other", which opens a short text field.
 */
export const CHECKIN_PROMPTS = {
    name: {
        ask: () => "First things first: what should I call you?",
        label: "Your name",
        placeholder: "",
        /** Verbatim (spec, "Calls made while writing this"). */
        privacy: "I use this only to know who's visiting. It's never shared or sold.",
        privacyMore: "What's stored?",
        /** The footer's privacy note says the same (PRIVACY); followed by the email address. */
        privacyDetail: `${PRIVACY.stored} ${PRIVACY.browser} ${PRIVACY.deletion}`,
    },
    email: {
        ask: (a) => `Nice to meet you, ${firstName(a.name)}. What's the best email to reach you?`,
        label: "Your email",
        placeholder: "you@example.com",
    },
    linkedin: {
        ask: () => "Are you on LinkedIn? Paste your profile, or skip this one.",
        label: "Your LinkedIn (optional)",
        placeholder: "linkedin.com/in/your-name",
        skip: "Skip",
    },
    role: {
        ask: () => "So I can show you the right things: which of these are you?",
        label: "I'm a…",
        /** Verbatim (spec, "1. Check-in"). */
        note: "Each role gets a different experience of this site. Pick the one that fits you.",
    },
    reason: {
        ask: (a) => `${a.role ? `${ROLE_REACTION[a.role]} ` : ""}What brings you here?`,
        label: "Why you're here",
        choices: {
            founder: ["I'm hiring an engineer", "I need something built", "Seeing what you've made", "Other"],
            recruiter: ["I have a role for you", "Screening before a call", "Keeping you in mind for later", "Other"],
            engineer: ["Curious how you built things", "Want to build together", "Hiring for my team", "Other"],
            explorer: ["Just curious", "Looking for ideas", "Wanted to say hi", "Other"],
        } satisfies Record<Role, readonly string[]>,
        other: { label: "In your own words", placeholder: "A line is plenty" },
    },
    source: {
        ask: () => "Last one. How did you find me?",
        label: "How you found me",
        choices: ["LinkedIn", "GitHub", "Referral", "Google", "Other"],
        other: { label: "Where was it?", placeholder: "A newsletter, a talk, a forum…" },
    },
    submitting: {
        ask: () => "Noting that down…",
    },
    done: {
        ask: (a) => `Thanks, ${firstName(a.name)}. The site's set up for you. Come on in.`,
        action: "Start the tour",
    },
} as const satisfies Record<Step, StepCopy>;

/**
 * The opening's headline and proof line, already broken into the lines they're set
 * on (MaskReveal takes its lines as given, so the server HTML is final).
 * The headline reads "I build things that *run themselves*.": the accent is the
 * serif italic in riso blue, and the full stop stays in the display face.
 * No 8x numbers here: the PR count lives in the 8x chapter only.
 */
export const OPENING_COPY = {
    headline: { lines: ["I build", "things that"], accent: "run themselves", end: "." },
    proof: ["Full-stack & AI engineer.", "Four startups in, still shipping."],
} as const;

// ── The role paths ────────────────────────────────────────────────────────────
//
// Every role reads every chapter; what changes is the order (lib/roles.ts) and the
// framing here. Founders get outcomes and ownership, recruiters get roles, dates and
// stacks, engineers get the internals (with "How it works" already open), and explorers
// get the story. The explorer's framing is also what crawlers and link previews read
// (no role yet), so it always says plainly what each thing is.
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
    /** The lede: a sentence or two in Sarthak's voice. */
    hook: string;
    /** Short proof lines, set in mono capitals. */
    proof: string[];
};

/** A headline split around its *accent*: [before, accent, after]. No stars: all before. */
export function splitAccent(headline: string): [string, string, string] {
    const m = /^([^*]*)\*([^*]+)\*([^*]*)$/.exec(headline);
    return m ? [m[1], m[2], m[3]] : [headline, "", ""];
}

/**
 * Words that keep their own case where a line is set in capitals: brand names that are
 * lowercase by design ("8x", "iMerit", "opencode") and units after a number ("3 s",
 * "250 ms"). Returns the text split so the odd entries are the words to keep.
 */
export function keepCaseParts(text: string): string[] {
    return text.split(/(\b8x\b|\biMerit\b|\bopencode\b|(?<=\d )m?s\b)/);
}

export const CHAPTER_COPY: Record<ChapterId, Record<Role, ChapterCopy>> = {
    "8x": {
        founder: {
            kicker: "Full ownership · Oct to Nov 2026",
            headline: "Handed a platform. *Owned it* end to end.",
            hook: "8x hired me out of its Playmakers trial and gave me full ownership of its customer support platform: the one inbox for every 8x play and vertical. It was email-only when I got it.",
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
            hook: "The whole support stack was mine: widget, visitor identity, inbox, help center, the AI layer and the hardening under it. How it fits together is in the panel below.",
            proof: [
                "Green CI, AI code review, AI security audit",
                "HMAC-signed identity, uploads, live presence",
                "AI intake asks for missing details first",
            ],
        },
        explorer: {
            kicker: "Where the trial led",
            headline: "The trial became *the job.*",
            hook: "Downbeat got me hired out of 8x's Playmakers trial. Then 8x handed me its customer support platform, the inbox behind every 8x play, and it was mine to rebuild.",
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
            hook: "Drop in a song and raw phone footage, and Downbeat cuts a beat-synced music video, entirely in the browser. I built it alone for 8x's Playmakers trial, and it's why they hired me.",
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
            hook: "Footage never leaves the machine: analysis, three models, the grade and the export all run client-side. And the director is deterministic, so the same inputs always give the same video.",
            proof: [
                "Beats, bars and sections in about 3 s",
                "Every shot scored for blur, shake, exposure",
                "Face-tracked 9:16 crop via BlazeFace",
            ],
        },
        explorer: {
            kicker: "A song of my own",
            headline: "A music video, *on the beat.*",
            hook: "Downbeat takes a song and the raw clips on your phone and cuts them into a music video, right in your browser. The demo track, Beyond the Hours, is one of mine.",
            proof: ["Lyrics timed for karaoke lines", "The crop follows faces", "Cuts land on the beat"],
        },
    },

    "oss-scout": {
        founder: {
            kicker: "Automation with a human gate",
            headline: "Fixes that *prove themselves.*",
            hook: "OSS-Scout runs my open-source contributions as a pipeline: it finds an unclaimed issue, proves the fix with a failing test first, and by default waits for my approval before the PR goes out.",
            proof: [
                "Merged at OWASP (cve-lite-cli)",
                "PRs opened at Wagtail, Rocket.Chat, djangoproject.com",
                "A nightly audit closes PRs that stop reproducing",
            ],
        },
        recruiter: {
            kicker: "Personal project · TypeScript, Bun, Docker",
            headline: "Open source, *run as a pipeline.*",
            hook: "An opencode plugin I built to run my open-source work: it screens repos, picks unclaimed issues and writes a tested fix in a sandbox. By default, every PR waits for my approval.",
            proof: [
                "Merged at OWASP (cve-lite-cli)",
                "PRs opened at Wagtail, Rocket.Chat, djangoproject.com",
                "Autopilot runs daily on GitHub Actions",
            ],
        },
        engineer: {
            kicker: "Sandboxed agent · critic model",
            headline: "Failing test *first.*",
            hook: "The agent that writes the fix works in a Docker sandbox with no shell and no web access. A separate critic model has to reach 0.85 confidence, and by default I approve each PR by quoting its digest.",
            proof: [
                "Skips issues that are assigned, claimed or stale",
                "Nightly: the fix must pass, its revert must fail",
                "Screens repos for CI, license and AI policy",
            ],
        },
        explorer: {
            kicker: "Open source, with a gatekeeper",
            headline: "It finds the bug. *I sign off.*",
            hook: "OSS-Scout looks for open-source issues nobody has claimed, proves each fix with a test, and by default waits for my OK before it opens a pull request. Every night it checks that its old fixes still hold.",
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
            hook: "Built in Python on FastAPI, APScheduler, FFmpeg and SQLite, with word-level captions from Deepgram (Sarvam for Hindi) and a Bayesian model fed by YouTube Analytics that picks what to try next.",
            proof: ["Quota guards, takedown-aware pauses", "1,100+ tests", "Installable PWA control panel"],
        },
        explorer: {
            kicker: "Hands off",
            headline: "It posts, then *it learns.*",
            hook: "Doomscroller watches a long video, picks the moments worth keeping, captions them word by word and posts them across several YouTube channels. Then it reads the analytics to decide what to try next.",
            proof: ["Captions in Hindi too", "Pauses itself around takedowns", "Run from a phone-installable app"],
        },
    },

    career: {
        founder: {
            kicker: "Four teams in just over a year",
            headline: "Seven accounts, *four timezones.*",
            hook: "At Augment Infotech I was the founding engineer in a zero-process startup and owned delivery end to end, across seven enterprise accounts. Before that, an internship; after it, GenAI quality work at iMerit and the platform at 8x.",
            proof: [
                "Ad exchange at 15,000 to 20,000 QPS",
                "Translation inside Outlook for Samsung SDS",
                "Copilot Studio agent for the American College of Radiology",
            ],
        },
        recruiter: {
            kicker: "Four roles · Oct 2025 to now",
            headline: "The record, *newest first.*",
            hook: "Most recently Software Engineer at 8x (contract, Oct to Nov 2026), and an AI Quality Analyst at iMerit since September 2026. Before that, founding engineer at Augment Infotech and frontend intern at RavWolf.",
            proof: [
                "Indore · worked remote and on-site",
                "Founding engineer: 7 accounts, 4 timezones",
                "B.Tech, IoT & Cybersecurity, 2026 to 2030",
            ],
        },
        engineer: {
            kicker: "Go, Java, Spring Boot, Next.js",
            headline: "Ad exchange to *AI evals.*",
            hook: "Real-time backends, enterprise APIs and AI integration at Augment; GenAI evaluation at iMerit; a whole platform at 8x. The details are below, newest first.",
            proof: [
                "15,000 to 20,000 QPS at P90 ≤ 250 ms",
                "Spring Boot modules with JWT/OAuth2 and RBAC",
                "10-point rubrics: groundedness, correctness, tone",
            ],
        },
        explorer: {
            kicker: "Oct 2025 to now",
            headline: "From intern to *founding engineer.*",
            hook: "It began with an internship at an early-stage AI startup. Then came a founding-engineer seat in Indore with clients in four timezones, GenAI quality work at iMerit, and 8x.",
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
            hook: "Peers and faculty elected me Head Boy at Little Wonders Convent School in Indore. I held the role while working an internship and shipping side projects.",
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
            hook: "School, an internship and side projects, all at the same time. The B.Tech in IoT & Cybersecurity came next and runs to 2030.",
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
            hook: "Seven more projects, from Electron and PyTorch to CrewAI, Nim and Playwright. Each row has its stack and a link to the code.",
            proof: ["A transformer built from scratch in PyTorch", "Security research: about 7,000 probes, 3 bugs"],
        },
        engineer: {
            kicker: "Seven builds · source linked",
            headline: "Seven builds, *read the code.*",
            hook: "A 2.2M-parameter transformer written and trained from scratch on a CPU, a chat model turned coding agent with tree-sitter, and a harness that ran about 7,000 probes across six PDF engines.",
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

/** The closing line the host says at the end, per role (Task 14 sets it with the host). */
export const ENDING_LINES: Record<Role, string> = {
    founder: "If you have something that needs an owner, tell me what it is and I'll tell you how I'd build it.",
    recruiter: "If you have a role in mind, send it over with whatever you need from me. The resume is right here.",
    engineer: "If you want to dig into how any of this works, or build something together, write to me.",
    explorer: "Thanks for reading this far. If something here sparked an idea, say hi.",
};

/** The ending around the host's closing line: the ways to answer it (Task 14). */
export const ENDING_COPY = {
    headline: { lead: "Let’s", accent: "talk." },
    links: { email: "Email", linkedin: "LinkedIn", resume: "Resume", resumeAction: "Download the PDF" },
    form: {
        title: "Write to me",
        note: "It lands in my inbox, and I reply from my own email.",
        name: "Your name",
        email: "Your email",
        message: "Your message",
        /** What to write about, in the reader's terms. */
        placeholder: {
            founder: "What you're building, and where you need a hand.",
            recruiter: "The role, the team, and what you need from me.",
            engineer: "What you'd like to dig into, or build together.",
            explorer: "Say hi, or tell me what sparked an idea.",
        } satisfies Record<Role, string>,
        send: "Send it",
        sending: "Sending…",
        sent: (name: string, email: string) => `Thanks, ${firstName(name)}. It's in my inbox, and I'll reply to ${email}.`,
        another: "Write another",
        fallback: "Or email me at",
    },
} as const;

/** The running foot under a chapter: a resume for recruiters, code for engineers. */
export const CHAPTER_FOOTER = {
    resume: { label: "Resume", action: "Download the PDF" },
    code: {
        label: "Code",
        source: "Read the source",
        private: "The repo is private",
        live: "Run the live app",
        more: "More on GitHub",
    },
} as const;
