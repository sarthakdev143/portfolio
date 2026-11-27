# scripts/blender/intro.py
# The opening film, rendered offline in Blender (Cycles) on GitHub Actions:
# deep water, shafts of light from a moving surface, stone blocks that rise out of
# the dark and lock together into the carved statue of Sarthak, a pulse of light that
# turns the blocks into smooth marble, the trident rising beside him, and the camera
# climbing to the bright surface, where the live site takes over.
#
#   blender -b -P scripts/blender/intro.py -- --start 1 --end 210 --out /tmp/frames \
#       [--res 1280x720] [--samples 48] [--stills 1,45,90,130,170,205]
import argparse
import math
import os
import random
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--start", type=int, default=1)
ap.add_argument("--end", type=int, default=210)
ap.add_argument("--out", default="/tmp/frames")
ap.add_argument("--res", default="1280x720")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--stills", default="")
args = ap.parse_args(argv)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HEIGHT = os.path.join(ROOT, "public", "ocean", "god-height.png")
ALBEDO = os.path.join(ROOT, "public", "ocean", "god-albedo.jpg")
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
bg.inputs["Color"].default_value = (0.002, 0.018, 0.028, 1)
bg.inputs["Strength"].default_value = 1.0

# The water itself: a scattering volume that makes the light visible.
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 4))
water = bpy.context.object
water.scale = (70, 80, 34)
wm = bpy.data.materials.new("Water")
wm.use_nodes = True
nt = wm.node_tree
nt.nodes.clear()
vol = nt.nodes.new("ShaderNodeVolumePrincipled")
vol.inputs["Color"].default_value = (0.32, 0.78, 0.86, 1)
vol.inputs["Density"].default_value = 0.035
vol.inputs["Anisotropy"].default_value = 0.72
vol.inputs["Absorption Color"].default_value = (0.02, 0.16, 0.2, 1)
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
water.data.materials.append(wm)

# The sun through a moving surface: a spot with a caustic "gobo" in its beam, so the
# light breaks into shafts in the water and a net of caustics on the stone.
sun = bpy.data.lights.new("Sun", "SPOT")
sun.energy = 2.6e5
sun.spot_size = math.radians(74)
sun.spot_blend = 0.6
sun.shadow_soft_size = 0.5
sun.color = (0.86, 0.97, 1.0)
sun.use_nodes = True
lt = sun.node_tree
em = lt.nodes["Emission"]
tc = lt.nodes.new("ShaderNodeTexCoord")
mp = lt.nodes.new("ShaderNodeMapping")
mp.inputs["Scale"].default_value = (7, 7, 7)
vor = lt.nodes.new("ShaderNodeTexVoronoi")
vor.voronoi_dimensions = "4D"
vor.feature = "DISTANCE_TO_EDGE"
ramp = lt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
ramp.color_ramp.elements[1].position = 0.09
ramp.color_ramp.elements[1].color = (0.18, 0.18, 0.18, 1)
lt.links.new(tc.outputs["Normal"], mp.inputs["Vector"])
lt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])
lt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
lt.links.new(ramp.outputs["Color"], em.inputs["Color"])
node_key(vor.inputs["W"], 1, 0.0)
node_key(vor.inputs["W"], LAST, 2.4)
sun_obj = bpy.data.objects.new("Sun", sun)
sc.collection.objects.link(sun_obj)
sun_obj.location = (2, -4, 34)
sun_obj.rotation_euler = (math.radians(4), 0, 0)

# A soft fill from below-front so the stone never goes black.
fill = bpy.data.lights.new("Fill", "AREA")
fill.energy = 1200
fill.size = 30
fill.color = (0.3, 0.75, 0.85)
fill_obj = bpy.data.objects.new("Fill", fill)
sc.collection.objects.link(fill_obj)
fill_obj.location = (0, -30, -14)
fill_obj.rotation_euler = (math.radians(65), 0, 0)

# The surface far above: bright, rippling.
bpy.ops.mesh.primitive_plane_add(size=160, location=(0, 0, 20))
surf = bpy.context.object
sm = bpy.data.materials.new("Surface")
sm.use_nodes = True
n2 = sm.node_tree
n2.nodes.clear()
ems = n2.nodes.new("ShaderNodeEmission")
ems.inputs["Color"].default_value = (0.75, 0.95, 1.0, 1)
ems.inputs["Strength"].default_value = 6.0
noi = n2.nodes.new("ShaderNodeTexNoise")
noi.inputs["Scale"].default_value = 0.35
cr = n2.nodes.new("ShaderNodeValToRGB")
cr.color_ramp.elements[0].position = 0.35
cr.color_ramp.elements[1].position = 0.7
mul = n2.nodes.new("ShaderNodeMath")
mul.operation = "MULTIPLY"
mul.inputs[1].default_value = 7.0
o2 = n2.nodes.new("ShaderNodeOutputMaterial")
n2.links.new(noi.outputs["Fac"], cr.inputs["Fac"])
n2.links.new(cr.outputs["Color"], mul.inputs[0])
n2.links.new(mul.outputs["Value"], ems.inputs["Strength"])
n2.links.new(ems.outputs["Emission"], o2.inputs["Surface"])
surf.data.materials.append(sm)
surf.visible_shadow = False

