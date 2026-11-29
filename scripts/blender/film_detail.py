# scripts/blender/film_detail.py
# The opening film's trident gets the same crafted surface as the live site's hero
# (scripts/blender/trident_art.py: engraving, chasing and hammer work), baked for Cycles
# on the film's own full-resolution model. Runs on GitHub Actions
# (.github/workflows/render-intro-engraved.yml), never on a laptop.
#
# The model (scripts/trident_model.py) is unwrapped piece by piece as the web mesh is
# (trident_art.chart), every texel is located on it, the relief is evaluated there, and
# the result is written as object-space normals: directions in the trident's own
# coordinates, which a Normal Map node in Object space turns into world normals through
# whatever object carries them. The film's flying shards are copies of the model's faces
# in that same orientation (scripts/blender/intro.py), so each shard shows exactly the
# engraving of its place on the healed trident.
#
# Out (in --out): film-normal.png (object-space normals), film-masks.png (R height,
# G recess, B edge), film-uv.npy (the unwrap, one UV per loop, which intro.py lays on its
# own copy of the model), film-mesh.json (a fingerprint so intro.py can tell it is the
# same mesh), and quarter-size debug views.
#
#   blender -b --python-exit-code 1 -P scripts/blender/film_detail.py -- --out film-detail [--size 4096]
import argparse
import json
import math
import os
import struct
import sys
import time
import zlib

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
sys.path.insert(0, HERE)
from trident_model import build_trident  # noqa: E402
import trident_art as art  # noqa: E402

# Under the film's hard key light the knobs' hammer blows glitter like a mosaic: half as deep.
art.KNOB_HAMMER = 0.5

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="film-detail")
# At the film's closest shot (the blades from ~7 units, 35 mm, 1280 px) the trident
# spans ~180 px per unit; 4096 px gives the head about twice that.
ap.add_argument("--size", type=int, default=4096)
ap.add_argument("--head-scale", type=float, default=1.4)
args = ap.parse_args(argv)
OUT = os.path.abspath(args.out)
os.makedirs(OUT, exist_ok=True)
S = args.size
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)


