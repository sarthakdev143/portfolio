import { describe, expect, it } from "vitest";
import {
    ENDING_COPY,
    OPENING_COPY,
    PRIVACY,
    STORED_ANSWERS,
    STORED_FIELDS,
    STORED_META,
    VISITOR_LOG,
    firstName,
    listJoin,
    splitAccent,
} from "./copy";
import { keepCaseParts } from "./casing";
import { ROLES } from "./roles";
import { buildSheetRow } from "./checkin/sheet";

const BUZZWORDS = /synerg|passionate|cutting[- ]edge|leverag|innovative|disrupt|rockstar|ninja|world[- ]class|seamless/i;

describe("firstName", () => {
    it("takes the first word, trimmed", () => {
        expect(firstName("  Priya Sharma ")).toBe("Priya");
        expect(firstName("")).toBe("");
        expect(firstName(null)).toBe("");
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

describe("OPENING_COPY", () => {
    it("reads as one sentence once its parts are joined", () => {
        const h = OPENING_COPY.headline;
        expect(`${h.lines.join(" ")} ${h.accent}${h.end}`).toBe("I build AI systems that run themselves.");
    });

    it("carries the verbatim proof line, and keeps the 8x number out of the opening", () => {
        expect(OPENING_COPY.proof).toEqual(["Full-stack & AI engineer.", "Four startups in, still shipping."]);
        expect(JSON.stringify(OPENING_COPY)).not.toMatch(/273/);
    });
});

describe("ENDING_COPY", () => {
    it("keeps to the site's voice", () => {
        const all = JSON.stringify(ENDING_COPY) + ENDING_COPY.form.sent("Priya Sharma", "priya@example.com");
        expect(all).not.toMatch(BUZZWORDS);
        expect(all).not.toMatch(/!/);
    });

    it("thanks by first name and says where the reply will go", () => {
        expect(ENDING_COPY.form.sent("Priya Sharma", "priya@example.com")).toBe(
            "Thanks, Priya. It's in my inbox, and I'll reply to priya@example.com.",
        );
    });
});

describe("VISITOR_LOG", () => {
    it("has reasons for every role, each list ending with Other", () => {
        for (const { id } of ROLES) {
            const list = VISITOR_LOG.reasons[id];
            expect(list.length).toBeGreaterThan(1);
            expect(list[list.length - 1]).toBe("Other");
        }
    });

    it("offers the sources the Sheet expects", () => {
        expect(VISITOR_LOG.sources).toEqual(["LinkedIn", "GitHub", "Referral", "Google", "Other"]);
    });

    it("thanks by first name, in the site's voice", () => {
        expect(VISITOR_LOG.signed("Priya Sharma")).toBe("Thanks, Priya. You're in the log.");
        expect(JSON.stringify(VISITOR_LOG)).not.toMatch(BUZZWORDS);
        expect(JSON.stringify(VISITOR_LOG)).not.toMatch(/!/);
    });
});

describe("PRIVACY", () => {
    const row = buildSheetRow(
        { name: "P", email: "p@example.com", linkedin: null, role: "founder", reason: "r", source: "s", honeypot: "", elapsedMs: 0, referrer: "" },
        { at: new Date(0), country: null, referrer: null, userAgent: null },
    );

    it("names every column the visitor log writes to the Sheet, once", () => {
        const said = [...STORED_ANSWERS, ...STORED_META];
        expect(new Set(said).size).toBe(said.length);
        expect([...said].sort()).toEqual(Object.keys(row).sort());
        expect(Object.keys(STORED_FIELDS).sort()).toEqual(Object.keys(row).sort());
        for (const k of said) expect(PRIVACY.stored).toContain(STORED_FIELDS[k]);
    });

    it("says where it goes", () => {
        expect(PRIVACY.stored).toMatch(/private Google Sheet I own/);
        expect(PRIVACY.message).toMatch(/Formspree/);
    });

    it("doesn't say it's never shared, straight after naming the services that handle it", () => {
        expect(PRIVACY.never).toMatch(/sold/);
        expect(PRIVACY.never).not.toMatch(/shared/);
        expect(PRIVACY.never).toMatch(/services named above/);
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
        expect(splitAccent("Handed a platform. *Owned it* end to end.")).toEqual(["Handed a platform. ", "Owned it", " end to end."]);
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
