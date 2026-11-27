# scripts/plates/plate.py
# A section's backdrop ("plate"), rendered in Cycles the way the opening film is: deep
# water, a caustic beam from the surface, real materials. It's rendered from the exact
# pose the site's camera holds while that section is read (components/ocean/engine.ts),
# with a wider lens so phones and pointer parallax stay covered, and it comes with a
# depth grid, so the site can stand the picture up in 3D and swim live things through it.
#
#   blender -b -P scripts/plates/plate.py -- --plate pair1 --out out/ [--res 2400x1600] [--samples 32]
#
# Writes <out>/<plate>.jpg (the picture), <plate>.depth.bin (float32 metres, row-major,
# top row first) and <plate>.json (camera, lens, grid).
import argparse
import array
import json
import math
import os
import random
import re
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--plate", required=True)
ap.add_argument("--out", default="/tmp/plates")
ap.add_argument("--res", default="2400x1600")
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--fov", type=float, default=64.0)  # vertical, degrees
ap.add_argument("--grid", default="240x160")
args = ap.parse_args(argv)
NARROW = args.plate.endswith(("-n", ":n"))
NAME = args.plate[:-2] if NARROW else args.plate
OUT = f"{NAME}-n" if NARROW else NAME

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CACHE = os.path.join(ROOT, "scripts", "plates", ".cache")
random.seed(7)

# The section depths, read from the site's own source so the two never drift.
DEPTHS = {k: float(v) for k, v in re.findall(r"^\s+(\w+): (-?[\d.]+),\s*$", open(os.path.join(ROOT, "components", "ocean", "depth.ts"), encoding="utf-8").read(), re.M)}
FAR = 150.0

def T(x, y, z):
    """Site (three.js, y up) to Blender (z up)."""
    return Vector((x, -z, y))

# ── Scene ─────────────────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = args.samples
sc.cycles.use_denoising = True
sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 4
sc.cycles.volume_bounces = 1
sc.cycles.volume_step_rate = 3.0
sc.cycles.volume_max_steps = 256
w, h = (int(x) for x in args.res.split("x"))
if NARROW:  # portrait, for phones: same height, 10:16
    w = round(h * 0.625)
sc.render.resolution_x, sc.render.resolution_y = w, h
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.quality = 88
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.3
sc.view_layers[0].use_pass_z = True

world = bpy.data.worlds.new("Deep")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.0006, 0.0045, 0.009, 1)

# The water: the same medium as the film, from the surface (site y = 0) down.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -60))
water = bpy.context.object
water.scale = (700, 700, 120)
wm = bpy.data.materials.new("Water")
wm.use_nodes = True
nt = wm.node_tree
nt.nodes.clear()
vol = nt.nodes.new("ShaderNodeVolumePrincipled")
deep = min(1.0, max(0.0, (-DEPTHS[NAME] - 9) / 90))
vol.inputs["Color"].default_value = (0.16 - 0.12 * deep, 0.5 - 0.3 * deep, 0.56 - 0.18 * deep, 1)
vol.inputs["Density"].default_value = 0.032 + 0.014 * deep
vol.inputs["Anisotropy"].default_value = 0.4
vol.inputs["Absorption Color"].default_value = (0.0, 0.05, 0.08, 1)
nt.links.new(vol.outputs["Volume"], nt.nodes.new("ShaderNodeOutputMaterial").inputs["Volume"])
water.data.materials.append(wm)

def sun_beam(target, height=32.0, energy=3.2e6, cone=80):
    """The film's light: a spot from above with a caustic gobo in its beam."""
    sun = bpy.data.lights.new("Sun", "SPOT")
    sun.energy = energy
    sun.spot_size = math.radians(cone)
    sun.spot_blend = 1.0
    sun.shadow_soft_size = 0.5
    sun.color = (0.86, 0.97, 1.0)
    sun.use_nodes = True
    lt = sun.node_tree
    tc = lt.nodes.new("ShaderNodeTexCoord")
    mp = lt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (6.0, 6.0, 6.0)
    vor = lt.nodes.new("ShaderNodeTexVoronoi")
    vor.voronoi_dimensions = "4D"
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["W"].default_value = random.uniform(0, 3)
    ramp = lt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[1].position = 0.09
    ramp.color_ramp.elements[1].color = (0.02, 0.02, 0.02, 1)
    lt.links.new(tc.outputs["Normal"], mp.inputs["Vector"])
    lt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])
    lt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    lt.links.new(ramp.outputs["Color"], lt.nodes["Emission"].inputs["Color"])
    ob = bpy.data.objects.new("Sun", sun)
    sc.collection.objects.link(ob)
    ob.location = target + Vector((-4, -6, height))
    ob.rotation_euler = (target - ob.location).to_track_quat("-Z", "Y").to_euler()

def area(name, loc, aim, energy, size, color, scatter=False):
    l = bpy.data.lights.new(name, "AREA")
    l.energy, l.size, l.color = energy, size, color
    ob = bpy.data.objects.new(name, l)
    sc.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (aim - loc).to_track_quat("-Z", "Y").to_euler()
    ob.visible_volume_scatter = scatter
    ob.visible_camera = False  # the panel itself would show as a dark square

def sky_glow(focus, energy=3.5e4):
    """The bright surface far above, as a broad soft light: it fills the water itself
    with the film's teal glow, under the sharper caustic beam."""
    area("Sky", Vector((focus.x, focus.y, -1.0)), focus, energy, 90, (0.55, 0.9, 1.0), scatter=True)

