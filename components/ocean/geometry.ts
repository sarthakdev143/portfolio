// components/ocean/geometry.ts
// Shapes built in code: fish, ruins, a trident, bottles, jellyfish, kelp. Proportions
// follow the real things (fluted Doric shafts, a laterally flattened fish body).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

let seed = 7;
export const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const reseed = (s: number) => {
    seed = Math.max(1, Math.floor(s)) % 2147483647;
};

/** A small fish, nose toward +z, ~1 unit long: a flattened body, a forked tail, a dorsal fin. */
export function fishGeometry(): THREE.BufferGeometry {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const r = Math.sin(Math.PI * Math.pow(t, 0.85)) * 0.16 * (1 - t * 0.35);
        prof.push(new THREE.Vector2(Math.max(r, 0.002), t - 0.5));
    }
    const body = new THREE.LatheGeometry(prof, 10);
    // Lathe runs along y: lay it along z, then flatten the sides.
    body.rotateX(Math.PI / 2);
    body.scale(0.42, 1, 1);
    const tail = new THREE.BufferGeometry();
    tail.setAttribute(
        "position",
        new THREE.Float32BufferAttribute([0, 0, -0.44, 0, 0.16, -0.68, 0, 0.02, -0.56, 0, 0, -0.44, 0, -0.02, -0.56, 0, -0.16, -0.68], 3),
    );
    const fin = new THREE.BufferGeometry();
    fin.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.12, 0.08, 0, 0.22, -0.06, 0, 0.11, -0.18], 3));
    for (const g of [tail, fin]) g.computeVertexNormals();
    const flat = body.toNonIndexed();
    flat.deleteAttribute("uv");
    const merged = mergeGeometries([flat, tail, fin])!;
    merged.computeVertexNormals();
    return merged;
}

/** A Doric column: fluted shaft with entasis, a simple capital, optionally broken. */
export function columnGeometry(height: number, radius: number, broken = 0): THREE.BufferGeometry {
    const h = height * (1 - broken);
    const prof: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(radius * 1.32, 0), new THREE.Vector2(radius * 1.32, radius * 0.28), new THREE.Vector2(radius * 1.1, radius * 0.36)];
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Entasis: a slight swelling, then a taper toward the top.
        prof.push(new THREE.Vector2(radius * (1 + 0.04 * Math.sin(Math.PI * t * 0.8) - 0.12 * t), radius * 0.36 + t * (h - radius * 0.36)));
    }
    if (!broken) {
        prof.push(new THREE.Vector2(radius * 1.25, h + radius * 0.25), new THREE.Vector2(radius * 1.45, h + radius * 0.42), new THREE.Vector2(radius * 1.45, h + radius * 0.62), new THREE.Vector2(0, h + radius * 0.62));
    } else {
        prof.push(new THREE.Vector2(0, h));
    }
    const g = new THREE.LatheGeometry(prof, 40);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const r = Math.hypot(v.x, v.z);
        if (r < 1e-4) continue;
        const a = Math.atan2(v.z, v.x);
        let k = 1;
        // Twenty flutes on the shaft only.
        if (v.y > radius * 0.4 && v.y < h - radius * 0.05) k -= 0.045 * Math.pow(Math.abs(Math.cos(a * 10)), 0.7);
        // A broken top: jagged and uneven.
        if (broken && v.y > h - radius * 1.2) {
            const j = Math.sin(a * 3 + 1.3) * 0.5 + Math.sin(a * 7 + 0.4) * 0.3;
            v.y = Math.min(v.y, h - radius * 0.2 + j * radius * 0.9);
        }
        // Weathering.
        k *= 1 + (Math.sin(v.y * 3.1 + a * 5) * Math.sin(v.y * 7.3 - a * 2)) * 0.02;
        pos.setXYZ(i, v.x * k, v.y, v.z * k);
    }
    g.computeVertexNormals();
    return g;
}

