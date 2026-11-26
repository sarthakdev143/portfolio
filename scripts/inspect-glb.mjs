// Prints each mesh's bounds and a vertex-height histogram, to find where a statue's stand ends.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const file of process.argv.slice(2)) {
    const doc = await io.read(file);
    for (const node of doc.getRoot().listNodes()) {
        const mesh = node.getMesh();
        if (!mesh) continue;
        const m = node.getWorldMatrix();
        const pts = [];
        for (const prim of mesh.listPrimitives()) {
            const pos = prim.getAttribute("POSITION");
            const v = [0, 0, 0];
            for (let i = 0; i < pos.getCount(); i++) {
                pos.getElement(i, v);
                const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12];
                const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
                const z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14];
                pts.push([x, y, z]);
            }
        }
        const min = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k])));
        const max = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
        const bins = 20, hist = new Array(bins).fill(0), wid = new Array(bins).fill(0).map(() => [Infinity, -Infinity, Infinity, -Infinity]);
        for (const p of pts) {
            const b = Math.min(bins - 1, Math.floor(((p[1] - min[1]) / (max[1] - min[1])) * bins));
            hist[b]++;
            const w = wid[b];
            w[0] = Math.min(w[0], p[0]); w[1] = Math.max(w[1], p[0]); w[2] = Math.min(w[2], p[2]); w[3] = Math.max(w[3], p[2]);
        }
        console.log(file.split(/[\\/]/).pop(), node.getName(), "verts", pts.length, "min", min.map((n) => n.toFixed(3)).join(","), "max", max.map((n) => n.toFixed(3)).join(","));
        hist.forEach((h, i) => {
            const y = min[1] + ((i + 0.5) / bins) * (max[1] - min[1]);
            const w = wid[i];
            console.log(`  y≈${y.toFixed(3)} n=${h} x[${w[0].toFixed(2)},${w[1].toFixed(2)}] z[${w[2].toFixed(2)},${w[3].toFixed(2)}]`);
        });
    }
}
