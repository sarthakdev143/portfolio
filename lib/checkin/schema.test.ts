import { describe, it, expect } from "vitest";
import { normalizeLinkedIn, validateCheckin, validateField, isLikelyBot } from "./schema";

const base = { name: "  Priya  ", email: "priya+hire@x.co", linkedin: "", role: "founder", reason: "Hiring", source: "LinkedIn", honeypot: "", elapsedMs: 9000 };

describe("normalizeLinkedIn", () => {
  it("handles empty and handle forms", () => {
    expect(normalizeLinkedIn("")).toEqual({ url: null });
    expect(normalizeLinkedIn("in/sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
    expect(normalizeLinkedIn("@sarthak-parulekar")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
    expect(normalizeLinkedIn("https://linkedin.com/in/sarthak-parulekar/?utm=x")).toEqual({ url: "https://www.linkedin.com/in/sarthak-parulekar" });
  });
  it("rejects other hosts and paths", () => {
    expect(normalizeLinkedIn("https://evil.com/in/x")).toHaveProperty("error");
    expect(normalizeLinkedIn("https://linkedin.com.evil.com/in/x")).toHaveProperty("error");
    expect(normalizeLinkedIn("https://linkedin.com/company/x")).toHaveProperty("error");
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

describe("isLikelyBot", () => {
  it("flags honeypot and fast submits", () => {
    const v = (validateCheckin(base) as any).value;
    expect(isLikelyBot(v)).toBe(false);
    expect(isLikelyBot({ ...v, honeypot: "x" })).toBe(true);
    expect(isLikelyBot({ ...v, elapsedMs: 900 })).toBe(true);
  });
});
