# scripts/blender/trident_preview.py
# Looks at what scripts/blender/trident_detail.py baked, the way it will ship (the GLB
# and the WebP maps decoded back to PNG), on GitHub Actions:
#   check.txt         the shipped normal map read from the GLB the way three.js r187 reads
#                     it (no tangents, derivative tangent frame, flipY false, glTF UVs)
#                     against the normals the bake meant, for normalScale.y = -1 and +1;
#   silhouette-*.png  the game mesh over the film's full-resolution model (red: only the
#                     model, cyan: only the game mesh), with the mismatch in pixels;
#   *.png             the trident in bronze under a top light: detailed, the old plain
#                     trident.glb for comparison, and in grey clay to read the relief.
#                     The detail is drawn from preview-nobj.png, the shipped (decoded) map
#                     already turned back into normals exactly as three does, so these show
#                     what the browser will, compression included.
#
#   blender -b --python-exit-code 1 -P scripts/blender/trident_preview.py -- --dir out --out previews
import argparse
import json
import math
import os
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from trident_model import build_trident  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--dir", default="out")
ap.add_argument("--out", default="previews")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--shots", default="")
ap.add_argument("--look", default="{}")
args = ap.parse_args(argv)
OUT = os.path.abspath(args.out)
os.makedirs(OUT, exist_ok=True)
GLB = os.path.join(os.path.abspath(args.dir), "trident-detail.glb")
OLD = os.path.join(ROOT, "public", "ocean", "trident.glb")
DIR = os.path.abspath(args.dir)
NORMAL = os.path.join(DIR, "dec", "normal-shipped.png")  # the shipped tangent map, decoded
NOBJ = os.path.join(DIR, "preview-nobj.png")
MASKS = os.path.join(DIR, "dec", "masks.png")
LOOK = {"sun": 5.0, "exposure": 0.8, "window": 7.0, "rim": 900.0}
LOOK.update(json.loads(args.look or "{}"))


def read_glb(path):
    """The first primitive's positions, normals, UVs and triangles, as stored (glTF axes)."""
    b = open(path, "rb").read()
    jlen = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20 : 20 + jlen])
    off = 20 + jlen
    blen = struct.unpack_from("<I", b, off)[0]
    bin_ = b[off + 8 : off + 8 + blen]

    def acc(i):
        a = j["accessors"][i]
        bv = j["bufferViews"][a["bufferView"]]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        start = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = bv.get("byteStride", 0)
        item = np.dtype(dt).itemsize * n
        if stride and stride != item:
            raw = np.frombuffer(bin_, np.uint8, stride * a["count"], start).reshape(a["count"], stride)[:, :item]
            return np.frombuffer(raw.tobytes(), dt).reshape(a["count"], n)
        return np.frombuffer(bin_, dt, a["count"] * n, start).reshape(a["count"], n)

    prim = j["meshes"][0]["primitives"][0]
    at = prim["attributes"]
    return acc(at["POSITION"]).astype(np.float64), acc(at["NORMAL"]).astype(np.float64), acc(at["TEXCOORD_0"]).astype(np.float64), acc(prim["indices"]).ravel().astype(np.int64), sorted(at)


def load_png(path):
    """(rows, cols, 4) floats, first row at the top (as the file and WebGL with flipY false)."""
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(img.size[1], img.size[0], 4)[::-1]
    bpy.data.images.remove(img)
    return a


