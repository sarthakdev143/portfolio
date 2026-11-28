# scripts/blender/trident_detail.py
# The live site's hero trident with its crafted surface (scripts/blender/trident_art.py),
# baked for the browser. Runs on GitHub Actions (.github/workflows/bake-trident.yml),
# never on a laptop.
#
# The game mesh is exactly the old public/ocean/trident.glb's: scripts/trident_model.py's
# trident, decimated to 0.3 as scripts/web-trident.py does, so its silhouette and bounds
# are the opening film's. It gets a fresh UV unwrap (the shaft cut under its collars, the
# head given a larger share of the texture), then:
#   1. every texel is located on the mesh's own triangles (the ones the GLB exports);
#   2. numpy evaluates the engraving, chasing and hammer work there and tips each
#      texel's normal by the slope of that relief (2x supersampled);
#   3. those normals are written in tangent space against exactly the frame three.js r187
#      builds when a mesh has no tangents (getTangentFrame: the UVs' screen derivatives),
#      read with normalScale (1, -1) as GLTFLoader does for glTF UVs, so the browser
#      gets back the normals meant, to 8 bits;
#   4. Cycles bakes the ambient occlusion;
#   5. the maps are encoded (WebP, and AVIF for comparison), decoded again, and scored
#      the way three will read them.
# Out: trident-detail.glb (positions, normals, UVs), trident-normal.png/.webp (+Y up),
# trident-masks.png/.webp (R occlusion, G recess, B edge), preview-nobj.png (the
# shipped normal map as three reconstructs it, object space, for the preview renders),
# nobj.npy (the intended normals), and debug views.
#
#   blender -b --python-exit-code 1 -P scripts/blender/trident_detail.py -- --out out [--size 1024]
import argparse
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import time
import zlib

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
sys.path.insert(0, HERE)
from trident_model import build_trident  # noqa: E402
import trident_art as art  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="out")
ap.add_argument("--size", type=int, default=1024)
ap.add_argument("--ao-samples", type=int, default=512)
ap.add_argument("--head-scale", type=float, default=1.4)
ap.add_argument("--normal-q", type=int, default=82, help="AVIF quality of the shipped normal map")
ap.add_argument("--masks-q", type=int, default=60, help="AVIF quality of the shipped masks")
args = ap.parse_args(argv)
OUT = os.path.abspath(args.out)
os.makedirs(OUT, exist_ok=True)
S = args.size
SS = 2 * S  # the supersampled grid the detail is evaluated on
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)


# ── Small tools ──────────────────────────────────────────────────────────────────────


