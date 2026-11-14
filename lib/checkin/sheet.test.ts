import { describe, it, expect } from "vitest";
import { buildSheetRow, forwardToSheet } from "./sheet";

const v = { name: "A", email: "a@x.co", linkedin: null, role: "founder" as const, reason: "r", source: "s", honeypot: "", elapsedMs: 9000, referrer: null };
const row = buildSheetRow(v, { at: new Date("2026-11-14T10:00:00Z"), country: "IN", referrer: null, userAgent: "UA" });

describe("sheet", () => {
  it("builds a row", () => {
    expect(row).toMatchObject({ timestamp: "2026-11-14T10:00:00.000Z", country: "IN", referrer: "", linkedin: "", userAgent: "UA" });
  });
  it("forwards", async () => {
    expect(await forwardToSheet(row, undefined)).toBe("skipped");
    expect(await forwardToSheet(row, "https://s", async () => new Response("ok"))).toBe("sent");
    expect(await forwardToSheet(row, "https://s", async () => new Response("no", { status: 500 }))).toBe("failed");
    expect(await forwardToSheet(row, "https://s", async () => { throw new Error("down"); })).toBe("failed");
    expect(await forwardToSheet(row, "https://s", (() => new Promise(() => {})) as any, 50)).toBe("failed");
  });
});