def check_three():
    P, Nv, UV, I, attrs = read_glb(GLB)
    tri = I.reshape(-1, 3)
    nmap = load_png(NORMAL)[:, :, :3] * 2.0 - 1.0
    H, W = nmap.shape[:2]
    nobj = np.load(os.path.join(os.path.abspath(args.dir), "nobj.npy")).astype(np.float64)[::-1]  # top row first
    lines = [f"GLB attributes: {attrs}, {len(P)} vertices, {len(tri)} triangles"]
    p0, p1, p2 = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    u0, u1, u2 = UV[tri[:, 0]], UV[tri[:, 1]], UV[tri[:, 2]]
    n = Nv[tri].mean(1)
    n /= np.linalg.norm(n, axis=1)[:, None]
    e1, e2 = p1 - p0, p2 - p0
    st0, st1 = u1 - u0, u2 - u0
    # three's getTangentFrame with the edges standing in for the screen derivatives
    # (any pair spanning the triangle gives the same frame up to the shared scale).
    q1p = np.cross(e2, n)
    q0p = np.cross(n, e1)
    T = q1p * st0[:, :1] + q0p * st1[:, :1]
    B = q1p * st0[:, 1:] + q0p * st1[:, 1:]
    det = np.maximum((T * T).sum(1), (B * B).sum(1))
    ok = det > 0
    sc_ = np.where(ok, 1.0 / np.sqrt(np.where(ok, det, 1.0)), 0.0)[:, None]
    T, B = T * sc_, B * sc_
    uv = (u0 + u1 + u2) / 3.0
    col = np.clip((uv[:, 0] * W).astype(int), 0, W - 1)
    row = np.clip((uv[:, 1] * H).astype(int), 0, H - 1)  # flipY false: v = 0 is the top row
    m = nmap[row, col]
    ref = nobj[row, col]
    ref = np.stack([ref[:, 0], ref[:, 2], -ref[:, 1]], axis=1)  # Blender -> glTF axes
    ref /= np.linalg.norm(ref, axis=1)[:, None]

    def ang(a, b):
        a = a / np.maximum(np.linalg.norm(a, axis=1), 1e-9)[:, None]
        return np.degrees(np.arccos(np.clip((a * b).sum(1), -1.0, 1.0)))

    base = ang(n, ref)
    sel = ok & (base > 4.0)
    calm = ok & (base < 1.0)
    lines.append(f"triangle centres where the detail tips the normal over 4 deg: {sel.sum()} of {len(tri)}; under 1 deg: {calm.sum()}")
    for sy in (-1.0, 1.0):
        n3 = T * m[:, :1] + B * (sy * m[:, 1:2]) + n * m[:, 2:3]
        err = ang(n3, ref)
        lines.append(f"normalScale (1, {sy:+.0f}): detail error median {np.median(err[sel]):.2f} deg, p90 {np.percentile(err[sel], 90):.2f}; plain error median {np.median(err[calm]):.2f}, p99 {np.percentile(err[calm], 99):.2f}")
    lines.append(f"no normal map at all:    detail error median {np.median(base[sel]):.2f} deg")
    txt = "\n".join(lines)
    print(txt, flush=True)
    open(os.path.join(OUT, "check.txt"), "w").write(txt + "\n")


# ── Scene ────────────────────────────────────────────────────────────────────────────


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    return sc


def import_glb(path):
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.context.selected_objects if o.type == "MESH"]
    ob = obs[0]
    ob.data.materials.clear()
    return ob


def camera(sc, loc, target, lens=50.0, ortho=None, fit="AUTO"):
    cam = bpy.data.cameras.new("Cam")
    cam.lens = lens
    cam.sensor_fit = fit
    cam.clip_start = 0.05
    cam.clip_end = 400.0
    if ortho:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho
    co = bpy.data.objects.new("Cam", cam)
    sc.collection.objects.link(co)
    co.location = loc
    d = Vector(target) - Vector(loc)
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    return co


def silhouettes():
    """Binary masks of the film's model and the game mesh, front and side, compared."""
    report = []
    for view, loc in (("front", (0, -60, 0.2)), ("side", (60, 0, 0.2))):
        masks = {}
        for name in ("model", "game"):
            sc = reset()
            sc.cycles.samples = 1
            sc.cycles.filter_width = 0.01
            sc.render.film_transparent = True
            sc.render.resolution_x, sc.render.resolution_y = 700, 1400
            ob = build_trident() if name == "model" else import_glb(GLB)
            m = bpy.data.materials.new("Flat")
            m.use_nodes = True
            ob.data.materials.append(m)
            camera(sc, loc, (0, 0, 0.2), ortho=20.6)
            path = os.path.join(OUT, f"_mask-{view}-{name}.png")
            sc.render.filepath = path
            bpy.ops.render.render(write_still=True)
            masks[name] = load_png(path)[:, :, 3] > 0.5
            os.remove(path)
        a, b = masks["model"], masks["game"]
        diff = np.zeros(a.shape + (3,))
        diff[a & b] = 0.35
        diff[a & ~b] = (1.0, 0.2, 0.2)
        diff[~a & b] = (0.2, 1.0, 1.0)
        img = bpy.data.images.new("diff", a.shape[1], a.shape[0], alpha=True)
        img.colorspace_settings.name = "Non-Color"
        rgba = np.concatenate([diff, np.ones(a.shape + (1,))], axis=2)[::-1].astype(np.float32)
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw = os.path.join(OUT, f"silhouette-{view}.png")
        img.file_format = "PNG"
        img.save()
        report.append(f"silhouette {view}: model {a.sum()} px, game mesh {b.sum()} px, only model {(a & ~b).sum()}, only game {(~a & b).sum()} ({100.0 * (a ^ b).sum() / max(1, (a | b).sum()):.2f}% of the union)")
    txt = "\n".join(report)
    print(txt, flush=True)
    open(os.path.join(OUT, "check.txt"), "a").write(txt + "\n")


