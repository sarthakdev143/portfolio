// components/world/constellation.ts
// A project's real architecture (its `diagram` in lib/config), laid out as lanterns on
// the water. Each station is a node of the diagram, in the order data flows through
// it; `step` is when the pulse reaches it (stations that run in parallel share a step).
import type { Diagram } from "@/lib/schematic";
import type { Vec3 } from "./state";

export type Station = { label: string; sub?: string; pos: Vec3; step: number };

/** Where on the lake a constellation sits: its near corner and how far it may spread. */
export type Plot = { x: number; z: number; spanX: number; spanZ: number };

export const FLAGSHIP_PLOT: Plot = { x: -0.2, z: -1.2, spanX: 5.8, spanZ: 6.6 };

const Y = 0.05;

export function stationsFor(d: Diagram, plot: Plot = FLAGSHIP_PLOT): Station[] {
    const { x, z, spanX, spanZ } = plot;
    const at = (u: number, v: number): Vec3 => [x + u * spanX, Y, z - v * spanZ];
    switch (d.kind) {
        case "pipeline":
        case "graph": {
            const n = d.nodes.length;
            return d.nodes.map((node, i) => {
                const u = n === 1 ? 0.5 : i / (n - 1);
                // a graph zig-zags across the line; a pipeline runs straight
                const wiggle = d.kind === "graph" ? (i % 2 === 0 ? -0.09 : 0.09) : 0;
                return { ...node, pos: at(0.08 + u * 0.84 + wiggle * 0.4, 0.05 + u * 0.9 + wiggle), step: i };
            });
        }
        case "stack": {
            const n = d.nodes.length;
            return d.nodes.map((node, i) => {
                const u = i / Math.max(1, n - 1);
                return { ...node, pos: at(0.12 + u * 0.7, 0.08 + u * 0.84), step: i };
            });
        }
        case "loop": {
            const n = d.nodes.length;
            return d.nodes.map((node, i) => {
                const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
                return { ...node, pos: at(0.5 + Math.cos(a) * 0.42, 0.5 - Math.sin(a) * 0.42), step: i };
            });
        }
        case "fanout": {
            const n = d.agents.length;
            const out: Station[] = [{ ...d.source, pos: at(0.12, 0.06), step: 0 }];
            d.agents.forEach((a, i) => {
                const u = n === 1 ? 0.5 : i / (n - 1);
                out.push({ ...a, pos: at(0.1 + u * 0.8, 0.42 + (i % 2) * 0.06), step: 1 });
            });
            out.push({ ...d.sink, pos: at(0.55, 0.76), step: 2 });
            out.push({ ...d.out, pos: at(0.78, 0.97), step: 3 });
            return out;
        }
        case "secure": {
            return [
                { ...d.left, pos: at(0.12, 0.12), step: 0 },
                { label: d.tunnel, pos: at(0.45, 0.52), step: 1 },
                { ...d.right, pos: at(0.82, 0.92), step: 2 },
            ];
        }
    }
}

/** How many pulse steps a constellation has (the last step + 1). */
export function stepCount(stations: Station[]): number {
    return stations.reduce((m, s) => Math.max(m, s.step), 0) + 1;
}

/**
 * When, in a chapter's 0–1 progress, the pulse reaches a step: spread evenly over
 * [from, to] so every station has fired before the chapter starts to leave.
 */
export function stepAt(step: number, steps: number, from = 0.12, to = 0.72): number {
    return steps <= 1 ? from : from + ((to - from) * step) / (steps - 1);
}
