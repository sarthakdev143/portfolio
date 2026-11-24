import { describe, expect, it, test } from "vitest";
import { CHAPTER_COPY, type ChapterCopy } from "./chapterCopy";
import {
    CHECKIN_PROMPTS,
    ENDING_COPY,
    ENDING_LINES,
    OPENING_COPY,
    PRIVACY,
    STORED_ANSWERS,
    STORED_FIELDS,
    STORED_META,
    firstName,
    keepCaseParts,
    listJoin,
    splitAccent,
} from "./copy";
import { CHAPTER_ORDER, ROLES } from "./roles";
import { PROJECTS } from "./config";
import { buildSheetRow } from "./checkin/sheet";

const BUZZWORDS = /synerg|passionate|cutting[- ]edge|leverag|innovative|disrupt|rockstar|ninja|world[- ]class|seamless/i;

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
    });
});

// ── Task 8: the role paths ─────────────────────────────────────────────────────

describe("CHAPTER_COPY", () => {
    const chapters = CHAPTER_ORDER.explorer;
    const text = (c: ChapterCopy) => [c.kicker, c.headline, c.hook, ...c.proof].join(" ");
    const every = () => chapters.flatMap((ch) => ROLES.map(({ id }) => ({ ch, role: id, copy: CHAPTER_COPY[ch][id] })));

    it("covers all seven chapters", () => {
        expect(Object.keys(CHAPTER_COPY).sort()).toEqual([...chapters].sort());
    });

    it("frames every chapter for every role: kicker, headline, hook and proof", () => {
        for (const { copy } of every()) {
            expect(copy.kicker).toMatch(/\S/);
            expect(copy.headline).toMatch(/\S/);
            expect(copy.hook).toMatch(/\S/);
            expect(copy.proof.length).toBeGreaterThanOrEqual(1);
            for (const p of copy.proof) expect(p).toMatch(/\S/);
        }
    });

    it("leads the founder's 8x proof with the PR count", () => {
        expect(CHAPTER_COPY["8x"].founder.proof.join(" ")).toContain("273");
    });

    it("keeps the 8x numbers inside the 8x chapter", () => {
        for (const { ch, copy } of every()) {
            if (ch === "8x") continue;
            expect(text(copy)).not.toMatch(/273|\b23 days\b|\b(4|four) (creator )?languages\b/i);
        }
    });

    it("never headlines OSS-Scout's autopilot: by default every PR waits for approval", () => {
        const AUTOPILOT = /autopilot|automatic|on its own/i;
        for (const { id } of ROLES) expect(CHAPTER_COPY["oss-scout"][id].headline).not.toMatch(AUTOPILOT);
        // Nor its tagline, which the terminal's `projects` prints as its one line.
        const oss = PROJECTS.find((p) => p.slug === "oss-scout");
        expect(oss?.tagline).toMatch(/\S/);
        expect(oss?.tagline).not.toMatch(AUTOPILOT);
    });

    it("doesn't claim Doomscroller runs with no one at the controls (it has quota guards and takedown pauses)", () => {
        for (const { id } of ROLES) expect(text(CHAPTER_COPY.doomscroller[id])).not.toMatch(/no one at the controls|nobody/i);
    });

    it("gives each role its own framing of every chapter", () => {
        for (const ch of chapters) {
            const hooks = ROLES.map(({ id }) => CHAPTER_COPY[ch][id].hook);
            expect(new Set(hooks).size).toBe(ROLES.length);
        }
    });

    it("marks exactly one short accent in every headline", () => {
        for (const { copy } of every()) {
            expect(copy.headline.split("*")).toHaveLength(3);
            const [, accent] = splitAccent(copy.headline);
            expect(accent.trim()).toMatch(/\S/);
            // .t-accent never wraps, so a long one would overflow a phone.
            expect(accent.length).toBeLessThanOrEqual(20);
        }
    });

    it("keeps the voice plain: no buzzwords, no exclamation marks", () => {
        for (const { copy } of every()) {
            expect(text(copy)).not.toMatch(BUZZWORDS);
            expect(text(copy)).not.toContain("!");
        }
    });

    it("says nothing the facts rule out", () => {
        for (const { copy } of every()) {
            // "full" ownership, never "sole"; no "by night"; Downbeat's beat accuracy only as
            // "cuts land on the beat"; the PDF bug is never a confidentiality issue; merges
            // were gated by CI and AI reviews, not "e2e on every merge" or reviewed by hand;
            // "four startups" is the opening's line and is never enumerated.
            expect(text(copy)).not.toMatch(
                /\bsole(ly)?\b|by night|98\s?%|40\s?ms|confidential|\be2e\b|personally review|four startups/i,
            );
        }
    });

    it("leaves age to the one line in the origins body", () => {
        for (const { copy } of every()) {
            expect(text(copy)).not.toMatch(/(?<![\w.,])1[78](?![\w.,%])|years? old|\bteen|\bage(d)?\b/i);
        }
    });
});

