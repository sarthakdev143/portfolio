import { describe, expect, it } from "vitest";
import { BUBBLE_AFTER_HOST_MS, HOST_IN_DELAY_MS, bubbleLine, entranceClock, greetingFor } from "./rules";

describe("BUBBLE_AFTER_HOST_MS", () => {
    it("leaves a beat after the host lands, and never mounts in hydration's own tick", () => {
        expect(BUBBLE_AFTER_HOST_MS).toBeGreaterThanOrEqual(100);
        expect(BUBBLE_AFTER_HOST_MS).toBeLessThanOrEqual(400);
    });
});

describe("bubbleLine", () => {
    it("greets a first-time visitor", () => {
        expect(bubbleLine({ kind: "first" })).toBe("Hey, I'm Sarthak. Before the tour: who's visiting?");
    });

    it("welcomes a returning visitor by first name", () => {
        expect(bubbleLine({ kind: "returning", name: "Asha" })).toBe("Welcome back, Asha.");
        expect(bubbleLine({ kind: "returning", name: "  Asha Rao " })).toBe("Welcome back, Asha.");
    });

    it("sends someone just checked in on into the tour", () => {
        expect(bubbleLine({ kind: "met", name: "Asha Rao" })).toBe("Good to meet you, Asha. The tour starts below.");
    });
});

describe("greetingFor", () => {
    const visitor = { name: "Asha" };

    it("is a returning visitor whenever one is stored, whenever the opening finished", () => {
        // The race this replaces: restored past the opening, `onDone` fires before the
        // stored visitor loads. Nothing about timing goes in, so it can't misfire.
        expect(greetingFor(visitor, false)).toEqual({ kind: "returning", name: "Asha" });
    });

    it("is not one when this visit's check-in created the visitor", () => {
        expect(greetingFor(visitor, true)).toEqual({ kind: "met", name: "Asha" });
    });

    it("asks who's visiting with nobody stored", () => {
        expect(greetingFor(null, false)).toEqual({ kind: "first" });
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
