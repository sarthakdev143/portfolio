import { BUBBLE_AFTER_HOST_MS, HOST_IN_DELAY_MS, bubbleLine, entranceClock, isReturning } from "./rules";

describe("BUBBLE_AFTER_HOST_MS", () => {
    it("leaves a beat after the host lands, and never mounts in hydration's own tick", () => {
        expect(BUBBLE_AFTER_HOST_MS).toBeGreaterThanOrEqual(100);
        expect(BUBBLE_AFTER_HOST_MS).toBeLessThanOrEqual(400);
    });
});

describe("bubbleLine", () => {
    it("greets a first-time visitor", () => {
        expect(bubbleLine(null)).toBe("Hey, I'm Sarthak. Before the tour: who's visiting?");
    });

    it("welcomes a returning visitor by name", () => {
        expect(bubbleLine("Asha")).toBe("Welcome back, Asha.");
    });
});

describe("isReturning", () => {
    const visitor = { name: "Asha" };

    it("is a returning visitor when one is stored before the opening finishes", () => {
        expect(isReturning(visitor, false)).toBe(true);
    });

    it("is not one when the visitor only arrived through the check-in, after the opening", () => {
        expect(isReturning(visitor, true)).toBe(false);
    });

    it("is not one with nobody stored", () => {
        expect(isReturning(null, false)).toBe(false);
    });
});

describe("entranceClock", () => {
    it("keeps the host's entrance on its beat when his picture arrives early", () => {
        expect(entranceClock(400)).toBe(400);
    });

    it("starts the entrance at once when the picture arrives after its beat", () => {
        expect(entranceClock(HOST_IN_DELAY_MS + 2000)).toBe(HOST_IN_DELAY_MS);
    });

    it("never runs the clock backwards", () => {
        expect(entranceClock(-50)).toBe(0);
    });
});
