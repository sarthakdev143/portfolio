import { describe, it, expect, vi } from "vitest";
import { buildSheetRow, forwardToSheet } from "./sheet";
import type { CheckinInput } from "./schema";

const v: CheckinInput = { name: "A", email: "a@x.co", linkedin: null, role: "founder", reason: "r", source: "s", honeypot: "", elapsedMs: 9000, referrer: "" };
const row = buildSheetRow(v, { at: new Date("2026-11-14T10:00:00Z"), country: "IN", referrer: null, userAgent: "UA" });

/** A fetch that answers with `body` and `status`, recording what it was asked. */
const answering = (body: string, status = 200) => vi.fn<typeof fetch>(async () => new Response(body, { status }));

describe("sheet", () => {
  it("builds a row", () => {
    expect(row).toMatchObject({ timestamp: "2026-11-14T10:00:00.000Z", country: "IN", referrer: "", linkedin: "", userAgent: "UA" });
  });

  it("skips without a URL, and fetches nothing", async () => {
    const f = answering('{"ok":true}');
    expect(await forwardToSheet(row, undefined, f)).toEqual({ outcome: "skipped" });
    expect(f).not.toHaveBeenCalled();
  });

  it("posts the row as JSON text to the URL", async () => {
    const f = answering('{"ok":true}');
    await forwardToSheet(row, "https://script.example/exec", f);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://script.example/exec");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "Content-Type": "text/plain;charset=utf-8" });
    expect(init?.redirect).toBe("follow");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init?.body as string)).toEqual(row);
  });

  it("counts as sent only when the script answers { ok: true }", async () => {
    expect(await forwardToSheet(row, "https://s", answering('{"ok":true}'))).toEqual({ outcome: "sent" });
  });

  it("fails, with the cause, on anything else", async () => {
    const cases: [string, number, RegExp][] = [
      // The web app not deployed for "Anyone": Google's sign-in page, with a 200.
      ["<!DOCTYPE html><html><head><title>Sign in - Google Accounts</title>", 200, /^HTTP 200, not JSON: <!DOCTYPE html>/],
      ['{"ok":false,"error":"Exception: no sheet"}', 200, /^HTTP 200, not saved: \{"ok":false,"error":"Exception: no sheet"\}/],
      ["{}", 200, /^HTTP 200, not saved/],
      ["ok", 200, /^HTTP 200, not JSON: ok/],
      ["", 200, /^HTTP 200, not JSON/],
      ['{"ok":"true"}', 200, /not saved/],
      ["no", 500, /^HTTP 500: no/],
      ['{"ok":true}', 404, /^HTTP 404/],
    ];
    for (const [body, status, cause] of cases) {
      const r = await forwardToSheet(row, "https://s", answering(body, status));
      expect(r.outcome, body).toBe("failed");
      if (r.outcome === "failed") expect(r.cause).toMatch(cause);
    }
  });

  it("keeps the cause short", async () => {
    const r = await forwardToSheet(row, "https://s", answering(`<html>${"x".repeat(5000)}</html>`));
    expect(r.outcome).toBe("failed");
    if (r.outcome === "failed") expect(r.cause.length).toBeLessThan(200);
  });

  it("fails when the request throws", async () => {
    const r = await forwardToSheet(row, "https://s", async () => {
      throw new TypeError("fetch failed");
    });
    expect(r).toEqual({ outcome: "failed", cause: "TypeError: fetch failed" });
  });

  it("times out a request that never answers, and aborts it", async () => {
    let signal: AbortSignal | undefined;
    const hang = vi.fn<typeof fetch>((_url, init) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => {});
    });
    const r = await forwardToSheet(row, "https://s", hang, 50);
    expect(r).toEqual({ outcome: "failed", cause: "Error: timed out after 50 ms" });
    expect(signal?.aborted).toBe(true);
  });

  it("times out a reply whose body never arrives", async () => {
    const stalled = new Response(new ReadableStream({ start() {} }), { status: 200 });
    const r = await forwardToSheet(row, "https://s", async () => stalled, 50);
    expect(r).toEqual({ outcome: "failed", cause: "Error: timed out after 50 ms" });
  });
});
