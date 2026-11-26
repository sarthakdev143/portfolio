import { expect, test } from "vitest";
import { FLAGSHIP_IDS, ROLES } from "./roles";
import { CASE_STUDIES } from "./caseStudies";

test("the visitor log's roles, in order", () =>
    expect(ROLES.map((r) => r.label)).toEqual(["Founder", "Recruiter / Hiring", "Engineer", "Just exploring"]));

test("every flagship has exactly one case study", () =>
    expect(CASE_STUDIES.map((c) => c.slug).sort()).toEqual([...FLAGSHIP_IDS].sort()));