def write_png(path, arr, bits=8):
    """PNG (8 or 16 bits) from a (rows, cols, channels) float array in 0-1, first row at
    the bottom (Blender's pixel order; PNG stores the top row first)."""
    top = (1 << bits) - 1
    a = np.clip(np.round(np.asarray(arr, np.float64) * top), 0, top)
    a = (a.astype(">u2") if bits == 16 else a.astype(np.uint8))[::-1]
    h, w, c = a.shape
    raw = b"".join(b"\x00" + a[y].tobytes() for y in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    ctype = {1: 0, 3: 2, 4: 6}[c]
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, bits, ctype, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(data)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def dilate(img, filled, iters):
    """Spreads each island's edge texels outward into the empty texture, so filtering at
    the islands' edges never pulls in the background."""
    img = img.copy()
    filled = filled.copy()
    for _ in range(iters):
        if filled.all():
            break
        acc = np.zeros_like(img)
        cnt = np.zeros(filled.shape, np.float32)
        for sh in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(img * filled[..., None], sh, (0, 1))
            cnt += np.roll(filled, sh, (0, 1))
        new = (~filled) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        filled |= new
    return img


PARTS = art.parts()


def pieces(me):
    """Which of PARTS each face belongs to: build_trident() joins separate shells, so each
    piece is a connected island, matched to the model's pieces by its box centre."""
    co = np.array([v.co[:] for v in me.vertices])
    parent = list(range(len(me.vertices)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for e in me.edges:
        a, b = find(e.vertices[0]), find(e.vertices[1])
        if a != b:
            parent[a] = b
    roots = np.array([find(i) for i in range(len(me.vertices))])
    # The curve tubes keep their end caps as separate flat islands; each joins its tube.
    flat, solid = [], []
    for r in np.unique(roots):
        c = co[roots == r]
        (flat if np.linalg.svd(c - c.mean(0), compute_uv=False)[-1] < 1e-4 else solid).append(r)
    for r in flat:
        c = co[roots == r]
        best = min(solid, key=lambda s: np.min(np.linalg.norm(co[roots == s][None, :, :] - c[:, None, :], axis=2)))
        roots[roots == r] = best
    isl = {}
    for r in np.unique(roots):
        c = co[roots == r]
        isl[r] = (c.min(0) + c.max(0)) / 2
    pairs = sorted((np.hypot(ctr[0] - p["centre"][0], ctr[2] - p["centre"][1]) + abs(ctr[1]), r, k) for r, ctr in isl.items() for k, p in enumerate(PARTS))
    part_of, used = {}, set()
    for d, r, k in pairs:
        if r in part_of or k in used:
            continue
        part_of[r] = k
        used.add(k)
    worst = max(np.hypot(isl[r][0] - PARTS[k]["centre"][0], isl[r][2] - PARTS[k]["centre"][1]) for r, k in part_of.items())
    log(f"{len(flat)} flat caps joined to their tubes; {len(isl)} islands for {len(PARTS)} pieces, worst centre match {worst:.3f}")
    assert len(isl) == len(PARTS) and len(part_of) == len(PARTS) and worst < 0.25, "the model's pieces did not match trident_art.PARTS"
    return np.array([part_of[roots[p.vertices[0]]] for p in me.polygons])


# ── The film's model ─────────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
ob = build_trident()
me = ob.data
co = np.array([v.co[:] for v in me.vertices])
log(f"model: {len(me.vertices)} verts, {len(me.polygons)} faces, {len(me.loops)} loops")
face_part = pieces(me)

# ── UVs: each piece unwrapped along its own form, as for the web mesh ──────────────
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
sc.tool_settings.use_uv_select_sync = True
bpy.ops.object.mode_set(mode="EDIT")
CUTS = (-6.6, -4.3, -2.0, 0.3, 2.6, 4.25)  # the shaft's lengths, cut where collars hide seams
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table()
bm.faces.index_update()
uvl = bm.loops.layers.uv.active
smart = []
for f in bm.faces:
    part = PARTS[face_part[f.index]]
    pts = np.array([l.vert.co[:] for l in f.loops])
    A, fn = art.chart(part, pts)
    if A is None:
        smart.append(f.index)
        continue
    if part["kind"] in ("socket", "spike") and abs(f.normal.z) > 0.95:
        uv = pts[:, :2] + 40.0  # a cone's flat cap: its own island, seen from above
    else:
        for j in range(A.shape[1]):  # keep the face on one side of each seam
            col = A[:, j]
            if col.max() - col.min() > np.pi:
                col[col < 0] += 2.0 * np.pi
        if part["kind"] in ("pommel", "knob"):  # a pole has no longitude: take its face's
            q = pts - np.asarray(part["c"])
            pole = np.hypot(q[:, 0], q[:, 1]) < 1e-4 * part["r"]
            if pole.any() and (~pole).any():
                A[pole, 0] = A[~pole, 0].mean()
        uv = fn(A, pts)
        if part["kind"] == "shaft":
            uv[:, 1] += 100.0 * np.searchsorted(CUTS, f.calc_center_median().z)
    for l, (u, v) in zip(f.loops, uv):
        l[uvl].uv = (u, v)
bmesh.update_edit_mesh(me)
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table()
for f in bm.faces:
    f.select_set(False)
for i in smart:
    bm.faces[i].select_set(True)
bm.select_flush_mode()
bmesh.update_edit_mesh(me)
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table()
bm.faces.index_update()
uvl = bm.loops.layers.uv.active
for f in bm.faces:
    if art.is_head(PARTS[face_part[f.index]]):
        for l in f.loops:
            l[uvl].uv *= args.head_scale
bmesh.update_edit_mesh(me)


def uv_cover():
    bpy.ops.object.mode_set(mode="OBJECT")
    a = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", a)
    a = a.reshape(-1, 2)
    me.calc_loop_triangles()
    lp = np.empty(len(me.loop_triangles) * 3, np.int64)
    me.loop_triangles.foreach_get("loops", lp)
    t = a[lp.reshape(-1, 3)]
    d1, d2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    bpy.ops.object.mode_set(mode="EDIT")
    return 0.5 * np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()


def pack(shape):
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL", scale=True, margin_method="FRACTION", margin=0.004, shape_method=shape)
    return uv_cover()


covers = {shape: pack(shape) for shape in ("AABB", "CONCAVE")}
log("packing: " + ", ".join(f"{k} {v:.3f}" for k, v in covers.items()))
if covers["AABB"] > covers["CONCAVE"]:
    pack("AABB")
bpy.ops.object.mode_set(mode="OBJECT")

uvs = np.empty(len(me.loops) * 2, np.float64)
me.uv_layers.active.data.foreach_get("uv", uvs)
uvs = uvs.reshape(-1, 2)
np.save(os.path.join(OUT, "film-uv.npy"), uvs.astype(np.float32))
with open(os.path.join(OUT, "film-mesh.json"), "w") as f:
    json.dump({"verts": len(me.vertices), "loops": len(me.loops), "sum": float(np.round(co.sum(), 3))}, f)
me.calc_loop_triangles()
lt_loops = np.empty(len(me.loop_triangles) * 3, np.int64)
me.loop_triangles.foreach_get("loops", lt_loops)
lt_loops = lt_loops.reshape(-1, 3)
lt_poly = np.empty(len(me.loop_triangles), np.int64)
me.loop_triangles.foreach_get("polygon_index", lt_poly)
loop_vert = np.empty(len(me.loops), np.int64)
me.loops.foreach_get("vertex_index", loop_vert)
cn = np.empty(len(me.loops) * 3, np.float64)
me.corner_normals.foreach_get("vector", cn)
cn = cn.reshape(-1, 3)
tp = co[loop_vert[lt_loops]]
tuv = uvs[lt_loops]
a3 = 0.5 * np.linalg.norm(np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0]), axis=1)
e1, e2 = tuv[:, 1] - tuv[:, 0], tuv[:, 2] - tuv[:, 0]
a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
kinds = np.array([PARTS[face_part[p]]["kind"] for p in lt_poly])
log(f"UV coverage {a2.sum():.3f}; texels per unit at {S}: " + ", ".join(f"{k} {S * math.sqrt(a2[kinds == k].sum() / a3[kinds == k].sum()):.0f}" for k in dict.fromkeys(kinds)))

# ── Where every texel sits ──────────────────────────────────────────────────────────
# Texel centres at ((i + 0.5) / S, (j + 0.5) / S), row 0 at v = 0 (Blender's order).
t = time.time()
tid = np.full((S, S), -1, np.int32)
bary = np.zeros((S, S, 3), np.float32)
uvp = tuv * S - 0.5
for k in range(len(uvp)):
    a, b, c = uvp[k]
    d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(d) < 1e-12:
        continue
    x0, x1 = max(int(np.floor(min(a[0], b[0], c[0]))), 0), min(int(np.ceil(max(a[0], b[0], c[0]))), S - 1)
    y0, y1 = max(int(np.floor(min(a[1], b[1], c[1]))), 0), min(int(np.ceil(max(a[1], b[1], c[1]))), S - 1)
    if x1 < x0 or y1 < y0:
        continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    w1 = ((xs - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (ys - a[1])) / d
    w2 = ((b[0] - a[0]) * (ys - a[1]) - (xs - a[0]) * (b[1] - a[1])) / d
    w0 = 1.0 - w1 - w2
    m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
    tid[ys[m], xs[m]] = k
    bary[ys[m], xs[m]] = np.stack([w0[m], w1[m], w2[m]], axis=1)
filled = tid >= 0
ti = tid[filled]
w = bary[filled].astype(np.float64)
del bary
P = (tp[ti] * w[:, :, None]).sum(1)
N = unit((cn[lt_loops[ti]] * w[:, :, None]).sum(1))
pidf = face_part[lt_poly[ti]]
del w
log(f"rasterised {len(uvp)} triangles at {S}px in {time.time() - t:.1f}s: {filled.mean() * 100:.1f}% surface, {filled.sum()} texels")

# ── The relief, on the model's own smooth normals ───────────────────────────────────
nobj = N.astype(np.float32)
height = np.zeros(len(P), np.float32)
recess = np.zeros(len(P), np.float32)
edge = np.zeros(len(P), np.float32)
CH = 1_000_000
for k, part in enumerate(PARTS):
    idx = np.nonzero(pidf == k)[0]
    if len(idx) == 0:
        continue
    t = time.time()
    for s0 in range(0, len(idx), CH):
        sl = idx[s0 : s0 + CH]
        n, h, r, e = art.perturb(part, P[sl], N[sl], eps=0.0008)
        nobj[sl], height[sl], recess[sl], edge[sl] = n, h, r, e
    log(f"  {part['kind']:9s} #{k:2d}: {len(idx):9d} texels, {time.time() - t:5.1f}s")
del P, N


def grid(vals, fill):
    g = np.empty((S, S) + ((len(fill),) if isinstance(fill, tuple) else ()), np.float32)
    g[...] = fill
    g[filled] = vals
    return g


t = time.time()
ng = dilate(grid(nobj, (0.0, 0.0, 1.0)), filled, 16)
# 16 bits: here the map carries the whole normal, and 8 would step the smooth blades'
# highlights in the close-up.
write_png(os.path.join(OUT, "film-normal.png"), ng * 0.5 + 0.5, bits=16)
mg = dilate(np.stack([grid(np.clip(0.5 + height / 0.03, 0, 1), 0.5), grid(recess, 0.0), grid(edge, 0.0)], axis=2), filled, 16)
write_png(os.path.join(OUT, "film-masks.png"), mg)
log(f"wrote the maps in {time.time() - t:.1f}s")


def down4(a):
    return a.reshape(a.shape[0] // 4, 4, a.shape[1] // 4, 4, -1).mean((1, 3))


write_png(os.path.join(OUT, "debug-normal.png"), down4(ng) * 0.5 + 0.5)
write_png(os.path.join(OUT, "debug-masks.png"), down4(mg))
for f in sorted(os.listdir(OUT)):
    log(f"  {f}: {os.path.getsize(os.path.join(OUT, f)) / 1024:.0f} KB")
