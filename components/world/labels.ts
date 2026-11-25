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
    nodes: { root: HTMLElement; name: HTMLElement; text: string; width: number; shown: boolean; cancel?: () => void }[];
    edges: { a: number; b: number; line: SVGLineElement }[];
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
    const nodes = stations.map((s, i) => {
        const root = document.createElement("div");
        root.className = "lk-node";
        root.dataset.set = key;
        const cross = document.createElement("i");
        cross.className = "lk-cross";
        const tag = document.createElement("span");
        tag.className = "lk-tag";
        const no = document.createElement("b");
        no.className = "lk-no";
        no.textContent = String(i + 1).padStart(2, "0");
        const name = document.createElement("span");
        name.className = "lk-name";
        name.textContent = s.label;
        tag.append(no, name);
        if (s.sub) {
            const sub = document.createElement("span");
            sub.className = "lk-sub";
            sub.textContent = s.sub;
            tag.append(sub);
        }
        root.append(cross, tag);
        layer.appendChild(root);
        // Mono at 10.5px: about 6.6px a character, plus the leader.
        const width = Math.max(s.label.length + 3, (s.sub ?? "").length) * 6.6 + 8;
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
export function placeLabelSet(set: LabelSet, pts: Projected[], weight: number, lit: number[]) {
    const show = weight > 0.01;
    if (!show) {
        if (set.visible) {
            set.visible = false;
            for (const n of set.nodes) {
                n.root.style.opacity = "0";
                n.root.style.visibility = "hidden";
                if (n.shown) {
                    n.shown = false;
                    n.cancel?.();
                }
            }
            set.group.style.opacity = "0";
        }
        return;
    }
    set.visible = true;
    set.group.style.opacity = "1";
    // Each tag takes the first corner around its crosshair that doesn't cover a tag
    // already placed: up-right, up-left, down-right, down-left.
    const placed: { l: number; t: number; r: number; b: number }[] = [];
    const H = 42;
    const sideFor = (i: number) => {
        const p = pts[i], w = set.nodes[i].width;
        const tries: [string, number, number][] = [
            ["ru", p.x + 8, p.y - 8 - H],
            ["lu", p.x - 8 - w, p.y - 8 - H],
            ["rd", p.x + 8, p.y + 8],
            ["ld", p.x - 8 - w, p.y + 8],
        ];
        for (const [side, l, t] of tries) {
            const box = { l, t, r: l + w, b: t + H };
            if (!placed.some((q) => box.l < q.r && box.r > q.l && box.t < q.b && box.b > q.t)) {
                placed.push(box);
                return side;
            }
        }
        return "ru";
    };
    set.nodes.forEach((n, i) => {
        const p = pts[i];
        const o = weight * lit[i];
        if (!p.visible || o < 0.01) {
            n.root.style.opacity = "0";
            n.root.style.visibility = "hidden";
            if (n.shown && lit[i] < 0.2) {
                n.shown = false;
                n.cancel?.();
            }
            return;
        }
        n.root.style.visibility = "visible";
        const side = sideFor(i);
        if (n.root.dataset.side !== side) n.root.dataset.side = side;
        n.root.style.opacity = o.toFixed(3);
        n.root.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
        if (!n.shown && lit[i] > 0.5) {
            n.shown = true;
            n.cancel = scrambleInto(n.name, n.text, 480);
        }
    });
    for (const e of set.edges) {
        const a = pts[e.a], b = pts[e.b];
        const o = weight * Math.min(lit[e.a], lit[e.b]);
        if (!a.visible || !b.visible || o < 0.01) {
            e.line.style.opacity = "0";
            continue;
        }
        e.line.setAttribute("x1", a.x.toFixed(1));
        e.line.setAttribute("y1", a.y.toFixed(1));
        e.line.setAttribute("x2", b.x.toFixed(1));
        e.line.setAttribute("y2", b.y.toFixed(1));
        e.line.style.opacity = (o * 0.55).toFixed(3);
    }
}
