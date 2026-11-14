import { describe, expect, it } from "vitest";
import {
    barAt,
    beatEnvelope,
    gridEnvelope,
    ringProfile,
    rippleDelay,
    sectionEnergyAt,
    songLength,
    type Section,
} from "./waveform.layout";

// The real map's opening (public/audio/beyond-the-hours.beats.json): first beats and
// the eight sections of "Beyond the Hours".
const SECTIONS: Section[] = [
    { start: 0, end: 19.48, label: "intro", energy: 0.291 },
    { start: 19.48, end: 31.02, label: "verse", energy: 0.543 },
    { start: 31.02, end: 65.53, label: "verse", energy: 0.438 },
    { start: 65.53, end: 95.9, label: "drop", energy: 0.588 },
    { start: 95.9, end: 126.08, label: "verse", energy: 0.577 },
    { start: 126.08, end: 155.92, label: "build", energy: 0.418 },
    { start: 155.92, end: 185.53, label: "chorus", energy: 0.686 },
    { start: 185.53, end: 209.88, label: "chorus", energy: 0.648 },
];

describe("beatEnvelope", () => {
    it("is 1 exactly on a beat", () => {
        expect(beatEnvelope(0.755, [0.285, 0.755])).toBeCloseTo(1, 5);
        expect(beatEnvelope(0.285, [0.285, 0.755])).toBeCloseTo(1, 5);
    });

    it("decays exponentially after the beat", () => {
        expect(beatEnvelope(0.755 + 0.18, [0.285, 0.755])).toBeCloseTo(Math.exp(-1), 2);
        expect(beatEnvelope(0.285 + 0.36, [0.285, 0.755])).toBeCloseTo(Math.exp(-2), 2);
    });

    it("is 0 before the first beat", () => {
        expect(beatEnvelope(0.1, [0.285])).toBe(0);
        expect(beatEnvelope(5, [])).toBe(0);
    });

    it("takes the decay as a time constant", () => {
        expect(beatEnvelope(1.1, [1], 0.1)).toBeCloseTo(Math.exp(-1), 5);
    });

    it("follows the latest beat in a long map", () => {
        const beats = Array.from({ length: 444 }, (_, i) => 0.285 + i * 0.46875);
        expect(beatEnvelope(beats[300], beats)).toBeCloseTo(1, 5);
        expect(beatEnvelope(beats[300] + 0.18, beats)).toBeCloseTo(Math.exp(-1), 5);
    });
});

describe("gridEnvelope (the silent 128 BPM clock)", () => {
    it("hits 1 on every beat of the grid", () => {
        const beat = 60 / 128;
        expect(gridEnvelope(0, 128)).toBeCloseTo(1, 5);
        expect(gridEnvelope(beat, 128)).toBeCloseTo(1, 5);
        expect(gridEnvelope(beat * 17, 128)).toBeCloseTo(1, 5);
    });

    it("decays between beats like beatEnvelope", () => {
        expect(gridEnvelope(0.18, 128)).toBeCloseTo(Math.exp(-1), 5);
    });

    it("can count bars instead of beats", () => {
        const bar = (4 * 60) / 128;
        expect(gridEnvelope(bar, 128, 0.18, 4)).toBeCloseTo(1, 5);
        expect(gridEnvelope(60 / 128, 128, 0.18, 4)).toBeLessThan(0.1);
    });

    it("is 0 before the clock starts", () => {
        expect(gridEnvelope(-0.05, 128)).toBe(0);
    });
});

describe("song structure", () => {
    it("the song runs to the last section's end", () => {
        expect(songLength(SECTIONS)).toBeCloseTo(209.88, 5);
        expect(songLength([])).toBe(0);
    });

    it("reads the energy of the section playing", () => {
        expect(sectionEnergyAt(5, SECTIONS)).toBeCloseTo(0.291, 5);
        expect(sectionEnergyAt(170, SECTIONS)).toBeCloseTo(0.686, 5);
        expect(sectionEnergyAt(500, SECTIONS)).toBe(0);
    });

    it("finds the bar of the ring a moment of the song sits under", () => {
        expect(barAt(0, 128, 209.88)).toBe(0);
        expect(barAt(209.88 / 2, 128, 209.88)).toBe(64);
        expect(barAt(209.87, 128, 209.88)).toBe(127);
        expect(barAt(209.88 + 1, 128, 209.88)).toBe(0);
    });
});

describe("ringProfile", () => {
    it("gives every bar a resting height in (0, 1]", () => {
        const p = ringProfile(128, SECTIONS);
        expect(p).toHaveLength(128);
        for (const v of p) {
            expect(v).toBeGreaterThan(0);
            expect(v).toBeLessThanOrEqual(1);
        }
    });

    it("is the same every time (seeded)", () => {
        expect(Array.from(ringProfile(128, SECTIONS))).toEqual(Array.from(ringProfile(128, SECTIONS)));
    });

    it("traces the song: the chorus stands taller than the intro", () => {
        const p = ringProfile(128, SECTIONS);
        const mean = (from: number, to: number) => {
            const a = Math.floor((from / 209.88) * 128);
            const b = Math.floor((to / 209.88) * 128);
            let s = 0;
            for (let i = a; i < b; i++) s += p[i];
            return s / (b - a);
        };
        expect(mean(160, 185)).toBeGreaterThan(mean(0, 19) + 0.15);
    });
});

describe("rippleDelay", () => {
    it("is 0 under the needle and grows both ways round the ring", () => {
        expect(rippleDelay(10, 10, 128, 0.5)).toBe(0);
        expect(rippleDelay(11, 10, 128, 0.5)).toBeCloseTo(rippleDelay(9, 10, 128, 0.5), 10);
        expect(rippleDelay(20, 10, 128, 0.5)).toBeGreaterThan(rippleDelay(11, 10, 128, 0.5));
    });

    it("takes `halfTurn` seconds to reach the far side, wrapping round", () => {
        expect(rippleDelay(74, 10, 128, 0.5)).toBeCloseTo(0.5, 10);
        expect(rippleDelay(127, 0, 128, 0.5)).toBeCloseTo(rippleDelay(1, 0, 128, 0.5), 10);
    });
});
