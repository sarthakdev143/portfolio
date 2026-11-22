import { describe, expect, test } from "vitest";
import { PROJECTS, BIRTH, EIGHTX_DIAGRAM } from "./config";
import { boxes, expectBoxesOnSheet, expectLabelsFit, expectNoOverlap, expectTextClear } from "./schematic.house";
import { layoutDiagram, type BoxMark } from "./schematic";
// 8x is an experience entry (EXPERIENCE_DATA[0]), not a project, so PROJECTS holds three flagships.
test("flagship projects", () =>
  expect(PROJECTS.filter(p => p.tier === "flagship").map(p => p.slug)).toEqual(["downbeat","doomscroller","oss-scout"]));
test("index holds the seven others", () =>
  expect(PROJECTS.filter(p => p.tier === "index").map(p => p.slug).sort()).toEqual(
    ["pdf-encryption-research","seekcode","sentinel-c2","shadow","toofan-express","wingman","yt-automation-factory"]));
test("ten projects in total", () => expect(PROJECTS).toHaveLength(10));
test("birth stores year and month only", () => expect(Object.keys(BIRTH).sort()).toEqual(["month","year"]));

// The index rows' copy (facts.md, "Index projects").
const index = PROJECTS.filter(p => p.tier === "index");
const bySlug = (slug: string) => PROJECTS.find(p => p.slug === slug)!;
test("every index row has a stack and a link to the code", () => {
  for (const p of index) {
    expect(p.tech.length).toBeGreaterThan(0);
    expect(p.link).toMatch(/^https:\/\/github\.com\//);
  }
});
test("WingMan leads with 'real-time AI assistant', never the screen-share pitch", () => {
  expect(bySlug("wingman").hook).toMatch(/^A real-time AI assistant\b/);
  for (const p of index)
    for (const text of [p.tagline, p.hook, p.desc]) expect(text).not.toMatch(/screen.?share|invisible|undetectable/i);
});
test("PDF research: three bugs, a medium-severity self-assessed ReportLab bug, never a confidentiality one", () => {
  const pdf = bySlug("pdf-encryption-research");
  expect(pdf.tagline).not.toMatch(/\bONE BUG\b/);
  expect(pdf.hook).toContain("About 7,000 probes across six PDF engines, three bugs found.");
  expect(pdf.hook).toContain("medium-severity (self-assessed) ReportLab AES-256 bug");
  expect(pdf.hook).toContain("MuPDF, pypdf and pdfminer");
  for (const p of index)
    for (const text of [p.tagline, p.hook, p.desc, p.diagram.caption]) expect(text).not.toMatch(/confidential/i);
});
test("SentinelC2 is framed as authorised testing", () =>
  expect(bySlug("sentinel-c2").hook).toMatch(/authorised testing/));

describe("EIGHTX_DIAGRAM", () => {
  test("is a six-node graph", () => {
    expect(EIGHTX_DIAGRAM.kind).toBe("graph");
    expect("nodes" in EIGHTX_DIAGRAM && EIGHTX_DIAGRAM.nodes.length).toBe(6);
  });

  test("lays out without overlapping boxes", () => {
    const bs = layoutDiagram(EIGHTX_DIAGRAM).marks.filter((m) => m.kind === "box");
    expect(bs.length).toBe(6);
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i] as BoxMark, b = bs[j] as BoxMark;
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
  });

  test("is not a PROJECTS entry, so the work index is unchanged", () => {
    expect(PROJECTS.some((p) => p.slug === "8x")).toBe(false);
  });

  // 8x is not a PROJECTS entry, so lib/schematic.test.ts never holds its drawing
  // to the site's rules. These are the same four, over the same call shape.
  test("every box, and its offset plate, is on the sheet", () => {
    expectBoxesOnSheet(EIGHTX_DIAGRAM);
  });

  test("every label and sub fits inside its box", () => {
    expectLabelsFit(EIGHTX_DIAGRAM);
  });

  test("no two boxes overlap", () => {
    expectNoOverlap(boxes(EIGHTX_DIAGRAM));
  });

  test("loose text stays on the sheet and clear of its neighbours", () => {
    expectTextClear(EIGHTX_DIAGRAM);
  });
});
