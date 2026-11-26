// Strip each CC0 model to what murky water can show (base colour only), shrink textures,
// simplify and compress geometry, and write one .glb per asset.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, resample, weld, simplify, meshopt, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import fs from "node:fs";
import path from "node:path";

// Usage: node scripts/optimize-ocean-assets.mjs <folder of downloaded Poly Haven glTFs> <out dir>
const SRC = process.argv[2];
const OUT = process.argv[3];
const RATIO = { dutch_ship_medium: 0.35, boulder_01: 0.15, gothic_statue: 0.3, lion_head: 0.3, cannon_01: 0.4, treasure_chest: 0.5 };

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
fs.mkdirSync(OUT, { recursive: true });

for (const id of fs.readdirSync(SRC)) {
    const dir = path.join(SRC, id);
    const file = fs.readdirSync(dir).find((f) => f.endsWith(".gltf"));
    if (!file) continue;
    const doc = await io.read(path.join(dir, file));
    for (const m of doc.getRoot().listMaterials()) {
        m.setNormalTexture(null);
        m.setMetallicRoughnessTexture(null);
        m.setOcclusionTexture(null);
        m.setEmissiveTexture(null);
    }
    await doc.transform(
        prune(),
        dedup(),
        weld(),
        simplify({ simplifier: MeshoptSimplifier, ratio: RATIO[id] ?? 0.6, error: 0.002 }),
        resample(),
        prune(),
        quantize(),
        meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    // Textures are shrunk to 512 px beforehand (this machine's sharp/libvips is broken).
    const out = path.join(OUT, id + ".glb");
    await io.write(out, doc);
    const names = doc.getRoot().listNodes().map((n) => n.getName()).join(", ");
    console.log(id, (fs.statSync(out).size / 1e6).toFixed(2) + " MB", "| nodes:", names.slice(0, 160));
}
