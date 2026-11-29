# scripts/blender/intro.py
# The opening film, rendered offline in Blender (Cycles) on GitHub Actions:
# deep water, shafts of light from a moving surface, the shattered fragments of the sea
# god's bronze trident rising out of the dark and locking back together,
# its cracks flaring with light as it completes; healed, it glows and rises, and the
# camera follows it up to the bright surface, where the live site takes over.
#
#   blender -b -P scripts/blender/intro.py -- --start 1 --end 210 --out /tmp/frames \
#       [--res 1280x720] [--samples 48] [--stills 1,45,90,130,170,205] [--look '{"exposure": -0.5}']
import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector, kdtree

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--start", type=int, default=1)
ap.add_argument("--end", type=int, default=210)
ap.add_argument("--out", default="/tmp/frames")
ap.add_argument("--res", default="1280x720")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--stills", default="")
ap.add_argument("--look", default="{}")
ap.add_argument("--fps", type=int, default=30)
args = ap.parse_args(argv)

LOOK = {
    "exposure": -0.5,      # film exposure, stops
    "density": 0.04,       # water: how quickly it fades to dark
    "aniso": 0.55,         # water: how much light scatters forward vs sideways
    "sun": 4.0e5,          # the light from the surface
    "cone": 42,            # its beam, degrees
    "key": [-3.0, -5.0, 38.0],
    "gobo": 9.0,           # caustic cells across the beam
    "edge": 0.09,          # caustic line width
    "floor": 0.02,         # light between the caustic lines
    "ceiling": 3.0,        # brightness of the surface seen from below
    "rim": 350.0,          # a light behind him, for his outline
    "face": 600.0,         # a soft key from above-front, so the face reads under the brow
}
LOOK.update(json.loads(args.look or "{}"))
print("look:", json.dumps(LOOK), flush=True)
# The trident's crafted surface, baked by scripts/blender/film_detail.py into this folder;
# unset, the film renders with the plain bronze it was first made with.
DETAIL = os.environ.get("FILM_DETAIL", "")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FPS, LAST = 30, 210
random.seed(26)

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
sc.cycles.transparent_max_bounces = 12
sc.cycles.volume_step_rate = 3.0
sc.cycles.volume_max_steps = 256
w, h = (int(x) for x in args.res.split("x"))
sc.render.resolution_x, sc.render.resolution_y = w, h
sc.render.resolution_percentage = 100
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 1, LAST
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = LOOK["exposure"]
sc.render.film_transparent = False

def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def node_key(node_input, frame, value):
    node_input.default_value = value
    node_input.keyframe_insert("default_value", frame=frame)

# World: the deep, dark teal.
world = bpy.data.worlds.new("Deep")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.0006, 0.0045, 0.009, 1)
bg.inputs["Strength"].default_value = 1.0

# The water itself: a scattering volume that makes the light visible.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -39))
water = bpy.context.object
water.scale = (600, 600, 122)
wm = bpy.data.materials.new("Water")
wm.use_nodes = True
nt = wm.node_tree
nt.nodes.clear()
vol = nt.nodes.new("ShaderNodeVolumePrincipled")
vol.inputs["Color"].default_value = (0.1, 0.42, 0.5, 1)
vol.inputs["Density"].default_value = LOOK["density"]
vol.inputs["Anisotropy"].default_value = LOOK["aniso"]
vol.inputs["Absorption Color"].default_value = (0.0, 0.05, 0.08, 1)
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
water.data.materials.append(wm)