def world(sc):
    """The site's procedural surroundings (components/stage/bronze.ts
    createUnderwaterEnvironment): dark below, teal around, the surface's bright window
    overhead. Blender is z up."""
    w = bpy.data.worlds.new("Water")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    outn = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs[0], outn.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    z = sep.outputs["Z"]

    def ramp(e0, e1):
        n = nt.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        n.inputs["From Min"].default_value = e0
        n.inputs["From Max"].default_value = e1
        nt.links.new(z, n.inputs["Value"])
        return n.outputs["Result"]

    def mix(fac, a, b):
        n = nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        nt.links.new(fac, n.inputs["Factor"])
        for sock, v in ((n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, tuple):
                sock.default_value = v + (1.0,)
            else:
                nt.links.new(v, sock)
        return n.outputs[2]

    c = mix(ramp(-0.8, 0.0), (0.004, 0.012, 0.017), (0.02, 0.075, 0.09))
    c = mix(ramp(0.0, 0.9), c, (0.06, 0.22, 0.26))
    win = nt.nodes.new("ShaderNodeMix")
    win.data_type = "RGBA"
    win.blend_type = "ADD"
    nt.links.new(ramp(0.6, 0.74), win.inputs["Factor"])
    nt.links.new(c, win.inputs[6])
    k = LOOK["window"]
    win.inputs[7].default_value = (0.52 * k, 0.81 * k, 0.87 * k, 1.0)
    nt.links.new(win.outputs[2], bg.inputs["Color"])


def lights(sc):
    sun = bpy.data.lights.new("Top", "SUN")
    sun.energy = LOOK["sun"]
    sun.angle = math.radians(12)
    so = bpy.data.objects.new("Top", sun)
    sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(14), math.radians(-6), 0)  # from above, a touch from the camera's side
    rim = bpy.data.lights.new("Rim", "AREA")
    rim.energy = LOOK["rim"]
    rim.size = 6
    ro = bpy.data.objects.new("Rim", rim)
    sc.collection.objects.link(ro)
    ro.location = (-6, 14, 9)
    ro.rotation_euler = (Vector((0, 0, 2)) - Vector(ro.location)).to_track_quat("-Z", "Y").to_euler()