# The sea floor, faintly: sand and rock far below.
bpy.ops.mesh.primitive_plane_add(size=220, location=(0, 0, -14))
floor = bpy.context.object
fm = bpy.data.materials.new("Sand")
fm.use_nodes = True
fp = fm.node_tree.nodes["Principled BSDF"]
fp.inputs["Base Color"].default_value = (0.42, 0.40, 0.33, 1)
fp.inputs["Roughness"].default_value = 0.95
floor.data.materials.append(fm)

# ── The statue: Sarthak's face and shoulders, carved from his portrait ─────────
img_h = bpy.data.images.load(HEIGHT)
img_a = bpy.data.images.load(ALBEDO)
SW, SH, DEPTH = 11.0, 13.75, 3.4
bpy.ops.mesh.primitive_grid_add(x_subdivisions=256, y_subdivisions=320, size=1, calc_uvs=True)
statue = bpy.context.object
statue.scale = (SW, SH, 1)
bpy.ops.object.transform_apply(scale=True)
tex = bpy.data.textures.new("GodHeight", type="IMAGE")
tex.image = img_h
tex.extension = "EXTEND"
dm = statue.modifiers.new("Carve", "DISPLACE")
dm.texture = tex
dm.texture_coords = "UV"
dm.strength = DEPTH
dm.mid_level = 0.0
statue.rotation_euler = (math.radians(90), 0, 0)  # stand it up, face toward -Y
statue.location = (0, 0, 0)
bpy.ops.object.shade_smooth()

mm = bpy.data.materials.new("Marble")
mm.use_nodes = True
t = mm.node_tree
p = t.nodes["Principled BSDF"]
p.inputs["Roughness"].default_value = 0.42
p.inputs["Subsurface Weight"].default_value = 0.18
p.inputs["Subsurface Radius"].default_value = (0.6, 0.5, 0.4)
ia = t.nodes.new("ShaderNodeTexImage")
ia.image = img_a
t.links.new(ia.outputs["Color"], p.inputs["Base Color"])
ih = t.nodes.new("ShaderNodeTexImage")
ih.image = img_h
ih.image.colorspace_settings.name = "Non-Color"
cut = t.nodes.new("ShaderNodeMath")
cut.operation = "GREATER_THAN"
cut.inputs[1].default_value = 0.14
reveal = t.nodes.new("ShaderNodeValue")
mulr = t.nodes.new("ShaderNodeMath")
mulr.operation = "MULTIPLY"
t.links.new(ih.outputs["Color"], cut.inputs[0])
t.links.new(cut.outputs["Value"], mulr.inputs[0])
t.links.new(reveal.outputs["Value"], mulr.inputs[1])
t.links.new(mulr.outputs["Value"], p.inputs["Alpha"])
statue.data.materials.append(mm)
node_key(reveal.outputs["Value"], 1, 0.0)
node_key(reveal.outputs["Value"], 128, 0.0)
node_key(reveal.outputs["Value"], 150, 1.0)

# ── The blocks: the statue, first, as cut stone that rises and locks together ──
hp = list(img_h.pixels[:])  # RGBA floats, bottom row first
iw, ih_ = img_h.size
def height_at(u, v):
    x = min(iw - 1, max(0, int(u * (iw - 1))))
    y = min(ih_ - 1, max(0, int(v * (ih_ - 1))))
    return hp[(y * iw + x) * 4]

bm = bpy.data.materials.new("Block")
bm.use_nodes = True
bt = bm.node_tree
bp = bt.nodes["Principled BSDF"]
bp.inputs["Base Color"].default_value = (0.74, 0.76, 0.75, 1)
bp.inputs["Roughness"].default_value = 0.5
bp.inputs["Emission Color"].default_value = (0.55, 1.0, 0.92, 1)
node_key(bp.inputs["Emission Strength"], 1, 0.0)
node_key(bp.inputs["Emission Strength"], 112, 0.0)
node_key(bp.inputs["Emission Strength"], 126, 9.0)
node_key(bp.inputs["Emission Strength"], 142, 0.0)
node_key(bp.inputs["Alpha"], 1, 1.0)
node_key(bp.inputs["Alpha"], 128, 1.0)
node_key(bp.inputs["Alpha"], 148, 0.0)

