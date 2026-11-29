import type { CheckinField } from "@/lib/checkin/schema";
import type { SheetRow } from "@/lib/checkin/sheet";
import type { Role } from "@/lib/roles";

// The site's spoken copy that isn't project data, in one place so the words can be
// checked against the facts. Every claim traces to lib/config.ts or lib/caseStudies.ts.

/** The first word of a name ("Priya Sharma" → "Priya"). */
export function firstName(name: string | null | undefined): string {
    return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** ["a", "b", "c"] → "a, b and c". */
export function listJoin(items: readonly string[]): string {
    if (items.length <= 1) return items[0] ?? "";
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** A headline split around its *accent*: [before, accent, after]. No stars: all before. */
export function splitAccent(headline: string): [string, string, string] {
    const m = /^([^*]*)\*([^*]+)\*([^*]*)$/.exec(headline);
    return m ? [m[1], m[2], m[3]] : [headline, "", ""];
}

// ── Privacy ───────────────────────────────────────────────────────────────────

/** Every column the visitor log writes to the Sheet (SheetRow), in plain words. */
export const STORED_FIELDS: Record<keyof SheetRow, string> = {
    name: "name",
    email: "email",
    linkedin: "LinkedIn if you gave one",
    role: "role",
    reason: "why you're here",
    source: "how you found me",
    timestamp: "the time",
    country: "your country as my host sees it",
    referrer: "the page that linked you here (if any)",
    userAgent: "your browser",
};

export const STORED_ANSWERS = ["name", "email", "linkedin", "role", "reason", "source"] as const satisfies readonly (keyof SheetRow)[];
export const STORED_META = ["timestamp", "country", "referrer", "userAgent"] as const satisfies readonly (keyof SheetRow)[];

export const PRIVACY = {
    stored: `Signing the visitor log saves your answers (${listJoin(STORED_ANSWERS.map((k) => STORED_FIELDS[k]))}) to a private Google Sheet I own, along with ${listJoin(STORED_META.map((k) => STORED_FIELDS[k]))}.`,
    browser: "Your name, role and the time you signed also stay in this browser, so the terminal knows who you are.",
    message: "A message you send from this page goes to my inbox through Formspree, with the name and email you give it.",
    analytics: "Google Analytics counts visits, with its own cookies.",
    never: "None of it is ever sold, and it goes no further than the services named above, which handle it for me.",
    deletion: "To have any of it deleted, email",
} as const;

// ── The lake ──────────────────────────────────────────────────────────────────

/** The opening's line and proof (the terminal's `about` prints them too). */
export const OPENING_COPY = {
    headline: { lines: ["I build AI systems that"], accent: "run themselves", end: "." },
    proof: ["Full-stack & AI engineer.", "Five startups in, still shipping."],
} as const;

// ── The record ────────────────────────────────────────────────────────────────

/**
 * One line per role, shortened from its first highlight in lib/config (nothing added):
 * the record shows a role per scroll step, and a line is all a step has room for.
 */
export const RECORD_LINES: Record<string, string> = {
    Confidential: "Software engineering on a project for Cisco.",
    "8x": "Owned the customer support platform end to end.",
    "iMerit · Ango Scholars": "Evaluating multi-turn GenAI support conversations for a Fortune 5 client.",
    "Augment Infotech": "Owned delivery end to end, across seven enterprise accounts and four timezones.",
    RavWolf: "React UI and Python backend APIs for an early-stage AI product.",
};

/** The coda under the record: school, and the two honours that travel (lib/config ACHIEVEMENTS). */
export const RECORD_HONOURS = "Head Boy, 2025–26 · 1st place in inter-school debate & extempore";

// ── Contact ───────────────────────────────────────────────────────────────────

export const ENDING_COPY = {
    headline: "Let’s talk.",
    line: "If something here sparked an idea, or you have something that needs an owner, write to me.",
    links: { email: "Email", linkedin: "LinkedIn", github: "GitHub", resume: "Resume", resumeAction: "PDF" },
    form: {
        title: "Write to me",
        note: "It lands in my inbox, and I reply from my own email.",
        name: "Your name",
        email: "Your email",
        message: "Your message",
        placeholder: "What you're building, the role, or just hello.",
        send: "Send it",
        sending: "Sending…",
        sent: (name: string, email: string) => `Thanks, ${firstName(name)}. It's in my inbox, and I'll reply to ${email}.`,
        another: "Write another",
        fallback: "Or email me at",
    },
} as const;

/** The visitor log: the check-in's questions as one short form. */
export const VISITOR_LOG = {
    title: "Sign the visitor log",
    note: "Who's been down here. It's never shared or sold.",
    labels: {
        name: "Your name",
        email: "Your email",
        linkedin: "LinkedIn (optional)",
        role: "I'm a…",
        reason: "Why you're here",
        source: "How you found me",
    } satisfies Record<CheckinField, string>,
    placeholders: { linkedin: "linkedin.com/in/your-name", other: "In your own words" },
    reasons: {
        founder: ["I'm hiring an engineer", "I need something built", "Seeing what you've made", "Other"],
        recruiter: ["I have a role for you", "Screening before a call", "Keeping you in mind for later", "Other"],
        engineer: ["Curious how you built things", "Want to build together", "Hiring for my team", "Other"],
        explorer: ["Just curious", "Looking for ideas", "Wanted to say hi", "Other"],
    } satisfies Record<Role, readonly string[]>,
    sources: ["LinkedIn", "GitHub", "Referral", "Google", "Other"],
    sign: "Sign it",
    signing: "Signing…",
    signed: (name: string) => `Thanks, ${firstName(name)}. You're in the log.`,
    failed: "That didn't go through. Try again in a moment.",
} as const;
