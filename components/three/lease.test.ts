import { describe, expect, it } from "vitest";
import { createLeasePool } from "./lease";

describe("createLeasePool", () => {
    it("revokes the oldest lease when one more is acquired past the max", () => {
        const pool = createLeasePool(1);
        const revoked: string[] = [];
        pool.acquire("a", () => revoked.push("a"));
        pool.acquire("b", () => revoked.push("b"));
        expect(revoked).toEqual(["a"]);
        expect(pool.active()).toEqual(["b"]);
        pool.release("b");
        expect(pool.active()).toEqual([]);
    });

    it("defaults to a single lease", () => {
        const pool = createLeasePool();
        const revoked: string[] = [];
        pool.acquire("a", () => revoked.push("a"));
        pool.acquire("b", () => revoked.push("b"));
        expect(revoked).toEqual(["a"]);
    });

    it("holds up to max leases, revoking oldest first", () => {
        const pool = createLeasePool(2);
        const revoked: string[] = [];
        pool.acquire("a", () => revoked.push("a"));
        pool.acquire("b", () => revoked.push("b"));
        expect(revoked).toEqual([]);
        pool.acquire("c", () => revoked.push("c"));
        expect(revoked).toEqual(["a"]);
        expect(pool.active()).toEqual(["b", "c"]);
    });

    it("re-acquiring a held id refreshes it without revoking it", () => {
        const pool = createLeasePool(1);
        const revoked: string[] = [];
        pool.acquire("a", () => revoked.push("a1"));
        pool.acquire("a", () => revoked.push("a2"));
        expect(revoked).toEqual([]);
        expect(pool.active()).toEqual(["a"]);
        // The newest callback is the one that fires.
        pool.acquire("b", () => revoked.push("b"));
        expect(revoked).toEqual(["a2"]);
    });

    it("a revoked holder can acquire again later, revoking whoever holds it then", () => {
        const pool = createLeasePool(1);
        const revoked: string[] = [];
        pool.acquire("a", () => revoked.push("a"));
        pool.acquire("b", () => revoked.push("b"));
        pool.acquire("a", () => revoked.push("a"));
        expect(revoked).toEqual(["a", "b"]);
        expect(pool.active()).toEqual(["a"]);
    });

    it("drops the lease before calling onRevoke, so a release from inside it is harmless", () => {
        const pool = createLeasePool(1);
        let seen: string[] | null = null;
        pool.acquire("a", () => {
            seen = pool.active();
            pool.release("a");
        });
        pool.acquire("b", () => {});
        expect(seen).toEqual(["b"]);
        expect(pool.active()).toEqual(["b"]);
    });

    it("releasing an id it doesn't hold changes nothing", () => {
        const pool = createLeasePool(1);
        pool.acquire("a", () => {});
        pool.release("zzz");
        expect(pool.active()).toEqual(["a"]);
    });
});
