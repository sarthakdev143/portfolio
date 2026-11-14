import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAZY_LAYOUT_ATTR, endLazyLayout, endLazyLayoutWhenIdle, isLazyLayout } from "./lazyLayout";

// <html>, with or without the mark, and a browser whose idle callbacks run when told.

let attrs: Set<string>;
let idle: Map<number, () => void>;

beforeEach(() => {
    attrs = new Set([LAZY_LAYOUT_ATTR]);
    idle = new Map();
    let next = 1;
    vi.stubGlobal("document", {
        documentElement: {
            hasAttribute: (a: string) => attrs.has(a),
            removeAttribute: (a: string) => void attrs.delete(a),
        },
    });
    vi.stubGlobal("window", {
        requestIdleCallback: (fn: () => void) => {
            idle.set(next, fn);
            return next++;
        },
        cancelIdleCallback: (id: number) => void idle.delete(id),
    });
});

afterEach(() => vi.unstubAllGlobals());

const runIdle = () => {
    const due = [...idle.values()];
    idle.clear();
    due.forEach((fn) => fn());
};

describe("lazy layout", () => {
    it("ends at once when asked to", () => {
        expect(isLazyLayout()).toBe(true);
        endLazyLayout();
        expect(isLazyLayout()).toBe(false);
    });

    it("waits for the browser to be idle, so it never lands inside hydration", () => {
        endLazyLayoutWhenIdle();
        expect(isLazyLayout()).toBe(true);
        runIdle();
        expect(isLazyLayout()).toBe(false);
    });

    it("can be called off before then", () => {
        const cancel = endLazyLayoutWhenIdle();
        cancel();
        runIdle();
        expect(isLazyLayout()).toBe(true);
    });

    it("schedules nothing once the page is laid out already", () => {
        attrs.clear();
        endLazyLayoutWhenIdle();
        expect(idle.size).toBe(0);
    });

    it("falls back to a short timer without requestIdleCallback", () => {
        vi.useFakeTimers();
        vi.stubGlobal("window", { setTimeout, clearTimeout });
        endLazyLayoutWhenIdle();
        expect(isLazyLayout()).toBe(true);
        vi.advanceTimersByTime(300);
        expect(isLazyLayout()).toBe(false);
        vi.useRealTimers();
    });
});
