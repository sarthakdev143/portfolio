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
vol.inputs["Color"].default_value = (0.1, 0.42, 0.5, 1)
vol.inputs["Density"].default_value = 0.04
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
    get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "portfolio-plate-render/1.0"}), timeout=120)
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

# ── The plates ────────────────────────────────────────────────────────────────
def pair1():
    d = DEPTHS["pair1"]
    seabed(d - 8.6)
    model("dutch_ship_medium", 21, 11, d - 8.2, -20, ry=-0.7, rx=0.06, rz=0.32, drop=("sail",), sheets=("rigging",))
    model("cannon_01", 2.4, 3.6, d - 7.5, -11, ry=1.1, rz=0.25)
    model("treasure_chest", 1.6, 6.6, d - 8.45, -10, ry=0.6, rz=0.1)  # on the sand
    for x, y, z, s in [(2, -43, -12, 4), (17, -43.5, -10, 5), (5, -43.2, -25, 6), (-6, -43.4, -18, 5), (24, -43.6, -26, 7)]:
        model("boulder_01", s, x, y, z, ry=random.uniform(0, 6))
    focus = T(8, d - 7, -16)
    sun_beam(focus)
    sky_glow(focus)
    area("Rim", focus + Vector((4, 22, 10)), focus, 900, 10, (0.5, 0.85, 1.0))

PLATES = {"pair1": pair1}
PLATES[args.plate]()

# ── The camera: the site's pose for this section (wide screens, at rest) ──────
d = DEPTHS[args.plate]
cam_pos, look = (0.0, d, 6.0), (3.4, d - 1.8, -10.0)
cd = bpy.data.cameras.new("Cam")
cd.sensor_fit = "VERTICAL"
cd.angle_y = math.radians(args.fov)
cd.clip_start, cd.clip_end = 0.1, 2000
# A stray default sphere some imports leave at the origin.
for o in [o for o in sc.objects if o.name.startswith("Icosphere")]:
    bpy.data.objects.remove(o, do_unlink=True)
cam = bpy.data.objects.new("Cam", cd)
sc.collection.objects.link(cam)
sc.camera = cam
cam.location = T(*cam_pos)
cam.rotation_euler = (T(*look) - T(*cam_pos)).to_track_quat("-Z", "Y").to_euler()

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
fo.file_slots[0].path = f"{args.plate}_depth_"
tree.links.new(rl.outputs["Depth"], fo.inputs[0])

os.makedirs(args.out, exist_ok=True)
sc.render.filepath = os.path.join(args.out, f"{args.plate}.jpg")
bpy.ops.render.render(write_still=True)

# Depth again, without the water and in one sample: with the water in, rays that scatter
# before reaching a surface leave holes in the depth pass.
water.hide_render = True
sc.cycles.samples = 1
sc.cycles.use_denoising = False
bpy.ops.render.render(write_still=False)

# Depth (Cycles writes distance along the view axis), sampled onto a coarse grid.
exr = os.path.join(args.out, f"{args.plate}_depth_{sc.frame_current:04d}.exr")
img = bpy.data.images.load(exr)
iw, ih = img.size
px = array.array("f", [0.0]) * (iw * ih * 4)
img.pixels.foreach_get(px)
gw, gh = (int(x) for x in args.grid.split("x"))
grid = array.array("f")
for j in range(gh):
    py = ih - 1 - round(j / (gh - 1) * (ih - 1))  # top row first
    for i in range(gw):
        pxl = round(i / (gw - 1) * (iw - 1))
        grid.append(min(FAR, px[(py * iw + pxl) * 4]))
bpy.data.images.remove(img)
os.remove(exr)
with open(os.path.join(args.out, f"{args.plate}.depth.bin"), "wb") as fh:
    grid.tofile(fh)
with open(os.path.join(args.out, f"{args.plate}.json"), "w", encoding="utf-8") as fh:
    json.dump({"plate": args.plate, "depth": d, "cam": cam_pos, "look": look, "fov": args.fov, "aspect": w / h, "grid": [gw, gh], "far": FAR}, fh)
print(f"plate {args.plate}: {w}x{h}, depth {min(grid):.1f}..{max(grid):.1f} m", flush=True)