def bronze(ob, detail, clay=False):
    m = bpy.data.materials.new("Bronze")
    m.use_nodes = True
    nt = m.node_tree
    pb = nt.nodes["Principled BSDF"]
    lin = tuple(((c / 255.0 + 0.055) / 1.055) ** 2.4 for c in (0xA8, 0x74, 0x3F))  # #a8743f
    if clay:
        lin = (0.42, 0.42, 0.42)
    k = None
    rough = None
    if detail:
        nimg = bpy.data.images.load(NOBJ)
        nimg.colorspace_settings.name = "Non-Color"
        mimg = bpy.data.images.load(MASKS)
        mimg.colorspace_settings.name = "Non-Color"
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = ob.data.uv_layers[0].name
        nt_ = nt.nodes.new("ShaderNodeTexImage")
        nt_.image = nimg
        nt.links.new(uv.outputs[0], nt_.inputs[0])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.space = "OBJECT"
        nt.links.new(nt_.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], pb.inputs["Normal"])
        mt = nt.nodes.new("ShaderNodeTexImage")
        mt.image = mimg
        nt.links.new(uv.outputs[0], mt.inputs[0])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(mt.outputs["Color"], sep.inputs[0])
        ao, rec, edg = sep.outputs[0], sep.outputs[1], sep.outputs[2]

        def math_(op, a, b):
            n = nt.nodes.new("ShaderNodeMath")
            n.operation = op
            for i, v in enumerate((a, b)):
                if isinstance(v, (int, float)):
                    n.inputs[i].default_value = v
                else:
                    nt.links.new(v, n.inputs[i])
            return n.outputs[0]

        if not clay:
            # As the site's bronze does with the masks: cuts darker and rougher, worn
            # edges brighter and smoother, and the occlusion on what the metal reflects.
            f = math_("MULTIPLY", math_("SUBTRACT", 1.0, math_("MULTIPLY", rec, 0.55)), math_("ADD", 1.0, math_("MULTIPLY", edg, 0.3)))
            k = math_("MULTIPLY", f, math_("ADD", 0.45, math_("MULTIPLY", ao, 0.55)))
            rough = math_("ADD", math_("ADD", 0.26, math_("MULTIPLY", rec, 0.25)), math_("MULTIPLY", edg, -0.12))
    if clay:
        pb.inputs["Base Color"].default_value = lin + (1.0,)
        pb.inputs["Metallic"].default_value = 0.0
        pb.inputs["Roughness"].default_value = 0.6
    else:
        pb.inputs["Metallic"].default_value = 1.0
        if k is not None:
            vm = nt.nodes.new("ShaderNodeVectorMath")
            vm.operation = "SCALE"
            vm.inputs[0].default_value = lin
            nt.links.new(k, vm.inputs["Scale"])
            nt.links.new(vm.outputs[0], pb.inputs["Base Color"])
            nt.links.new(rough, pb.inputs["Roughness"])
        else:
            pb.inputs["Base Color"].default_value = lin + (1.0,)
            pb.inputs["Roughness"].default_value = 0.26
    ob.data.materials.append(m)


# name: (variant, resolution, camera location, target, lens)
SHOTS = {
    "full": ("detail", (720, 1280), (9.0, -40.0, 3.0), (0.0, 0.0, 0.25), 50),
    "full-plain": ("plain", (720, 1280), (9.0, -40.0, 3.0), (0.0, 0.0, 0.25), 50),
    "head": ("detail", (1280, 960), (3.2, -8.6, 8.9), (0.0, 0.0, 7.35), 50),
    "head-plain": ("plain", (1280, 960), (3.2, -8.6, 8.9), (0.0, 0.0, 7.35), 50),
    "head-clay": ("clay", (1280, 960), (3.2, -8.6, 8.9), (0.0, 0.0, 7.35), 50),
    "crossbar": ("detail", (1280, 720), (2.6, -3.4, 6.4), (1.0, 0.0, 5.65), 50),
    "blade": ("detail", (1280, 720), (0.9, -3.0, 9.6), (0.0, 0.0, 8.95), 50),
    "socket": ("detail", (1280, 720), (1.1, -3.1, 5.2), (0.0, 0.0, 4.55), 50),
    "grip": ("detail", (1280, 720), (1.1, -3.6, -3.9), (0.0, 0.0, -4.4), 50),
    "grip-clay": ("clay", (1280, 720), (1.1, -3.6, -3.9), (0.0, 0.0, -4.4), 50),
    "mid": ("detail", (1280, 720), (1.0, -3.2, 0.9), (0.0, 0.0, 0.3), 50),
    "upper": ("detail", (1280, 720), (1.0, -3.2, 3.9), (0.0, 0.0, 3.4), 50),
    "pommel": ("detail", (1280, 720), (1.4, -3.8, -7.6), (0.0, 0.0, -8.3), 50),
}


def shots():
    names = [s for s in args.shots.split(",") if s] or list(SHOTS)
    for name in names:
        variant, res, loc, target, lens = SHOTS[name]
        sc = reset()
        sc.cycles.samples = args.samples if variant != "clay" else max(16, args.samples // 2)
        sc.cycles.use_denoising = True
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
        sc.cycles.max_bounces = 6
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.image_settings.color_mode = "RGB"
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
        sc.view_settings.exposure = LOOK["exposure"]
        world(sc)
        lights(sc)
        ob = import_glb(OLD if variant == "plain" else GLB)
        bronze(ob, detail=variant != "plain", clay=variant == "clay")
        camera(sc, loc, target, lens)
        sc.render.filepath = os.path.join(OUT, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"rendered {name}", flush=True)


check_three()
silhouettes()
shots()