# The sun through a moving surface: a spot with a caustic "gobo" in its beam, so the
# light breaks into shafts in the water and a net of caustics on the stone.
sun = bpy.data.lights.new("Sun", "SPOT")
sun.energy = LOOK["sun"]
sun.spot_size = math.radians(LOOK["cone"])
sun.spot_blend = 0.35
sun.shadow_soft_size = 0.5
sun.color = (0.86, 0.97, 1.0)
sun.use_nodes = True
lt = sun.node_tree
em = lt.nodes["Emission"]
tc = lt.nodes.new("ShaderNodeTexCoord")
mp = lt.nodes.new("ShaderNodeMapping")
mp.inputs["Scale"].default_value = (LOOK["gobo"],) * 3
vor = lt.nodes.new("ShaderNodeTexVoronoi")
vor.voronoi_dimensions = "4D"
vor.feature = "DISTANCE_TO_EDGE"
ramp = lt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
ramp.color_ramp.elements[1].position = LOOK["edge"]
ramp.color_ramp.elements[1].color = (LOOK["floor"], LOOK["floor"], LOOK["floor"], 1)
lt.links.new(tc.outputs["Normal"], mp.inputs["Vector"])
lt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])
lt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
lt.links.new(ramp.outputs["Color"], em.inputs["Color"])
node_key(vor.inputs["W"], 1, 0.0)
node_key(vor.inputs["W"], LAST, 2.4)
sun_obj = bpy.data.objects.new("Sun", sun)
sc.collection.objects.link(sun_obj)
sun_obj.location = Vector(LOOK["key"])
sun_obj.rotation_euler = (Vector((0, -1.5, 0)) - sun_obj.location).to_track_quat("-Z", "Y").to_euler()

# A rim light behind and above him: his outline against the dark. It lights the stone,
# not the water.
rim = bpy.data.lights.new("Rim", "AREA")
rim.energy = LOOK["rim"]
rim.size = 6
rim.color = (0.55, 0.88, 1.0)
rim_obj = bpy.data.objects.new("Rim", rim)
sc.collection.objects.link(rim_obj)
rim_obj.location = (1.5, 11, 12)
rim_obj.rotation_euler = (Vector((0, -1.5, 3)) - rim_obj.location).to_track_quat("-Z", "Y").to_euler()
rim_obj.visible_volume_scatter = False

# A soft key from above and to the left of the camera: it models the face (the beam from
# straight above leaves it under the brow). Like the rim, it lights the stone, not the water.
key = bpy.data.lights.new("FaceKey", "AREA")
key.energy = LOOK["face"] * 1.8
key.size = 9
key.color = (1.0, 0.76, 0.48)
key_obj = bpy.data.objects.new("FaceKey", key)
sc.collection.objects.link(key_obj)
key_obj.location = (-8, -15, 6)
key_obj.rotation_euler = (Vector((0, -2, 2)) - key_obj.location).to_track_quat("-Z", "Y").to_euler()
key_obj.visible_volume_scatter = False

# The surface seen from below. Only a cone straight up is bright (Snell's window: past
# about 48 degrees from vertical the surface mirrors the dark below), so the surface has
# no edge to see. The sun sits in it as a hot spot, the ripples move, and it lights
# nothing; it's there for the camera alone.
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 21.5))
surf = bpy.context.object
sm = bpy.data.materials.new("Surface")
sm.use_nodes = True
n2 = sm.node_tree
n2.nodes.clear()
def mnode(op, a=None, b=None):
    m = n2.nodes.new("ShaderNodeMath")
    m.operation = op
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            m.inputs[i].default_value = v
        else:
            n2.links.new(v, m.inputs[i])
    return m.outputs[0]
