import { describe, expect, it } from "vitest";
import { holdFor, readingSection } from "./roleSwitch";
import type { ChapterId } from "./roles";

const FROM: ChapterId[] = ["origins", "downbeat", "8x", "oss-scout", "doomscroller", "career", "index"];
const TO: ChapterId[] = ["8x", "downbeat", "doomscroller", "oss-scout", "career", "origins", "index"];
const HEADER = 65;

describe("readingSection", () => {
    const boxes = [
        { id: "origins", top: -900 },
        { id: "downbeat", top: 120 },
        { id: "8x", top: 1400 },
    ];

    it("is the last section whose top has passed the reading line", () => {
        expect(readingSection(boxes, 300)).toEqual({ id: "downbeat", top: 120 });
        expect(readingSection(boxes, 100)).toEqual({ id: "origins", top: -900 });
    });

    it("is nothing while the reader is still above the first section", () => {
        expect(readingSection([{ id: "origins", top: 500 }], 300)).toBeNull();
        expect(readingSection([], 300)).toBeNull();
    });
});

describe("holdFor", () => {
    it("holds nothing in the opening, where the switch moves nothing above the reader", () => {
        expect(holdFor(null, FROM, TO, HEADER)).toBeNull();
    });

    it("keeps a chapter read mid-path exactly where it is", () => {
        expect(holdFor({ id: "8x", top: -340 }, FROM, TO, HEADER)).toEqual({ id: "8x", top: -340 });
    });

    it("keeps the sections after the path (skills, contact) where they are", () => {
        expect(holdFor({ id: "contact", top: 10 }, FROM, TO, HEADER)).toEqual({ id: "contact", top: 10 });
    });

    it("starts the new path from its top for a reader still in the first chapter", () => {
        expect(holdFor({ id: "origins", top: -2400 }, FROM, TO, HEADER)).toEqual({ id: "8x", top: HEADER });
    });

    it("puts the new first chapter where the old one was, if its top is still on screen", () => {
        expect(holdFor({ id: "origins", top: 180 }, FROM, TO, HEADER)).toEqual({ id: "8x", top: 180 });
    });

    it("keeps the reader's place when the first chapter doesn't change", () => {
        expect(holdFor({ id: "origins", top: -2400 }, FROM, FROM, HEADER)).toEqual({ id: "origins", top: -2400 });
    });
});
