# scripts/trident_model.py
# The sea god's trident, as one Blender mesh: a fluted, twisting shaft with bronze
# collars and a pommel, a flared socket, a crossbar curving up at its ends, and three
# barbed prongs. 18.4 units tall, standing on z, the pommel at about z = -8.85.
# Shared by the opening film (scripts/blender), the section plates (scripts/plates) and
# the live site's hero (scripts/web-trident.py exports it), so all three are one object.
import math

import bmesh
import bpy


def _tube(points, radius, name, collection):
    """A smooth bevelled tube along a path (capped), as a mesh object."""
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
    collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def build_trident(collection=None):
    collection = collection or bpy.context.scene.collection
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
    parts.append(_tube(bar, 0.15, "Crossbar", collection))
    parts.append(_tube([(0, 0, 5.1), (0, 0, 8.3)], 0.12, "Prong", collection))
    for s in (-1, 1):
        parts.append(_tube([(s * 1.6, 0, 5.5), (s * 1.68, 0, 6.4), (s * 1.62, 0, 7.3), (s * 1.5, 0, 7.85)], 0.105, "Prong", collection))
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