describe("CHAPTER_COPY hooks are one sentence", () => {
    test("no hook runs past 30 words", () => {
        for (const id of CHAPTER_ORDER.explorer) {
            for (const role of ROLES.map((r) => r.id)) {
                const hook = CHAPTER_COPY[id][role].hook;
                const words = hook.trim().split(/\s+/).length;
                expect(words, `${id}.${role}`).toBeLessThanOrEqual(30);
            }
        }
    });

    test("no hook contains a full stop in the middle", () => {
        for (const id of CHAPTER_ORDER.explorer) {
            for (const role of ROLES.map((r) => r.id)) {
                const hook = CHAPTER_COPY[id][role].hook;
                // a sentence, not a raw full stop: "0.85", "2.2M" and "B.Tech" are
                // claims, not sentences, and must not be edited to satisfy this
                expect((hook.match(/[.!?](?=\s|$)/g) ?? []).length, `${id}.${role}`).toBeLessThanOrEqual(1);
            }
        }
    });
});

describe("ENDING_LINES", () => {
    it("closes each path with its own line", () => {
        const lines = ROLES.map(({ id }) => ENDING_LINES[id]);
        for (const l of lines) expect(l).toMatch(/\S/);
        expect(new Set(lines).size).toBe(ROLES.length);
    });

    it("keeps to the site's voice and leaves the 8x number in its chapter", () => {
        for (const { id } of ROLES) {
            expect(ENDING_LINES[id]).not.toMatch(BUZZWORDS);
            expect(ENDING_LINES[id]).not.toMatch(/!|273/);
        }
    });
});

describe("ENDING_COPY", () => {
    it("keeps to the site's voice", () => {
        const all = JSON.stringify(ENDING_COPY) + ENDING_COPY.form.sent("Priya Sharma", "priya@example.com");
        expect(all).not.toMatch(BUZZWORDS);
        expect(all).not.toMatch(/!/);
    });

    it("has a message prompt for every role", () => {
        for (const { id } of ROLES) expect(ENDING_COPY.form.placeholder[id]).toMatch(/\S/);
    });

    it("thanks by first name and says where the reply will go", () => {
        expect(ENDING_COPY.form.sent("Priya Sharma", "priya@example.com")).toBe(
            "Thanks, Priya. It's in my inbox, and I'll reply to priya@example.com.",
        );
    });
});

describe("listJoin", () => {
    it("joins like a sentence", () => {
        expect(listJoin([])).toBe("");
        expect(listJoin(["a"])).toBe("a");
        expect(listJoin(["a", "b"])).toBe("a and b");
        expect(listJoin(["a", "b", "c"])).toBe("a, b and c");
    });
});

describe("PRIVACY", () => {
    const row = buildSheetRow(
        { name: "P", email: "p@example.com", linkedin: null, role: "founder", reason: "r", source: "s", honeypot: "", elapsedMs: 0, referrer: "" },
        { at: new Date(0), country: null, referrer: null, userAgent: null },
    );

    it("names every column the check-in writes to the Sheet, once", () => {
        const said = [...STORED_ANSWERS, ...STORED_META];
        expect(new Set(said).size).toBe(said.length);
        expect([...said].sort()).toEqual(Object.keys(row).sort());
        expect(Object.keys(STORED_FIELDS).sort()).toEqual(Object.keys(row).sort());
        for (const k of said) expect(PRIVACY.stored).toContain(STORED_FIELDS[k]);
    });

    it("says where it goes", () => {
        expect(PRIVACY.stored).toMatch(/private Google Sheet I own/);
        expect(PRIVACY.message).toMatch(/Formspree/);
        expect(PRIVACY.never).toMatch(/never|not|None/);
    });

    it("doesn't say it's never shared, straight after naming the services that handle it", () => {
        expect(PRIVACY.never).toMatch(/sold/);
        expect(PRIVACY.never).not.toMatch(/shared/);
        expect(PRIVACY.never).toMatch(/services named above/);
    });

    it("is what the check-in's \"What's stored?\" says", () => {
        expect(CHECKIN_PROMPTS.name.privacyDetail).toBe(`${PRIVACY.stored} ${PRIVACY.browser} ${PRIVACY.deletion}`);
    });

    it("keeps to the site's voice", () => {
        for (const line of Object.values(PRIVACY)) {
            expect(line).not.toMatch(BUZZWORDS);
            expect(line).not.toMatch(/!/);
        }
    });
});

describe("splitAccent", () => {
    it("splits a headline around its starred accent", () => {
        expect(splitAccent("Handed a platform. *Owned it* end to end.")).toEqual([
            "Handed a platform. ",
            "Owned it",
            " end to end.",
        ]);
    });

    it("returns plain text whole", () => {
        expect(splitAccent("Plain.")).toEqual(["Plain.", "", ""]);
    });
});

describe("keepCaseParts", () => {
    it("picks out lowercase brands and units, so capitals don't print 8X or 3 S", () => {
        expect(keepCaseParts("RavWolf, iMerit, 8x")).toEqual(["RavWolf, ", "iMerit", ", ", "8x", ""]);
        expect(keepCaseParts("P90 ≤ 250 ms, about 3 s")).toEqual(["P90 ≤ 250 ", "ms", ", about 3 ", "s", ""]);
    });

    it("leaves words that merely contain them alone", () => {
        expect(keepCaseParts("sections, 8xx, msg")).toEqual(["sections, 8xx, msg"]);
    });
});