def write_png(path, arr):
    """8-bit PNG from a (rows, cols[, channels]) float array in 0-1, first row at the
    bottom (Blender's pixel order; PNG stores the top row first)."""
    a = np.clip(np.round(np.asarray(arr) * 255.0), 0, 255).astype(np.uint8)
    if a.ndim == 2:
        a = a[:, :, None]
    a = a[::-1]
    h, w, c = a.shape
    raw = b"".join(b"\x00" + a[y].tobytes() for y in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    ctype = {1: 0, 3: 2, 4: 6}[c]
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, ctype, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(data)


def read_image(path):
    """(rows, cols, 3) floats 0-1, first row at the bottom, as stored (no colour transform)."""
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(img.size[1], img.size[0], 4)[:, :, :3].astype(np.float64)
    bpy.data.images.remove(img)
    return a


def glb_bounds(path):
    """POSITION min/max of a GLB's first primitive, back in Blender axes (z up)."""
    b = open(path, "rb").read()
    jlen = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20 : 20 + jlen])
    acc = j["accessors"][j["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
    lo, hi = acc["min"], acc["max"]
    # glTF (x, y, z) = Blender (x, z, -y)
    return np.array([lo[0], -hi[2], lo[1]]), np.array([hi[0], -lo[2], hi[1]])


def down2(a):
    return 0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def dilate(img, filled, iters):
    """Spreads each island's edge texels outward into the empty texture (the margins that
    keep filtering and mipmaps from pulling in the background)."""
    img = img.copy()
    filled = filled.copy()
    for _ in range(iters):
        if filled.all():
            break
        acc = np.zeros_like(img)
        cnt = np.zeros(filled.shape)
        for sh in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(img * filled[..., None], sh, (0, 1))
            cnt += np.roll(filled, sh, (0, 1))
        new = (~filled) & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        filled |= new
    return img


def blur_masked(img, filled, passes=2):
    """A small blur of a 2D map that only mixes texels of the surface (smooths the
    occlusion's sampling noise)."""
    w = filled.astype(np.float64)
    a = img * w
    for _ in range(passes):
        for axis in (0, 1):
            a = (np.roll(a, 1, axis) + 2 * a + np.roll(a, -1, axis)) / 4
            w = (np.roll(w, 1, axis) + 2 * w + np.roll(w, -1, axis)) / 4
    return np.where(filled, a / np.maximum(w, 1e-9), img)


PARTS = art.parts()


def pieces(me):
    """Which of PARTS each face of a trident mesh belongs to. build_trident() joins
    separate shells, so each piece is a connected island; the islands' box centres are
    matched to the model's pieces."""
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
    # The curve tubes (crossbar, prongs) keep their end caps as separate flat islands;
    # each joins the tube it closes (its rim sits on the tube's end ring).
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


# ── The film's model, for its smooth normals ────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
film = build_trident()
fm = film.data
fm.calc_loop_triangles()
f_loops = np.empty(len(fm.loop_triangles) * 3, np.int64)
fm.loop_triangles.foreach_get("loops", f_loops)
f_loops = f_loops.reshape(-1, 3)
f_poly = np.empty(len(fm.loop_triangles), np.int64)
fm.loop_triangles.foreach_get("polygon_index", f_poly)
f_lv = np.empty(len(fm.loops), np.int64)
fm.loops.foreach_get("vertex_index", f_lv)
f_co = np.array([v.co[:] for v in fm.vertices])
f_cn = np.empty(len(fm.loops) * 3)
fm.corner_normals.foreach_get("vector", f_cn)
f_cn = f_cn.reshape(-1, 3)
f_part = pieces(fm)[f_poly]
film_bvh = BVHTree.FromPolygons([tuple(v) for v in f_co], [tuple(t) for t in f_lv[f_loops]])
log(f"film model: {len(fm.vertices)} verts, {len(f_loops)} triangles")
bpy.data.objects.remove(film)

# ── The game mesh ────────────────────────────────────────────────────────────────────
ob = build_trident()
dec = ob.modifiers.new("Lighter", "DECIMATE")
dec.ratio = 0.3
bpy.ops.object.modifier_apply(modifier="Lighter")
me = ob.data
co = np.array([v.co[:] for v in me.vertices])
lo, hi = co.min(0), co.max(0)
log(f"game mesh: {len(me.vertices)} verts, {len(me.polygons)} faces, bounds {lo.round(4)} {hi.round(4)}")
old = os.path.join(ROOT, "public", "ocean", "trident.glb")
if os.path.exists(old):
    olo, ohi = glb_bounds(old)
    dev = max(np.abs(olo - lo).max(), np.abs(ohi - hi).max())
    log(f"old trident.glb bounds {olo.round(4)} {ohi.round(4)}: max difference {dev:.5f}")
    # fitTo() and the scene's head offset read these bounds; they must not move.
    assert dev < 0.005, "the game mesh's bounds differ from public/ocean/trident.glb"
face_part = pieces(me)
face_z = np.array([p.center.z for p in me.polygons])

# ── UVs ──────────────────────────────────────────────────────────────────────────────
# A fresh unwrap: the primitives' own UV maps survive the join and overlap, so drop them.
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
sc.tool_settings.use_uv_select_sync = True
bpy.ops.object.mode_set(mode="EDIT")
# Every piece but the blades is unwrapped along its own form (trident_art.chart): the
# shaft cut into lengths where its collars hide the seams (unwrapped whole, its 12.6
# units would set the packing's scale), the rings, tubes and spheres as rectangles, the
# cones unrolled exactly. The blades and barbs, leaf-shaped, get Blender's smart project.
CUTS = (-6.6, -4.3, -2.0, 0.3, 2.6, 4.25)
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
        if part["kind"] == "shaft":  # each length its own island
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
# The head is what the camera comes close to: more texels there.
bm = bmesh.from_edit_mesh(me)
bm.faces.ensure_lookup_table()
bm.faces.index_update()
uvl = bm.loops.layers.uv.active
for f in bm.faces:
    if art.is_head(PARTS[face_part[f.index]]):
        for l in f.loops:
            l[uvl].uv *= args.head_scale
bmesh.update_edit_mesh(me)
# Blender's packer does better on some layouts with exact shapes, on others with boxes
# (most of these islands are rectangles): try both, keep the fuller.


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
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL", scale=True, margin_method="FRACTION", margin=0.007, shape_method=shape)
    return uv_cover()


covers = {shape: pack(shape) for shape in ("AABB", "CONCAVE")}
log("packing: " + ", ".join(f"{k} {v:.3f}" for k, v in covers.items()))
if covers["AABB"] > covers["CONCAVE"]:
    pack("AABB")
bpy.ops.object.mode_set(mode="OBJECT")

uvs = np.empty(len(me.loops) * 2, np.float64)
me.uv_layers.active.data.foreach_get("uv", uvs)
uvs = uvs.reshape(-1, 2)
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
tp = co[loop_vert[lt_loops]]  # (T, 3, 3) corners
tuv = uvs[lt_loops]  # (T, 3, 2)
a3 = 0.5 * np.linalg.norm(np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0]), axis=1)
e1, e2 = tuv[:, 1] - tuv[:, 0], tuv[:, 2] - tuv[:, 0]
a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
kinds = np.array([PARTS[face_part[p]]["kind"] for p in lt_poly])
log(f"UV coverage {a2.sum():.3f}; texels per unit at {S}: " + ", ".join(f"{k} {S * math.sqrt(a2[kinds == k].sum() / a3[kinds == k].sum()):.0f}" for k in dict.fromkeys(kinds)))

