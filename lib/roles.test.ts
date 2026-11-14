import { ROLES, CHAPTER_ORDER, chaptersFor, skillsModeFor } from "./roles";
const ALL = ["8x","downbeat","oss-scout","doomscroller","career","origins","index"];
test("labels", () => expect(ROLES.map(r => r.label)).toEqual(["Founder","Recruiter / Hiring","Engineer","Just exploring"]));
test("every role sees every chapter exactly once", () => {
  for (const r of ROLES) expect([...chaptersFor(r.id)].sort()).toEqual([...ALL].sort());
});
test("orders from the spec table", () => {
  expect(CHAPTER_ORDER.founder).toEqual(["8x","downbeat","doomscroller","oss-scout","career","origins","index"]);
  expect(CHAPTER_ORDER.recruiter).toEqual(["career","8x","downbeat","oss-scout","doomscroller","origins","index"]);
  expect(CHAPTER_ORDER.engineer).toEqual(["downbeat","8x","oss-scout","doomscroller","index","career","origins"]);
  expect(CHAPTER_ORDER.explorer).toEqual(["origins","downbeat","8x","oss-scout","doomscroller","career","index"]);
});
test("null role falls back to explorer", () => expect(chaptersFor(null)).toEqual(CHAPTER_ORDER.explorer));
test("skills modes", () => {
  expect(skillsModeFor("recruiter")).toBe("full");
  expect(skillsModeFor("engineer")).toBe("inline");
  expect(skillsModeFor("founder")).toBe("compact");
  expect(skillsModeFor(null)).toBe("compact");
});
