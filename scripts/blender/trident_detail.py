# scripts/blender/trident_detail.py
# The live site's hero trident with its crafted surface (scripts/blender/trident_art.py),
# baked for the browser. Runs on GitHub Actions (.github/workflows/bake-trident.yml),
# never on a laptop.
#
# The game mesh is exactly the old public/ocean/trident.glb's: scripts/trident_model.py's
# trident, decimated to 0.3 as scripts/web-trident.py does, so its silhouette and bounds
# are the opening film's. It gets a fresh UV unwrap (the head given a larger share), then
#   1. Cycles bakes where every texel sits on it (position, normal, which piece);
#   2. numpy evaluates the engraving, chasing and hammer work there and tips each
#      texel's normal by the slope of that relief (2x supersampled);
#   3. Cycles turns those normals into a tangent-space normal map against the mesh's
#      own tangents, and bakes its ambient occlusion;
#   4. out: trident-detail.glb (positions, normals, UVs), trident-normal.png (OpenGL
#      convention, +Y up) and trident-masks.png (R occlusion, G recess, B edge), plus
#      debug views and nobj.npy (the intended object-space normals, for the check in
#      trident_preview.py).
#
#   blender -b --python-exit-code 1 -P scripts/blender/trident_detail.py -- --out out [--size 1024]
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

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="out")
ap.add_argument("--size", type=int, default=1024)
ap.add_argument("--ao-samples", type=int, default=128)
ap.add_argument("--head-scale", type=float, default=1.35)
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
    """8-bit PNG from a (rows, cols, channels) float array in 0-1, first row at the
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


def glb_bounds(path):
    """POSITION min/max of a GLB's first primitive, back in Blender axes (z up)."""
    b = open(path, "rb").read()
    jlen = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20 : 20 + jlen])
    acc = j["accessors"][j["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
    lo, hi = acc["min"], acc["max"]
    # glTF (x, y, z) = Blender (x, z, -y)
    return np.array([lo[0], -hi[2], lo[1]]), np.array([hi[0], -lo[2], hi[1]])


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def new_image(name, size, fill=(0.0, 0.0, 0.0, 0.0)):
    img = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True, is_data=True)
    img.colorspace_settings.name = "Non-Color"
    img.generated_color = fill
    return img


def down2(a):
    return 0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2])


def dilate(img, filled, iters):
    """Spreads each island's edge texels outward into the empty texture, so mipmaps never
    pull in the background."""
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


# ── The game mesh ────────────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
ob = build_trident()
plain = np.array([v.co[:] for v in ob.data.vertices])
log(f"model: {len(ob.data.vertices)} verts, z {plain[:, 2].min():.3f}..{plain[:, 2].max():.3f}")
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

# Which piece each face belongs to: build_trident() joins separate shells, so each one
# is a connected island; match the islands' box centres to the model's pieces.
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
# The curve tubes (crossbar, prongs) keep their end caps as separate flat islands; each
# joins the tube it closes (its rim sits exactly on the tube's end ring).
flat, solid = [], []
for r in np.unique(roots):
    c = co[roots == r]
    (flat if np.linalg.svd(c - c.mean(0), compute_uv=False)[-1] < 1e-4 else solid).append(r)
for r in flat:
    c = co[roots == r]
    best = min(solid, key=lambda s: np.min(np.linalg.norm(co[roots == s][None, :, :] - c[:, None, :], axis=2)))
    roots[roots == r] = best
log(f"{len(flat)} flat caps joined to their tubes")
isl = {}
for r in np.unique(roots):
    c = co[roots == r]
    isl[r] = ((c.min(0) + c.max(0)) / 2, len(c))
PARTS = art.parts()
pairs = sorted((np.hypot(ctr[0] - p["centre"][0], ctr[2] - p["centre"][1]) + abs(ctr[1]), r, k) for r, (ctr, _) in isl.items() for k, p in enumerate(PARTS))
part_of, used = {}, set()
for d, r, k in pairs:
    if r in part_of or k in used:
        continue
    part_of[r] = k
    used.add(k)
worst = max(np.hypot(isl[r][0][0] - PARTS[k]["centre"][0], isl[r][0][2] - PARTS[k]["centre"][1]) for r, k in part_of.items())
log(f"{len(isl)} islands for {len(PARTS)} pieces, worst centre match {worst:.3f}")
assert len(isl) == len(PARTS) and len(part_of) == len(PARTS) and worst < 0.25, "the model's pieces did not match trident_art.PARTS"
face_part = np.array([part_of[roots[p.vertices[0]]] for p in me.polygons])
pa = me.attributes.new("pid", "FLOAT", "FACE")
pa.data.foreach_set("value", face_part.astype(np.float32))