# ── Where every texel sits ──────────────────────────────────────────────────────────
# Rasterised from the mesh's loop triangles (the GLB's own triangles) at SS: texel
# centres at ((i + 0.5) / SS, (j + 0.5) / SS), row 0 at v = 0 (Blender's pixel order).
t = time.time()
tid = np.full((SS, SS), -1, np.int64)
bary = np.zeros((SS, SS, 3))
uvp = tuv * SS - 0.5
for k in range(len(uvp)):
    a, b, c = uvp[k]
    d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(d) < 1e-12:
        continue
    x0, x1 = max(int(np.floor(min(a[0], b[0], c[0]))), 0), min(int(np.ceil(max(a[0], b[0], c[0]))), SS - 1)
    y0, y1 = max(int(np.floor(min(a[1], b[1], c[1]))), 0), min(int(np.ceil(max(a[1], b[1], c[1]))), SS - 1)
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
w = bary[filled]
P = (tp[ti] * w[:, :, None]).sum(1)
N = unit((cn[lt_loops[ti]] * w[:, :, None]).sum(1))
pid = np.full((SS, SS), -1, np.int64)
pid[filled] = face_part[lt_poly[ti]]
log(f"rasterised {len(uvp)} triangles at {SS}px in {time.time() - t:.1f}s: {filled.mean() * 100:.1f}% surface")

