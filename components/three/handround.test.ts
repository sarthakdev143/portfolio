import { describe, expect, it } from "vitest";
import { createLeasePool } from "./lease";
import { fadeInMs, mayTake, nextToStart, shouldLand, type Seat } from "./handround";

const seat = (id: string, s: Partial<Omit<Seat, "id">> = {}): Seat => ({
    id,
    near: true,
    visible: false,
    waiting: false,
    loading: false,
    ...s,
});

const held = (...ids: string[]) => {
    const pool = createLeasePool(1);
    for (const id of ids) pool.acquire(id, () => {});
    return pool;
};

describe("mayTake", () => {
    it("lets anyone take a free context", () => {
        const seats = [seat("a"), seat("b", { visible: true })];
        expect(mayTake("a", seats, held())).toBe(true);
        expect(mayTake("b", seats, held())).toBe(true);
    });

    it("moves a held context only to a plate on screen, from one that isn't", () => {
        const pool = held("a");
        expect(mayTake("b", [seat("a"), seat("b", { visible: true })], pool)).toBe(true);
        expect(mayTake("b", [seat("a"), seat("b")], pool)).toBe(false);
        expect(mayTake("b", [seat("a", { visible: true }), seat("b", { visible: true })], pool)).toBe(false);
    });

    it("lets the holder keep what it holds", () => {
        expect(mayTake("a", [seat("a"), seat("b", { visible: true })], held("a"))).toBe(true);
    });

    it("treats a holder that has left the page as off screen", () => {
        expect(mayTake("b", [seat("b", { visible: true })], held("gone"))).toBe(true);
    });
});

describe("nextToStart", () => {
    it("starts nothing when nobody is waiting", () => {
        expect(nextToStart([seat("a"), seat("b", { visible: true })], held())).toBeNull();
    });

    it("offers a free context to a near plate, one on screen first", () => {
        expect(nextToStart([seat("a", { waiting: true })], held())).toBe("a");
        const seats = [seat("a", { waiting: true }), seat("b", { waiting: true, visible: true })];
        expect(nextToStart(seats, held())).toBe("b");
    });

    it("waits while a plate on screen is loading: one load at a time", () => {
        const seats = [seat("a", { loading: true, visible: true }), seat("b", { waiting: true, visible: true })];
        expect(nextToStart(seats, held())).toBeNull();
    });

    it("starts a plate on screen past an off-screen warm-up", () => {
        const seats = [seat("a", { loading: true }), seat("b", { waiting: true, visible: true })];
        expect(nextToStart(seats, held())).toBe("b");
    });

    it("doesn't start a second off-screen load beside a warm-up", () => {
        const seats = [seat("a", { loading: true }), seat("b", { waiting: true })];
        expect(nextToStart(seats, held())).toBeNull();
    });

    it("leaves the context with a holder on screen, even with another plate on screen waiting", () => {
        const seats = [seat("a", { visible: true }), seat("b", { waiting: true, visible: true })];
        expect(nextToStart(seats, held("a"))).toBeNull();
    });

    it("hands a held context from an off-screen holder to the plate on screen, of three", () => {
        const seats = [
            seat("downbeat"),
            seat("8x", { waiting: true, visible: true }),
            seat("oss-scout", { waiting: true }),
        ];
        expect(nextToStart(seats, held("downbeat"))).toBe("8x");
        // Nobody on screen wants it: an off-screen waiter can't take it from the holder.
        const quiet = [seat("downbeat"), seat("8x", { waiting: true }), seat("oss-scout", { waiting: true })];
        expect(nextToStart(quiet, held("downbeat"))).toBeNull();
    });
});

describe("shouldLand", () => {
    it("lands a plate on screen whenever it may take the context", () => {
        const seats = [seat("a", { loading: true, visible: true }), seat("b", { waiting: true })];
        expect(shouldLand("a", seats, held())).toBe(true);
        expect(shouldLand("a", seats, held("b"))).toBe(true);
    });

    it("never lands a plate that may not take the context", () => {
        const seats = [seat("a", { visible: true }), seat("b", { loading: true, visible: true })];
        expect(shouldLand("b", seats, held("a"))).toBe(false);
    });

    it("lands an off-screen warm-up when nobody on screen wants the context", () => {
        const seats = [seat("a", { loading: true }), seat("b", { visible: true })];
        expect(shouldLand("a", seats, held())).toBe(true);
    });

    it("has an off-screen warm-up yield to a plate on screen that is loading or waiting", () => {
        const loading = [seat("a", { loading: true }), seat("b", { loading: true, visible: true })];
        expect(shouldLand("a", loading, held())).toBe(false);
        const waiting = [seat("a", { loading: true }), seat("b", { waiting: true, visible: true })];
        expect(shouldLand("a", waiting, held())).toBe(false);
    });

    it("doesn't yield to a plate on screen that couldn't take the context anyway", () => {
        // c holds it on screen, so b (on screen too) can't take it; a may still not land,
        // since c holds it and a is off screen.
        const seats = [seat("a", { loading: true }), seat("b", { waiting: true, visible: true }), seat("c", { visible: true })];
        expect(shouldLand("a", seats, held("c"))).toBe(false);
        // Free context, b waiting on screen but failed plates never wait: a lands.
        const failed = [seat("a", { loading: true }), seat("b", { visible: true })];
        expect(shouldLand("a", failed, held())).toBe(true);
    });

    it("settles without a loop: an off-screen plate that yielded isn't restarted while the plate on screen loads", () => {
        // a finished its warm-up and yielded to b, which is loading on screen.
        const after = [seat("a", { waiting: true }), seat("b", { loading: true, visible: true })];
        expect(nextToStart(after, held())).toBeNull();
        // b lands; a, off screen, can't take it from b.
        const landed = [seat("a", { waiting: true }), seat("b", { visible: true })];
        expect(nextToStart(landed, held("b"))).toBeNull();
    });
});

describe("fadeInMs", () => {
    it("fades a plate in slowly while it is off screen", () => {
        expect(fadeInMs(0)).toBe(700);
    });

    it("swaps fast while only the plate's edge is on screen", () => {
        expect(fadeInMs(0.05)).toBe(150);
        expect(fadeInMs(0.24)).toBe(150);
    });

    it("crossfades gently when much of the plate is on screen", () => {
        expect(fadeInMs(0.25)).toBe(450);
        expect(fadeInMs(1)).toBe(450);
    });
});