NX, NY = 22, 28
cw, ch = SW / NX, SH / NY
bpy.ops.mesh.primitive_cube_add(size=1)
proto = bpy.context.object
bev = proto.modifiers.new("Bevel", "BEVEL")
bev.width = 0.06
bev.segments = 2
bpy.ops.object.modifier_apply(modifier="Bevel")
proto.data.materials.append(bm)
proto.hide_render = True
proto.hide_viewport = True
blocks = []
for j in range(NY):
    for i in range(NX):
        u, v = (i + 0.5) / NX, (j + 0.5) / NY
        hgt = height_at(u, v)
        if hgt < 0.14:
            continue
        b = bpy.data.objects.new(f"b{i}_{j}", proto.data)
        sc.collection.objects.link(b)
        thick = hgt * DEPTH * 0.9 + 0.35
        b.scale = (cw * 0.94, thick, ch * 0.94)
        final = Vector(((u - 0.5) * SW, -(thick / 2) - hgt * DEPTH * 0.05, (v - 0.5) * SH))
        start = final + Vector((random.uniform(-26, 26), random.uniform(-14, 20), random.uniform(-30, -8)))
        f0 = int(14 + j * 2.4 + random.uniform(0, 14))
        f1 = f0 + int(random.uniform(26, 40))
        b.location = start
        b.rotation_euler = (random.uniform(-3, 3), random.uniform(-3, 3), random.uniform(-3, 3))
        b.keyframe_insert("location", frame=1)
        b.keyframe_insert("rotation_euler", frame=1)
        b.keyframe_insert("location", frame=f0)
        b.keyframe_insert("rotation_euler", frame=f0)
        b.location = final
        b.rotation_euler = (0, 0, 0)
        b.keyframe_insert("location", frame=f1)
        b.keyframe_insert("rotation_euler", frame=f1)
        for fc in b.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "EXPO"
                kp.easing = "EASE_OUT"
        blocks.append(b)

# ── The trident, rising beside him ─────────────────────────────────────────────
tm = bpy.data.materials.new("Bronze")
tm.use_nodes = True
tp = tm.node_tree.nodes["Principled BSDF"]
tp.inputs["Base Color"].default_value = (0.42, 0.38, 0.26, 1)
tp.inputs["Metallic"].default_value = 0.85
tp.inputs["Roughness"].default_value = 0.38
parts = []
def cyl(r1, r2, depth, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    parts.append(bpy.context.object)
L = 16.0
cyl(0.16, 0.13, L, (0, 0, L / 2))
cyl(0.11, 0.11, 2.6, (0, 0, L + 0.2), (0, math.radians(90), 0))
for x, tl in ((-1.25, 2.4), (0, 3.0), (1.25, 2.4)):
    cyl(0.12, 0.05, tl, (x, 0, L + 0.2 + tl / 2))
    cyl(0.22, 0.0, 0.8, (x, 0, L + 0.2 + tl + 0.4))
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
trident = bpy.context.object
trident.data.materials.append(tm)
bpy.ops.object.shade_smooth()
trident.rotation_euler = (0, math.radians(-6), 0)
trident.location = (7.6, -1.5, -34)
trident.keyframe_insert("location", frame=1)
trident.keyframe_insert("location", frame=132)
trident.location = (7.6, -1.5, -10.5)
trident.keyframe_insert("location", frame=168)
for fc in trident.animation_data.action.fcurves:
    for kp in fc.keyframe_points:
        kp.interpolation = "EXPO"
        kp.easing = "EASE_OUT"

# ── Marine snow and a few bubbles ──────────────────────────────────────────────
sm2 = bpy.data.materials.new("Snow")
sm2.use_nodes = True
sp2 = sm2.node_tree.nodes["Principled BSDF"]
sp2.inputs["Base Color"].default_value = (0.9, 0.97, 1.0, 1)
sp2.inputs["Emission Color"].default_value = (0.7, 0.95, 1.0, 1)
sp2.inputs["Emission Strength"].default_value = 1.2
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.045)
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

# ── The camera: up from the dark, round the statue as it forms, up to the light ──
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 32
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 2.8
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
    (1, (3.0, -34, -12), (0, 0, -2)),
    (60, (6.5, -26, -4), (0, 0, 0)),
    (118, (-2.0, -27, 1.5), (0, 0, 1.0)),
    (150, (0.0, -25, 3.0), (0, 0, 2.5)),
    (182, (0.0, -21, 10.0), (0, -2, 14)),
    (LAST, (0.0, -16, 17.0), (0, -6, 40)),
]
for f, c, l in shots:
    cam.location = c
    target.location = l
    cam.keyframe_insert("location", frame=f)
    target.keyframe_insert("location", frame=f)
for o in (cam, target):
    for fc in o.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"

# ── Render ────────────────────────────────────────────────────────────────────
os.makedirs(args.out, exist_ok=True)
frames = [int(x) for x in args.stills.split(",") if x] or list(range(args.start, args.end + 1))
for f in frames:
    sc.frame_set(f)
    sc.render.filepath = os.path.join(args.out, f"f{f:04d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"rendered frame {f}", flush=True)
