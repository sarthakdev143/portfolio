import { HOST_LINES, OPENING_COPY } from "./copy";

describe("HOST_LINES", () => {
    it("greets a first-time visitor with the check-in question", () => {
        expect(HOST_LINES.greeting).toBe("Hey, I'm Sarthak. Before the tour: who's visiting?");
    });

    it("welcomes a returning visitor by name", () => {
        expect(HOST_LINES.returning("Asha")).toBe("Welcome back, Asha.");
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