lw = n2.nodes.new("ShaderNodeLayerWeight")
lw.inputs["Blend"].default_value = 0.5
win = n2.nodes.new("ShaderNodeMapRange")
win.inputs["From Min"].default_value = 0.3
win.inputs["From Max"].default_value = 0.36
win.inputs["To Min"].default_value = 1.0
win.inputs["To Max"].default_value = 0.0
n2.links.new(lw.outputs["Facing"], win.inputs["Value"])
noi = n2.nodes.new("ShaderNodeTexNoise")
noi.noise_dimensions = "4D"
noi.inputs["Scale"].default_value = 0.9
noi.inputs["Detail"].default_value = 4.0
node_key(noi.inputs["W"], 1, 0.0)
node_key(noi.inputs["W"], LAST, 1.6)
cr = n2.nodes.new("ShaderNodeValToRGB")
cr.color_ramp.elements[0].position = 0.42
cr.color_ramp.elements[0].color = (0.35, 0.35, 0.35, 1)
cr.color_ramp.elements[1].position = 0.62
n2.links.new(noi.outputs["Fac"], cr.inputs["Fac"])
ripple = mnode("MULTIPLY", cr.outputs["Color"], LOOK["ceiling"])
geo = n2.nodes.new("ShaderNodeNewGeometry")
d = Vector((0.12, -0.2, -0.97)).normalized()  # toward the sun, seen from below
dot = n2.nodes.new("ShaderNodeVectorMath")
dot.operation = "DOT_PRODUCT"
dot.inputs[1].default_value = d
n2.links.new(geo.outputs["Incoming"], dot.inputs[0])
facing_sun = mnode("MAXIMUM", dot.outputs["Value"], 0.0)
core = mnode("MULTIPLY", mnode("POWER", facing_sun, 900.0), 90.0)
halo = mnode("MULTIPLY", mnode("POWER", facing_sun, 30.0), 4.0)
lit = mnode("ADD", mnode("ADD", ripple, core), halo)
strength = mnode("ADD", mnode("MULTIPLY", lit, win.outputs["Result"]), 0.015)
ems = n2.nodes.new("ShaderNodeEmission")
ems.inputs["Color"].default_value = (0.78, 0.96, 1.0, 1)
n2.links.new(strength, ems.inputs["Strength"])
o2 = n2.nodes.new("ShaderNodeOutputMaterial")
n2.links.new(ems.outputs["Emission"], o2.inputs["Surface"])
surf.data.materials.append(sm)
for attr in ("visible_shadow", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter"):
    setattr(surf, attr, False)

# ── The hero: the sea god's trident ─────────────────────────────────────────────
# Built, not downloaded (scripts/trident_model.py, shared with the live site's hero and
# the section plates): a heavy fluted shaft, bronze collars and a pommel, a crossbar
# sweeping up into the outer prongs, three leaf blades with swept-back barbs.
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from trident_model import build_trident  # noqa: E402

def bronze_mat():
    """Polished bronze, verdigris in patches; once healed, gold light in the flutes runs up
    the shaft, and a soft glow holds along its edges."""
    m = bpy.data.materials.new("Bronze")
    m.use_nodes = True
    t_ = m.node_tree
    pb = t_.nodes["Principled BSDF"]
    def math_(op, a, b=None):
        n = t_.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                t_.links.new(v, n.inputs[i])
        return n
    at = t_.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "rest"
    vec = at.outputs["Vector"]
    nz = t_.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 2.4
    nz.inputs["Detail"].default_value = 10.0
    t_.links.new(vec, nz.inputs["Vector"])
    col = t_.nodes.new("ShaderNodeValToRGB")
    col.color_ramp.elements[0].position = 0.5
    col.color_ramp.elements[0].color = (0.8, 0.52, 0.24, 1)
    col.color_ramp.elements[1].position = 0.7
    col.color_ramp.elements[1].color = (0.17, 0.4, 0.33, 1)
    t_.links.new(nz.outputs["Fac"], col.inputs["Fac"])
    t_.links.new(col.outputs["Color"], pb.inputs["Base Color"])
    met = t_.nodes.new("ShaderNodeMapRange")
    met.inputs["From Min"].default_value = 0.5
    met.inputs["From Max"].default_value = 0.7
    met.inputs["To Min"].default_value = 1.0
    met.inputs["To Max"].default_value = 0.3
    t_.links.new(nz.outputs["Fac"], met.inputs["Value"])
    t_.links.new(met.outputs["Result"], pb.inputs["Metallic"])
    rough = t_.nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.2
    rough.inputs["To Max"].default_value = 0.55
    t_.links.new(nz.outputs["Fac"], rough.inputs["Value"])
    t_.links.new(rough.outputs["Result"], pb.inputs["Roughness"])
    bn = t_.nodes.new("ShaderNodeTexNoise")
    bn.inputs["Scale"].default_value = 40.0
    t_.links.new(vec, bn.inputs["Vector"])
    bump = t_.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.15
    t_.links.new(bn.outputs["Fac"], bump.inputs["Height"])
    t_.links.new(bump.outputs["Normal"], pb.inputs["Normal"])
    if DETAIL:
        # The crafted surface (scripts/blender/film_detail.py, the same relief as the live
        # site's trident): its normals replace the fine noise bump, and its masks do what
        # components/stage/bronze.ts does with them on the web: verdigris and grime in the
        # cuts (darker, rougher), polish on the exposed edges.
        uvn = t_.nodes.new("ShaderNodeUVMap")
        uvn.uv_map = "Detail"

        def detail_tex(name):
            img = bpy.data.images.load(os.path.join(DETAIL, name))
            img.colorspace_settings.name = "Non-Color"
            tex = t_.nodes.new("ShaderNodeTexImage")
            tex.image = img
            tex.interpolation = "Linear"
            t_.links.new(uvn.outputs["UV"], tex.inputs["Vector"])
            return tex.outputs["Color"]

        nmap = t_.nodes.new("ShaderNodeNormalMap")
        nmap.space = "OBJECT"  # the trident's own axes: right on every shard, however it turns
        t_.links.new(detail_tex("film-normal.png"), nmap.inputs["Color"])
        # Faces the map was not made for keep take three's surface: the shards' inner shells
        # (their solidified backs face away from the outer skin the map describes) and the
        # tubes' end caps (slivers in the unwrap). There the map's normal turns away from
        # the face's own.
        geo = t_.nodes.new("ShaderNodeNewGeometry")
        agree = t_.nodes.new("ShaderNodeVectorMath")
        agree.operation = "DOT_PRODUCT"
        t_.links.new(nmap.outputs["Normal"], agree.inputs[0])
        t_.links.new(geo.outputs["True Normal"], agree.inputs[1])
        ok = math_("GREATER_THAN", agree.outputs["Value"], 0.2).outputs[0]
        pick = t_.nodes.new("ShaderNodeMix")
        pick.data_type = "VECTOR"
        t_.links.new(ok, pick.inputs[0])
        t_.links.new(bump.outputs["Normal"], pick.inputs[4])
        t_.links.new(nmap.outputs["Normal"], pick.inputs[5])
        t_.links.new(pick.outputs[1], pb.inputs["Normal"])
        msep = t_.nodes.new("ShaderNodeSeparateColor")
        t_.links.new(detail_tex("film-masks.png"), msep.inputs["Color"])
        rec = math_("MULTIPLY", msep.outputs["Green"], ok).outputs[0]
        edg = math_("MULTIPLY", msep.outputs["Blue"], ok).outputs[0]
        fac = math_("ADD", nz.outputs["Fac"], math_("MULTIPLY", rec, 0.12).outputs[0]).outputs[0]
        for n_ in (col, met, rough):
            t_.links.new(fac, n_.inputs["Fac"] if n_ is col else n_.inputs["Value"])
        shade = math_("MULTIPLY", math_("SUBTRACT", 1.0, math_("MULTIPLY", rec, 0.5).outputs[0]).outputs[0], math_("ADD", 1.0, math_("MULTIPLY", edg, 0.25).outputs[0]).outputs[0])
        tint = t_.nodes.new("ShaderNodeVectorMath")
        tint.operation = "SCALE"
        t_.links.new(col.outputs["Color"], tint.inputs[0])
        t_.links.new(shade.outputs[0], tint.inputs["Scale"])
        t_.links.new(tint.outputs[0], pb.inputs["Base Color"])
        rgh = math_("ADD", math_("ADD", rough.outputs["Result"], math_("MULTIPLY", rec, 0.22).outputs[0]).outputs[0], math_("MULTIPLY", edg, -0.1).outputs[0])
        t_.links.new(rgh.outputs[0], pb.inputs["Roughness"])
    # A soft glow along the edges once it is whole.
    lw = t_.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    edge = math_("MULTIPLY", math_("POWER", lw.outputs["Facing"], 1.6).outputs[0])
    node_key(edge.inputs[1], 1, 0.0)
    node_key(edge.inputs[1], 140, 0.0)
    node_key(edge.inputs[1], 165, 1.4)
    node_key(edge.inputs[1], LAST, 1.0)
    # Gold in the flutes (the valleys of the shaft's twist), filling from the pommel up.
    sep = t_.nodes.new("ShaderNodeSeparateXYZ")
    t_.links.new(vec, sep.inputs[0])
    x, y, z = sep.outputs["X"], sep.outputs["Y"], sep.outputs["Z"]
    phase = math_("ADD", math_("MULTIPLY", math_("ARCTAN2", y, x).outputs[0], 8.0).outputs[0], math_("MULTIPLY", z, 1.4).outputs[0])
    cosv = math_("COSINE", phase.outputs[0])
    line = t_.nodes.new("ShaderNodeMapRange")
    line.inputs["From Min"].default_value = 0.62
    line.inputs["From Max"].default_value = 0.96
    t_.links.new(cosv.outputs[0], line.inputs["Value"])
    r = math_("SQRT", math_("ADD", math_("MULTIPLY", x, x).outputs[0], math_("MULTIPLY", y, y).outputs[0]).outputs[0])
    on_shaft = math_("LESS_THAN", r.outputs[0], 0.33)
    above = math_("GREATER_THAN", z, -6.3)
    below = math_("LESS_THAN", z, 4.2)
    fill = math_("LESS_THAN", z, -7.0)
    node_key(fill.inputs[1], 1, -7.0)
    node_key(fill.inputs[1], 126, -7.0)
    node_key(fill.inputs[1], 148, 4.5)
    m1 = math_("MULTIPLY", line.outputs["Result"], on_shaft.outputs[0])
    m2 = math_("MULTIPLY", m1.outputs[0], math_("MULTIPLY", above.outputs[0], below.outputs[0]).outputs[0])
    m3 = math_("MULTIPLY", m2.outputs[0], fill.outputs[0])
    inlay = math_("MULTIPLY", m3.outputs[0])
    node_key(inlay.inputs[1], 1, 0.0)
    node_key(inlay.inputs[1], 124, 0.0)
    node_key(inlay.inputs[1], 132, 60.0)
    node_key(inlay.inputs[1], LAST, 40.0)
    total = math_("ADD", edge.outputs[0], inlay.outputs[0])
    t_.links.new(total.outputs[0], pb.inputs["Emission Strength"])
    pb.inputs["Emission Color"].default_value = (1.0, 0.7, 0.32, 1)
    return m

statue = build_trident(sc.collection)
# Where every point sits on the whole trident: the bronze's patterns are drawn from this,
# so a shard looks exactly like its place on the healed shaft.
rest = statue.data.attributes.new("rest", "FLOAT_VECTOR", "POINT")
for i, v in enumerate(statue.data.vertices):
    rest.data[i].vector = v.co
if DETAIL:
    # The crafted surface's unwrap, laid on before the shards are cut, so they carry it.
    import numpy as np
    fp = json.load(open(os.path.join(DETAIL, "film-mesh.json")))
    co_sum = round(sum(c for v in statue.data.vertices for c in v.co), 3)
    assert fp["loops"] == len(statue.data.loops) and abs(fp["sum"] - co_sum) < 0.05, f"film-detail was baked for another mesh ({fp} vs {len(statue.data.loops)} loops, sum {co_sum})"
    detail_uv = statue.data.uv_layers.new(name="Detail")
    detail_uv.data.foreach_set("uv", np.load(os.path.join(DETAIL, "film-uv.npy")).ravel())
    print(f"engraved surface from {DETAIL}", flush=True)
co = [v.co for v in statue.data.vertices]
H = max(c.z for c in co) - min(c.z for c in co)
print(f"trident: {len(statue.data.polygons)} faces, {round(H, 1)} tall", flush=True)
mm = bronze_mat()
statue.data.materials.append(mm)

# The broken edges: dark metal while the pieces fly, a flare of light along every seam
# as they lock together, then healed: the trident is whole again.
cm = bpy.data.materials.new("Crack")
cm.use_nodes = True
cp = cm.node_tree.nodes["Principled BSDF"]
cp.inputs["Roughness"].default_value = 0.5
cp.inputs["Metallic"].default_value = 0.6
cp.inputs["Emission Color"].default_value = (1.0, 0.86, 0.62, 1)
node_key(cp.inputs["Base Color"], 1, (0.06, 0.07, 0.07, 1))
node_key(cp.inputs["Base Color"], 118, (0.06, 0.07, 0.07, 1))
node_key(cp.inputs["Base Color"], 140, (0.45, 0.33, 0.2, 1))
node_key(cp.inputs["Emission Strength"], 1, 0.0)
node_key(cp.inputs["Emission Strength"], 112, 0.0)
node_key(cp.inputs["Emission Strength"], 124, 120.0)
node_key(cp.inputs["Emission Strength"], 145, 0.0)

# Fracture: ~110 cells over the surface (seeds on faces, by area); every face joins its
# nearest seed.
base_me = statue.data
bm_ = bmesh.new()
bm_.from_mesh(base_me)
faces = list(bm_.faces)
areas = [f.calc_area() for f in faces]
seeds = [f.calc_center_median().copy() for f in random.choices(faces, weights=areas, k=110)]
tree = kdtree.KDTree(len(seeds))
for i, c in enumerate(seeds):
    tree.insert(c, i)
tree.balance()
# By position: every copy of the mesh lists its faces in the same order.
cells = [tree.find(f.calc_center_median())[1] for f in faces]
bm_.free()

pieces = []
print(f"statue faces: {len(base_me.polygons)}, cells: {len(seeds)}", flush=True)
for k in range(len(seeds)):
    b2 = bmesh.new()
    b2.from_mesh(base_me)
    b2.faces.ensure_lookup_table()
    bmesh.ops.delete(b2, geom=[f for i, f in enumerate(b2.faces) if cells[i] != k], context="FACES")
    if not b2.faces:
        b2.free()
        continue
    me = bpy.data.meshes.new(f"frag{k}")
    b2.to_mesh(me)
    b2.free()
    me.materials.append(mm)
    me.materials.append(cm)
    ob = bpy.data.objects.new(f"frag{k}", me)
    sc.collection.objects.link(ob)
    sol = ob.modifiers.new("Thick", "SOLIDIFY")
    sol.thickness = 0.08
    sol.offset = -1.0
    sol.material_offset_rim = 1
    sol.use_rim = True
    pieces.append(ob)
print(f"fragments: {len(pieces)}", flush=True)

# Healed: once the pieces have locked in and the flare has died, the whole trident takes
# their place (same mesh, same spot), and every seam is gone.
SWAP = 141
def shown_from(ob, frame, before):
    ob.hide_render = before
    ob.keyframe_insert("hide_render", frame=1)
    ob.keyframe_insert("hide_render", frame=frame - 1)
    ob.hide_render = not before
    ob.keyframe_insert("hide_render", frame=frame)
    for fc in ob.animation_data.action.fcurves:
        if fc.data_path == "hide_render":
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"
shown_from(statue, SWAP, True)

# Then it rises toward the light, its head meeting the surface as the film ends.
statue.keyframe_insert("location", frame=160)
statue.location = (0, 0, 12.0)
statue.keyframe_insert("location", frame=LAST)
for fc in statue.animation_data.action.fcurves:
    if fc.data_path == "location":
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"

# Give each piece its own centre, then fly it in from the dark, lowest pieces first.
for ob in pieces:
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier="Thick")
    bpy.ops.object.shade_smooth()
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    ob.select_set(False)
    final = ob.location.copy()
    height01 = min(1.0, max(0.0, (final.z + H / 2) / H))
    start = final + Vector((random.uniform(-12, 12), random.uniform(-6, 14), random.uniform(-32, -14)))
    f0 = int(8 + height01 * 62 + random.uniform(0, 10))
    f1 = f0 + int(random.uniform(30, 44))
    ob.location = start
    ob.rotation_euler = (random.uniform(-2.5, 2.5), random.uniform(-2.5, 2.5), random.uniform(-2.5, 2.5))
    for prop in ("location", "rotation_euler"):
        ob.keyframe_insert(prop, frame=1)
        ob.keyframe_insert(prop, frame=f0)
    ob.location = final
    ob.rotation_euler = (0, 0, 0)
    for prop in ("location", "rotation_euler"):
        ob.keyframe_insert(prop, frame=f1)
    for fc in ob.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "EXPO"
            kp.easing = "EASE_OUT"
    shown_from(ob, SWAP, False)