# The cast surface's normal at each texel comes from the film's full model (the nearest
# point on the same piece, its smooth normal there), so the relief sits on the film's
# smooth blades and crisp flutes rather than on the decimated mesh's facets. The tangent
# frame stays the game mesh's: that is what three builds.
t = time.time()
hits = [film_bvh.find_nearest(tuple(p), 0.06) for p in P]
fidx = np.array([h[2] if h[2] is not None else -1 for h in hits])
floc = np.array([h[0][:] if h[0] is not None else (0.0, 0.0, 0.0) for h in hits])
pidf = pid[filled]
use = (fidx >= 0) & (f_part[np.maximum(fidx, 0)] == pidf)
tv = f_co[f_lv[f_loops[fidx[use]]]]  # (n, 3, 3)
d0, d1, d2 = tv[:, 1] - tv[:, 0], tv[:, 2] - tv[:, 0], floc[use] - tv[:, 0]
g00, g01, g11 = (d0 * d0).sum(1), (d0 * d1).sum(1), (d1 * d1).sum(1)
g20, g21 = (d2 * d0).sum(1), (d2 * d1).sum(1)
den = np.maximum(g00 * g11 - g01 * g01, 1e-20)
bv = (g11 * g20 - g01 * g21) / den
bw = (g00 * g21 - g01 * g20) / den
bu = 1.0 - bv - bw
NB = N.copy()
NB[use] = unit(f_cn[f_loops[fidx[use]]][:, 0] * bu[:, None] + f_cn[f_loops[fidx[use]]][:, 1] * bv[:, None] + f_cn[f_loops[fidx[use]]][:, 2] * bw[:, None])
log(f"film normals for {use.mean() * 100:.1f}% of texels in {time.time() - t:.1f}s; they differ from the game mesh's by {np.degrees(np.median(np.arccos(np.clip((NB * N).sum(1), -1, 1)))):.2f} deg median")

# three's tangent frame at each texel (normalmap_pars_fragment getTangentFrame), with the
# triangle's edges standing in for the screen derivatives (the frame is the same for any
# pair spanning the triangle). Blender's v runs opposite to glTF's, so this B is three's
# times -1, which normalScale.y = -1 undoes.
ed1 = (tp[:, 1] - tp[:, 0])[ti]
ed2 = (tp[:, 2] - tp[:, 0])[ti]
st0 = e1[ti]
st1 = e2[ti]
q1p = np.cross(ed2, N)
q0p = np.cross(N, ed1)
TT = q1p * st0[:, :1] + q0p * st1[:, :1]
BB = q1p * st0[:, 1:] + q0p * st1[:, 1:]
sc_ = 1.0 / np.sqrt(np.maximum(np.maximum((TT * TT).sum(1), (BB * BB).sum(1)), 1e-30))
TT *= sc_[:, None]
BB *= sc_[:, None]

# ── The detail ───────────────────────────────────────────────────────────────────────
nobj = NB.copy()
height = np.zeros(len(P))
recess = np.zeros(len(P))
edge = np.zeros(len(P))
for k, part in enumerate(PARTS):
    sel = pidf == k
    if not sel.any():
        continue
    t = time.time()
    n, h, r, e = art.perturb(part, P[sel], NB[sel], eps=0.0012)
    nobj[sel], height[sel], recess[sel], edge[sel] = n, h, r, e
    log(f"  {part['kind']:9s} #{k:2d}: {sel.sum():8d} texels, {time.time() - t:5.1f}s")

# Tangent space, solved so that three's normalize(T x + B y + N z) gives nobj back.
gz = (nobj * N).sum(1)
nt_ = nobj - gz[:, None] * N
g11, g12, g22 = (TT * TT).sum(1), (TT * BB).sum(1), (BB * BB).sum(1)
r1, r2 = (nt_ * TT).sum(1), (nt_ * BB).sum(1)
det = np.maximum(g11 * g22 - g12 * g12, 1e-12)
mx = (g22 * r1 - g12 * r2) / det
my = (g11 * r2 - g12 * r1) / det
tan = unit(np.stack([mx, my, np.maximum(gz, 0.05)], axis=1))


def grid(vals, fill):
    """Puts per-texel values back on the SS grid (fill elsewhere)."""
    g = np.empty((SS, SS) + ((len(fill),) if isinstance(fill, tuple) else ()))
    g[...] = fill
    g[filled] = vals
    return g


