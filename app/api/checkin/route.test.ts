import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const good = { name: "Priya", email: "p@x.co", linkedin: "", role: "founder", reason: "Hiring", source: "LinkedIn", honeypot: "", elapsedMs: 9000, referrer: "" };
/** A post from the site's own page, as a current browser sends it. */
const SAME_ORIGIN = { "sec-fetch-site": "same-origin" };
const post = (body: string, headers: Record<string, string> = SAME_ORIGIN) =>
  new Request("http://x/api/checkin", { method: "POST", body, headers: { "x-vercel-ip-country": "IN", "user-agent": "UA", ...headers } });
const req = (body: unknown, headers?: Record<string, string>) => post(JSON.stringify(body), headers);

describe("POST /api/checkin", () => {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response('{"ok":true}'));
  let error: ReturnType<typeof vi.spyOn>;
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    delete process.env.CHECKIN_SHEET_URL;
    error = vi.spyOn(console, "error").mockImplementation(() => {});
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.CHECKIN_SHEET_URL;
  });

  it("keeps the headers it reads through new Request", () => {
    const r = req(good, { origin: "https://a.example", "sec-fetch-site": "cross-site", host: "a.example" });
    expect(r.headers.get("origin")).toBe("https://a.example");
    expect(r.headers.get("sec-fetch-site")).toBe("cross-site");
    expect(r.headers.get("host")).toBe("a.example");
  });

  it("accepts valid input with no sheet url, and warns that nothing was saved", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/not set/);
    expect(error).not.toHaveBeenCalled();
  });

  it("forwards when url set, and logs nothing when the Sheet saves it", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    expect((await POST(req(good))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://sheet");
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("400 on invalid email", async () => {
    const res = await POST(req({ ...good, email: "bad" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
  });

  it("400 on malformed json", async () => {
    const res = await POST(post("{nope"));
    expect(res.status).toBe(400);
  });

  describe("when the Sheet doesn't save it", () => {
    const failing: [string, () => Promise<Response>, RegExp][] = [
      ["the request throws", async () => { throw new TypeError("fetch failed"); }, /TypeError: fetch failed/],
      ["it answers 500", async () => new Response("no", { status: 500 }), /HTTP 500/],
      ["it answers with a sign-in page", async () => new Response("<!DOCTYPE html><title>Sign in</title>"), /not JSON/],
      ["the script answers ok: false", async () => new Response('{"ok":false,"error":"boom"}'), /not saved/],
    ];
    for (const [when, answer, cause] of failing) {
      it(`still lets the visitor in, and logs the cause, when ${when}`, async () => {
        process.env.CHECKIN_SHEET_URL = "https://sheet";
        fetchMock.mockImplementationOnce(answer);
        const res = await POST(req(good));
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ ok: true });
        expect(error).toHaveBeenCalledTimes(1);
        const logged = String(error.mock.calls[0][0]);
        expect(logged).toMatch(cause);
        // The log says why, never who: no answers, and not the Sheet's address.
        expect(logged).not.toMatch(/Priya|p@x\.co|https:\/\/sheet/);
      });
    }
  });

  it("too-fast submit returns 200 without forwarding", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    const res = await POST(req({ ...good, elapsedMs: 1000 }));
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("referrer", () => {
    // The row the sheet received, from the mocked fetch's body.
    const sent = () => JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
    const withReferer = (body: unknown) => req(body, { ...SAME_ORIGIN, referer: "https://sarthak.dev/?utm_source=x" });

    it("stores where the visitor came from (the page's referrer), not this request's Referer", async () => {
      process.env.CHECKIN_SHEET_URL = "https://sheet";
      await POST(withReferer({ ...good, referrer: "https://www.linkedin.com/" }));
      expect(sent().referrer).toBe("https://www.linkedin.com/");
    });
    it("stores a direct visit as empty", async () => {
      process.env.CHECKIN_SHEET_URL = "https://sheet";
      await POST(withReferer({ ...good, referrer: "" }));
      expect(sent().referrer).toBe("");
    });
    it("never falls back to the request's Referer, even when the field is missing", async () => {
      process.env.CHECKIN_SHEET_URL = "https://sheet";
      const { referrer: _omit, ...withoutReferrer } = good;
      void _omit;
      await POST(withReferer(withoutReferrer));
      expect(sent().referrer).toBe("");
    });
    it("admits the visitor whatever the referrer holds", async () => {
      process.env.CHECKIN_SHEET_URL = "https://sheet";
      const res = await POST(withReferer({ ...good, referrer: "javascript:alert(1)".padEnd(9000, "x") }));
      expect(res.status).toBe(200);
      expect(sent().referrer).toBe("");
    });
  });

  it("honeypot returns 200 without forwarding", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    const res = await POST(req({ ...good, honeypot: "spam" }));
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("another site's page posting here", () => {
    const accepted: [string, Record<string, string>][] = [
      ["Sec-Fetch-Site: same-origin", { "sec-fetch-site": "same-origin" }],
      ["Sec-Fetch-Site: none", { "sec-fetch-site": "none" }],
      ["an Origin naming this host (a browser without Sec-Fetch-Site)", { origin: "http://x" }],
      ["an Origin naming the Host header (a Vercel preview)", { origin: "https://portfolio-git-x.vercel.app", host: "portfolio-git-x.vercel.app" }],
      ["an Origin naming the forwarded host", { origin: "https://sarthak.dev", "x-forwarded-host": "sarthak.dev" }],
    ];
    for (const [what, headers] of accepted) {
      it(`accepts ${what}`, async () => {
        process.env.CHECKIN_SHEET_URL = "https://sheet";
        const res = await POST(req(good, headers));
        expect(res.status).toBe(200);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });
    }

    const refused: [string, Record<string, string>][] = [
      ["a cross-site Origin", { "sec-fetch-site": "cross-site", origin: "https://evil.example" }],
      ["a same-site but other-origin page", { "sec-fetch-site": "same-site", origin: "https://blog.x" }],
      ["an Origin alone, naming another host", { origin: "https://evil.example" }],
      ["an Origin that only contains this host", { origin: "https://x.evil.example" }],
      ['Origin "null"', { origin: "null" }],
      ["no Origin and no Sec-Fetch-Site", {}],
    ];
    for (const [what, headers] of refused) {
      it(`refuses ${what} with a 403 (which still lets a visitor in), saving nothing`, async () => {
        process.env.CHECKIN_SHEET_URL = "https://sheet";
        const res = await POST(req(good, headers));
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ ok: false });
        expect(fetchMock).not.toHaveBeenCalled();
      });
    }
  });
});
