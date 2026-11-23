// components/morph/arch.ts
// The architecture as a particle field: a project's `Diagram`, laid out by
// lib/schematic, becomes a swarm — the boxes are dense clouds of structure,
// the wires are streams of flow between them.
//
// Pure: no DOM, no WebGL, no Math.random, no clock. Every random number comes
// from `seeded(seed)`, and the seed comes from the project's slug, so the same
// project draws the same field in every slot and every role.

import { sampleWire, VIEW, type BoxMark, type Diagram, type Layout, type Pt, type WireGeom, type WireMark } from "@/lib/schematic";
import { seeded, type Shape } from "./shapes";

/** World units per layout unit: the 360-unit sheet is 3.6 world units wide. */
export const ARCH_SCALE = 0.01;
/** The sheet's width in world units (360 layout units). */
export const ARCH_WIDTH = 3.6;
/** The sheet's height in world units (210 layout units). */
export const ARCH_HEIGHT = 2.1;

/** The sheet's centre, in layout units: a point's world position is measured from it. */
const CENTRE_X = 180;
const CENTRE_Y = 105;

/** How deep a box's cloud is, in world units: the field has depth, not just a decal. */
const BOX_DEPTH = 0.12;
/** How deep a wire's stream is, in world units. */
const WIRE_DEPTH = 0.05;
/** How far either side of its curve a wire's stream spreads, in layout units. */
const WIRE_THICKNESS = 2;
/**
 * The width a wire's stream is drawn at, in layout units: the curve is jittered
 * by ±WIRE_THICKNESS across it, so the band the stream covers is this wide.
 *
 * A wire's share of the field is proportional to the area it is drawn over —
 * its length times this width — which is the same measure a box's share is
 * (its footprint's area). Weighing a wire by its length alone would compare a
 * one-dimensional quantity with a two-dimensional one, and the flow would come
 * out sparser than the structure by exactly this factor, for every diagram.
 */
export const ARCH_STROKE = 2 * WIRE_THICKNESS;
/** How far either side of a particle the curve's tangent is looked for, in curve fractions. */
const TANGENT_STEP = 0.002;
/** How finely a wire is measured to find its length. */
const LENGTH_STEPS = 64;
/** How close a point must be to a box's edge to count as meeting it, in layout units. */
const EDGE_EPS = 0.5;

/**
 * The seed a project draws its field with: FNV-1a over the slug.
 *
 * The seed comes from the slug and never from the slot, so the same project
 * draws the same field wherever it appears — in the work index, in its own
 * chapter, in the close.
 */
