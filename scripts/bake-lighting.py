"""Run from the repository root with Blender -b --factory-startup -P scripts/bake-lighting.py.

Bake cosine-weighted visibility against the actual exported triangles, in metres.
Use Blender's BVH directly to preserve the original glTF vertex order and avoid
UV seams or an atlas for every prop. No changes to any source model.
"""
import base64
import gzip
import json
import math
from pathlib import Path
import struct
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'public' / 'models'
bakes = {}


def sample_directions(n):
    for i in range(n):
        t = (i + .5) / n
        a = i * math.pi * (3 - math.sqrt(5))
        yield Vector((math.sqrt(t)*math.cos(a), math.sqrt(1-t), math.sqrt(t)*math.sin(a)))


up = Vector((0, 1, 0))
directions = list(sample_directions(64))


def ambient(tree, point, rays, distance):
    amount = 0
    for direction in rays:
        hit = tree.ray_cast(point, direction, distance)[3]
        if hit is not None:
            amount += (1 - hit / distance) ** 2
    return amount / len(rays)


def pack(values):
    return base64.b64encode(bytes(round(max(0, min(1, x)) * 255) for x in values)).decode()


def bake_model(path):
    data = path.read_bytes()
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:end])

    def read(index):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        start = end + 8 + view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        fmt = {5123: '<H', 5125: '<I', 5126: '<fff'}[acc['componentType']]
        stride = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, data, start + i*stride) for i in range(acc['count'])]

    vertices, triangles, parts = [], [], []
    for node in doc['nodes']:
        assert set(node) <= {'name', 'mesh'}, 'Export transforms applied in metres'
        prim, = doc['meshes'][node['mesh']]['primitives']
        points = read(prim['attributes']['POSITION'])
        normals = read(prim['attributes']['NORMAL'])
        indices = [v+len(vertices) for v, in read(prim['indices'])]
        triangles.extend(zip(*[iter(indices)]*3))
        vertices.extend(points)
        # Inset a sample toward its face to avoid rays starting inside
        # overlapping trim at a shared edge. Keep separate hard normals.
        centers = [Vector((0, 0, 0)) for p in points]
        weights = [0 for p in points]
        for a,b,c in zip(*[iter(indices)]*3):
            mid = (Vector(vertices[a])+Vector(vertices[b])+Vector(vertices[c]))/3
            for k in (a,b,c):
                local = k - len(vertices) + len(points)
                centers[local] += mid
                weights[local] += 1
        inset = [Vector(p).lerp(mid/max(n,1), .12)
                 for p,mid,n in zip(points, centers, weights)]
        parts.append((node['name'], inset, normals))
    # A ground plane accounts for the base contact. Do not add one to elevated signal heads.
    if path.stem.split('-low')[0] not in ('signal', 'platform-door', 'ticket', 'noise-wall'):
        n = len(vertices)
        vertices.extend([(x,-.012,z) for x,z in [(-20,-20),(-20,20),(20,20),(20,-20)]])
        triangles.extend([(n,n+1,n+2),(n,n+2,n+3)])
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)
    for name, points, normals in parts:
        samples, cache = [], {}
        for pos, normal in zip(points, normals):
            if normal not in cache:
                rotation = up.rotation_difference(Vector(normal))
                cache[normal] = [rotation @ d for d in directions]
            origin = Vector(pos) + Vector(normal)*.002
            occlusion = ambient(tree, origin, cache[normal], .72 if name=='body' else 1.8)
            samples.append(min(.65, occlusion*1.08))
        bakes[path.stem+'/'+name] = pack(samples)


def platform(island):
    # Canonical cross-section: 5.2 m deck, half-height platform screens and a
    # solid back wall on a side platform. The runtime maps across the actual
    # apron and repeats along its own light pitch, never over the stair cut.
    verts, faces = [], []
    for x, height in [(0,1.32 if island else 3.4),(5.2,1.32)]:
        n = len(verts)
        verts.extend([(x,y,z) for y,z in [(0,-12),(0,12),(height,12),(height,-12)]])
        faces.append((n,n+1,n+2,n+3))
    tree = BVHTree.FromPolygons(verts, faces)
    rays = list(sample_directions(512))
    if not island:
        # Narrow contact strip for outside stairs and ground-level wall feet.
        bakes['contact'] = pack(ambient(tree, Vector((.01+i/32, .006, 0)), rays, 1.65)
                                for i in range(65))
    pixels = []
    for i in range(65):
        x = .012 + (5.2-.024)*i/64
        ao = ambient(tree, Vector((x,.002,0)), rays, 2.2)
        for j in range(32):
            z = j*5.8/32
            # Irradiance from two banks of strips represented by line samples.
            light = sum(2.6**2 / (2.6**2+(x-lamp)**2+(z-row*5.8-o)**2)**2
                        for lamp in (1.2,4.0) for row in range(-3,5) for o in (-.95,0,.95))
            pixels.append(max(.35, .91 - .99*ao + .44*light)/1.2)
    bakes['island' if island else 'side'] = pack(pixels)


for file in sorted(MODELS.glob('*.glb')):
    bake_model(file)
platform(False)
platform(True)
payload = json.dumps(bakes, separators=(',',':'), sort_keys=True).encode()
dest = MODELS / 'station-ao.bin'
dest.write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
print('Blender', bpy.app.version_string, len(bakes), 'bakes', dest.stat().st_size, 'bytes')
