// components/world/labels.ts
// The HUD over a constellation: a crosshair on each lantern, its number and name, and a
// hairline to the next station. Plain DOM, positioned every frame from the lake's
// camera; each tag decodes into place the moment its lantern lights.
import type { Station } from "./constellation";
import { scrambleInto } from "./scramble";

const SVG = "http://www.w3.org/2000/svg";

export type LabelSet = {
    key: string;
    stations: Station[];
    nodes: { root: HTMLElement; name: HTMLElement; text: string; width: number; shown: boolean; cancel?: () => void; t?: string; o?: string }[];
    edges: { a: number; b: number; line: SVGLineElement; d?: string; o?: string }[];
    group: SVGGElement;
    visible: boolean;
};

/** Which stations to join: every station to every station of the next step, and a loop closes. */
export function edgesFor(stations: Station[], loop: boolean): [number, number][] {
    const out: [number, number][] = [];
    stations.forEach((s, i) => {
        stations.forEach((t, j) => {
            if (t.step === s.step + 1) out.push([i, j]);
        });
    });
    if (loop && stations.length > 2) out.push([stations.length - 1, 0]);
    return out;
}

export function buildLabelSet(layer: HTMLElement, svg: SVGSVGElement, key: string, stations: Station[], loop: boolean): LabelSet {
    const group = document.createElementNS(SVG, "g");
    svg.appendChild(group);
    const nodes = stations.map((s) => {
        const root = document.createElement("div");
        root.className = "lk-node";
        root.dataset.set = key;
        const cross = document.createElement("i");
        cross.className = "lk-cross";
        const tag = document.createElement("span");
        tag.className = "lk-tag";
        const name = document.createElement("span");
        name.className = "lk-name";
        name.textContent = s.label;
        tag.append(name);
        root.append(cross, tag);
        layer.appendChild(root);
        // Mono at 10px: about 6.3px a character, plus the leader.
        const width = s.label.length * 7.3 + 16;
        return { root, name, text: s.label, width, shown: false };
    });
    const edges = edgesFor(stations, loop).map(([a, b]) => {
        const line = document.createElementNS(SVG, "line");
        line.setAttribute("class", "lk-wire");
        group.appendChild(line);
        return { a, b, line };
    });
    return { key, stations, nodes, edges, group, visible: true };
}

export type Projected = { x: number; y: number; visible: boolean };

/** Place one set. `weight` fades the whole set; `lit[i]` (0–1) shows each station. */
export function placeLabelSet(set: LabelSet, pts: Projected[], weight: number, lit: number[], vw = Infinity) {
    const show = weight > 0.01;
    if (!show) {
        if (set.visible) {
            set.visible = false;
            for (const n of set.nodes) {
                n.o = "0";
                n.root.style.opacity = "0";
                n.root.style.visibility = "hidden";
                if (n.shown) {
                    n.shown = false;
                    n.cancel?.();
                }
            }
            set.group.style.opacity = "0";
            for (const e of set.edges) e.o = undefined;
        }
        return;
    }
    set.visible = true;
    set.group.style.opacity = "1";
    // Each tag takes the first corner around its crosshair that doesn't cover a tag
    // already placed: up-right, up-left, down-right, down-left.
    type Box = { l: number; t: number; r: number; b: number };
    const placed: Box[] = [];
    const H = 22;
    const AIR = 4;
    // Every other crosshair is an obstacle too.
    const marks = pts.map((p, i) => (p.visible && weight * lit[i] >= 0.01 ? { l: p.x - 9, t: p.y - 9, r: p.x + 9, b: p.y + 9 } : null));
    const overlap = (a: Box, q: Box) =>
        Math.max(0, Math.min(a.r, q.r + AIR) - Math.max(a.l, q.l - AIR)) * Math.max(0, Math.min(a.b, q.b + AIR) - Math.max(a.t, q.t - AIR));
    const sideFor = (i: number) => {
        const p = pts[i], w = set.nodes[i].width;
        const tries: [string, number, number][] = [
            ["ru", p.x + 8, p.y - 8 - H],
            ["lu", p.x - 8 - w, p.y - 8 - H],
            ["rd", p.x + 8, p.y + 8],
            ["ld", p.x - 8 - w, p.y + 8],
        ];
        const inside = tries.filter(([, l]) => l >= 8 && l + w <= vw - 8);
        // The corner that covers the least (ideally nothing); ties go to the first.
        let best = (inside[0] ?? tries[0])[0], bestBox: Box | null = null, least = Infinity;
        for (const [side, l, t] of inside.length ? inside : tries) {
            const box = { l, t, r: l + w, b: t + H };
            let cost = 0;
            for (const q of placed) cost += overlap(box, q);
            marks.forEach((q, j) => {
                if (q && j !== i) cost += overlap(box, q) * 2;
            });
            if (cost < least) {
                least = cost;
                best = side;
                bestBox = box;
                if (cost === 0) break;
            }
        }
        if (bestBox) placed.push(bestBox);
        return best;
    };
    set.nodes.forEach((n, i) => {
        const p = pts[i];
        const o = weight * lit[i];
        if (!p.visible || o < 0.01) {
            if (n.o === "0") return;
            n.o = "0";
            n.root.style.opacity = "0";
            n.root.style.visibility = "hidden";
            if (n.shown && lit[i] < 0.2) {
                n.shown = false;
                n.cancel?.();
            }
            return;
        }
        n.root.style.visibility = "visible";
        const dim = lit[i] < 0.5;
        if ((n.root.dataset.dim === "") !== dim) {
            if (dim) n.root.dataset.dim = "";
            else delete n.root.dataset.dim;
        }
        const side = sideFor(i);
        if (n.root.dataset.side !== side) n.root.dataset.side = side;
        // Write only what changed: a still lake costs the page nothing.
        const os = o.toFixed(2);
        if (n.o !== os) {
            n.o = os;
            n.root.style.opacity = os;
        }
        const ts = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
        if (n.t !== ts) {
            n.t = ts;
            n.root.style.transform = ts;
        }
        if (!n.shown && lit[i] > 0.5) {
            n.shown = true;
            n.cancel = scrambleInto(n.name, n.text, 480);
        }
    });
    for (const e of set.edges) {
        const a = pts[e.a], b = pts[e.b];
        const o = weight * Math.min(lit[e.a], lit[e.b]);
        if (!a.visible || !b.visible || o < 0.01) {
            if (e.o !== "0") {
                e.o = "0";
                e.line.style.opacity = "0";
            }
            continue;
        }
        const d = `${Math.round(a.x)},${Math.round(a.y)},${Math.round(b.x)},${Math.round(b.y)}`;
        if (e.d !== d) {
            e.d = d;
            e.line.setAttribute("x1", String(Math.round(a.x)));
            e.line.setAttribute("y1", String(Math.round(a.y)));
            e.line.setAttribute("x2", String(Math.round(b.x)));
            e.line.setAttribute("y2", String(Math.round(b.y)));
        }
        const os = (o * 0.55).toFixed(2);
        if (e.o !== os) {
            e.o = os;
            e.line.style.opacity = os;
        }
    }
}
