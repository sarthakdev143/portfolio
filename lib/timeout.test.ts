import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOr, withTimeout } from "./timeout";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const never = () => new Promise<never>(() => {});

describe("withTimeout", () => {
    it("settles as the promise does when it's in time", async () => {
        await expect(withTimeout(Promise.resolve(1), 100)).resolves.toBe(1);
        await expect(withTimeout(Promise.reject(new Error("no")), 100)).rejects.toThrow("no");
    });

    it("rejects once the time is up if the promise never settles", async () => {
        const p = withTimeout(never(), 8000);
        const seen = vi.fn();
        p.catch(seen);
        await vi.advanceTimersByTimeAsync(7999);
        expect(seen).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(seen).toHaveBeenCalledOnce();
    });

    it("leaves no timer behind once the promise settles", async () => {
        await withTimeout(Promise.resolve("ok"), 8000);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe("loadOr (the check-in's lazy chunk)", () => {
    const door = { default: "door" };
    const sheet = { default: "sheet" };

    it("gives the chunk when it arrives", async () => {
        await expect(loadOr(async () => sheet, door, 8000)).resolves.toBe(sheet);
    });

    it("gives the fallback when the chunk fails to load", async () => {
        await expect(loadOr(() => Promise.reject(new Error("ChunkLoadError")), door, 8000)).resolves.toBe(door);
        await expect(
            loadOr(
                () => {
                    throw new Error("sync");
                },
                door,
                8000,
            ),
        ).resolves.toBe(door);
    });

    it("gives the fallback after ~8 s when the chunk hangs, so the visitor is never stranded", async () => {
        const got = vi.fn();
        void loadOr(never, door, 8000).then(got);
        await vi.advanceTimersByTimeAsync(7999);
        expect(got).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(got).toHaveBeenCalledWith(door);
    });
});
