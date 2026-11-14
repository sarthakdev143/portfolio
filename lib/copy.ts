import type { CheckinInput } from "@/lib/checkin/schema";
import type { Step } from "@/lib/checkin/flow";
import type { Role } from "@/lib/roles";

// The site's spoken copy, in one place so the words can be checked against the spec.
// Opening (Task 6) and check-in (Task 7) live here; chapter copy (Task 8) joins it.

/** The first word of a name: how the host addresses someone ("Priya Sharma" → "Priya"). */
export function firstName(name: string | null | undefined): string {
    return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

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
        privacyDetail:
            "Your answers go to a private Google Sheet I own, with the time, your country, the page that sent you and your browser. Your name and role also stay in this browser, so the site remembers you. To have any of it deleted, email",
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
