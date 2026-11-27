# scripts/web-trident.py
# The live site's trident (public/ocean/trident.glb): the same object as the opening
# film's, in aged bronze, exported light enough for the browser.
#   blender -b -P scripts/web-trident.py -- public/ocean/trident.glb
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from trident_model import build_trident  # noqa: E402

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
ob = build_trident()
# Lighter for the browser: the shaft's fine fluting is mostly in its normals.
dec = ob.modifiers.new("Lighter", "DECIMATE")
dec.ratio = 0.3
bpy.ops.object.modifier_apply(modifier="Lighter")
m = bpy.data.materials.new("Bronze")
m.use_nodes = True
pb = m.node_tree.nodes["Principled BSDF"]
pb.inputs["Base Color"].default_value = (0.5, 0.4, 0.24, 1)
pb.inputs["Metallic"].default_value = 0.8
pb.inputs["Roughness"].default_value = 0.4
ob.data.materials.append(m)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_cameras=False, export_lights=False, export_tangents=False)
print(f"exported {out}: {len(ob.data.polygons)} faces", flush=True)
