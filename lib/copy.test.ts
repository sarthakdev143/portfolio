import { CHECKIN_PROMPTS, HOST_LINES, OPENING_COPY, firstName } from "./copy";
import { ROLES } from "./roles";

describe("CHECKIN_PROMPTS", () => {
    it("has a line for every step, questions and after", () => {
        for (const step of ["name", "email", "linkedin", "role", "reason", "source", "submitting", "done"] as const) {
            expect(CHECKIN_PROMPTS[step].ask({ name: "Priya", role: "founder" })).toMatch(/\S/);
        }
    });

    it("carries the verbatim privacy line on the name step", () => {
        expect(CHECKIN_PROMPTS.name.privacy).toBe("I use this only to know who's visiting. It's never shared or sold.");
    });

    it("carries the verbatim role note on the role step", () => {
        expect(CHECKIN_PROMPTS.role.note).toBe(
            "Each role gets a different experience of this site. Pick the one that fits you.",
        );
    });

    it("offers the verbatim sources", () => {
        expect(CHECKIN_PROMPTS.source.choices).toEqual(["LinkedIn", "GitHub", "Referral", "Google", "Other"]);
    });

    it("has reasons for every role, each list ending with Other", () => {
        for (const { id } of ROLES) {
            const list = CHECKIN_PROMPTS.reason.choices[id];
            expect(list.length).toBeGreaterThanOrEqual(3);
            expect(list.at(-1)).toBe("Other");
            expect(new Set(list).size).toBe(list.length);
        }
    });

    it("asks what brings them here, after a word for their role", () => {
        expect(CHECKIN_PROMPTS.reason.ask({})).toBe("What brings you here?");
        for (const { id } of ROLES) expect(CHECKIN_PROMPTS.reason.ask({ role: id })).toMatch(/\. What brings you here\?$/);
    });

    it("addresses the visitor by first name", () => {
        expect(CHECKIN_PROMPTS.email.ask({ name: "Priya Sharma" })).toContain("Priya.");
        expect(CHECKIN_PROMPTS.done.ask({ name: "Priya Sharma" })).toMatch(/^Thanks, Priya\./);
    });

    it("keeps buzzwords and the 8x number out of the conversation", () => {
        const all = JSON.stringify(CHECKIN_PROMPTS) + Object.values(CHECKIN_PROMPTS).map((p) => p.ask({})).join(" ");
        expect(all).not.toMatch(/273|synerg|leverage|disrupt|rockstar|ninja|passionate/i);
    });
});

describe("firstName", () => {
    it("takes the first word, trimmed", () => {
        expect(firstName("  Priya  Sharma ")).toBe("Priya");
        expect(firstName("Asha")).toBe("Asha");
        expect(firstName(undefined)).toBe("");
    });
});

describe("HOST_LINES", () => {
    it("greets a first-time visitor with the check-in question", () => {
        expect(HOST_LINES.greeting).toBe("Hey, I'm Sarthak. Before the tour: who's visiting?");
    });

    it("welcomes a returning visitor by name", () => {
        expect(HOST_LINES.returning("Asha")).toBe("Welcome back, Asha.");
    });

    it("sends someone just checked in on into the tour", () => {
        expect(HOST_LINES.met("Asha")).toBe("Good to meet you, Asha. The tour starts below.");
    });
});

describe("OPENING_COPY", () => {
    it("reads as the verbatim headline once its lines are joined", () => {
        const { lines, accent, end } = OPENING_COPY.headline;
        expect(`${lines.join(" ")} ${accent}${end}`).toBe("I build things that run themselves.");
    });

    it("carries the verbatim proof line", () => {
        expect(OPENING_COPY.proof.join(" ")).toBe("Full-stack & AI engineer. Four startups in, still shipping.");
    });

    it("keeps the 8x PR count out of the opening", () => {
        expect(JSON.stringify(OPENING_COPY)).not.toMatch(/273/);
        expect(HOST_LINES.greeting).not.toMatch(/273/);
    });
});