/** A rough block: a box with its faces pushed about, so it reads as cut stone gone soft. */
export function blockGeometry(w: number, h: number, d: number, rough = 0.05, segs = 4): THREE.BufferGeometry {
    const g = new THREE.BoxGeometry(w, h, d, segs, segs, segs);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const n = Math.sin(v.x * 3.7 + v.y * 2.1) * Math.cos(v.z * 4.3 - v.y * 1.7) + Math.sin(v.x * 9.1 + v.z * 7.7) * 0.4;
        const s = 1 + n * rough;
        pos.setXYZ(i, v.x * s, v.y * (1 + n * rough * 0.5), v.z * s);
    }
    g.computeVertexNormals();
    return g;
}

/** A round arch of voussoirs: a thick half-ring of stone. */
export function archGeometry(span: number, thickness: number, depth: number): THREE.BufferGeometry {
    const r = span / 2;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, r + thickness, 0, Math.PI, false);
    shape.lineTo(-r, 0);
    shape.absarc(0, 0, r, Math.PI, 0, true);
    shape.lineTo(r + thickness, 0);
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: thickness * 0.06, bevelThickness: thickness * 0.06, bevelSegments: 1, curveSegments: 24 });
    g.translate(0, 0, -depth / 2);
    return g;
}

/** An obelisk: a tapering square shaft with a pyramidion. */
export function obeliskGeometry(height: number, base: number): THREE.BufferGeometry {
    const g = new THREE.CylinderGeometry(base * 0.62, base, height, 4, 6, false);
    g.rotateY(Math.PI / 4);
    g.translate(0, height / 2, 0);
    const tip = new THREE.ConeGeometry(base * 0.62 * Math.SQRT2 * 0.5 * 1.0, base * 0.9, 4);
    tip.rotateY(Math.PI / 4);
    tip.translate(0, height + base * 0.45, 0);
    const plinth = new THREE.BoxGeometry(base * 2.1, base * 0.5, base * 2.1);
    plinth.translate(0, base * 0.25 - 0.01, 0);
    const m = mergeGeometries([g.toNonIndexed(), tip.toNonIndexed(), plinth.toNonIndexed()])!;
    m.computeVertexNormals();
    return m;
}

/** A trident: shaft, a crossbar, three barbed tines. Tip at the top (+y). */
export function tridentGeometry(length: number): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const shaft = new THREE.CylinderGeometry(0.11, 0.13, length, 10);
    shaft.translate(0, length / 2, 0);
    parts.push(shaft);
    const collar = new THREE.TorusGeometry(0.17, 0.06, 6, 14);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, length - 0.1, 0);
    parts.push(collar);
    const bar = new THREE.CylinderGeometry(0.08, 0.08, 1.9, 8);
    bar.rotateZ(Math.PI / 2);
    bar.translate(0, length + 0.15, 0);
    parts.push(bar);
    for (const x of [-0.92, 0, 0.92]) {
        const tl = x === 0 ? 2.4 : 1.9;
        const tine = new THREE.CylinderGeometry(0.035, 0.09, tl, 8);
        tine.translate(x, length + 0.15 + tl / 2, 0);
        parts.push(tine);
        const head = new THREE.ConeGeometry(0.17, 0.62, 4);
        head.translate(x, length + 0.15 + tl + 0.3, 0);
        parts.push(head);
        // The barb, swept back on the outside of each tine.
        const barb = new THREE.ConeGeometry(0.07, 0.42, 3);
        barb.rotateZ(x < 0 ? -2.4 : 2.4);
        barb.translate(x + (x < 0 ? -0.12 : 0.12), length + 0.15 + tl - 0.05, 0);
        parts.push(barb);
        if (x !== 0) {
            const elbow = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8);
            elbow.translate(x, length + 0.4, 0);
            parts.push(elbow);
        }
    }
    const m = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
    m.computeVertexNormals();
    return m;
}

