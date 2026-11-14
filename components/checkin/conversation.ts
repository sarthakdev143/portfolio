import type { HostFace, HostPose } from "@/components/host/model";
import type { CheckinState, Step } from "@/lib/checkin/flow";
import { REFERRER_MAX, type CheckinInput } from "@/lib/checkin/schema";
import type { Visitor } from "@/lib/checkin/visitor";
import { CHECKIN_PROMPTS } from "@/lib/copy";
import { ROLES, type Role } from "@/lib/roles";

// The check-in's rules, kept pure so they can be tested: what the host says and how
// he looks, what each question offers and starts with, and what goes to the server.
// (Not "checkin.ts": on this case-insensitive disk it would collide with CheckIn.tsx.)

type Answers = Partial<CheckinInput>;

/** The questions, in order. `submitting` and `done` follow them. */
export const QUESTIONS = ["name", "email", "linkedin", "role", "reason", "source"] as const;
export type Question = (typeof QUESTIONS)[number];

export function isQuestion(step: Step): step is Question {
    return (QUESTIONS as readonly string[]).includes(step);
}

/** 1-based position of a question, for "2 of 6"; null once they're all answered. */
export function questionNumber(step: Step): number | null {
    return isQuestion(step) ? QUESTIONS.indexOf(step) + 1 : null;
}

/** What the host's bubble says: the question, or his answer to a reply that didn't work. */
export function hostLine(s: CheckinState): string {
    return s.error ?? CHECKIN_PROMPTS[s.step].ask(s.answers);
}

/**
 * His pose: talking through the questions, thinking over a reply that didn't work, and
 * celebrating the role pick (`cheering`, a beat) and the finished check-in.
 */
export function hostPose(s: CheckinState, cheering: boolean): HostPose {
    if (s.step === "done" || cheering) return "celebrate";
    if (s.error) return "think";
    return "talk";
}

/** The expression in his bubble's chip, in step with his pose. */
export function hostFace(s: CheckinState, cheering: boolean): HostFace {
    if (s.step === "done" || cheering) return "laugh";
    if (s.error) return "curious";
    if (s.step === "linkedin") return "wink";
    return "smile";
}

/** Every pose and expression the check-in can show, fetched ahead so a swap never blanks. */
export const CHECKIN_POSES = ["talk", "think", "celebrate"] as const satisfies readonly HostPose[];
export const CHECKIN_FACES = ["smile", "wink", "curious", "laugh"] as const satisfies readonly HostFace[];

export const OTHER = "Other";

export type Choice = { value: string; label: string; other: boolean };

const asChoice = (label: string): Choice => ({ value: label, label, other: label === OTHER });

/** The reasons offered for a role. Each list ends with "Other". */
export function reasonChoices(role: Role | undefined): readonly string[] {
    return CHECKIN_PROMPTS.reason.choices[role ?? "explorer"];
}

/** The replies a question offers, or null for one answered by typing. */
export function choicesFor(step: Step, answers: Answers): Choice[] | null {
    if (step === "role") return ROLES.map((r) => ({ value: r.id, label: r.label, other: false }));
    if (step === "reason") return reasonChoices(answers.role).map(asChoice);
    if (step === "source") return CHECKIN_PROMPTS.source.choices.map(asChoice);
    return null;
}

export type Draft = { picked: string | null; other: boolean; text: string };

const EMPTY: Draft = { picked: null, other: false, text: "" };

const STOCK_REASONS = new Set<string>(Object.values(CHECKIN_PROMPTS.reason.choices).flat());

/**
 * What a question starts with when the visitor comes back to it: the earlier answer,
 * as the picked reply, or as text under "Other" if it was typed. A stock reason given
 * under a different role isn't carried over (it isn't on this role's list).
 */
export function draftFor(step: Step, answers: Answers): Draft {
    switch (step) {
        case "name":
        case "email":
            return { ...EMPTY, text: answers[step] ?? "" };
        case "linkedin":
            return { ...EMPTY, text: answers.linkedin ?? "" };
        case "role":
            return { ...EMPTY, picked: answers.role ?? null };
        case "reason":
        case "source": {
            const prev = answers[step];
            if (!prev) return EMPTY;
            const choices = choicesFor(step, answers) ?? [];
            if (choices.some((c) => !c.other && c.value === prev)) return { ...EMPTY, picked: prev };
            if (step === "reason" && STOCK_REASONS.has(prev)) return EMPTY;
            return { picked: OTHER, other: true, text: prev };
        }
        default:
            return EMPTY;
    }
}

/** The JSON body for POST /api/checkin. The honeypot input is named `company`;
 *  `referrer` is the page's `document.referrer` ("" for a direct visit), cut to the
 *  length the server keeps. */
export function buildPayload(answers: Answers, company: string, elapsedMs: number, referrer: string) {
    return {
        name: answers.name ?? "",
        email: answers.email ?? "",
        linkedin: answers.linkedin ?? "",
        role: answers.role ?? "",
        reason: answers.reason ?? "",
        source: answers.source ?? "",
        honeypot: company,
        elapsedMs: Math.max(0, Math.round(elapsedMs)),
        referrer: referrer.slice(0, REFERRER_MAX),
    };
}

/** What the browser remembers, so the next visit is greeted by name. */
export function visitorFrom(answers: Answers, at: Date): Visitor {
    return { name: answers.name ?? "", role: answers.role ?? "explorer", at: at.toISOString() };
}

export const SEND_FAILED = "Something went wrong on my side. Mind trying that once more?";

export type SendOutcome = { admit: true } | { admit: false; message: string; field?: Question };

/**
 * After a submit: only a 400 (the server turned an answer down) keeps the visitor at
 * the door, with the server's reason and, when it names a question, that question to
 * go back to. Anything else lets them in: the route answers 200 even when the Sheet
 * is down, and a broken server must never lock anyone out. (A network failure or
 * timeout never reaches here; the caller admits on those too.)
 */
export function outcomeOf(status: number, body: unknown): SendOutcome {
    if (status !== 400) return { admit: true };
    const errors = (body as { errors?: Record<string, unknown> } | null)?.errors ?? {};
    for (const [key, message] of Object.entries(errors)) {
        if (typeof message !== "string" || !message) continue;
        return QUESTIONS.includes(key as Question)
            ? { admit: false, message, field: key as Question }
            : { admit: false, message };
    }
    return { admit: false, message: SEND_FAILED };
}