fill1 = down2(filled.astype(np.float64)) > 0
tan1 = unit(down2(dilate(grid(tan, (0.0, 0.0, 1.0)), filled, 4)))
tan1[~fill1] = (0.0, 0.0, 1.0)
tan1 = dilate(tan1, fill1, 24)
write_png(os.path.join(OUT, "trident-normal.png"), tan1 * 0.5 + 0.5)
no1 = unit(down2(dilate(grid(nobj, (0.0, 0.0, 1.0)), filled, 4)))
np.save(os.path.join(OUT, "nobj.npy"), no1.astype(np.float16))
rec1 = down2(dilate(grid(recess, 0.0)[..., None], filled, 4))[..., 0]
edge1 = down2(dilate(grid(edge, 0.0)[..., None], filled, 4))[..., 0]
h1 = down2(grid(height, 0.0))
log(f"normal tilt from the cast surface: median {np.degrees(np.median(np.arccos(np.clip(tan1[fill1][:, 2], -1, 1)))):.1f} deg")

# ── Occlusion ────────────────────────────────────────────────────────────────────────
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.use_denoising = False
sc.cycles.samples = args.ao_samples
sc.world = bpy.data.worlds.new("Bake")
sc.world.light_settings.distance = 0.6
mat = bpy.data.materials.new("Bake")
mat.use_nodes = True
target = mat.node_tree.nodes.new("ShaderNodeTexImage")
aoimg = bpy.data.images.new("ao", S, S, alpha=True, float_buffer=True, is_data=True)
target.image = aoimg
mat.node_tree.nodes.active = target
me.materials.clear()
me.materials.append(mat)
t = time.time()
bpy.ops.object.bake(type="AO", margin=16, margin_type="EXTEND", use_clear=True, target="IMAGE_TEXTURES")
ao = np.empty(S * S * 4, np.float32)
aoimg.pixels.foreach_get(ao)
ao = ao.reshape(S, S, 4)[:, :, 0].astype(np.float64)
log(f"baked occlusion x{args.ao_samples} in {time.time() - t:.1f}s")
ao = blur_masked(ao, fill1, passes=2)
# Darkened a little more in the cuts, so the engraving also reads in what it reflects.
occ = np.clip(ao, 0.0, 1.0) * (1.0 - 0.3 * rec1)
masks = np.stack([occ, rec1, edge1], axis=2)
masks[~fill1] = (1.0, 0.0, 0.0)
masks = dilate(masks, fill1, 24)
write_png(os.path.join(OUT, "trident-masks.png"), masks)

# ── Debug views ──────────────────────────────────────────────────────────────────────
write_png(os.path.join(OUT, "debug-height.png"), np.clip(0.5 + h1 / 0.03, 0, 1))
write_png(os.path.join(OUT, "debug-nobj.png"), no1 * 0.5 + 0.5)
hue = np.where(fill1, (down2(np.maximum(pid, 0).astype(np.float64)) * 0.6180339) % 1.0, 0.0)
write_png(os.path.join(OUT, "debug-uv.png"), np.stack([hue, (hue * 3.1) % 1.0, fill1 * 0.6], axis=2))

# ── Encodings, scored as three will read them ──────────────────────────────────────
# Per output texel: the frame and the intended normal, at the shipped size.
T1 = down2(dilate(grid(TT, (0.0, 0.0, 0.0)), filled, 4))
B1 = down2(dilate(grid(BB, (0.0, 0.0, 0.0)), filled, 4))
N1 = unit(down2(dilate(grid(N, (0.0, 0.0, 1.0)), filled, 4)))
detail = fill1 & (np.degrees(np.arccos(np.clip((no1 * N1).sum(2), -1, 1))) > 3.0)
plain = fill1 & ~detail


def reconstruct(tmap):
    """What three makes of a decoded tangent map (0-1 RGB, Blender row order)."""
    m = tmap * 2.0 - 1.0
    return unit(T1 * m[..., :1] + B1 * m[..., 1:2] + N1 * m[..., 2:3])


def score(name, tmap):
    n = reconstruct(tmap)
    err = np.degrees(np.arccos(np.clip((n * no1).sum(2), -1, 1)))
    log(f"  {name:22s} detail: median {np.median(err[detail]):5.2f} p90 {np.percentile(err[detail], 90):5.2f} | plain: median {np.median(err[plain]):5.2f} p99 {np.percentile(err[plain], 99):5.2f} deg")
    return n