def seabed(y, size=220, rough=1.6, color=(0.42, 0.4, 0.34)):
    """Sand and silt: a wide, gently rolling floor."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=220, y_subdivisions=220, size=size, location=T(0, y, -30))
    floor = bpy.context.object
    tex = bpy.data.textures.new("Dunes", type="CLOUDS")
    tex.noise_scale = 6.0
    d = floor.modifiers.new("Dunes", "DISPLACE")
    d.texture = tex
    d.strength = rough
    m = bpy.data.materials.new("Sand")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = 1.0
    nz = m.node_tree.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 40.0
    bump = m.node_tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    m.node_tree.links.new(nz.outputs["Fac"], bump.inputs["Height"])
    m.node_tree.links.new(bump.outputs["Normal"], p.inputs["Normal"])
    floor.data.materials.append(m)
    bpy.ops.object.shade_smooth()

def fetch(asset):
    """A Poly Haven model (CC0) at 2k, downloaded once."""
    import urllib.request
    base = os.path.join(CACHE, asset)
    gl = os.path.join(base, f"{asset}_2k.gltf")
    done = os.path.join(base, ".complete-2")
    if os.path.exists(done):
        return gl
    get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "portfolio-plate-render/1.0", "Accept-Encoding": "identity"}), timeout=120)
    files = json.load(get(f"https://api.polyhaven.com/files/{asset}"))
    g = files["gltf"]["2k"]["gltf"]
    # Cut-out masks the glTF doesn't reference (a hull's broken planks, say); model()
    # wires them into the material's alpha.
    extra = {f"textures/{asset}_{k}_2k.jpg": v["2k"]["jpg"] for k, v in files.items() if k.endswith(("_mask", "_alpha")) and "2k" in v and "jpg" in v["2k"]}
    # Every file is checked against the size the API lists (a cut-off download makes the
    # importer fail deep inside), and retried; the .gltf goes last, so its presence means
    # a complete model.
    for rel, f in list(g["include"].items()) + list(extra.items()) + [(f"{asset}_2k.gltf", g)]:
        dst = os.path.join(base, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        for attempt in range(4):
            data = get(f["url"]).read()
            if len(data) == f["size"]:
                break
            print(f"{rel}: got {len(data)} of {f['size']} bytes, retrying", flush=True)
        else:
            raise RuntimeError(f"couldn't download {rel}")
        with open(dst, "wb") as fh:
            fh.write(data)
    open(done, "w").close()
    return gl

def drop_sheets(ob, planes_only=False):
    """Removes large flat sheets (the flag still flying from the wreck's stern): connected
    pieces thin one way and wide the other two. Masts, yards and ropes are thin two ways.
    With planes_only, only bare helper planes (a few faces, several square metres) go:
    they cast hard shadows through the lit water."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, doomed = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        part, stack = [], [f]
        seen.add(f.index)
        while stack:
            g = stack.pop()
            part.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        if planes_only:
            if len(part) <= 16 and sum(g.calc_area() for g in part) > 3.0:
                doomed += part
            continue
        pts = [v.co for g in part for v in g.verts]
        dims = sorted(max(p[a] for p in pts) - min(p[a] for p in pts) for a in range(3))
        if dims[0] < 0.5 and dims[1] > 3.0:
            doomed += part
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
        bm.to_mesh(ob.data)
        print(f"{ob.name}: dropped {len(doomed)} faces of flat sheet", flush=True)
    bm.free()

def model(asset, size, x, y, z, ry=0.0, rx=0.0, rz=0.0, drop=(), sheets=()):
    """Like the site's place(): largest side = size, base standing at y, turned ry."""
    if os.environ.get("PLATE_DRY"):
        return None
    bpy.ops.object.select_all(action="DESELECT")
    try:
        bpy.ops.import_scene.gltf(filepath=fetch(asset))
    except RuntimeError as err:
        # One prop that won't import (seen with cannon_01 on Linux only) shouldn't cost
        # the whole plate.
        print(f"skipping {asset}: {str(err).splitlines()[-1]}", flush=True)
        for o in list(bpy.context.selected_objects):
            bpy.data.objects.remove(o, do_unlink=True)
        return None
    objs = [o for o in bpy.context.selected_objects]
    for o in objs:
        if o.type == "MESH" and any(d in o.name.lower() for d in drop):
            bpy.data.objects.remove(o, do_unlink=True)
    objs = [o for o in bpy.data.objects if o.select_get()]
    for o in objs:
        if o.type != "MESH":
            continue
        if any(k in o.name.lower() for k in sheets):
            drop_sheets(o)
        elif sheets:
            drop_sheets(o, planes_only=True)
        for mat in o.data.materials:
            part = mat.name.removeprefix(f"{asset}_").split(".")[0]
            for kind in ("alpha",):
                path = os.path.join(CACHE, asset, "textures", f"{asset}_{part}_{kind}_2k.jpg")
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if not os.path.exists(path) or not bsdf or bsdf.inputs["Alpha"].is_linked:
                    continue
                tx = mat.node_tree.nodes.new("ShaderNodeTexImage")
                tx.image = bpy.data.images.load(path)
                tx.image.colorspace_settings.name = "Non-Color"
                mat.node_tree.links.new(tx.outputs["Color"], bsdf.inputs["Alpha"])
                print(f"{asset}: {part} cut out by its {kind}", flush=True)
    root = bpy.data.objects.new(f"{asset}_root", None)
    sc.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    s = size / max(hi - lo)
    root.scale = (s, s, s)
    root.rotation_euler = (rx, -rz, ry)
    root.location = T(x, y, z) - Vector((0, 0, lo.z * s))
    return root

# ── Built pieces: stone, columns, arches, obelisks, kelp, a trident ──────────
def stone_mat(name, base=(0.6, 0.58, 0.52), algae=0.55, rough=0.85):
    """Weathered stone: mottled, bumped, with a film of algae on what faces up."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt_ = m.node_tree
    pb = nt_.nodes["Principled BSDF"]
    pb.inputs["Roughness"].default_value = rough
    tc = nt_.nodes.new("ShaderNodeTexCoord")
    nz = nt_.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 3.0
    nz.inputs["Detail"].default_value = 8.0
    nt_.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    mott = nt_.nodes.new("ShaderNodeValToRGB")
    mott.color_ramp.elements[0].color = (base[0] * 0.7, base[1] * 0.7, base[2] * 0.7, 1)
    mott.color_ramp.elements[1].color = (*base, 1)
    nt_.links.new(nz.outputs["Fac"], mott.inputs["Fac"])
    geo = nt_.nodes.new("ShaderNodeNewGeometry")
    sep = nt_.nodes.new("ShaderNodeSeparateXYZ")
    nt_.links.new(geo.outputs["Normal"], sep.inputs["Vector"])
    up = nt_.nodes.new("ShaderNodeMapRange")
    up.inputs["From Min"].default_value = 0.35
    up.inputs["From Max"].default_value = 0.9
    up.inputs["To Max"].default_value = algae
    nt_.links.new(sep.outputs["Z"], up.inputs["Value"])
    mix = nt_.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["B"].default_value = (0.1, 0.17, 0.1, 1)
    nt_.links.new(up.outputs["Result"], mix.inputs["Factor"])
    nt_.links.new(mott.outputs["Color"], mix.inputs["A"])
    nt_.links.new(mix.outputs["Result"], pb.inputs["Base Color"])
    bn = nt_.nodes.new("ShaderNodeTexNoise")
    bn.inputs["Scale"].default_value = 18.0
    bn.inputs["Detail"].default_value = 10.0
    nt_.links.new(tc.outputs["Object"], bn.inputs["Vector"])
    bump = nt_.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    nt_.links.new(bn.outputs["Fac"], bump.inputs["Height"])
    nt_.links.new(bump.outputs["Normal"], pb.inputs["Normal"])
    return m

def finish(ob, mat, bevel=0.0):
    ob.data.materials.append(mat)
    if bevel:
        bv = ob.modifiers.new("Bevel", "BEVEL")
        bv.width = bevel
        bv.segments = 2
    return ob

def block(x, y, z, sx, sy, sz, mat, bevel=0.06, rz=0.0):
    """A dressed block centred at (x, y, z) in site coordinates; sy is its height."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=T(x, y, z))
    ob = bpy.context.object
    ob.scale = (sx, sz, sy)
    bpy.ops.object.transform_apply(scale=True)
    ob.rotation_euler = (0, -rz, 0)
    return finish(ob, mat, bevel)

# A turned vessel's outline, (radius, height) as fractions of its height.
AMPHORA = [(0.0, 0.0), (0.16, 0.0), (0.11, 0.05), (0.27, 0.18), (0.4, 0.4), (0.38, 0.57), (0.27, 0.71), (0.12, 0.82), (0.11, 0.93), (0.18, 0.99), (0.14, 1.01), (0.0, 1.01)]
URN = [(0.0, 0.0), (0.3, 0.0), (0.3, 0.06), (0.14, 0.1), (0.12, 0.3), (0.2, 0.36), (0.42, 0.55), (0.48, 0.75), (0.44, 0.86), (0.5, 0.9), (0.52, 0.96), (0.46, 0.98), (0.0, 0.98)]

def vessel(x, ybase, z, h, mat, profile=AMPHORA, rx=0.0, ry=0.0, rz=0.0):
    """A turned vessel (an amphora, an urn) standing at (x, ybase, z), h tall; rx/rz tip it."""
    bm = bmesh.new()
    vs = [bm.verts.new((r * h, 0.0, zz * h)) for r, zz in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=56, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Vessel")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Vessel", me)
    sc.collection.objects.link(ob)
    ob.location = T(x, ybase, z)
    ob.rotation_euler = (rx, -rz, ry)
    for p_ in me.polygons:
        p_.use_smooth = True
    return finish(ob, mat)

_bronze = None
def bronze():
    """Old bronze: dark, a green patina in its hollows."""
    global _bronze
    if _bronze is None:
        _bronze = bpy.data.materials.new("Bronze")
        _bronze.use_nodes = True
        pb = _bronze.node_tree.nodes["Principled BSDF"]
        pb.inputs["Base Color"].default_value = (0.32, 0.36, 0.26, 1)
        pb.inputs["Metallic"].default_value = 0.7
        pb.inputs["Roughness"].default_value = 0.45
    return _bronze

def column(x, ybase, z, height, r, mat, broken=0.0):
    """A fluted, slightly tapering column on a plinth with a capital, or snapped off."""
    block(x, ybase + 0.22, z, r * 2.7, 0.44, r * 2.7, mat)
    shaft_h = height * (1 - broken) - (0.0 if broken else 0.9)
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=r, depth=shaft_h, location=T(x, ybase + 0.44 + shaft_h / 2, z))
    sh = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(sh.data)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        t = (v.co.z + shaft_h / 2) / shaft_h
        k = (1 - 0.055 * (0.5 + 0.5 * math.cos(20 * ang))) * (1 - 0.1 * t)
        v.co.x *= k
        v.co.y *= k
        if broken and v.co.z > shaft_h / 2 - 1e-3:
            v.co.z += random.uniform(-0.35, 0.2) * r * 2 + math.sin(ang * 3) * r * 0.5
    bm.to_mesh(sh.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    finish(sh, mat)
    sh.rotation_euler = (0, 0, random.uniform(0, 6))
    top = ybase + 0.44 + shaft_h
    if not broken:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r * 1.05, depth=0.3, location=T(x, top + 0.15, z))
        bpy.ops.object.shade_smooth()
        finish(bpy.context.object, mat)
        block(x, top + 0.6, z, r * 2.6, 0.6, r * 2.6, mat)
        top += 0.9
    return top

