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
key.energy = LOOK["face"]
key.size = 9
key.color = (0.72, 0.93, 1.0)
key_obj = bpy.data.objects.new("FaceKey", key)
sc.collection.objects.link(key_obj)
key_obj.location = (-7, -17, 11)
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
# Built here, not downloaded: a fluted, twisting shaft with bronze collars and a
# pommel, a curved crossbar, and three barbed prongs. Aged bronze with verdigris.
def tube(points, radius, name):
    """A smooth bevelled tube along a path (capped), as a mesh."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p_, (x, y, z) in zip(sp.points, points):
        p_.co = (x, y, z, 1)
    ob = bpy.data.objects.new(name, cu)
    sc.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active

def build_trident():
    parts = []
    # The shaft: 12.6 long, eight flutes twisting round it, tapering toward the head.
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.2, depth=12.6, location=(0, 0, -1.9))
    sh = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(sh.data)
    vertical = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1.0]
    bmesh.ops.subdivide_edges(bm, edges=vertical, cuts=90, use_grid_fill=False)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        t = (v.co.z + 6.3) / 12.6
        k = (1 - 0.075 * (0.5 + 0.5 * math.cos(8 * ang + v.co.z * 1.4))) * (1 - 0.12 * t)
        v.co.x *= k
        v.co.y *= k
    bm.to_mesh(sh.data)
    bm.free()
    parts.append(sh)
    for z in (-6.6, -2.0, 2.6, 4.4):
        bpy.ops.mesh.primitive_torus_add(location=(0, 0, z), major_radius=0.25, minor_radius=0.058, major_segments=48, minor_segments=12)
        parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.3, location=(0, 0, -8.35))
    parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.24, radius2=0.0, depth=0.55, location=(0, 0, -8.85), rotation=(math.pi, 0, 0))
    parts.append(bpy.context.object)
    # The head: a flared socket, a crossbar curving up at its ends, three prongs.
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.24, radius2=0.36, depth=0.75, location=(0, 0, 4.8))
    parts.append(bpy.context.object)
    bar = [(x, 0, 5.15 + 0.38 * (x / 1.6) ** 2) for x in [i / 10 * 3.2 - 1.6 for i in range(11)]]
    parts.append(tube(bar, 0.15, "Crossbar"))
    parts.append(tube([(0, 0, 5.1), (0, 0, 8.3)], 0.12, "Prong"))
    for s in (-1, 1):
        parts.append(tube([(s * 1.6, 0, 5.5), (s * 1.68, 0, 6.4), (s * 1.62, 0, 7.3), (s * 1.5, 0, 7.85)], 0.105, "Prong"))
    # Spearheads, each with a pair of barbs.
    for x, top, tilt in ((0.0, 8.3, 0.0), (-1.5, 7.85, -0.08), (1.5, 7.85, 0.08)):
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.27, radius2=0.0, depth=1.05, location=(x + tilt * 3, 0, top + 0.5), rotation=(0, tilt, 0))
        parts.append(bpy.context.object)
        for s in (-1, 1):
            bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.08, radius2=0.0, depth=0.5, location=(x + s * 0.24, 0, top + 0.12), rotation=(0, -s * 2.5, 0))
            parts.append(bpy.context.object)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    return ob

def bronze_mat():
    """Aged bronze, verdigris in its hollows; a warm glow along its edges, keyed."""
    m = bpy.data.materials.new("Bronze")
    m.use_nodes = True
    t_ = m.node_tree
    pb = t_.nodes["Principled BSDF"]
    tc = t_.nodes.new("ShaderNodeTexCoord")
    nz = t_.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 2.4
    nz.inputs["Detail"].default_value = 10.0
    t_.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    col = t_.nodes.new("ShaderNodeValToRGB")
    col.color_ramp.elements[0].position = 0.44
    col.color_ramp.elements[0].color = (0.6, 0.4, 0.2, 1)
    col.color_ramp.elements[1].position = 0.62
    col.color_ramp.elements[1].color = (0.2, 0.42, 0.36, 1)
    t_.links.new(nz.outputs["Fac"], col.inputs["Fac"])
    t_.links.new(col.outputs["Color"], pb.inputs["Base Color"])
    met = t_.nodes.new("ShaderNodeMapRange")
    met.inputs["From Min"].default_value = 0.44
    met.inputs["From Max"].default_value = 0.62
    met.inputs["To Min"].default_value = 1.0
    met.inputs["To Max"].default_value = 0.35
    t_.links.new(nz.outputs["Fac"], met.inputs["Value"])
    t_.links.new(met.outputs["Result"], pb.inputs["Metallic"])
    rough = t_.nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.26
    rough.inputs["To Max"].default_value = 0.62
    t_.links.new(nz.outputs["Fac"], rough.inputs["Value"])
    t_.links.new(rough.outputs["Result"], pb.inputs["Roughness"])
    bn = t_.nodes.new("ShaderNodeTexNoise")
    bn.inputs["Scale"].default_value = 40.0
    t_.links.new(tc.outputs["Object"], bn.inputs["Vector"])
    bump = t_.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.18
    t_.links.new(bn.outputs["Fac"], bump.inputs["Height"])
    t_.links.new(bump.outputs["Normal"], pb.inputs["Normal"])
    lw = t_.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    edge = t_.nodes.new("ShaderNodeMath")
    edge.operation = "POWER"
    edge.inputs[1].default_value = 1.6
    t_.links.new(lw.outputs["Facing"], edge.inputs[0])
    glow = t_.nodes.new("ShaderNodeMath")
    glow.operation = "MULTIPLY"
    t_.links.new(edge.outputs["Value"], glow.inputs[0])
    node_key(glow.inputs[1], 1, 0.0)
    node_key(glow.inputs[1], 148, 0.0)
    node_key(glow.inputs[1], 172, 7.0)
    node_key(glow.inputs[1], LAST, 4.0)
    t_.links.new(glow.outputs["Value"], pb.inputs["Emission Strength"])
    pb.inputs["Emission Color"].default_value = (1.0, 0.8, 0.45, 1)
    return m

statue = build_trident()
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
cp.inputs["Emission Color"].default_value = (0.45, 1.0, 0.9, 1)
node_key(cp.inputs["Base Color"], 1, (0.06, 0.07, 0.07, 1))
node_key(cp.inputs["Base Color"], 118, (0.06, 0.07, 0.07, 1))
node_key(cp.inputs["Base Color"], 140, (0.45, 0.33, 0.2, 1))
node_key(cp.inputs["Emission Strength"], 1, 0.0)
node_key(cp.inputs["Emission Strength"], 112, 0.0)
node_key(cp.inputs["Emission Strength"], 124, 24.0)
node_key(cp.inputs["Emission Strength"], 140, 0.0)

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
    sol.thickness = 0.04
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
statue.keyframe_insert("location", frame=150)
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
    start = final + Vector((random.uniform(-14, 14), random.uniform(-8, 16), random.uniform(-30, -12)))
    f0 = int(10 + height01 * 58 + random.uniform(0, 12))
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
    (1, (6.0, -36, -12), (0, 0, -2)),
    (60, (7.0, -27, -2), (0, 0, 1)),
    (105, (-4.5, -17, 4), (0, 0, 5)),
    (132, (-1.5, -9.5, 7.6), (0, 0, 7.4)),
    (160, (2.0, -11, 5.5), (0, 0, 6.8)),
    (186, (1.0, -12, 11.0), (0, 0, 17)),
    (LAST, (0.5, -11, 15.0), (0, 0, 21.2)),
]
for f, c, l in shots:
    cam.location = c
    target.location = l
    cam.keyframe_insert("location", frame=f)
    target.keyframe_insert("location", frame=f)
# Rising away into the light: the last second washes out to white, which the site's own
# flash picks up.
sc.view_settings.keyframe_insert("exposure", frame=184)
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