export function seedFor(slug: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < slug.length; i++) {
        h ^= slug.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

// ── The sheet ───────────────────────────────────────────────────────────────

/**
 * A layout point's world x. The sheet's centre is the origin.
 *
 * The sheet is the field's boundary: a point that would leave it is pulled back
 * to the edge, so no phone can crop the field. Every mark the layout draws is
 * already inside the sheet, so the pull-back never fires — the test that holds
 * every project clear of the edge is what proves it.
 */
function worldX(x: number): number {
    return (Math.min(Math.max(x, 0), VIEW.w) - CENTRE_X) * ARCH_SCALE;
}

/** A layout point's world y: the sheet's centre is the origin, and y grows upward. */
function worldY(y: number): number {
    return (CENTRE_Y - Math.min(Math.max(y, 0), VIEW.h)) * ARCH_SCALE;
}

// ── Reading the layout ──────────────────────────────────────────────────────

/** The boxes of a layout: the diagram's components, where they sit. */
function boxesOf(layout: Layout): BoxMark[] {
    return layout.marks.filter((m): m is BoxMark => m.kind === "box");
}

/** The wires of a layout: the diagram's connections, and where they run. */
function wiresOf(layout: Layout): WireMark[] {
    return layout.marks.filter((m): m is WireMark => m.kind === "wire");
}

/** Is the point on the edge of the box? The layout's wires meet boxes on their edges. */
function onEdge(b: BoxMark, p: Pt): boolean {
    const [x, y] = p;
    const inX = x >= b.x - EDGE_EPS && x <= b.x + b.w + EDGE_EPS;
    const inY = y >= b.y - EDGE_EPS && y <= b.y + b.h + EDGE_EPS;
    const side = Math.abs(x - b.x) <= EDGE_EPS || Math.abs(x - (b.x + b.w)) <= EDGE_EPS;
    const cap = Math.abs(y - b.y) <= EDGE_EPS || Math.abs(y - (b.y + b.h)) <= EDGE_EPS;
    return (side && inY) || (cap && inX);
}

/**
 * Does the wire meet a box? A wire that meets the architecture is carrying
 * something; a wire that meets nothing is an annotation (the channel's
 * direction arrows, a stack's "×N" bracket).
 */
function meetsBox(w: WireMark, boxes: BoxMark[]): boolean {
    const from = sampleWire(w.geom, 0);
    const to = sampleWire(w.geom, 1);
    return boxes.some((b) => onEdge(b, from) || onEdge(b, to));
}

/** A wire's length, walked along its curve. */
function wireLength(g: WireGeom): number {
    let len = 0;
    let prev = sampleWire(g, 0);
    for (let i = 1; i <= LENGTH_STEPS; i++) {
        const p = sampleWire(g, i / LENGTH_STEPS);
        len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
        prev = p;
    }
    return len;
}

/**
 * The direction of the curve at `t`, from the points either side of it.
 *
 * `sampleWire` clamps a `t` outside [0, 1] to the wire's ends, so the two
 * samples either side of an end still straddle it: at the start, the "before"
 * point is the start itself and the "after" point is ahead of it, and at the
 * end the other way round. A wire with no length has no direction, and its
 * particles sit on it.
 */
function tangentAt(g: WireGeom, t: number): Pt {
    const before = sampleWire(g, t - TANGENT_STEP);
    const after = sampleWire(g, t + TANGENT_STEP);
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const len = Math.hypot(dx, dy);
    return len > 0 ? [dx / len, dy / len] : [0, 0];
}

// ── The allocation ──────────────────────────────────────────────────────────

/**
 * Split `n` between the parts in proportion to their weights, and give every
 * part at least one particle when `n` allows it.
 *
 * The rounding is the largest-remainder method: every part gets its share
 * rounded down, and the particles left over go to the parts the rounding cut
 * hardest, so the split always comes to exactly `n`.
 */
function split(weights: number[], n: number): number[] {
    const parts = weights.length;
    if (parts === 0) return [];
    const counts = new Array<number>(parts).fill(0);
    const total = weights.reduce((s, w) => s + w, 0);
    if (total > 0) {
        const exact = weights.map((w) => (w / total) * n);
        for (let i = 0; i < parts; i++) counts[i] = Math.floor(exact[i]);
        let left = n - counts.reduce((s, c) => s + c, 0);
        const order = exact
            .map((e, i) => ({ i, frac: e - counts[i] }))
            .sort((a, b) => b.frac - a.frac || a.i - b.i);
        for (let k = 0; left > 0; k++, left--) counts[order[k % parts].i] += 1;
    } else {
        // Nothing to weigh: every part gets an equal share.
        for (let i = 0; i < parts; i++) counts[i] = Math.floor(n / parts);
        let left = n - counts.reduce((s, c) => s + c, 0);
        for (let i = 0; left > 0; i = (i + 1) % parts, left--) counts[i] += 1;
    }
    // Every part gets at least one particle when `n` allows: with `n` particles
    // for `parts` parts, there is always one to spare.
    if (n >= parts) {
        for (let i = 0; i < parts; i++) {
            if (counts[i] > 0) continue;
            let donor = 0;
            for (let j = 1; j < parts; j++) if (counts[j] > counts[donor]) donor = j;
            counts[donor] -= 1;
            counts[i] += 1;
        }
    }
    return counts;
}

// ── The field ───────────────────────────────────────────────────────────────

type Part = { weight: number; box: BoxMark } | { weight: number; wire: WireMark };

/**
 * A diagram as a field of particles.
 *
 * The boxes are dense clouds filling their footprints; the wires are streams
 * running along their curves. A box takes a share of `n` proportional to the
 * area of its footprint, and a wire a share proportional to the area it is
 * drawn over — its length times the width the stream is drawn at — so a
 * stream's density matches the density of the cloud it runs through.
 *
 * Ink is structural: 0 for a particle in a box (blue), 1 for a particle on a
 * wire (orange). Nothing spins.
 */
export function archShape(n: number, d: Diagram, layout: Layout, seed: number): Shape {
    const boxes = boxesOf(layout);
    const wires = wiresOf(layout);
    // Flow is what is attached to the architecture: a wire that meets a box is
    // carrying something between two places. A drawing with fewer than two
    // boxes has nothing to flow between, so its field is all structure.
    //
    // `d` is the diagram the layout was drawn from. The layout carries every
    // mark the field needs, so the diagram is not read here; it stays in the
    // signature because that is the call Task 6 makes.
    const flow = boxes.length < 2 ? [] : wires.filter((w) => meetsBox(w, boxes));

    const parts: Part[] = [
        ...boxes.map((b) => ({ weight: b.w * b.h, box: b })),
        ...flow.map((w) => ({ weight: wireLength(w.geom) * ARCH_STROKE, wire: w })),
    ];
    const counts = split(
        parts.map((p) => p.weight),
        n,
    );

    const pos = new Float32Array(n * 3);
    const ink = new Float32Array(n);
    const spin = new Float32Array(n);
    const r = seeded(seed);
    let i = 0;
    for (const [k, part] of parts.entries()) {
        const count = counts[k];
        if ("box" in part) {
            const b = part.box;
            for (let c = 0; c < count && i < n; c++, i++) {
                pos[i * 3] = worldX(b.x + r() * b.w);
                pos[i * 3 + 1] = worldY(b.y + r() * b.h);
                pos[i * 3 + 2] = (r() - 0.5) * 2 * BOX_DEPTH;
                ink[i] = 0;
            }
        } else {
            const w = part.wire;
            for (let c = 0; c < count && i < n; c++, i++) {
                const t = r();
                const p = sampleWire(w.geom, t);
                // The jitter runs across the wire, not along the axes: a pen of
                // constant width draws a constant-width line whatever angle it
                // is drawn at. An axis-aligned jitter would spread the stream
                // over a band up to √2 wider than the stroke on a diagonal.
                const [tx, ty] = tangentAt(w.geom, t);
                const off = (r() - 0.5) * 2 * WIRE_THICKNESS;
                pos[i * 3] = worldX(p[0] - ty * off);
                pos[i * 3 + 1] = worldY(p[1] + tx * off);
                pos[i * 3 + 2] = (r() - 0.5) * 2 * WIRE_DEPTH;
                ink[i] = 1;
            }
        }
    }
    // Shuffle (Fisher-Yates), so neighbours in one shape are strangers in the next.
    for (let a = n - 1; a > 0; a--) {
        const b = Math.floor(r() * (a + 1));
        for (let k = 0; k < 3; k++) [pos[a * 3 + k], pos[b * 3 + k]] = [pos[b * 3 + k], pos[a * 3 + k]];
        [ink[a], ink[b]] = [ink[b], ink[a]];
    }
    return { pos, ink, spin };
}