def arch(cx, yspring, z, span, thick, depth, mat, segs=40):
    """A round stone arch over a span, its face toward the camera."""
    bm = bmesh.new()
    rings = []
    for i in range(segs + 1):
        a = math.pi * i / segs
        ring = []
        for rr in (span / 2, span / 2 + thick):
            for yy in (-depth / 2, depth / 2):
                ring.append(bm.verts.new((rr * math.cos(a), yy, rr * math.sin(a))))
        rings.append(ring)
    for i in range(segs):
        a0, a1 = rings[i], rings[i + 1]
        bm.faces.new((a0[0], a1[0], a1[1], a0[1]))
        bm.faces.new((a0[2], a0[3], a1[3], a1[2]))
        bm.faces.new((a0[0], a0[2], a1[2], a1[0]))
        bm.faces.new((a0[1], a1[1], a1[3], a0[3]))
    for ring in (rings[0], rings[-1]):
        bm.faces.new((ring[0], ring[1], ring[3], ring[2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Arch")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Arch", me)
    sc.collection.objects.link(ob)
    ob.location = T(cx, yspring, z)
    return finish(ob, mat, 0.04)

def obelisk(x, ybase, z, height, width, mat):
    """A tapering shaft with a pyramid cap, on a low plinth."""
    bm = bmesh.new()
    shaft = height * 0.9
    lo = [bm.verts.new((sx * width / 2, sy * width / 2, 0)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    hi = [bm.verts.new((sx * width * 0.36, sy * width * 0.36, shaft)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    tip = bm.verts.new((0, 0, height))
    bm.faces.new(lo[::-1])
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.faces.new((hi[i], hi[j], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Obelisk")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Obelisk", me)
    sc.collection.objects.link(ob)
    ob.location = T(x, ybase, z)
    block(x, ybase - 0.25, z, width * 1.5, 0.5, width * 1.5, mat)
    return finish(ob, mat, 0.03)

def kelp(cx, ybase, cz, count, spread_x, spread_z, hmin=4.0, hmax=9.0):
    """Ribbons of kelp, rising and leaning in a slow current."""
    m = bpy.data.materials.new("Kelp")
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    pb.inputs["Base Color"].default_value = (0.2, 0.22, 0.07, 1)
    pb.inputs["Roughness"].default_value = 0.55
    pb.inputs["Transmission Weight"].default_value = 0.35
    for k in range(count):
        hh = random.uniform(hmin, hmax)
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=2, y_subdivisions=24, size=1)
        ob = bpy.context.object
        width = random.uniform(0.3, 0.62)
        lean, ph = random.uniform(-0.9, 0.9), random.uniform(0, 6)
        for v in ob.data.vertices:
            t = v.co.y + 0.5
            x0 = v.co.x * width
            v.co = Vector((x0 * (1.15 - 0.6 * t) + math.sin(t * 3 + ph) * 0.5 * t + lean * t * t * 1.8, 0.25 * math.sin(t * 4 + ph) * t, t * hh))
        sol = ob.modifiers.new("T", "SOLIDIFY")
        sol.thickness = 0.02
        ob.data.materials.append(m)
        ob.location = T(cx + random.uniform(-spread_x / 2, spread_x / 2), ybase, cz + random.uniform(-spread_z / 2, spread_z / 2))
        ob.rotation_euler = (0, 0, random.uniform(0, 6))
        bpy.ops.object.shade_smooth()

def trident(x, y, z, length, rx=0.0, ry=0.0, rz=0.0):
    """The god's trident in verdigris bronze; (x, y, z) is the foot of the shaft."""
    m = bpy.data.materials.new("Bronze")
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    pb.inputs["Base Color"].default_value = (0.32, 0.36, 0.26, 1)
    pb.inputs["Metallic"].default_value = 0.85
    pb.inputs["Roughness"].default_value = 0.42
    parts = []
    def cyl(r1, r2, hgt, loc, rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=r1, radius2=r2, depth=hgt, location=loc, rotation=rot)
        parts.append(bpy.context.object)
    cyl(0.12, 0.1, length, (0, 0, length / 2))
    cyl(0.1, 0.1, 2.2, (0, 0, length + 0.05), (0, math.pi / 2, 0))
    for px in (-1.0, 0.0, 1.0):
        tl = 2.0 if px == 0 else 1.6
        cyl(0.1, 0.07, tl, (px, 0, length + tl / 2))
        cyl(0.2, 0.0, 0.7, (px, 0, length + tl + 0.35))
    bpy.ops.object.select_all(action="DESELECT")
    for o_ in parts:
        o_.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    ob.location = T(x, y, z)
    ob.rotation_euler = (rx, -rz, ry)
    return ob

def film_trident(x, y, z, size, rx=0.0, ry=0.0, rz=0.0):
    """The opening film's trident (scripts/trident_model.py), foot at (x, y, z)."""
    sys.path.insert(0, os.path.join(ROOT, "scripts"))
    from trident_model import build_trident
    ob = build_trident(sc.collection)
    lo = min(v.co.z for v in ob.data.vertices)
    hi = max(v.co.z for v in ob.data.vertices)
    k = size / (hi - lo)
    ob.scale = (k, k, k)
    ob.rotation_euler = (rx, -rz, ry)
    ob.location = T(x, y, z) - Vector((0, 0, lo * k))
    m = bpy.data.materials.new("FilmBronze")
    m.use_nodes = True
    pb = m.node_tree.nodes["Principled BSDF"]
    pb.inputs["Base Color"].default_value = (0.5, 0.4, 0.24, 1)
    pb.inputs["Metallic"].default_value = 0.85
    pb.inputs["Roughness"].default_value = 0.38
    ob.data.materials.append(m)
    return ob

def point(name, loc, energy, color, radius=1.0):
    l = bpy.data.lights.new(name, "POINT")
    l.energy, l.color, l.shadow_soft_size = energy, color, radius
    ob = bpy.data.objects.new(name, l)
    sc.collection.objects.link(ob)
    ob.location = loc
    ob.visible_camera = False

def pediment(x, y, z, width, height, depth, mat, tilt=0.0):
    """A temple's triangular gable."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in ((-width / 2, 0, 0), (width / 2, 0, 0), (0, 0, height), (-width / 2, depth, 0), (width / 2, depth, 0), (0, depth, height))]
    for f in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
        bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Pediment")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Pediment", me)
    sc.collection.objects.link(ob)
    ob.location = T(x, y, z)
    ob.rotation_euler = (0, -tilt, 0)
    return finish(ob, mat, 0.04)

# ── The plates (site coordinates: x right, y up, z toward the camera) ─────────
# Positions follow the site's own scenery (OceanEngine.buildStages / populate), so the
# live things it keeps (the relic's light, the monuments' glow, the bottles, the
# jellies, the fish, the swimmers) sit where the picture expects them.
EXPOSURE = {"about": -0.35, "projects": 0.1, "pair1": 0.3, "pair2": 0.4, "more": 0.9, "experience": 0.45, "proof": 0.45, "contact": 0.5}

def about():
    stone, pale = stone_mat("Stone", (0.62, 0.6, 0.53)), stone_mat("Pale", (0.7, 0.68, 0.62), 0.45)
    seabed(-15.6, rough=1.2, color=(0.52, 0.49, 0.41))
    block(16.5, -14.6, -12, 14, 1.2, 8, stone, 0.12)
    for i, x in enumerate((12, 15.3, 18.6, 21.9)):
        column(x, -14, -13.5, 7.2, 0.52, pale, broken={2: 0.55, 3: 0.3}.get(i, 0))
    block(13.65, -6.25, -13.5, 4.4, 0.8, 1.3, pale)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.5, depth=4, location=T(20.5, -13.6, -8.5), rotation=(0, math.pi / 2, 1.1))
    finish(bpy.context.object, pale)
    clay = stone_mat("Clay", (0.56, 0.38, 0.27), 0.5, 0.7)
    vessel(1.6, -14.75, -9.2, 2.4, clay, rx=math.pi / 2 - 0.12, ry=0.9)
    vessel(5.4, -15.95, -11.6, 1.9, clay, rx=0.16, rz=-0.1)
    film_trident(12.5, -13.2, -15, 16, rx=0.05, ry=0.4, rz=-0.12)
    for x, y, z, s in [(1, -15.9, -15, 3), (16, -15.9, -17, 4), (12, -15.9, -6, 1.8), (-7, -15.9, -22, 5), (26, -15.9, -20, 6)]:
        model("rock_07", s, x, y, z, ry=random.uniform(0, 6))
    kelp(18, -15.6, -19, 22, 18, 6, 4, 8)
    kelp(-4, -15.6, -20, 14, 10, 8, 3, 7)
    kelp(24, -15.6, -9, 8, 5, 5, 2.5, 5)
    focus = T(10, -12, -14)
    sun_beam(focus, height=24, energy=1.3e6, cone=60)
    sky_glow(focus, 1.8e4)
    area("Rim", focus + Vector((6, 24, 8)), focus, 700, 10, (0.55, 0.9, 1.0))

def projects():
    d = DEPTHS["projects"]
    seabed(d - 13, rough=2.2, color=(0.4, 0.38, 0.33))
    for x, y, z, s, a in [(26, d - 12, -48, 22, "namaqualand_boulder_02"), (-22, d - 12.5, -58, 26, "namaqualand_boulder_04"), (14, d - 12.4, -70, 18, "rock_09"), (40, d - 12, -30, 14, "rock_07")]:
        model(a, s, x, y, z, ry=random.uniform(0, 6))
    focus = T(6, d - 6, -26)
    sun_beam(focus, height=30, energy=3.6e6, cone=88)
    sky_glow(focus, 1.2e4)

def pair1():
    d = DEPTHS["pair1"]
    seabed(d - 8.6)
    model("dutch_ship_medium", 21, 11, d - 8.2, -20, ry=-0.7, rx=0.06, rz=0.32, drop=("sail",), sheets=("rigging",))
    model("cannon_01", 2.4, 3.6, d - 7.5, -11, ry=1.1, rz=0.25)
    model("treasure_chest", 1.6, 6.6, d - 8.45, -10, ry=0.6, rz=0.1)  # on the sand
    for x, y, z, s in [(2, -43, -12, 4), (17, -43.5, -10, 5), (5, -43.2, -25, 6), (-6, -43.4, -18, 5), (24, -43.6, -26, 7)]:
        model("boulder_01", s, x, y, z, ry=random.uniform(0, 6))
    model("Barrel_01", 1.3, -1.5, d - 8.5, -14, ry=0.4, rz=1.5)
    focus = T(8, d - 7, -16)
    sun_beam(focus)
    sky_glow(focus)
    area("Rim", focus + Vector((4, 22, 10)), focus, 900, 10, (0.5, 0.85, 1.0))

def pair2():
    stone, pale, dark = stone_mat("Stone", (0.55, 0.53, 0.47)), stone_mat("Pale", (0.66, 0.64, 0.58), 0.4), stone_mat("Dark", (0.4, 0.39, 0.35), 0.5)
    seabed(-55.2, rough=1.4)
    block(8, -54, -20, 18, 1, 32, stone, 0.08)
    for i in range(5):
        for x in (3.2, 12.8):
            column(x, -53.5, -8 - i * 5.5, 8.5, 0.6, pale, broken=0.45 if (i * 7 + (3 if x > 5 else 0)) % 4 == 1 else 0)
        if i % 2 == 0:
            arch(8, -44.6, -8 - i * 5.5, 9.6, 0.9, 1.2, pale)
    block(8, -47.5, -33, 18, 13, 1.6, dark, 0.1)
    for x in (4.5, 11.5):
        model("lion_head", 2.2, x, -50.1, -32, ry=0.0)
    for x, z in ((-3, -14), (19, -22), (6, -2)):
        model("rock_09", random.uniform(2, 3.5), x, -55, z, ry=random.uniform(0, 6))
    focus = T(8, -50, -20)
    sun_beam(focus, height=34, energy=3.4e6, cone=60)
    sky_glow(focus, 3e4)
    area("Rim", focus + Vector((0, 30, 6)), focus, 600, 12, (0.5, 0.8, 1.0))

def more():
    d = DEPTHS["more"]
    seabed(d - 14, rough=2.4, color=(0.33, 0.33, 0.31))
    model("rock_face_02", 48, 28, d - 14, -36, ry=-0.7)
    model("namaqualand_boulder_06", 20, -20, d - 14, -44, ry=1.0)
    model("rock_09", 6, 12, d - 14, -18, ry=2.0)
    focus = T(14, d - 8, -30)
    sun_beam(focus, height=30, energy=4.4e6, cone=86)
    sky_glow(focus, 2.5e4)

def experience():
    stone, pale, dark = stone_mat("Stone", (0.55, 0.53, 0.47), 0.35), stone_mat("Pale", (0.66, 0.64, 0.58), 0.3), stone_mat("Dark", (0.38, 0.37, 0.34), 0.4)
    seabed(-84.2, rough=1.4, color=(0.36, 0.35, 0.32))
    block(8, -83, -16, 30, 1.2, 30, stone, 0.1)
    for k in range(3):
        block(8, -82.1 + k * 0.55, -15, 12 - k * 2.4, 0.55, 9 - k * 2.4, pale, 0.05)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.3, minor_radius=0.32, major_segments=64, minor_segments=16, location=T(8, -77.6, -15), rotation=(math.pi / 2, 0, 0))
    finish(bpy.context.object, dark)
    for x, z in ((1.5, -9), (4.5, -7.5), (11.5, -7.5), (14.5, -9)):
        obelisk(x, -82.4, z - 3, 7.5, 1.1, pale)
    for i in range(6):
        column(-1 + i * 3.6, -82.4, -30, 9, 0.65, pale, broken=0.5 if i % 3 == 1 else 0)
    block(8, -72.6, -30, 21, 1.2, 1.8, pale, 0.05, rz=0.06)
    pediment(8, -72.0, -30.8 + 1.6, 20, 3.2, 1.6, dark, tilt=0.06)
    for x, z in ((-1.5, -20), (17.5, -21)):
        block(x, -81.9, z, 2.0, 1.0, 2.0, pale, 0.05)
        vessel(x, -81.4, z, 3.6, bronze(), URN)
    model("lion_head", 2.6, 8, -71.8, -29, ry=0.0)
    focus = T(8, -79, -16)
    sun_beam(focus, height=36, energy=2.4e6, cone=55)
    sky_glow(focus, 1.5e4)
    point("Relic", T(8, -77.6, -15), 900, (0.37, 1.0, 0.88), 0.6)

def proof_scene():
    sand = (0.46, 0.41, 0.33)
    seabed(-101.6, rough=1.0, color=sand)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=18, location=T(5, -101.2, -4))
    bank = bpy.context.object
    bank.scale = (1, 0.75, 0.21)
    dn = bank.modifiers.new("Ripples", "DISPLACE")
    dtex = bpy.data.textures.new("BankNoise", type="CLOUDS")
    dtex.noise_scale = 1.2
    dn.texture = dtex
    dn.strength = 0.25
    m = bpy.data.materials.new("Bank")
    m.use_nodes = True
    pbk = m.node_tree.nodes["Principled BSDF"]
    pbk.inputs["Base Color"].default_value = (*sand, 1)
    pbk.inputs["Roughness"].default_value = 1.0
    wv = m.node_tree.nodes.new("ShaderNodeTexWave")
    wv.inputs["Scale"].default_value = 2.2
    wv.inputs["Distortion"].default_value = 6.0
    wv.inputs["Detail"].default_value = 3.0
    bk = m.node_tree.nodes.new("ShaderNodeBump")
    bk.inputs["Strength"].default_value = 0.45
    m.node_tree.links.new(wv.outputs["Fac"], bk.inputs["Height"])
    m.node_tree.links.new(bk.outputs["Normal"], pbk.inputs["Normal"])
    finish(bank, m)
    bpy.ops.object.shade_smooth()
    model("treasure_chest", 2.2, 8.5, -97.75, -9, ry=-0.4)
    model("antique_ceramic_vase_01", 1.1, 1.2, -97.9, -6.5, rz=1.4)
    model("antique_ceramic_vase_01", 0.9, 12.4, -98.2, -6, ry=1.0)
    model("lambis_shell", 0.6, 4.6, -97.2, 0.5, ry=0.4)
    model("lambis_shell", 0.5, 9.8, -97.6, -0.5, ry=2.2)
    for x, y, z, s in [(-2.5, -99.8, -6, 3), (14.5, -99.8, -9, 3.5), (-9, -101.6, -20, 6), (22, -101.6, -24, 7), (-14, -101.6, -6, 4)]:
        model("boulder_01", s, x, y, z, ry=random.uniform(0, 6))
    model("ceramic_vase_02", 1.0, -0.5, -98.4, -9, rz=1.2)
    for x, z, s_ in ((3, -11, 1.6), (12.5, -12, 2.2), (-4, -2, 1.3)):
        model("rock_09", s_, x, -98.6, z, ry=random.uniform(0, 6))
    model("Barrel_01", 1.4, 16, -99.6, -14, ry=0.7, rz=1.5)
    focus = T(6, -98, -8)
    sun_beam(focus, height=36, energy=2.2e6, cone=55)
    sky_glow(focus, 1.2e4)
    point("Glow", T(6, -95, -2), 600, (0.4, 0.95, 0.85), 2.0)

def contact():
    sand = (0.44, 0.4, 0.33)
    seabed(-102.2, rough=1.4, color=sand)
    for x, y, z, s in [(-6, -102.2, -14, 5), (16, -102.2, -18, 6), (24, -102.2, -32, 9), (-16, -102.2, -30, 8), (9, -102.2, -26, 3)]:
        model("boulder_01", s, x, y, z, ry=random.uniform(0, 6))
    model("antique_ceramic_vase_01", 1.0, 0.5, -101.9, -9, rz=1.3)
    model("ceramic_vase_02", 0.8, 9.5, -102, -12, ry=0.5)
    model("lambis_shell", 0.55, 6, -101.9, -4, ry=1.4)
    focus = T(4, -101.5, -8)
    sun_beam(focus, height=30, energy=2.4e6, cone=84)
    sky_glow(focus, 1e4)
    point("Glow", T(4, -100, -6), 350, (0.4, 0.95, 0.85), 1.5)

PLATES = {"about": about, "projects": projects, "pair1": pair1, "pair2": pair2, "more": more, "experience": experience, "proof": proof_scene, "contact": contact}
PLATES[NAME]()
sc.view_settings.exposure = EXPOSURE.get(NAME, 0.3)

# ── The camera: the site's pose for this section, at rest ─────────────────────
# Mirrors OceanEngine.render(): wide screens sit 6 m back and aim right; narrow ones
# sit 9 m back, 1.5 m right and aim lower. The lens is wider than the site's, so
# pointer turns and other aspect ratios stay covered.
d = DEPTHS[NAME]
if NARROW:
    cam_pos, look, fov = (1.5, d, 9.0), (2.7, d - 2.6, -10.0), 74.0
    gw_, gh_ = 140, 224
else:
    cam_pos, look, fov = (0.0, d, 6.0), (3.4, d - 1.8, -10.0), args.fov
    gw_, gh_ = (int(x) for x in args.grid.split("x"))
cd = bpy.data.cameras.new("Cam")
cd.sensor_fit = "VERTICAL"
cd.angle_y = math.radians(fov)
cd.clip_start, cd.clip_end = 0.1, 2000
# A stray default sphere some imports leave at the origin.
for o in [o for o in sc.objects if o.name.startswith("Icosphere")]:
    bpy.data.objects.remove(o, do_unlink=True)
cam = bpy.data.objects.new("Cam", cd)
sc.collection.objects.link(cam)
sc.camera = cam
cam.location = T(*cam_pos)
cam.rotation_euler = (T(*look) - T(*cam_pos)).to_track_quat("-Z", "Y").to_euler()

# A quick check of the scene code without models or rendering: PLATE_DRY=1.
if os.environ.get("PLATE_DRY"):
    print(f"dry {OUT}: {len(sc.objects)} objects", flush=True)
    sys.exit(0)

# Debug: every object a flat colour of its own, no water, to tell what's what in a frame.
if os.environ.get("PLATE_IDS"):
    water.hide_render = True
    for i, o in enumerate(o for o in sc.objects if o.type == "MESH" and o.name != "Cube"):
        m = bpy.data.materials.new(f"id{i}")
        m.use_nodes = True
        m.node_tree.nodes.clear()
        e = m.node_tree.nodes.new("ShaderNodeEmission")
        col = ((i * 0.37) % 1, (i * 0.61) % 1, (i * 0.83) % 1, 1)
        e.inputs["Color"].default_value = col
        m.node_tree.links.new(e.outputs[0], m.node_tree.nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
        o.data.materials.clear()
        o.data.materials.append(m)
        print("ID", i, o.name, [round(c * 255) for c in col[:3]], flush=True)
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = 0
    sc.cycles.samples = 1

# Debug: what's at a pixel? PLATE_PICK="u,v" (0-1, from the top left) prints the object hit.
if os.environ.get("PLATE_PICK"):
    pu, pv = (float(x) for x in os.environ["PLATE_PICK"].split(","))
    bpy.context.view_layer.update()
    tanY = math.tan(cd.angle_y / 2)
    ray = cam.matrix_world.to_3x3() @ Vector(((pu * 2 - 1) * tanY * w / h, (1 - pv * 2) * tanY, -1)).normalized()
    water.hide_set(True)
    water.hide_viewport = True
    hit = sc.ray_cast(bpy.context.view_layer.depsgraph, cam.location, ray)
    print("PICK", hit[0], hit[4].name if hit[4] else None, hit[3], tuple(round(c, 2) for c in hit[1]), flush=True)
    for o in sc.objects:
        print("OBJ", o.name, o.type, tuple(round(c, 1) for c in o.matrix_world.translation), tuple(round(x, 1) for x in o.dimensions), [m.name for m in getattr(o.data, "materials", [])][:2], flush=True)
    for o in sc.objects:
        if o.type in ("LIGHT", "CAMERA"):
            continue
        pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
        lo = Vector((min(q.x for q in pts), min(q.y for q in pts), min(q.z for q in pts)))
        hi = Vector((max(q.x for q in pts), max(q.y for q in pts), max(q.z for q in pts)))
        tmin, tmax = 0.0, 1e9
        for a_ in range(3):
            if abs(ray[a_]) < 1e-9:
                if not lo[a_] <= cam.location[a_] <= hi[a_]:
                    tmin = 1e10
                continue
            t1, t2 = (lo[a_] - cam.location[a_]) / ray[a_], (hi[a_] - cam.location[a_]) / ray[a_]
            tmin, tmax = max(tmin, min(t1, t2)), min(tmax, max(t1, t2))
        if tmin <= tmax and o.name != "Water":
            print("ALONG", o.name, o.type, "hide_vp", o.hide_viewport, o.hide_get(), "hide_render", o.hide_render, "t", round(tmin, 1), "dims", tuple(round(x, 1) for x in o.dimensions), flush=True)
    sys.exit(0)

# The picture to the file; the depth to the viewer, to read back.
sc.use_nodes = True
tree = sc.node_tree
tree.nodes.clear()
rl = tree.nodes.new("CompositorNodeRLayers")
tree.links.new(rl.outputs["Image"], tree.nodes.new("CompositorNodeComposite").inputs["Image"])
fo = tree.nodes.new("CompositorNodeOutputFile")
fo.base_path = args.out
fo.format.file_format = "OPEN_EXR"
fo.format.color_depth = "32"
fo.file_slots[0].path = f"{OUT}_depth_"
tree.links.new(rl.outputs["Depth"], fo.inputs[0])

os.makedirs(args.out, exist_ok=True)
sc.render.filepath = os.path.join(args.out, f"{OUT}.jpg")
bpy.ops.render.render(write_still=True)

# Depth again, without the water and in one sample: with the water in, rays that scatter
# before reaching a surface leave holes in the depth pass.
water.hide_render = True
sc.cycles.samples = 1
sc.cycles.use_denoising = False
bpy.ops.render.render(write_still=False)

# Depth (Cycles writes distance along the view axis), sampled onto a coarse grid.
exr = os.path.join(args.out, f"{OUT}_depth_{sc.frame_current:04d}.exr")
img = bpy.data.images.load(exr)
iw, ih = img.size
px = array.array("f", [0.0]) * (iw * ih * 4)
img.pixels.foreach_get(px)
gw, gh = gw_, gh_
grid = array.array("f")
for j in range(gh):
    py = ih - 1 - round(j / (gh - 1) * (ih - 1))  # top row first
    for i in range(gw):
        pxl = round(i / (gw - 1) * (iw - 1))
        grid.append(min(FAR, px[(py * iw + pxl) * 4]))
bpy.data.images.remove(img)
os.remove(exr)
with open(os.path.join(args.out, f"{OUT}.depth.bin"), "wb") as fh:
    grid.tofile(fh)
with open(os.path.join(args.out, f"{OUT}.json"), "w", encoding="utf-8") as fh:
    json.dump({"plate": OUT, "depth": d, "cam": cam_pos, "look": look, "fov": fov, "aspect": w / h, "grid": [gw, gh], "far": FAR}, fh)
print(f"plate {OUT}: {w}x{h}, depth {min(grid):.1f}..{max(grid):.1f} m", flush=True)
