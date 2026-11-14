import { describe, it, expect } from "vitest";
import { checkinReducer, initialCheckin } from "./flow";

describe("checkinReducer", () => {
  it("walks the happy path with errors and back", () => {
    let s = checkinReducer(initialCheckin, { type: "answer", value: "Priya" }); expect(s.step).toBe("email");
    s = checkinReducer(s, { type: "answer", value: "bad" }); expect(s.step).toBe("email"); expect(s.error).not.toBeNull();
    s = checkinReducer(s, { type: "answer", value: "p@x.co" }); expect(s.step).toBe("linkedin"); expect(s.error).toBeNull();
    s = checkinReducer(s, { type: "skip" }); expect(s.step).toBe("role"); expect(s.answers.linkedin).toBeNull();
    s = checkinReducer(s, { type: "back" }); expect(s.step).toBe("linkedin");
    s = checkinReducer(s, { type: "skip" });
    s = checkinReducer(s, { type: "answer", value: "ceo" }); expect(s.step).toBe("role");
    s = checkinReducer(s, { type: "answer", value: "founder" }); expect(s.step).toBe("reason");
    s = checkinReducer(s, { type: "skip" }); expect(s.step).toBe("reason");
    s = checkinReducer(s, { type: "answer", value: "Hiring" }); expect(s.step).toBe("source");
    s = checkinReducer(s, { type: "answer", value: "LinkedIn" }); expect(s.step).toBe("submitting");
    s = checkinReducer(s, { type: "failed", message: "boom" }); expect(s.step).toBe("source"); expect(s.error).toBe("boom");
    s = checkinReducer(s, { type: "answer", value: "LinkedIn" });
    s = checkinReducer(s, { type: "submitted" }); expect(s.step).toBe("done");
  });
  it("a failed submit that names a field goes back to that question, answers kept", () => {
    const at = { step: "submitting" as const, answers: { name: "Priya", linkedin: "https://www.linkedin.com/in/p", source: "GitHub" }, error: null };
    const s = checkinReducer(at, { type: "failed", message: "That doesn't look like a LinkedIn profile.", field: "linkedin" });
    expect(s).toEqual({ ...at, step: "linkedin", error: "That doesn't look like a LinkedIn profile." });
    expect(checkinReducer(at, { type: "failed", message: "boom" }).step).toBe("source");
  });
  it("name is not skippable and back at name stays", () => {
    expect(checkinReducer({ ...initialCheckin, step: "name" }, { type: "skip" }).step).toBe("name");
    expect(checkinReducer(initialCheckin, { type: "back" }).step).toBe("name");
  });
});
