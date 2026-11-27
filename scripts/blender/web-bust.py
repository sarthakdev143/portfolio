# scripts/blender/web-bust.py
# The marble bust for the live site: the same model as the opening film (Poly Haven's
# "Marble Bust 01", CC0), trimmed to what the site's material uses: the mesh and a
# 1024 px colour map.
#   blender -b -P scripts/blender/web-bust.py -- <marble_bust_01_2k.gltf> <out.glb>
import sys

import bpy

src, dst = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    nodes = mat.node_tree.nodes
    for n in list(nodes):
        if n.type == "TEX_IMAGE" and n.image and "diff" not in n.image.name:
            nodes.remove(n)
        elif n.type == "NORMAL_MAP":
            nodes.remove(n)
for img in bpy.data.images:
    if img.size[0] > 1024:
        img.scale(1024, 1024)
bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format="GLB",
    export_image_format="JPEG",
    export_jpeg_quality=82,
    export_tangents=False,
    export_cameras=False,
    export_lights=False,
)
print("exported", dst, flush=True)
