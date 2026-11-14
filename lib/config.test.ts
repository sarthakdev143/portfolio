import { PROJECTS, BIRTH } from "./config";
// 8x is an experience entry (EXPERIENCE_DATA[0]), not a project, so PROJECTS holds three flagships.
test("flagship projects", () =>
  expect(PROJECTS.filter(p => p.tier === "flagship").map(p => p.slug)).toEqual(["downbeat","doomscroller","oss-scout"]));
test("index holds the seven others", () =>
  expect(PROJECTS.filter(p => p.tier === "index").map(p => p.slug).sort()).toEqual(
    ["pdf-encryption-research","seekcode","sentinel-c2","shadow","toofan-express","wingman","yt-automation-factory"]));
test("ten projects in total", () => expect(PROJECTS).toHaveLength(10));
test("birth stores year and month only", () => expect(Object.keys(BIRTH).sort()).toEqual(["month","year"]));
