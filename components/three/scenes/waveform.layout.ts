// The Downbeat ring's arithmetic, kept apart from three.js so it can be tested and so
// nothing here costs bundle weight. The ring is the song: its 128 bars run once round,
// start to finish, each standing as tall as the part of "Beyond the Hours" it covers.

export type Section = { start: number; end: number; label: string; energy: number };

/** public/audio/beyond-the-hours.beats.json: the song's beat map, trimmed to what the
 *  scene reads. */
export type BeatMap = { bpm: number; beats: number[]; downbeats: number[]; sections: Section[] };

/** Index of the last beat at or before `t`, or -1 before the first. */
function lastBeat(t: number, beats: readonly number[]): number {
    let lo = 0;
    let hi = beats.length - 1;
    let hit = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (beats[mid] <= t) {
            hit = mid;
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
    return hit;
}

/** How hard the latest beat is still ringing at `timeSec`: 1 exactly on a beat, then
 *  falling as exp(-elapsed / decay). 0 before the first beat. */
export function beatEnvelope(timeSec: number, beats: number[], decay = 0.18): number {
    const i = lastBeat(timeSec, beats);
    if (i < 0) return 0;
    return Math.exp(-(timeSec - beats[i]) / decay);
}

/** beatEnvelope on a steady clock, for when the song isn't playing: a beat every
 *  60/bpm seconds from 0 (`every` = 4 counts bars). 0 before the clock starts. */
export function gridEnvelope(timeSec: number, bpm: number, decay = 0.18, every = 1): number {
    if (timeSec < 0 || bpm <= 0) return 0;
    const period = (every * 60) / bpm;
    // The epsilon keeps a time that lands on a beat from reading as just before it.
    const k = Math.floor(timeSec / period + 1e-9);
    const since = Math.max(0, timeSec - k * period);
    return Math.exp(-since / decay);
}

export function songLength(sections: readonly Section[]): number {
    return sections.reduce((end, s) => Math.max(end, s.end), 0);
}

/** The energy of the section playing at `t`, 0 outside the song. */
export function sectionEnergyAt(t: number, sections: readonly Section[]): number {
    for (const s of sections) if (t >= s.start && t < s.end) return s.energy;
    return 0;
}

/** The bar of the ring that a moment of the song sits under (wrapping past the end). */
export function barAt(timeSec: number, count: number, length: number): number {
    if (length <= 0 || count <= 0) return 0;
    const t = ((timeSec % length) + length) % length;
    return Math.min(count - 1, Math.floor((t / length) * count));
}

/** Seconds a beat's ripple takes to travel from the needle's bar to bar `i`, either way
 *  round; it reaches the far side after `halfTurn`. */
export function rippleDelay(i: number, needle: number, count: number, halfTurn: number): number {
    const d = (((i - needle) % count) + count) % count;
    return (Math.min(d, count - d) / (count / 2)) * halfTurn;
}

/** A small seeded generator (mulberry32), so the ring is drawn the same every visit. */
function seeded(seed: number): () => number {
    let s = seed | 0;
    return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Smooth noise round a loop of `count` steps, with a new value every ~`period` steps. */
function loopNoise(count: number, period: number, rand: () => number): Float32Array {
    const n = Math.max(2, Math.round(count / period));
    const knots = Array.from({ length: n }, rand);
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const x = (i * n) / count;
        const k = Math.floor(x);
        const f = x - k;
        const s = (1 - Math.cos(Math.PI * f)) / 2;
        out[i] = knots[k % n] * (1 - s) + knots[(k + 1) % n] * s;
    }
    return out;
}

/**
 * Each bar's resting height in (0, 1]: the energy of the stretch of the song it covers
 * (the quietest section at 0.3, the loudest at 1, blended across section changes), with
 * a seeded waveform texture on top so it reads as sound, not as steps.
 */
export function ringProfile(count: number, sections: readonly Section[], seed = 128): Float32Array {
    const length = songLength(sections);
    const energies = sections.map((s) => s.energy);
    const lo = Math.min(...energies);
    const hi = Math.max(...energies);
    const norm = (e: number) => (hi > lo ? 0.3 + (0.7 * (e - lo)) / (hi - lo) : 0.65);

    const level = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const t = ((i + 0.5) / count) * length;
        level[i] = norm(sectionEnergyAt(t, sections) || lo);
    }

    const rand = seeded(seed);
    const broad = loopNoise(count, 9, rand);
    const fine = loopNoise(count, 2.5, rand);
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        // A five-bar blur so a section change ramps rather than steps.
        let sum = 0;
        for (let d = -2; d <= 2; d++) sum += level[(i + d + count) % count];
        const e = sum / 5;
        // Sound is spiky bar to bar: the per-bar jitter is what makes the ring's edge
        // read as a waveform once it's screened into dots.
        const texture = 0.36 + 0.22 * broad[i] + 0.16 * fine[i] + 0.26 * rand();
        out[i] = Math.min(1, Math.max(0.06, e * texture));
    }
    return out;
}