def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)


dec = os.path.join(OUT, "dec")
os.makedirs(dec, exist_ok=True)


def webp(src, dst, q):
    run(["cwebp", "-quiet", "-m", "6", "-sharp_yuv", "-metadata", "none", "-q", str(q), src, "-o", dst])
    run(["dwebp", "-quiet", dst, "-o", dst + ".png"])
    return read_image(dst + ".png")


def avif(src, dst, q):
    # 4:4:4: the channels are independent data, not colour, so no chroma subsampling.
    run(["avifenc", "-y", "444", "-q", str(q), "-s", "3", "-j", "all", src, dst])
    run(["avifdec", dst, dst + ".png"])
    return read_image(dst + ".png")


def kb(f):
    return f"{os.path.getsize(f) // 1024} KB"


NPNG = os.path.join(OUT, "trident-normal.png")
MPNG = os.path.join(OUT, "trident-masks.png")
log("normal map, error against the intended normals as three reconstructs them:")
score("png (8-bit)", read_image(NPNG))
for q in (70, 90):
    f = os.path.join(dec, f"normal-q{q}.avif")
    n_ = avif(NPNG, f, q)
    score(f"avif 444 q{q} {kb(f)}", n_)
f = os.path.join(OUT, "trident-normal.avif")
nobj_ship = score(f"shipped avif q{args.normal_q}", avif(NPNG, f, args.normal_q))
log(f"  (shipped: trident-normal.avif, {kb(f)})")
shutil.copy(f + ".png", os.path.join(dec, "normal-shipped.png"))
f = os.path.join(OUT, "trident-normal.webp")
score("fallback webp q90", webp(NPNG, f, 90))
log(f"  (fallback: trident-normal.webp, {kb(f)})")
# The preview renders read normals as three will reconstruct them from the shipped map,
# spread into the margins, so filtering at seams pulls in neighbours, not a default.
write_png(os.path.join(OUT, "preview-nobj.png"), dilate(nobj_ship * fill1[..., None], fill1, 24) * 0.5 + 0.5)


def mask_err(name, mm, f):
    e = np.abs(mm - masks)[fill1].mean(0)
    log(f"  masks {name:18s} {kb(f)}: mean abs error R {e[0]:.4f} G {e[1]:.4f} B {e[2]:.4f}")


log("masks:")
for q in (64, 90):
    f = os.path.join(dec, f"masks-q{q}.avif")
    mask_err(f"avif 444 q{q}", avif(MPNG, f, q), f)
f = os.path.join(OUT, "trident-masks.avif")
mask_err(f"shipped avif q{args.masks_q}", avif(MPNG, f, args.masks_q), f)
shutil.copy(f + ".png", os.path.join(dec, "masks.png"))
f = os.path.join(OUT, "trident-masks.webp")
mask_err("fallback webp q88", webp(MPNG, f, 88), f)
for f in os.listdir(OUT):  # the decoded copies were for scoring; they don't ship
    if f.endswith(".avif.png") or f.endswith(".webp.png"):
        shutil.move(os.path.join(OUT, f), os.path.join(dec, f))

# ── The GLB ──────────────────────────────────────────────────────────────────────────
me.materials.clear()
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
glb = os.path.join(OUT, "trident-detail.glb")
bpy.ops.export_scene.gltf(
    filepath=glb,
    export_format="GLB",
    use_selection=True,
    export_texcoords=True,
    export_normals=True,
    export_tangents=False,
    export_materials="NONE",
    export_attributes=False,
    export_cameras=False,
    export_lights=False,
    export_yup=True,
)
total = 0
for f in sorted(os.listdir(OUT)):
    p = os.path.join(OUT, f)
    if os.path.isfile(p):
        log(f"  {f}: {os.path.getsize(p) / 1024:.0f} KB")
for f in ("trident-detail.glb", "trident-normal.avif", "trident-masks.avif"):
    total += os.path.getsize(os.path.join(OUT, f))
log(f"shipped (GLB + AVIF maps): {total / 1024:.0f} KB")