# A fresh unwrap: the primitives' own UV maps survive the join and overlap, so drop them.
while me.uv_layers:
    me.uv_layers.remove(me.uv_layers[0])
me.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
sc.tool_settings.use_uv_select_sync = True
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.average_islands_scale()
# The head is what the camera comes close to: more texels there.
bm = bmesh.from_edit_mesh(me)
uvl = bm.loops.layers.uv.active
pidl = bm.faces.layers.float.get("pid")
for f in bm.faces:
    if art.is_head(PARTS[int(round(f[pidl]))]):
        for l in f.loops:
            l[uvl].uv *= args.head_scale
bmesh.update_edit_mesh(me)
bpy.ops.uv.pack_islands(rotate=True, rotate_method="ANY", scale=True, margin_method="FRACTION", margin=0.008, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")

# Texel density per piece, for the record.
uvs = np.empty(len(me.loops) * 2, np.float32)
me.uv_layers.active.data.foreach_get("uv", uvs)
uvs = uvs.reshape(-1, 2)
dens = {}
cover = 0.0
for p in me.polygons:
    vs = [co[me.loops[i].vertex_index] for i in p.loop_indices]
    us = [uvs[i] for i in p.loop_indices]
    a3 = a2 = 0.0
    for i in range(1, len(vs) - 1):
        a3 += 0.5 * np.linalg.norm(np.cross(vs[i] - vs[0], vs[i + 1] - vs[0]))
        e1, e2 = us[i] - us[0], us[i + 1] - us[0]
        a2 += 0.5 * abs(e1[0] * e2[1] - e1[1] * e2[0])
    cover += a2
    k = PARTS[face_part[p.index]]["kind"]
    d = dens.setdefault(k, [0.0, 0.0])
    d[0] += a3
    d[1] += a2
log(f"UV coverage {cover:.3f}; texels per unit at {S}: " + ", ".join(f"{k} {S * math.sqrt(v[1] / v[0]):.0f}" for k, v in dens.items() if v[0] > 0))

# ── Bakes ────────────────────────────────────────────────────────────────────────────
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.use_denoising = False
sc.render.bake.margin = 16
sc.render.bake.margin_type = "EXTEND"
sc.world = bpy.data.worlds.new("Bake")
mat = bpy.data.materials.new("Bake")
mat.use_nodes = True
nt = mat.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
out = nt.nodes.new("ShaderNodeOutputMaterial")
emit = nt.nodes.new("ShaderNodeEmission")
nt.links.new(emit.outputs[0], out.inputs["Surface"])
target = nt.nodes.new("ShaderNodeTexImage")
nt.nodes.active = target
me.materials.clear()
me.materials.append(mat)


def madd(sock, mul, add):
    n = nt.nodes.new("ShaderNodeVectorMath")
    n.operation = "MULTIPLY_ADD"
    nt.links.new(sock, n.inputs[0])
    n.inputs[1].default_value = (mul, mul, mul)
    n.inputs[2].default_value = (add, add, add)
    return n.outputs[0]


def bake(kind, img, samples=1, **kw):
    target.image = img
    nt.nodes.active = target
    sc.cycles.samples = samples
    t = time.time()
    bpy.ops.object.bake(type=kind, margin=16, margin_type="EXTEND", use_clear=True, target="IMAGE_TEXTURES", **kw)
    log(f"baked {kind} {img.size[0]}px x{samples} in {time.time() - t:.1f}s")
    return pixels(img)


tc = nt.nodes.new("ShaderNodeTexCoord")
geo = nt.nodes.new("ShaderNodeNewGeometry")
attr = nt.nodes.new("ShaderNodeAttribute")
attr.attribute_type = "GEOMETRY"
attr.attribute_name = "pid"
POS = 20.0  # positions are baked as p / 20 + 0.5 (the trident spans about +-10)
nt.links.new(madd(tc.outputs["Object"], 1.0 / POS, 0.5), emit.inputs["Color"])
pos = bake("EMIT", new_image("pos", SS))
nt.links.new(madd(geo.outputs["Normal"], 0.5, 0.5), emit.inputs["Color"])
nrm = bake("EMIT", new_image("nrm", SS))
pidm = nt.nodes.new("ShaderNodeMath")
pidm.operation = "MULTIPLY_ADD"
nt.links.new(attr.outputs["Fac"], pidm.inputs[0])
pidm.inputs[1].default_value = 1.0 / 64.0
pidm.inputs[2].default_value = 1.0 / 64.0
nt.links.new(pidm.outputs[0], emit.inputs["Color"])
pidimg = bake("EMIT", new_image("pid", SS))
sc.world.light_settings.distance = 0.6
ao = bake("AO", new_image("ao", S, (1, 1, 1, 1)), samples=args.ao_samples)[:, :, 0]

pid = np.round(pidimg[:, :, 0] * 64.0 - 1.0).astype(np.int32)
filled = pid >= 0
P = (pos[:, :, :3].astype(np.float64) - 0.5) * POS
N = nrm[:, :, :3].astype(np.float64) * 2.0 - 1.0
N /= np.maximum(np.linalg.norm(N, axis=2), 1e-9)[..., None]
log(f"{filled.mean() * 100:.1f}% of the {SS}px grid is surface (with margins)")

# ── The detail ───────────────────────────────────────────────────────────────────────
nobj = np.zeros((SS, SS, 3))
nobj[..., 2] = 1.0
height = np.zeros((SS, SS))
recess = np.zeros((SS, SS))
edge = np.zeros((SS, SS))
for k, part in enumerate(PARTS):
    sel = pid == k
    if not sel.any():
        continue
    t = time.time()
    n, h, r, e = art.perturb(part, P[sel], N[sel], eps=0.0012)
    nobj[sel], height[sel], recess[sel], edge[sel] = n, h, r, e
    log(f"  {part['kind']:9s} #{k:2d}: {sel.sum():8d} texels, {time.time() - t:5.1f}s")
nobj[~filled] = N[~filled]

# Cycles converts the object-space normals into the mesh's tangent space (MikkTSpace,
# the same tangents Blender and glTF use), read back texel for texel.
src = new_image("nobj", SS)
buf = np.concatenate([nobj * 0.5 + 0.5, np.ones((SS, SS, 1))], axis=2).astype(np.float32)
src.pixels.foreach_set(buf.ravel())
src.update()
for n in list(nt.nodes):
    if n not in (out, target):
        nt.nodes.remove(n)
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = src
tex.interpolation = "Closest"
nm = nt.nodes.new("ShaderNodeNormalMap")
nm.space = "OBJECT"
nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
dif = nt.nodes.new("ShaderNodeBsdfDiffuse")
nt.links.new(nm.outputs["Normal"], dif.inputs["Normal"])
nt.links.new(dif.outputs[0], out.inputs["Surface"])
ntan = bake("NORMAL", new_image("ntan", SS), normal_space="TANGENT", normal_r="POS_X", normal_g="POS_Y", normal_b="POS_Z")

# ── Down to the shipped size ─────────────────────────────────────────────────────────
fill1 = down2(filled.astype(np.float64)) > 0
tn = ntan[:, :, :3].astype(np.float64) * 2.0 - 1.0
tn = down2(tn)
tn /= np.maximum(np.linalg.norm(tn, axis=2), 1e-9)[..., None]
tn[~fill1] = (0.0, 0.0, 1.0)
tn = dilate(tn, fill1, 24)
write_png(os.path.join(OUT, "trident-normal.png"), tn * 0.5 + 0.5)
# Occlusion: the pieces crowding each other, darkened a little more in the cuts, so the
# engraving also reads in what the metal reflects.
rec1 = down2(recess)
edge1 = down2(edge)
occ = np.clip(ao, 0.0, 1.0) * (1.0 - 0.35 * rec1)
masks = np.stack([occ, rec1, edge1], axis=2)
masks[~fill1] = (1.0, 0.0, 0.0)
masks = dilate(masks, fill1, 24)
write_png(os.path.join(OUT, "trident-masks.png"), masks)
no1 = down2(nobj)
no1 /= np.maximum(np.linalg.norm(no1, axis=2), 1e-9)[..., None]
np.save(os.path.join(OUT, "nobj.npy"), no1.astype(np.float16))
np.save(os.path.join(OUT, "fill.npy"), fill1)
# Debug views: the relief as a height map, the object-space normals, the pieces.
h1 = down2(height)
write_png(os.path.join(OUT, "debug-height.png"), np.clip(0.5 + h1 / 0.03, 0, 1))
write_png(os.path.join(OUT, "debug-nobj.png"), no1 * 0.5 + 0.5)
hue = np.where(fill1, (down2(pid.astype(np.float64)) * 0.6180339) % 1.0, 0.0)
write_png(os.path.join(OUT, "debug-uv.png"), np.stack([hue, (hue * 3.1) % 1.0, fill1 * 0.6], axis=2))
log(f"normal tilt from the cast surface: median {np.degrees(np.median(np.arccos(np.clip(tn[fill1][:, 2], -1, 1)))):.1f} deg")

# ── The GLB ──────────────────────────────────────────────────────────────────────────
me.attributes.remove(me.attributes["pid"])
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
log(f"exported {glb}: {os.path.getsize(glb) / 1024:.0f} KB")
for f in sorted(os.listdir(OUT)):
    log(f"  {f}: {os.path.getsize(os.path.join(OUT, f)) / 1024:.0f} KB")
