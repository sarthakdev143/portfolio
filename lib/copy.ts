import type { CheckinInput } from "@/lib/checkin/schema";
import type { Step } from "@/lib/checkin/flow";
import type { SheetRow } from "@/lib/checkin/sheet";
import type { FlagshipId, Role } from "@/lib/roles";
import { EIGHTX_DIAGRAM, PROJECTS } from "@/lib/config";
import { CASE_STUDIES, caseStudyPath, type CaseStudy } from "@/lib/caseStudies";

// The site's spoken copy, in one place so the words can be checked against the spec.
// Opening (Task 6), check-in (Task 7), the swarm's scene copy (Task 8), the role
// paths' chapter framing and closing lines (Task 8), and the ending, its message
// form and the privacy note (Task 14). Every claim traces to lib/config.ts or the
// verified fact sheet.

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
    /** Follows the services named above it in the footer, so it says where it stops. */
    never: "None of it is ever sold, and it goes no further than the services named above, which handle it for me.",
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

// ── The scenes ───────────────────────────────────────────────────────────────
//
// The swarm holds six shapes: the name, one architecture per flagship, and the
// close. The words that go with the four flagships live here, so the site has
// one copy of them.
//
// The scene's one line is the diagram's own **caption** — the one line the site
// already writes about that architecture, in the same object as the diagram the
// swarm draws — so the scene's text and the swarm's geometry cannot drift apart.

/** A scene's number: a count to count up to, or a word printed as it is. */
export type SceneStat = { to: number; prefix?: string; suffix?: string; text?: string; label: string };

/** One flagship's scene: the shape the swarm draws, and the words beside it. */
export type SceneCopy = { id: FlagshipId; name: string; line: string; stat: SceneStat; href: string };

/** A flagship's case study, by slug. It throws rather than guess a name. */
function caseStudyOf(slug: FlagshipId): CaseStudy {
    const found = CASE_STUDIES.find((c) => c.slug === slug);
    if (!found) throw new Error(`no case study for the flagship "${slug}"`);
    return found;
}

/**
 * A flagship's diagram caption.
 *
 * "8x" is not a project — it is an experience entry — so its diagram lives
 * beside PROJECTS, not in it (lib/config.ts:353-357). The other three are
 * projects, found by slug.
 */
function captionOf(slug: FlagshipId): string {
    if (slug === "8x") return EIGHTX_DIAGRAM.caption;
    const project = PROJECTS.find((p) => p.slug === slug);
    if (!project) throw new Error(`no project with the slug "${slug}"`);
    return project.diagram.caption;
}

/**
 * The four flagship scenes, in the order the swarm holds them.
 *
 * Every number is the site's own, and every one has a source:
 * 8x — 273 merged PRs in 23 days (lib/config.ts:43-44; lib/caseStudies.ts:59);
 * Downbeat — about 3 seconds to find the beats (lib/caseStudies.ts:139);
 * OSS-Scout — the first PR merged at OWASP (lib/config.ts:178);
 * Doomscroller — 1,100+ tests (lib/config.ts:156).
 */
export const SCENES: SceneCopy[] = [
    {
        id: "8x",
        name: caseStudyOf("8x").name,
        line: captionOf("8x"),
        stat: { to: 273, label: "merged PRs in 23 days" },
        href: caseStudyPath("8x"),
    },
    {
        id: "downbeat",
        name: caseStudyOf("downbeat").name,
        line: captionOf("downbeat"),
        stat: { to: 3, prefix: "~", suffix: " s", label: "to find every beat" },
        href: caseStudyPath("downbeat"),
    },
    {
        id: "oss-scout",
        name: caseStudyOf("oss-scout").name,
        line: captionOf("oss-scout"),
        stat: { to: 0, text: "OWASP", label: "merged upstream" },
        href: caseStudyPath("oss-scout"),
    },
    {
        id: "doomscroller",
        name: caseStudyOf("doomscroller").name,
        line: captionOf("doomscroller"),
        stat: { to: 1100, suffix: "+", label: "automated tests" },
        href: caseStudyPath("doomscroller"),
    },
];

// ── The role paths ────────────────────────────────────────────────────────────
//
// Each chapter's framing for each role lives in lib/chapterCopy.ts. These helpers set it.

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
