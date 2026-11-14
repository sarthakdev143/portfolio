import { ROLES, CHAPTER_ORDER, FLAGSHIP_IDS, byRole, chapterNo, chaptersFor, isFlagship, isFlipped, skillsModeFor } from "./roles";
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
test("numbers each chapter by its place in the role's path", () => {
  for (const r of [...ROLES.map((x) => x.id), null]) {
    chaptersFor(r).forEach((id, i) => expect(chapterNo(r, id)).toBe(String(i + 1).padStart(2, "0")));
  }
  expect(chapterNo(null, "origins")).toBe("01");
  expect(chapterNo("engineer", "index")).toBe("05");
});
test("flagships alternate sides along each path, whatever sits between them", () => {
  for (const r of ROLES) {
    const flags = chaptersFor(r.id).filter(isFlagship);
    expect(flags).toHaveLength(FLAGSHIP_IDS.length);
    expect(flags.map((id) => isFlipped(r.id, id))).toEqual([false, true, false, true]);
  }
  expect(isFlipped("founder", "downbeat")).toBe(true);
  expect(isFlipped(null, "8x")).toBe(true); // explorer: downbeat, 8x, oss-scout, doomscroller
  expect(isFlipped(null, "career")).toBe(false); // not a flagship
});
test("byRole asks once per role", () => {
  expect(byRole((r) => r.toUpperCase())).toEqual({ founder: "FOUNDER", recruiter: "RECRUITER", engineer: "ENGINEER", explorer: "EXPLORER" });
});
