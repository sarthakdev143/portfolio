import { describe, it, expect } from "vitest";
import { loadVisitor, saveVisitor } from "./visitor";

const mem = (v: string | null) => ({ getItem: () => v });

describe("visitor", () => {
  it("loads safely", () => {
    expect(loadVisitor(null)).toBeNull();
    expect(loadVisitor(mem(null))).toBeNull();
    expect(loadVisitor(mem("{not json"))).toBeNull();
    expect(loadVisitor(mem(JSON.stringify({ name: "A", role: "ceo", at: "x" })))).toBeNull();
    expect(loadVisitor(mem(JSON.stringify({ name: "A", role: "engineer", at: "2026-11-14" })))).toEqual({ name: "A", role: "engineer", at: "2026-11-14" });
  });
  it("saves without throwing", () => {
    expect(() => saveVisitor({ setItem: () => { throw new Error("quota"); } }, { name: "A", role: "founder", at: "t" })).not.toThrow();
    expect(() => saveVisitor(null, { name: "A", role: "founder", at: "t" })).not.toThrow();
    let saved: string[] = [];
    saveVisitor({ setItem: (k, val) => { saved = [k, val]; } }, { name: "A", role: "founder", at: "t" });
    expect(saved[0]).toBe("sp.visitor.v1");
  });
});
