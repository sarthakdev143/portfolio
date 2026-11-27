# scripts/trident_model.py
# The sea god's trident, as one Blender mesh: a heavy fluted shaft twisting toward the
# head, bronze collars and a pommel, a flared socket, a crossbar sweeping up into two
# outer prongs, and three leaf-shaped spearheads with a central ridge and swept-back
# barbs. About 19.5 units tall, standing on z, the pommel's point near z = -9.2.
# Shared by the opening film (scripts/blender/intro.py), the section plates
# (scripts/plates) and the live site's hero (scripts/web-trident.py), so all three are
# one object.
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


def _link(ob, collection):
    collection.objects.link(ob)
    return ob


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
    ob = _link(bpy.data.objects.new(name, cu), collection)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def _blade(name, length, half_w, half_t, r0, collection, rings=28, sides=16):
    """A leaf-shaped blade along +z from the origin: it grows out of a round socket of
    radius r0, swells to its widest a third of the way up, and tapers to a point. Its
    section is a flattened diamond, so a ridge runs up the middle of each face."""
    bm = bmesh.new()
    prev = None
    first = None
    for i in range(rings):
        t = i / rings
        s = min(1.0, t / 0.22)
        s = s * s * (3 - 2 * s)
        leaf = math.sin(math.pi * t ** 0.62)
        w = r0 * (1 - s) + half_w * leaf * s
        th = r0 * (1 - s) + half_t * (0.3 + 0.7 * leaf) * s
        ring = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            c, sn = math.cos(a), math.sin(a)
            d = abs(c) + abs(sn)
            # Round at the socket, a diamond (ridge and edges) once the blade opens.
            x = w * ((1 - s) * c + s * (0.35 * c + 0.65 * c / d))
            y = th * ((1 - s) * sn + s * (0.35 * sn + 0.65 * sn / d))
            ring.append(bm.verts.new((x, y, t * length)))
        if prev is None:
            first = ring
        else:
            for j in range(sides):
                bm.faces.new((prev[j], prev[(j + 1) % sides], ring[(j + 1) % sides], ring[j]))
        prev = ring
    tip = bm.verts.new((0, 0, length))
    for j in range(sides):
        bm.faces.new((prev[j], prev[(j + 1) % sides], tip))
    bm.faces.new(list(reversed(first)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return _link(bpy.data.objects.new(name, me), collection)


def _place(ob, loc, rot_y=0.0, rot_x=0.0):
    ob.matrix_world = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Rotation(rot_x, 4, "X")
    return ob


def build_trident(collection=None):
    collection = collection or bpy.context.scene.collection
    parts = []
    # The shaft: 12.6 long, eight flutes twisting round it, tapering toward the head.
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.31, depth=12.6, location=(0, 0, -1.9))
    sh = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(sh.data)
    vertical = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1.0]
    bmesh.ops.subdivide_edges(bm, edges=vertical, cuts=110, use_grid_fill=False)
    for v in bm.verts:
        ang = math.atan2(v.co.y, v.co.x)
        t = (v.co.z + 6.3) / 12.6
        k = (1 - 0.09 * (0.5 + 0.5 * math.cos(8 * ang + v.co.z * 1.4))) * (1 - 0.14 * t)
        v.co.x *= k
        v.co.y *= k
    bm.to_mesh(sh.data)
    bm.free()
    parts.append(sh)
    # Collars, the lowest pair doubled; a pommel with a short spike.
    for z, R, r in ((-6.75, 0.37, 0.085), (-6.45, 0.35, 0.06), (-2.0, 0.36, 0.08), (2.6, 0.34, 0.075), (4.25, 0.36, 0.085)):
        bpy.ops.mesh.primitive_torus_add(location=(0, 0, z), major_radius=R, minor_radius=r, major_segments=64, minor_segments=14)
        parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=0.44, location=(0, 0, -8.45))
    parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=0.34, radius2=0.0, depth=0.8, location=(0, 0, -9.15), rotation=(math.pi, 0, 0))
    parts.append(bpy.context.object)
    # The head: a flared socket with a ring, a crossbar sweeping up at its ends.
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.3, radius2=0.5, depth=0.85, location=(0, 0, 4.75))
    parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_torus_add(location=(0, 0, 5.18), major_radius=0.5, minor_radius=0.07, major_segments=48, minor_segments=12)
    parts.append(bpy.context.object)
    bar = [(x, 0, 5.2 + 0.46 * (x / 1.7) ** 2) for x in [i / 16 * 3.4 - 1.7 for i in range(17)]]
    parts.append(_tube(bar, 0.21, "Crossbar", collection))
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.27, location=(s * 1.72, 0, 5.68))
        parts.append(bpy.context.object)
    # Three prongs, each ending in a ringed socket and a leaf blade with two barbs.
    parts.append(_tube([(0, 0, 5.1), (0, 0, 8.0)], 0.17, "Prong", collection))
    for s in (-1, 1):
        parts.append(_tube([(s * 1.72, 0, 5.7), (s * 1.78, 0, 6.5), (s * 1.72, 0, 7.15), (s * 1.6, 0, 7.6)], 0.15, "Prong", collection))
    for x, base, tilt, size in ((0.0, 8.0, 0.0, 1.0), (-1.6, 7.6, -0.12, 0.86), (1.6, 7.6, 0.12, 0.86)):
        bpy.ops.mesh.primitive_torus_add(location=(x, 0, base), rotation=(0, tilt, 0), major_radius=0.2 * size, minor_radius=0.06, major_segments=32, minor_segments=10)
        parts.append(bpy.context.object)
        parts.append(_place(_blade("Blade", 2.0 * size, 0.42 * size, 0.1 * size, 0.17, collection), (x, 0, base), tilt))
        for side in (-1, 1):
            barb = _blade("Barb", 0.75 * size, 0.12 * size, 0.045, 0.07, collection, rings=16, sides=12)
            # From the foot of the blade, out and back like a harpoon's.
            bx = x + math.sin(tilt) * 0.14 * size + side * 0.16 * size
            bz = base + math.cos(tilt) * 0.14 * size
            parts.append(_place(barb, (bx, 0, bz), tilt + side * 2.2))
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    return ob
