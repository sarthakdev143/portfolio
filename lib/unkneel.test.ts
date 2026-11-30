import { describe, expect, it } from "vitest";
import { checkUnkneel, UNKNEEL_HEALTH } from "./unkneel";

const answer = (status: number, body = "") => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe("checkUnkneel", () => {
    it("is up when /healthz says ok", async () => {
        expect(await checkUnkneel(answer(200, "ok\n"))).toBe("up");
    });
    it("is down while the tunnel's worker says it is restarting", async () => {
        expect(await checkUnkneel(answer(503, "UNKNEEL is restarting. Try again in a minute."))).toBe("down");
        expect(await checkUnkneel(answer(530))).toBe("down");
    });
    it("doesn't guess on anything else", async () => {
        expect(await checkUnkneel(answer(200, "<!doctype html>"))).toBe("unknown");
        expect(await checkUnkneel(answer(404))).toBe("unknown");
        expect(await checkUnkneel((async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBe("unknown");
    });
    it("asks the fixed health address and nothing else", async () => {
        let asked = "";
        await checkUnkneel((async (u: string) => { asked = u; return new Response("ok"); }) as unknown as typeof fetch);
        expect(asked).toBe(UNKNEEL_HEALTH);
    });
});
