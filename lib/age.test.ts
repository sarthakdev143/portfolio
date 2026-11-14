import { expect, test } from "vitest";
import { ageOn } from "./age";
test("before May of a year", () => expect(ageOn(new Date(2026, 3, 30))).toBe(17));
test("from May of a year", () => expect(ageOn(new Date(2026, 4, 1))).toBe(18));
test("Nov 2026", () => expect(ageOn(new Date(2026, 10, 14))).toBe(18));
test("Oct 2025 (RavWolf start)", () => expect(ageOn(new Date(2025, 9, 1))).toBe(17));