/** A glass bottle lying on its side, neck toward +x, with a rolled letter inside. */
export function bottleGeometry(): { glass: THREE.BufferGeometry; paper: THREE.BufferGeometry; cork: THREE.BufferGeometry } {
    const prof = [
        [0, 0], [0.16, 0], [0.18, 0.04], [0.18, 0.46], [0.16, 0.56], [0.08, 0.66], [0.065, 0.7], [0.065, 0.86], [0.08, 0.88], [0.0, 0.88],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const glass = new THREE.LatheGeometry(prof, 18);
    const paper = new THREE.CylinderGeometry(0.07, 0.07, 0.38, 10);
    paper.translate(0, 0.27, 0);
    const cork = new THREE.CylinderGeometry(0.06, 0.055, 0.12, 8);
    cork.translate(0, 0.9, 0);
    for (const g of [glass, paper, cork]) g.rotateZ(-Math.PI / 2);
    return { glass, paper, cork };
}

/** A jellyfish bell (open below) and its trailing tentacles as line segments. */
export function jellyGeometry(): { bell: THREE.BufferGeometry; tentacles: THREE.BufferGeometry } {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const a = t * Math.PI * 0.52;
        prof.push(new THREE.Vector2(Math.sin(a) * (1 + 0.08 * Math.sin(t * 9)), Math.cos(a) * 0.72));
    }
    prof.push(new THREE.Vector2(0.92, -0.06));
    const bell = new THREE.LatheGeometry(prof, 28);
    const pts: number[] = [];
    const strands = 18, segs = 16;
    for (let s = 0; s < strands; s++) {
        const a = (s / strands) * Math.PI * 2;
        const r = s % 3 === 0 ? 0.25 : 0.82;
        const len = s % 3 === 0 ? 3.2 : 1.9 + (s % 5) * 0.25;
        for (let k = 0; k < segs; k++) {
            const y0 = -0.05 - (k / segs) * len, y1 = -0.05 - ((k + 1) / segs) * len;
            pts.push(Math.cos(a) * r, y0, Math.sin(a) * r, Math.cos(a) * r, y1, Math.sin(a) * r);
        }
    }
    const tentacles = new THREE.BufferGeometry();
    tentacles.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return { bell, tentacles };
}

/** A kelp blade: a tall, narrow, twisting ribbon (sways in the vertex shader). */
export function kelpGeometry(height: number): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(0.42, height, 1, 18);
    g.translate(0, height / 2, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / height;
        const x = pos.getX(i);
        // Narrow at the holdfast and the tip, a little ruffle on the edge.
        const w = Math.sin(Math.PI * Math.min(1, y * 1.1 + 0.08)) * (1 + 0.15 * Math.sin(y * 40));
        pos.setX(i, x * w);
    }
    g.computeVertexNormals();
    return g;
}

/** The relic: an upright stone ring with notched teeth, broken in one place. */
export function relicRingGeometry(radius: number): THREE.BufferGeometry {
    const ring = new THREE.TorusGeometry(radius, radius * 0.16, 10, 48, Math.PI * 1.86);
    ring.rotateZ(Math.PI * 0.57);
    const parts: THREE.BufferGeometry[] = [ring.toNonIndexed()];
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (Math.abs(((a - Math.PI * 0.43 + Math.PI * 2) % (Math.PI * 2)) - Math.PI * 1.93) < 0.4) continue;
        const t = new THREE.BoxGeometry(radius * 0.16, radius * 0.34, radius * 0.3);
        t.translate(0, radius * 1.18, 0);
        t.rotateZ(a);
        parts.push(t.toNonIndexed());
    }
    const m = mergeGeometries(parts)!;
    m.computeVertexNormals();
    return m;
}

/** The sea floor: gentle dunes and a few rises, displaced in code. */
export function floorGeometry(size: number, segs: number): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(size, size, segs, segs);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const h =
            Math.sin(x * 0.11 + Math.sin(z * 0.05) * 2) * 0.55 +
            Math.sin(z * 0.17 + x * 0.04) * 0.35 +
            Math.sin(x * 0.6 + z * 0.9) * 0.06 +
            Math.max(0, Math.sin(x * 0.021 + 1.2) * Math.sin(z * 0.027 - 0.4)) * 6;
        pos.setY(i, h);
    }
    g.computeVertexNormals();
    return g;
}
