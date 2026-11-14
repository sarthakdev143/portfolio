import { describe, expect, it } from "vitest";
import { checkinReducer, initialCheckin, type CheckinState } from "@/lib/checkin/flow";
import { REFERRER_MAX, validateCheckin, validateField, isLikelyBot } from "@/lib/checkin/schema";
import {
    OTHER,
    QUESTIONS,
    SEND_FAILED,
    buildPayload,
    choicesFor,
    draftFor,
    hostFace,
    hostLine,
    hostPose,
    outcomeOf,
    questionNumber,
    reasonChoices,
    visitorFrom,
} from "./conversation";

const at = (step: CheckinState["step"], extra: Partial<CheckinState> = {}): CheckinState => ({
    ...initialCheckin,
    step,
    ...extra,
});

describe("questionNumber", () => {
    it("counts the six questions from 1", () => {
        expect(QUESTIONS.map(questionNumber)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it("has no number once they're answered", () => {
        expect(questionNumber("submitting")).toBeNull();
        expect(questionNumber("done")).toBeNull();
    });
});

describe("hostLine", () => {
    it("asks the step's question, using earlier answers", () => {
        expect(hostLine(at("name"))).toBe("First things first: what should I call you?");
        expect(hostLine(at("email", { answers: { name: "Priya Sharma" } }))).toBe(
            "Nice to meet you, Priya. What's the best email to reach you?",
        );
        expect(hostLine(at("reason", { answers: { role: "engineer" } }))).toBe("Ah, one of us. What brings you here?");
    });

    it("says what was wrong instead, when a reply didn't work", () => {
        expect(hostLine(at("email", { error: "That email doesn't look right." }))).toBe("That email doesn't look right.");
    });
});

describe("hostPose and hostFace", () => {
    it("talks through the questions", () => {
        expect(hostPose(at("name"), false)).toBe("talk");
        expect(hostFace(at("name"), false)).toBe("smile");
    });

    it("thinks over a reply that didn't work", () => {
        const s = at("email", { error: "That email doesn't look right." });
        expect(hostPose(s, false)).toBe("think");
        expect(hostFace(s, false)).toBe("curious");
    });

    it("celebrates the role pick and the finished check-in", () => {
        expect(hostPose(at("reason"), true)).toBe("celebrate");
        expect(hostPose(at("done"), false)).toBe("celebrate");
        expect(hostFace(at("done"), false)).toBe("laugh");
    });
});

describe("choicesFor", () => {
    it("offers the four roles by id, with their labels", () => {
        expect(choicesFor("role", {})?.map((c) => [c.value, c.label])).toEqual([
            ["founder", "Founder"],
            ["recruiter", "Recruiter / Hiring"],
            ["engineer", "Engineer"],
            ["explorer", "Just exploring"],
        ]);
    });

    it("offers the reasons for the chosen role, ending with Other", () => {
        for (const role of ["founder", "recruiter", "engineer", "explorer"] as const) {
            const choices = choicesFor("reason", { role })!;
            expect(choices.length).toBeGreaterThanOrEqual(3);
            expect(choices.at(-1)).toEqual({ value: OTHER, label: OTHER, other: true });
            expect(choices.filter((c) => c.other)).toHaveLength(1);
        }
        expect(choicesFor("reason", { role: "founder" })?.map((c) => c.value)).toEqual(reasonChoices("founder"));
    });

    it("offers the verbatim sources", () => {
        expect(choicesFor("source", {})?.map((c) => c.label)).toEqual(["LinkedIn", "GitHub", "Referral", "Google", "Other"]);
    });

    it("has none for typed answers", () => {
        expect(choicesFor("name", {})).toBeNull();
        expect(choicesFor("linkedin", {})).toBeNull();
    });

    it("keeps every stock reply inside what the server accepts", () => {
        for (const role of ["founder", "recruiter", "engineer", "explorer"] as const) {
            for (const reason of reasonChoices(role)) expect(validateField("reason", reason)).toEqual({ value: reason });
        }
        for (const c of choicesFor("source", {})!) expect(validateField("source", c.value)).toEqual({ value: c.value });
    });
});

describe("draftFor", () => {
    it("starts a question fresh", () => {
        expect(draftFor("name", {})).toEqual({ picked: null, other: false, text: "" });
        expect(draftFor("reason", { role: "founder" })).toEqual({ picked: null, other: false, text: "" });
    });

    it("brings back a typed answer", () => {
        expect(draftFor("email", { email: "p@x.co" }).text).toBe("p@x.co");
        expect(draftFor("linkedin", { linkedin: "https://www.linkedin.com/in/p" }).text).toBe(
            "https://www.linkedin.com/in/p",
        );
        expect(draftFor("linkedin", { linkedin: null }).text).toBe("");
    });

    it("brings back a picked reply", () => {
        expect(draftFor("role", { role: "engineer" }).picked).toBe("engineer");
        expect(draftFor("source", { source: "GitHub" })).toEqual({ picked: "GitHub", other: false, text: "" });
    });

    it("brings back text given under Other", () => {
        expect(draftFor("source", { source: "A podcast" })).toEqual({ picked: OTHER, other: true, text: "A podcast" });
        expect(draftFor("reason", { role: "founder", reason: "Advice on a launch" })).toEqual({
            picked: OTHER,
            other: true,
            text: "Advice on a launch",
        });
    });

    it("drops a stock reason given under a role the visitor has since changed", () => {
        expect(draftFor("reason", { role: "engineer", reason: "I'm hiring an engineer" })).toEqual({
            picked: null,
            other: false,
            text: "",
        });
    });
});

describe("buildPayload", () => {
    // Walk the real reducer, so the body is exactly what a finished conversation sends.
    let s = initialCheckin;
    for (const value of ["Priya Sharma", "p@x.co", "", "founder", "I need something built", "GitHub"]) {
        s = checkinReducer(s, { type: "answer", value });
    }

    it("is a body the API accepts, with the honeypot and timing", () => {
        expect(s.step).toBe("submitting");
        const body = buildPayload(s.answers, "", 9123.6, "https://www.linkedin.com/");
        expect(body).toEqual({
            name: "Priya Sharma",
            email: "p@x.co",
            linkedin: "",
            role: "founder",
            reason: "I need something built",
            source: "GitHub",
            honeypot: "",
            elapsedMs: 9124,
            referrer: "https://www.linkedin.com/",
        });
        const v = validateCheckin(JSON.parse(JSON.stringify(body)));
        expect(v.ok).toBe(true);
        if (v.ok) expect(isLikelyBot(v.value)).toBe(false);
    });

    it("carries a filled honeypot through, so the server can drop it", () => {
        const v = validateCheckin(buildPayload(s.answers, "Acme", 9000, ""));
        expect(v.ok && isLikelyBot(v.value)).toBe(true);
    });

    it("sends where the visitor came from, cut to what the server keeps; empty for a direct visit", () => {
        expect(buildPayload(s.answers, "", 9000, "").referrer).toBe("");
        const long = `https://example.com/${"a".repeat(800)}`;
        expect(buildPayload(s.answers, "", 9000, long).referrer).toBe(long.slice(0, REFERRER_MAX));
        const v = validateCheckin(JSON.parse(JSON.stringify(buildPayload(s.answers, "", 9000, "https://www.google.com/"))));
        expect(v.ok && v.value.referrer).toBe("https://www.google.com/");
    });
});

describe("visitorFrom", () => {
    it("remembers the name and role, stamped", () => {
        expect(visitorFrom({ name: "Priya", role: "founder" }, new Date("2026-11-14T10:00:00Z"))).toEqual({
            name: "Priya",
            role: "founder",
            at: "2026-11-14T10:00:00.000Z",
        });
    });
});

describe("outcomeOf", () => {
    it("lets the visitor in on a 200", () => {
        expect(outcomeOf(200, { ok: true })).toEqual({ admit: true });
    });

    it("lets the visitor in when the server breaks", () => {
        expect(outcomeOf(500, null)).toEqual({ admit: true });
        expect(outcomeOf(502, "<html>")).toEqual({ admit: true });
    });

    it("keeps them at the door on a 400, with the server's reason and the question it's about", () => {
        expect(outcomeOf(400, { ok: false, errors: { email: "That email doesn't look right." } })).toEqual({
            admit: false,
            message: "That email doesn't look right.",
            field: "email",
        });
        // The route's malformed-body reply names no question.
        expect(outcomeOf(400, { ok: false, errors: { honeypot: "Invalid request." } })).toEqual({
            admit: false,
            message: "Invalid request.",
        });
        expect(outcomeOf(400, { ok: false })).toEqual({ admit: false, message: SEND_FAILED });
        expect(outcomeOf(400, null)).toEqual({ admit: false, message: SEND_FAILED });
    });
});