# ── Marine snow and a few bubbles ──────────────────────────────────────────────
sm2 = bpy.data.materials.new("Snow")
sm2.use_nodes = True
sp2 = sm2.node_tree.nodes["Principled BSDF"]
sp2.inputs["Base Color"].default_value = (0.9, 0.97, 1.0, 1)
sp2.inputs["Emission Color"].default_value = (0.7, 0.95, 1.0, 1)
sp2.inputs["Emission Strength"].default_value = 0.35
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.03)
speck = bpy.context.object
speck.data.materials.append(sm2)
for k in range(900):
    s = bpy.data.objects.new(f"s{k}", speck.data)
    sc.collection.objects.link(s)
    s.location = (random.uniform(-22, 22), random.uniform(-34, 8), random.uniform(-14, 18))
    sz = random.uniform(0.5, 1.6)
    s.scale = (sz, sz, sz)
    s.visible_shadow = False
speck.hide_render = True

# ── The camera: up from the dark, round the trident as it forms, then up with it ──
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 35
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 2.0
cam = bpy.data.objects.new("Cam", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
target = bpy.data.objects.new("Look", None)
sc.collection.objects.link(target)
trk = cam.constraints.new("TRACK_TO")
trk.target = target
trk.track_axis = "TRACK_NEGATIVE_Z"
trk.up_axis = "UP_Y"
cam_data.dof.focus_object = target
shots = [
    (1, (3.2, -16, -12.5), (0, 0, -8.5)),
    (45, (3.8, -13.5, -6), (0, 0, -3.8)),
    (82, (3.6, -13, 0.2), (0, 0, 2.0)),
    (112, (-3.2, -13, 5.0), (0, 0, 6.2)),
    (126, (-2.4, -11.4, 6.4), (0, 0, 6.4)),
    (142, (-0.9, -8.6, 4.4), (0, 0, 5.2)),
    (158, (-0.4, -7.0, 7.6), (0, 0, 8.1)),
    (180, (1.2, -12, 10.5), (0, 0, 13.5)),
    (LAST, (0.5, -12, 16.0), (0, 0, 22.5)),
]
for f, c, l in shots:
    cam.location = c
    target.location = l
    cam.keyframe_insert("location", frame=f)
    target.keyframe_insert("location", frame=f)
# Rising away into the light: the last second washes out to white, which the site's own
# flash picks up.
sc.view_settings.keyframe_insert("exposure", frame=192)
sc.view_settings.exposure = LOOK["exposure"] + 3.2
sc.view_settings.keyframe_insert("exposure", frame=LAST)
for o in (cam, target):
    for fc in o.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"

# ── Render ────────────────────────────────────────────────────────────────────
# Everything above is keyed on a 30 fps clock; at another rate, Blender's time remap
# plays the same 7 seconds over fewer (or more) frames.
if args.fps != FPS:
    sc.render.fps = args.fps
    sc.render.frame_map_old = LAST
    sc.render.frame_map_new = round(LAST * args.fps / FPS)
    sc.frame_end = sc.render.frame_map_new
sc.use_nodes = True
ct = sc.node_tree
ct.nodes.clear()
rl = ct.nodes.new("CompositorNodeRLayers")
glare = ct.nodes.new("CompositorNodeGlare")
glare.glare_type = "FOG_GLOW"
glare.quality = "HIGH"
glare.threshold = 0.9
glare.size = 8
glare.mix = -0.4
comp = ct.nodes.new("CompositorNodeComposite")
ct.links.new(rl.outputs["Image"], glare.inputs["Image"])
# A lens vignette: the frame falls to dark at its edges, so the light sits in the middle.
vig = ct.nodes.new("CompositorNodeEllipseMask")
vig.width, vig.height = 0.92, 0.86
vblur = ct.nodes.new("CompositorNodeBlur")
vblur.use_relative = True
vblur.factor_x = vblur.factor_y = 38.0
vblur.filter_type = "GAUSS"
vmix = ct.nodes.new("CompositorNodeMixRGB")
vmix.blend_type = "MULTIPLY"
vmix.inputs[0].default_value = 0.62
ct.links.new(vig.outputs["Mask"], vblur.inputs["Image"])
ct.links.new(glare.outputs["Image"], vmix.inputs[1])
ct.links.new(vblur.outputs["Image"], vmix.inputs[2])
ct.links.new(vmix.outputs["Image"], comp.inputs["Image"])
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.5
if os.environ.get("INTRO_PREVIEW") == "1":
    water.hide_render = True
    sc.cycles.samples = 4
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = 384, 216
if os.environ.get("INTRO_DRY") == "1":
    sc.frame_set(205)
    print(f"exposure at 205: {sc.view_settings.exposure:.2f}", flush=True)
    sc.frame_set(sc.frame_end)
    print(f"end frame {sc.frame_end}: camera {tuple(round(x, 2) for x in cam.matrix_world.translation)}, exposure {sc.view_settings.exposure:.2f}", flush=True)
    sc.frame_set(round(sc.frame_end * 124 / LAST))
    print(f"crack-flare frame: {[round(n.inputs['Emission Strength'].default_value, 1) for n in [cm.node_tree.nodes['Principled BSDF']]]}", flush=True)
    sc.frame_set(150)
    vis = [o for o in sc.objects if o.name.startswith("frag")]
    import mathutils
    lo = mathutils.Vector((1e9, 1e9, 1e9)); hi = -lo
    for o in vis:
        for c in o.bound_box:
            w_ = o.matrix_world @ mathutils.Vector(c)
            lo = mathutils.Vector(map(min, lo, w_)); hi = mathutils.Vector(map(max, hi, w_))
    print(f"frame 150: {len(vis)} fragments, bounds {tuple(round(x, 1) for x in lo)} .. {tuple(round(x, 1) for x in hi)}", flush=True)
    sys.exit(0)
os.makedirs(args.out, exist_ok=True)
frames = [int(x) for x in args.stills.split(",") if x] or list(range(args.start, args.end + 1))
for f in frames:
    sc.frame_set(f)
    sc.render.filepath = os.path.join(args.out, f"f{f:04d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"rendered frame {f}", flush=True)
