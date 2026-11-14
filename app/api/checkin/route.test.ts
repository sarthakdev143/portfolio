import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const good = { name: "Priya", email: "p@x.co", linkedin: "", role: "founder", reason: "Hiring", source: "LinkedIn", honeypot: "", elapsedMs: 9000 };
const req = (body: unknown) => new Request("http://x/api/checkin", { method: "POST", body: JSON.stringify(body), headers: { "x-vercel-ip-country": "IN", "user-agent": "UA" } });

describe("POST /api/checkin", () => {
  const fetchMock = vi.fn(async () => new Response("ok"));
  beforeEach(() => { fetchMock.mockClear(); vi.stubGlobal("fetch", fetchMock); delete process.env.CHECKIN_SHEET_URL; });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.CHECKIN_SHEET_URL; });

  it("accepts valid input with no sheet url", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("forwards when url set", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    expect((await POST(req(good))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("400 on invalid email", async () => {
    const res = await POST(req({ ...good, email: "bad" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
  });
  it("400 on malformed json", async () => {
    const res = await POST(new Request("http://x/api/checkin", { method: "POST", body: "{nope" }));
    expect(res.status).toBe(400);
  });
  it("returns 200 and logs when the sheet fetch rejects", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    fetchMock.mockImplementationOnce(async () => { throw new Error("down"); });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it("returns 200 and logs when the sheet returns 500", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    fetchMock.mockImplementationOnce(async () => new Response("no", { status: 500 }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it("too-fast submit returns 200 without forwarding", async () => {
    process.env.CHECKIN_SHEET_URL = "https://sheet";
    const res = await POST(req({ ...good, elapsedMs: 1000 }));
    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  describe("referrer", () => {
    // The row the sheet received, from the mocked fetch's body.
    const sent = () => JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    const withReferer = (body: unknown) =>
      new Request("http://x/api/checkin", { method: "POST", body: JSON.stringify(body), headers: { referer: "https://sarthak.dev/?utm_source=x", "user-agent": "UA" } });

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
    it("falls back to the Referer header only when the field is missing", async () => {
      process.env.CHECKIN_SHEET_URL = "https://sheet";
      await POST(withReferer(good));
      expect(sent().referrer).toBe("https://sarthak.dev/?utm_source=x");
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
});
