// components/v2/beats/tunnel-shape.ts
// The Experience tunnel's rock, as plain numbers: the passage (displaced by noise, a
// flatter floor, ribs, flared mouths), the outer shell, and the lips joining them at both
// mouths, with each vertex's normal and how recessed it is. No three.js and no DOM, so a
// worker can build it (tunnel.worker.ts) while the main thread gets on with the rest; the
// axis comes in from career.ts, which takes it from the camera's path (poses.ts).

export type V = [number, number, number];
/** The passage's line: where it starts (the hold's first camera), its direction and frame,
 *  and how far it runs before and after that camera. */
export type Axis = { pa: V; dir: V; side: V; up: V; s0: number; s1: number };
export type TunnelArrays = { pos: Float32Array; nrm: Float32Array; rec: Float32Array; idx: Uint32Array };

/** The passage's radius and the outer shell's (× R0), native units. */
export const R0 = 11;
export const SHELL = 2.1;

const NS = 120; // rings along
const NT = 72; // around

/** A point on the axis, s along it (a gentle wander sideways, none at the camera's start). */
export function axisPoint(ax: Axis, s: number, out: V = [0, 0, 0]): V {
    const w = 2.2 * (Math.sin(s * 0.06 + 0.8) - Math.sin(0.8));
    for (let i = 0; i < 3; i++) out[i] = ax.pa[i] + ax.dir[i] * s + ax.side[i] * w;
    return out;
}

// Value noise (seeded hash), for the rock.
function hash(x: number, y: number, z: number): number {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, z: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const f = (t: number) => t * t * (3 - 2 * t);
    const u = f(x - xi), v = f(y - yi), w = f(z - zi);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    const c = (dx: number, dy: number, dz: number) => hash(xi + dx, yi + dy, zi + dz);
    return l(
        l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
        l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
        w,
    );
}
function fbm(p: V, f: number, seed: number): number {
    return (
        noise(p[0] * f + seed, p[1] * f, p[2] * f) * 0.55 +
        noise(p[0] * f * 2.03, p[1] * f * 2.03 + seed, p[2] * f * 2.03) * 0.28 +
        noise(p[0] * f * 4.1, p[1] * f * 4.1, p[2] * f * 4.1 + seed) * 0.17
    );
}
const smooth01 = (x: number) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};

/** A point of a shell (scale × R0) at (s, ring index j) into out, and how recessed it is (0-1). */
function shellPoint(ax: Axis, s: number, j: number, scale: number, amp: number, seed: number, out: V, A: V, q: V): number {
    axisPoint(ax, s, A);
    const th = (j / NT) * Math.PI * 2;
    const c = Math.cos(th), sn = Math.sin(th);
    // Wider than tall, its floor flatter; the mouths flare.
    const rx = 1.2, ry = sn >= 0 ? 0.98 : 0.7;
    const flare = 1 + 0.32 * smooth01((s - (ax.s1 - 7)) / 7) + 0.25 * smooth01((ax.s0 + 6 - s) / 6);
    const r = R0 * scale * flare;
    for (let i = 0; i < 3; i++) {
        q[i] = (ax.side[i] * c * rx + ax.up[i] * sn * ry) * r;
        out[i] = A[i] + q[i];
    }
    const n = fbm(out, 0.085, seed) - 0.5;
    const n2 = fbm(out, 0.27, seed * 2 + 7) - 0.5;
    const rib = scale === 1 ? 0.06 * Math.sin(s * 0.78 + n * 5) * (0.6 + 0.4 * Math.abs(c)) : 0;
    const k = 1 + amp * 2 * n + amp * 0.7 * n2 + rib;
    for (let i = 0; i < 3; i++) out[i] = A[i] + q[i] * k;
    return Math.min(1, Math.max(0, 0.5 + (k - 1) * 2.4));
}

export function buildTunnelArrays(ax: Axis): TunnelArrays {
    const pos: number[] = [], rec: number[] = [], idx: number[] = [];
    const P: V = [0, 0, 0], A: V = [0, 0, 0], q: V = [0, 0, 0];
    const ring = (scale: number, amp: number, seed: number, flip: boolean) => {
        const base = pos.length / 3;
        for (let i = 0; i <= NS; i++) {
            const s = ax.s0 + ((ax.s1 - ax.s0) * i) / NS;
            for (let j = 0; j < NT; j++) {
                rec.push(shellPoint(ax, s, j, scale, amp, seed, P, A, q));
                pos.push(P[0], P[1], P[2]);
            }
        }
        for (let i = 0; i < NS; i++)
            for (let j = 0; j < NT; j++) {
                const a = base + i * NT + j, b = base + i * NT + ((j + 1) % NT);
                const c = a + NT, d = b + NT;
                if (flip) idx.push(a, c, b, b, c, d);
                else idx.push(a, b, c, b, d, c);
            }
    };
    ring(1, 0.22, 3.1, false); // the passage (faces inward)
    ring(SHELL, 0.3, 9.7, true); // the shell (faces outward)
    // The lips: the rock between them at each mouth, rough.
    const NR = 5;
    const inner: V = [0, 0, 0], outer: V = [0, 0, 0];
    for (const [s, sign] of [
        [ax.s0, -1],
        [ax.s1, 1],
    ] as const) {
        const base = pos.length / 3;
        for (let r = 0; r <= NR; r++) {
            const b = r / NR;
            for (let j = 0; j < NT; j++) {
                shellPoint(ax, s, j, 1, 0.22, 3.1, inner, A, q);
                shellPoint(ax, s, j, SHELL, 0.3, 9.7, outer, A, q);
                for (let i = 0; i < 3; i++) P[i] = inner[i] + (outer[i] - inner[i]) * b;
                const bump = (fbm(P, 0.2, 5.5) - 0.5) * 6 * Math.sin(Math.PI * b);
                for (let i = 0; i < 3; i++) P[i] += ax.dir[i] * sign * bump;
                pos.push(P[0], P[1], P[2]);
                rec.push(0.35 + 0.3 * Math.sin(Math.PI * b));
            }
        }
        for (let r = 0; r < NR; r++)
            for (let j = 0; j < NT; j++) {
                const a = base + r * NT + j, b = base + r * NT + ((j + 1) % NT);
                const c = a + NT, d = b + NT;
                if (sign > 0) idx.push(a, b, c, b, d, c);
                else idx.push(a, c, b, b, c, d);
            }
    }

    // Smooth normals: each face's (area-weighted) normal summed onto its corners.
    const p = new Float32Array(pos);
    const nrm = new Float32Array(p.length);
    for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
        const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const v of [a, b, c]) {
            nrm[v] += nx;
            nrm[v + 1] += ny;
            nrm[v + 2] += nz;
        }
    }
    for (let v = 0; v < nrm.length; v += 3) {
        const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
        nrm[v] /= l;
        nrm[v + 1] /= l;
        nrm[v + 2] /= l;
    }
    return { pos: p, nrm, rec: new Float32Array(rec), idx: new Uint32Array(idx) };
}
