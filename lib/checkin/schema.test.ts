import { describe, it, expect } from "vitest";
import {
  HONEYPOT_MAX,
  LINKEDIN_HANDLE_MAX,
  REFERRER_MAX,
  normalizeLinkedIn,
  normalizeReferrer,
  validateCheckin,
  validateField,
  isLikelyBot,
  type CheckinInput,
} from "./schema";

const base = { name: "  Priya  ", email: "priya+hire@x.co", linkedin: "", role: "founder", reason: "Hiring", source: "LinkedIn", honeypot: "", elapsedMs: 9000 };

/** The validated check-in, for tests that start from a good one. */
function valid(raw: unknown): CheckinInput {
  const r = validateCheckin(raw);
  if (!r.ok) throw new Error(`expected a valid check-in: ${JSON.stringify(r.errors)}`);
  return r.value;
}

const PROFILE = { url: "https://www.linkedin.com/in/priya-s" };

describe("normalizeLinkedIn", () => {
  it("handles empty and handle forms", () => {
    expect(normalizeLinkedIn("")).toEqual({ url: null });
    expect(normalizeLinkedIn("in/sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
    expect(normalizeLinkedIn("@sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
    expect(normalizeLinkedIn("https://linkedin.com/in/sarthak-parulekar/?utm=x")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
  });
  it("accepts a country's or the mobile LinkedIn host, stored as the www address", () => {
    for (const input of [
      "https://in.linkedin.com/in/priya-s",
      "https://m.linkedin.com/in/priya-s/",
      "https://uk.linkedin.com/in/priya-s?trk=x",
      "http://IN.LinkedIn.com/in/priya-s",
      "in.linkedin.com/in/priya-s",
      "m.linkedin.com/in/priya-s",
      "www.linkedin.com/in/priya-s",
      "linkedin.com/in/priya-s",
    ]) {
      expect(normalizeLinkedIn(input), input).toEqual(PROFILE);
    }
  });
  it("rejects other hosts and paths", () => {
    expect(normalizeLinkedIn("https://evil.com/in/x")).toHaveProperty("error");
    expect(normalizeLinkedIn("https://linkedin.com.evil.com/in/x")).toHaveProperty("error");
    expect(normalizeLinkedIn("https://linkedin.com/company/x")).toHaveProperty("error");
    expect(normalizeLinkedIn("https://in.linkedin.com/company/x")).toHaveProperty("error");
  });
  it("keeps look-alike hosts out", () => {
    for (const input of [
      "linkedin.com.evil.com",
      "linkedin.com.evil.com/in/x",
      "in.linkedin.com.evil.com/in/x",
      "https://in.linkedin.com.evil.com/in/x",
      "https://evillinkedin.com/in/x",
      "evillinkedin.com/in/x",
      "https://linkedin.com@evil.com/in/x",
      "https://www.linkedin.com.@evil.com/in/x",
      "https://linkedin.co/in/x",
      "https://linkedin.com.evil/in/x",
      "https://xn--linkedn-0ag.com/in/x",
      "https://linkedіn.com/in/x", // a Cyrillic і
      "https://evil.com/linkedin.com/in/x",
      "https://evil.com/?u=https://www.linkedin.com/in/x",
    ]) {
      expect(normalizeLinkedIn(input), input).toHaveProperty("error");
    }
  });
  it(`caps the handle at ${LINKEDIN_HANDLE_MAX} characters, as LinkedIn does`, () => {
    const longest = "a".repeat(LINKEDIN_HANDLE_MAX);
    expect(normalizeLinkedIn(longest)).toEqual({ url: `https://www.linkedin.com/in/${longest}` });
    expect(normalizeLinkedIn(`https://in.linkedin.com/in/${longest}`)).toEqual({ url: `https://www.linkedin.com/in/${longest}` });
    expect(normalizeLinkedIn(`${longest}a`)).toHaveProperty("error");
    expect(normalizeLinkedIn(`https://www.linkedin.com/in/${longest}a`)).toHaveProperty("error");
    // Counted in characters: an accented handle's %-escapes don't count against it.
    const accented = "é".repeat(LINKEDIN_HANDLE_MAX);
    expect(normalizeLinkedIn(`https://www.linkedin.com/in/${accented}`)).toHaveProperty("url");
  });
  it("caps the handle on the server too", () => {
    const long = `https://www.linkedin.com/in/${"a".repeat(LINKEDIN_HANDLE_MAX + 1)}`;
    expect(validateCheckin({ ...base, linkedin: long })).toMatchObject({ ok: false, errors: { linkedin: expect.any(String) } });
  });
  it("rejects handles that are dot segments, which the URL parser would erase", () => {
    // Accepted here, "/in/." parses back to "/in/" and the server's own check (a
    // re-parse of the stored URL) turns the whole check-in down.
    for (const h of [".", "..", "in/..", "@.", "%2e", "%2E%2e"]) {
      expect(normalizeLinkedIn(h)).toHaveProperty("error");
    }
    expect(normalizeLinkedIn("priya.s")).toEqual({ url: "https://www.linkedin.com/in/priya.s" });
  });
  it("only ever returns a URL that passes its own check again", () => {
    for (const h of ["priya", "priya.s", "a%2Fb", "@x_y-z", "https://www.linkedin.com/in/p%C3%A9"]) {
      const r = normalizeLinkedIn(h);
      if ("url" in r && r.url) expect(normalizeLinkedIn(r.url)).toEqual(r);
    }
  });
});

describe("validateField", () => {
  it("validates single fields", () => {
    expect(validateField("name", "  A ")).toEqual({ value: "A" });
    expect(validateField("name", "   ")).toHaveProperty("error");
    expect(validateField("email", "nope")).toHaveProperty("error");
    expect(validateField("role", "ceo")).toHaveProperty("error");
    expect(validateField("role", "engineer")).toEqual({ value: "engineer" });
    expect(validateField("linkedin", "")).toEqual({ value: null });
    expect(validateField("reason", "")).toHaveProperty("error");
    expect(validateField("source", "x".repeat(121))).toHaveProperty("error");
  });
});

describe("validateCheckin", () => {
  it("accepts and normalizes", () => {
    expect(validateCheckin(base)).toMatchObject({ ok: true, value: { name: "Priya", linkedin: null } });
    expect(validateCheckin({ ...base, name: "x".repeat(200) })).toMatchObject({ ok: true, value: { name: "x".repeat(80) } });
    expect(validateCheckin({ ...base, name: "Ana 🚀" })).toMatchObject({ ok: true });
  });
  it("rejects bad input", () => {
    expect(validateCheckin({ ...base, email: "nope" })).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
    expect(validateCheckin({ ...base, role: "ceo" })).toMatchObject({ ok: false, errors: { role: expect.any(String) } });
    expect(validateCheckin({ ...base, linkedin: "https://evil.com/in/x" })).toMatchObject({ ok: false, errors: { linkedin: expect.any(String) } });
    expect(validateCheckin(null)).toMatchObject({ ok: false });
    expect(validateCheckin("str")).toMatchObject({ ok: false });
  });
});

describe("normalizeReferrer", () => {
  it("keeps an http(s) referrer, as the URL parser writes it", () => {
    expect(normalizeReferrer("https://www.linkedin.com/")).toBe("https://www.linkedin.com/");
    expect(normalizeReferrer("  https://www.google.com  ")).toBe("https://www.google.com/");
    expect(normalizeReferrer("http://news.ycombinator.com/item?id=1")).toBe("http://news.ycombinator.com/item?id=1");
  });
  it("is empty for a direct visit", () => {
    expect(normalizeReferrer("")).toBe("");
    expect(normalizeReferrer("   ")).toBe("");
  });
  it("is empty when the field wasn't sent", () => {
    expect(normalizeReferrer(undefined)).toBe("");
    expect(normalizeReferrer(null)).toBe("");
  });
  it("cuts a long one to REFERRER_MAX rather than refusing it", () => {
    const long = `https://example.com/${"a".repeat(900)}`;
    const out = normalizeReferrer(long);
    expect(out).toHaveLength(REFERRER_MAX);
    expect(long.startsWith(out)).toBe(true);
  });
  it("stores anything that isn't an http(s) URL as empty", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,hi", "ftp://x.com/", "not a url", "=HYPERLINK(\"x\")", 42, {}, ["https://x.com"]]) {
      expect(normalizeReferrer(bad)).toBe("");
    }
    expect(normalizeReferrer(`https://example.com/${"a".repeat(5000)}`)).toBe("");
  });
});

describe("validateCheckin: referrer", () => {
  it("never fails a check-in over its referrer", () => {
    for (const referrer of ["javascript:alert(1)", "x".repeat(10_000), 7, "https://www.linkedin.com/"]) {
      expect(validateCheckin({ ...base, referrer })).toMatchObject({ ok: true });
    }
  });
  it("passes through what normalizeReferrer makes of it", () => {
    expect(validateCheckin({ ...base, referrer: "https://www.google.com/" })).toMatchObject({ ok: true, value: { referrer: "https://www.google.com/" } });
    expect(validateCheckin({ ...base, referrer: "" })).toMatchObject({ ok: true, value: { referrer: "" } });
    expect(validateCheckin(base)).toMatchObject({ ok: true, value: { referrer: "" } });
  });
});

describe("isLikelyBot", () => {
  it("flags honeypot and fast submits", () => {
    const v = valid(base);
    expect(isLikelyBot(v)).toBe(false);
    expect(isLikelyBot({ ...v, honeypot: "x" })).toBe(true);
    expect(isLikelyBot({ ...v, elapsedMs: 900 })).toBe(true);
  });
  it(`keeps no more than ${HONEYPOT_MAX} characters of the honeypot, and still flags it`, () => {
    const v = valid({ ...base, honeypot: "x".repeat(100_000) });
    expect(v.honeypot).toHaveLength(HONEYPOT_MAX);
    expect(isLikelyBot(v)).toBe(true);
    expect(valid({ ...base, honeypot: 42 }).honeypot).toBe("");
  });
});
