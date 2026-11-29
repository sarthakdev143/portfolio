import { beforeEach, describe, expect, it } from "vitest";
import { allow, clientAddress, resetLimit } from "./limit";

describe("the visitor log's brake", () => {
    beforeEach(() => resetLimit());

    it("lets an address sign five times in ten minutes, then refuses", () => {
        const t = 1_000_000;
        for (let i = 0; i < 5; i++) expect(allow("1.2.3.4", t + i)).toBe(true);
        expect(allow("1.2.3.4", t + 10)).toBe(false);
        // Another address is its own count.
        expect(allow("5.6.7.8", t + 10)).toBe(true);
    });

    it("lets it sign again once the window has passed", () => {
        const t = 2_000_000;
        for (let i = 0; i < 5; i++) allow("1.2.3.4", t);
        expect(allow("1.2.3.4", t + 10 * 60 * 1000 + 1)).toBe(true);
    });

    it("has nothing to key on without an address", () => {
        for (let i = 0; i < 20; i++) expect(allow(null)).toBe(true);
    });

    it("reads the first address Vercel forwards", () => {
        expect(clientAddress(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
        expect(clientAddress(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
        expect(clientAddress(new Headers())).toBeNull();
    });
});
