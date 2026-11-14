import { describe, expect, it, vi } from "vitest";
import { DM_ENDPOINT, DM_LIMITS, buildDmPayload, sendDm, validateDm } from "./dm";

const GOOD = { name: "  Priya Sharma ", email: " priya@example.com ", message: "  Hello there. " };

function respond(status: number, body?: unknown): typeof fetch {
    return vi.fn(async () =>
        new Response(body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body), {
            status,
            headers: { "Content-Type": "application/json" },
        }),
    ) as unknown as typeof fetch;
}

describe("validateDm", () => {
    it("trims and accepts a good message", () => {
        expect(validateDm(GOOD)).toEqual({
            ok: true,
            value: { name: "Priya Sharma", email: "priya@example.com", message: "Hello there." },
        });
    });

    it("keeps one set of limits for the form and the terminal (room for a founder's brief)", () => {
        expect(DM_LIMITS).toEqual({ name: 80, email: 254, messageMin: 2, messageMax: 2000 });
    });

    it.each([
        [{ ...GOOD, name: "   " }, "name"],
        [{ ...GOOD, name: "x".repeat(81) }, "name"],
        [{ ...GOOD, email: "" }, "email"],
        [{ ...GOOD, email: "priya@example" }, "email"],
        [{ ...GOOD, email: "pri ya@example.com" }, "email"],
        [{ ...GOOD, email: `${"a".repeat(250)}@x.co` }, "email"],
        [{ ...GOOD, message: " a " }, "message"],
        [{ ...GOOD, message: "x".repeat(2001) }, "message"],
    ] as const)("rejects %j on %s", (input, field) => {
        const r = validateDm(input);
        expect(r.ok).toBe(false);
        if (!r.ok) {
            expect(r.field).toBe(field);
            expect(r.error).not.toMatch(/!/);
        }
    });

    it("reports the first problem in the order the fields are filled", () => {
        const r = validateDm({ name: "", email: "nope", message: "" });
        expect(r.ok === false && r.field).toBe("name");
    });

    it("allows exactly the limits", () => {
        expect(validateDm({ ...GOOD, name: "x".repeat(80), message: "x".repeat(2000) }).ok).toBe(true);
        expect(validateDm({ ...GOOD, message: "ok" }).ok).toBe(true);
    });
});

describe("buildDmPayload", () => {
    const v = { name: "Priya", email: "priya@example.com", message: "Hi" };

    it("carries the honeypot as Formspree's _gotcha and names where it came from", () => {
        expect(buildDmPayload(v, "", "site")).toEqual({ ...v, _subject: "Site message from Priya", _gotcha: "" });
        expect(buildDmPayload(v, "bot", "terminal")).toMatchObject({ _subject: "Terminal DM from Priya", _gotcha: "bot" });
    });
});

describe("sendDm", () => {
    it("posts JSON to the Formspree endpoint and reports success", async () => {
        const fetchImpl = respond(200, { ok: true });
        const r = await sendDm({ ...GOOD, honeypot: "" }, { source: "site", fetchImpl });
        expect(r).toEqual({ ok: true });
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(url).toBe(DM_ENDPOINT);
        expect(DM_ENDPOINT).toBe("https://formspree.io/f/maeyabko");
        expect(init.method).toBe("POST");
        expect(init.headers).toMatchObject({ "Content-Type": "application/json", Accept: "application/json" });
        expect(JSON.parse(init.body)).toEqual({
            name: "Priya Sharma",
            email: "priya@example.com",
            message: "Hello there.",
            _subject: "Site message from Priya Sharma",
            _gotcha: "",
        });
    });

    it("never calls the network for an invalid message", async () => {
        const fetchImpl = respond(200);
        const r = await sendDm({ ...GOOD, email: "nope" }, { source: "site", fetchImpl });
        expect(r).toMatchObject({ ok: false, reason: "invalid", field: "email" });
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("still sends a filled honeypot, for Formspree to drop", async () => {
        const fetchImpl = respond(200);
        await sendDm({ ...GOOD, honeypot: "spam" }, { source: "terminal", fetchImpl });
        const init = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1];
        expect(JSON.parse(init.body)._gotcha).toBe("spam");
    });

    it("says so when rate-limited", async () => {
        const r = await sendDm(GOOD, { source: "site", fetchImpl: respond(429) });
        expect(r).toMatchObject({ ok: false, reason: "rate" });
    });

    it("passes on Formspree's own explanation as sentences", async () => {
        const r = await sendDm(GOOD, {
            source: "site",
            fetchImpl: respond(422, { errors: [{ field: "email", message: "should be an email" }] }),
        });
        expect(r).toEqual({
            ok: false,
            reason: "rejected",
            error: "Email should be an email.",
        });
    });

    it("doesn't repeat a field the message already names", async () => {
        const r = await sendDm(GOOD, {
            source: "site",
            fetchImpl: respond(422, { errors: [{ field: "email", message: "Email is invalid." }, { message: "Try later" }] }),
        });
        expect(r.ok === false && r.error).toBe("Email is invalid. Try later.");
    });

    it("reads the single-error shape too", async () => {
        const r = await sendDm(GOOD, { source: "site", fetchImpl: respond(400, { error: "Form not found" }) });
        expect(r.ok === false && r.error).toBe("Form not found.");
    });

    it("falls back to a plain line when the refusal isn't JSON", async () => {
        const r = await sendDm(GOOD, { source: "site", fetchImpl: respond(500, "<html>oops</html>") });
        expect(r).toMatchObject({ ok: false, reason: "rejected" });
        expect(r.ok === false && r.error).toMatch(/didn't go through/);
    });

    it("reports a network failure without throwing", async () => {
        const fetchImpl = vi.fn(async () => {
            throw new TypeError("Failed to fetch");
        }) as unknown as typeof fetch;
        const r = await sendDm(GOOD, { source: "site", fetchImpl });
        expect(r).toMatchObject({ ok: false, reason: "network" });
    });

    it("gives up on a send that hangs", async () => {
        vi.useFakeTimers();
        try {
            const fetchImpl = vi.fn(
                (_url: string, init: RequestInit) =>
                    new Promise<Response>((_, reject) => {
                        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
                    }),
            ) as unknown as typeof fetch;
            const pending = sendDm(GOOD, { source: "site", fetchImpl, timeoutMs: 1000 });
            await vi.advanceTimersByTimeAsync(1000);
            await expect(pending).resolves.toMatchObject({ ok: false, reason: "network" });
        } finally {
            vi.useRealTimers();
        }
    });

    it("words every failure without exclamation marks", async () => {
        for (const status of [400, 429, 500]) {
            const r = await sendDm(GOOD, { source: "site", fetchImpl: respond(status, "x") });
            expect(r.ok === false && r.error).not.toMatch(/!/);
        }
    });
});
