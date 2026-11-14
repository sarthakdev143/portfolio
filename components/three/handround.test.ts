import { describe, expect, it } from "vitest";
import { createLeasePool } from "./lease";
import { fadeInMs, HANDOVER_MARGIN, MIN_HOLD_MS, mayTake, nextToStart, shouldLand, type Seat } from "./handround";

// A plate on screen shows all of itself unless a test says otherwise, and a holder has
// had the context for a good while.
const seat = (id: string, s: Partial<Omit<Seat, "id">> = {}): Seat => ({
    id,
    near: true,
    visible: false,
    share: s.visible ? 1 : 0,
    waiting: false,
    loading: false,
    heldMs: 10_000,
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

    it("moves a held context only to a plate on screen", () => {
        const pool = held("a");
        expect(mayTake("b", [seat("a"), seat("b", { visible: true })], pool)).toBe(true);
        expect(mayTake("b", [seat("a"), seat("b")], pool)).toBe(false);
    });

    it("takes it from a holder that has left the screen at once, however briefly it held it", () => {
        const seats = [seat("a", { heldMs: 0 }), seat("b", { visible: true, share: 0.02 })];
        expect(mayTake("b", seats, held("a"))).toBe(true);
    });

    it("lets the holder keep what it holds", () => {
        expect(mayTake("a", [seat("a"), seat("b", { visible: true })], held("a"))).toBe(true);
    });

    it("treats a holder that has left the page as off screen", () => {
        expect(mayTake("b", [seat("b", { visible: true })], held("gone"))).toBe(true);
    });
});

describe("mayTake: two plates on screen", () => {
    const both = (holder: number, other: number, heldMs = 10_000) => [
        seat("a", { visible: true, share: holder, heldMs }),
        seat("b", { visible: true, share: other }),
    ];

    it("hands the context to the plate that clearly shows more of itself than the holder", () => {
        // Scrolling down from a to b: a's bottom edge and most of b's top showing.
        expect(mayTake("b", both(0.1, 0.1 + HANDOVER_MARGIN + 0.02), held("a"))).toBe(true);
        expect(mayTake("b", both(0.05, 0.6), held("a"))).toBe(true);
    });

    it("leaves it with the holder while the two show about as much", () => {
        expect(mayTake("b", both(0.17, 0.17), held("a"))).toBe(false);
        expect(mayTake("b", both(0.15, 0.15 + HANDOVER_MARGIN - 0.02), held("a"))).toBe(false);
        // Both whole on a tall screen: the holder keeps it.
        expect(mayTake("b", both(1, 1), held("a"))).toBe(false);
    });

    it("leaves it with a holder that has only just taken it, however much more the other shows", () => {
        expect(mayTake("b", both(0.1, 0.5, MIN_HOLD_MS - 50), held("a"))).toBe(false);
        expect(mayTake("b", both(0.1, 0.5, MIN_HOLD_MS + 50), held("a"))).toBe(true);
    });

    it("doesn't trade it back and forth: a takeover isn't undone by the plate it was taken from", () => {
        // b took it from a as b came to show clearly more. Scrolled a little back, a now
        // shows a touch more than b, but not clearly more: b keeps it.
        const backALittle = [
            seat("a", { visible: true, share: 0.2 }),
            seat("b", { visible: true, share: 0.16, heldMs: 2_000 }),
        ];
        expect(mayTake("a", backALittle, held("b"))).toBe(false);
        expect(nextToStart([{ ...backALittle[0], waiting: true }, backALittle[1]], held("b"))).toBeNull();
        // Scrolled well back, but straight after the takeover: still b's, until its hold is up.
        const backFast = [
            seat("a", { visible: true, share: 0.4, waiting: true }),
            seat("b", { visible: true, share: 0.05, heldMs: 200 }),
        ];
        expect(nextToStart(backFast, held("b"))).toBeNull();
        // Once the hold is up, the plate being looked at takes it back.
        const later = [backFast[0], { ...backFast[1], heldMs: MIN_HOLD_MS + 1 }];
        expect(nextToStart(later, held("b"))).toBe("a");
    });

    it("needs a real margin and hold, so the rule has hysteresis", () => {
        expect(HANDOVER_MARGIN).toBeGreaterThan(0);
        expect(MIN_HOLD_MS).toBeGreaterThan(0);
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

    it("leaves the context with a holder on screen that shows as much as the plate waiting", () => {
        const seats = [seat("a", { visible: true }), seat("b", { waiting: true, visible: true })];
        expect(nextToStart(seats, held("a"))).toBeNull();
    });

    it("starts the plate on screen that clearly shows more than the holder on screen", () => {
        const seats = [seat("a", { visible: true, share: 0.08 }), seat("b", { waiting: true, visible: true, share: 0.3 })];
        expect(nextToStart(seats, held("a"))).toBe("b");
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

    it("never lands an off-screen warm-up while a plate on screen holds the context", () => {
        // c holds it on screen and b, on screen too, waits behind it. a, off screen, can't
        // take a held context at all, so it puts its scene down.
        const seats = [
            seat("a", { loading: true }),
            seat("b", { waiting: true, visible: true, share: 0.3 }),
            seat("c", { visible: true, share: 0.3 }),
        ];
        expect(shouldLand("a", seats, held("c"))).toBe(false);
    });

    it("lands an off-screen warm-up beside a plate on screen that can't go live (it failed, so it isn't waiting)", () => {
        const seats = [seat("a", { loading: true }), seat("b", { visible: true })];
        expect(shouldLand("a", seats, held())).toBe(true);
    });

    it("only ever lands an off-screen warm-up on a free context, which any plate on screen could take", () => {
        // Held by anyone else, on screen or off, the warm-up can't take it.
        for (const c of [seat("c"), seat("c", { visible: true, share: 0.05 }), seat("c", { visible: true })]) {
            const seats = [seat("a", { loading: true }), seat("b", { waiting: true, visible: true, share: 0.3 }), c];
            expect(shouldLand("a", seats, held("c"))).toBe(false);
        }
        // Free, every plate on screen may take it, whatever it shows. So there is never a
        // plate on screen the warm-up could land past: it yields to any that is loading or
        // waiting.
        for (const share of [0.01, 0.3, 1]) {
            const seats = [seat("a", { loading: true }), seat("b", { waiting: true, visible: true, share })];
            expect(mayTake("b", seats, held())).toBe(true);
            expect(shouldLand("a", seats, held())).toBe(false);
        }
    });

    it("puts down a load on screen that finished before it clearly showed more than the holder, and doesn't restart it", () => {
        // b started as it came to show clearly more than a; scrolled back while it loaded.
        const landing = [seat("a", { visible: true, share: 0.2 }), seat("b", { loading: true, visible: true, share: 0.22 })];
        expect(shouldLand("b", landing, held("a"))).toBe(false);
        // b is waiting again, on unchanged seats: nothing starts, so nothing loops.
        const after = [landing[0], { ...landing[1], loading: false, waiting: true }];
        expect(nextToStart(after, held("a"))).toBeNull();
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
