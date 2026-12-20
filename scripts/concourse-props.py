"""Blender 5.3 -b --factory-startup -P scripts/concourse-props.py
All design coordinates below are mm (x right, y up, z front). Export in metres.
Only writes concourse-* files. No linked assets, fonts or texture dependencies.
"""
import json
import math
import struct
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / 'public/models'
ink, slate, steel, silver = '1c2933', '415563', '899ea6', 'c1cfd0'
ivory, porcelain, white = 'e6dfcd', 'f8f4e9', 'fffef8'
pine, sea, mint, gold = '175052', '217b7b', '87c9bb', 'ffb64a'
cedar, honey, red, orange = 'ad5c39', 'dc9552', 'bd3039', 'f86931'
sides = (-1, 1)
points, faces, colors = [], [], []


def prism(x, y, z, w, h, d, color, bevel=0, segments=0, front=False):
    # Extrude a chamfered or elliptical section. Rotate the entire section for dials.
    a, b = w/2, (h if front else d)/2
    r = min(bevel, a*.85, b*.85) if not low else 0
    ring = [(-a, -b), (a, -b), (a, b), (-a, b)]
    if segments:
        ring = [(a*math.cos(math.tau*i/segments), b*math.sin(math.tau*i/segments))
                for i in range(segments)]
    elif r:
        ring = [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
    start, n = len(points), len(ring)
    for side in sides:
        for u, v in ring:
            dy, dz = (-v, side*d/2) if front else (side*h/2, v)
            points.append(((x+u)/1000, -(z+dz)/1000, (y+dy)/1000))
            colors.append(color)
    faces.append(tuple(range(start, start+n)))
    faces.append(tuple(reversed(range(start+n, start+2*n))))
    for i in range(n):
        p, q = start+i, start+(i+1)%n
        faces.append((p, p+n, q+n, q))


def panel(*args, **kwargs):
    prism(*args, front=True, **kwargs)


def column(round_shape, guard):
    def band(bottom, top, size, tint):
        prism(0, (top+bottom)/2, 0, size, top-bottom, size, tint, 32,
              (12 if low else 20) if round_shape else 0)
    width = 1000 if round_shape else 900
    band(0, 146, width, slate)
    band(146, 2970, width-22, steel if guard else 'b6b5ac')
    band(2970, 3020, width, ink)
    if guard:
        band(146, 1310, width-8, silver)
        band(1310, 2970, width-12, ivory)
        if not low:
            # Polished seam caps follow the tangent of the circular cladding.
            for sx in sides:
                for sz in sides:
                    if round_shape:
                        prism(sx*348, 728, sz*348, 30, 1164, 30, porcelain, segments=8)
                    else:
                        prism(sx*418, 728, sz*418, 63, 1164, 63, steel, 12)
                        prism(sx*418, 728, sz*445, 40, 1142, 10, silver)
            band(168, 194, width-4, steel)
            band(1280, 1315, width-3, slate)
    else:
        if low:
            band(146, 2970, width-10, porcelain)
        else:
            for i in range(12):
                y = 146+i*235
                band(y, y+230, width-10, ivory if i%3 == 1 else porcelain)
            if not round_shape:
                for sign in sides:
                    for x in (-148, 148):
                        prism(x, 1556, sign*445, 5, 2820, 2, 'b6b5ac')
                        prism(sign*445, 1556, x, 2, 2820, 5, 'b6b5ac')
    band(2100, 2200, width, pine if guard else sea)
    if not low:
        band(2200, 2224, width, gold if guard else mint)
        band(146, 160, width, steel)


def batten():
    prism(0, 45, 0, 1225, 30, 148, steel, 10)
    prism(0, 23, 0, 1200, 14, 122, ivory, 6)
    prism(0, 8, 0, 1180, 16, 102, white, 8)
    for side in sides:
        prism(0, 34, side*74.5, 1170, 5, 1, slate)
    if not low:
        for side in sides:
            prism(side*599, 15, 0, 18, 30, 116, silver, 4)
            for x in (-480, 480):
                prism(x, 47, side*74.5, 47, 5, 1, ink)


def frame(width, height, depth, inner_w, inner_h, tint, fill):
    # Solid backing and four independent rails leave a recessed display surface.
    prism(0, height/2, -depth*.15, width, height, depth*.7, tint)
    w, h = (width-inner_w)/2, (height-inner_h)/2
    panel(0, height/2, depth*.25, inner_w, inner_h, depth*.1, fill)
    for s in sides:
        panel(0, height/2+s*(height-h)/2, depth*.35, width, h, depth*.3, tint)
        panel(s*(width-w)/2, height/2, depth*.35, w, inner_h, depth*.3, tint)
        if not low:
            panel(0, height/2+s*(inner_h+4)/2, depth*.46, inner_w, 4, depth*.08, steel)


def direction():
    frame(1240, 340, 80, 1200, 300, slate, porcelain)
    for s in sides:
        prism(s*440, 470, 0, 26, 260, 26, steel, segments=0 if low else 8)
        prism(s*440, 610, 0, 110, 20, 80, slate, 10)
        if not low:
            prism(s*440, 358, 0, 52, 36, 52, silver, 6)


def monitor():
    frame(1213, 684, 108, 1168, 648, ink, '13222a')
    panel(537, 9, 54, 16, 4, 2, mint)
    prism(0, 342, -54.5, 460, 310, 1, slate)
    if not low:
        for x in range(-490, 491, 70):
            prism(x, 620, -54.5, 44, 22, 1, slate)


def poster():
    frame(1507, 1081, 21, 1441, 1015, steel, ivory)
    if not low:
        for s in sides:
            panel(s*738, 540.5, 10, 22, 1070, 1, silver)


def bench():
    for s in sides:
        x = s*610
        prism(x, 25, 0, 108, 50, 481, slate, 20)
        prism(x, 179, -20, 75, 258, 122, steel, 12)
        prism(x, 321, 0, 86, 68, 552, slate, 15)
        prism(x, 514, -273, 62, 402, 54, slate, 10)
        if not low:
            for z in (-185, 185):
                prism(x, 53, z, 28, 6, 28, silver, segments=8)
    prism(0, 276, 0, 1640, 70, 66, ink)
    for i in range(3 if low else 6):
        pitch = 450/(3 if low else 6)
        prism(0, 378, 300-pitch*(i+.5)+3, 1850, 44, pitch-6, honey if i%2 else 'c97d42', 10)
    for i in range(2):
        panel(0, 529+i*130, -224, 1850, 122, 46, honey if i else 'c97d42', 14)
    for x in (-884, 0, 884):
        prism(x, 475, 70, 38, 150, 42, pine, 8)
        prism(x, 563, -57, 48, 40, 323, sea, 14)
        if not low:
            prism(x, 474, -176, 34, 148, 38, pine, 6)


def sorting():
    prism(0, 41, 0, 1300, 82, 390, ink, 18)
    prism(0, 574, -12, 1350, 984, 396, steel, 20)
    prism(0, 1083, 0, 1350, 34, 420, silver, 16)
    for i, color in enumerate((sea, '5278a2', gold)):
        x = (i-1)*445
        panel(x, 471, 194, 430, 744, 16, silver, 16)
        panel(x, 953, 194, 430, 205, 16, slate, 14)
        panel(x, 819, 205, 430, 47, 10, color)
        panel(x, 953, 205, 252 if i != 1 else 144, 137, 10, ink,
              segments=0 if low or i == 2 else 12)
        if not low:
            panel(x, 685, 203, 120, 14, 2, slate)
            panel(x, 400, 203, 336, 405, 2, '7c999f', 17)
            panel(x, 400, 205, 318, 387, 2, '3e5c63', 14)
            panel(x, 551, 207, 296, 20, 2, '739799')


def drinks():
    prism(0, 60, 0, 1096, 120, 680, ink, 24)
    prism(0, 975, -24, 1185, 1710, 683, porcelain, 30)
    panel(0, 1345, 327, 1120, 860, 22, pine, 34)
    panel(0, 1345, 340, 1060, 790, 8, '314453')
    palette = (mint, orange, gold, '47aabc', ivory, red)
    for j in range(3):
        y = 986+252*j
        prism(0, y, 353.5, 1050, 31, 22, silver)
        for i in range(4 if low else 10):
            color = palette[(i+j*2)%6]
            if low:
                panel((i-1.5)*249, y+109, 352, 193, 160, 16, color)
            else:
                x = (i-4.5)*102
                bottle = (i+j)%3 == 0
                panel(x, y+99, 352, 68, 162, 16, color)
                panel(x, y+86, 362, 63, 41, 4, porcelain)
                if bottle:
                    panel(x, y+188, 352, 32, 16, 14, silver)
                if i%2 == 0:
                    panel(x+51, y, 365, 159, 15, 1, sea if j else orange)
    panel(-104, 365, 330, 810, 233, 30, slate, 25)
    panel(-104, 370, 349, 740, 158, 8, ink, 16)
    panel(-104, 292, 353, 734, 22, 25, steel)
    panel(332, 734, 335, 374, 304, 48, slate, 20)
    panel(251, 755, 361, 122, 134, 6, mint, 12)
    panel(416, 800, 361, 120, 22, 7, ink)
    if not low:
        panel(420, 699, 361, 66, 66, 8, gold, segments=12)
        for i in range(5):
            panel(449, 255+28*i, 319, 184, 9, 3, steel)


def kiosk():
    prism(0, 63, 0, 2900, 126, 2070, ink, 30)
    prism(0, 492, 0, 2980, 732, 2110, pine, 30)
    prism(0, 1465, -964, 2960, 1214, 170, slate)
    prism(0, 899, 0, 3040, 82, 2230, honey, 24)
    for s in sides:
        prism(s*1420, 1505, 0, 108, 1130, 2080, sea)
        prism(s*1420, 1505, 1044, 118, 1130, 64, ivory)
        panel(s*1080, 1450, -794, 580, 980, 170, ink)
        if not low:
            for j in range(4):
                prism(s*1080, 1010+j*227, -620, 570, 22, 210, silver)
                for i in range(4):
                    prism(s*1080+(i-1.5)*129, 1105+j*227, -620, 104, 168, 112,
                          (ivory, mint, gold, orange)[(i+j)%4])
            for i in range(8):
                prism(s*1490, 490, (i-3.5)*240, 12, 604, 40, sea)
    prism(0, 2140, 0, 3081, 140, 2230, slate, 27)
    prism(0, 2410, 0, 3040, 400, 2180, ivory, 26)
    prism(0, 2652, 0, 3081, 84, 2230, pine, 24)
    panel(0, 2410, 1100, 2970, 312, 20, porcelain)
    panel(0, 2232, 1095, 3020, 36, 10, gold)
    prism(800, 1070, 723, 380, 260, 230, ink, 22)
    panel(800, 1090, 839, 300, 152, 6, mint)
    for j in range(2):
        prism(-689, 975+185*j, 815, 1060, 70, 402, slate)
        for i in range(2 if low else 7):
            pitch = 980/(2 if low else 7)
            prism(-689+(i+0.5)*pitch-490, 1085+185*j, 907, pitch-14, 150, 139,
                  (gold, mint, ivory, orange)[(i+j)%4])
    prism(-689, 1130, 649, 1060, 380, 65, steel)
    if not low:
        for i in range(16):
            prism((i-7.5)*178, 490, 1058, 85, 606, 10, sea)
        for s in sides:
            prism(s*650, 2062, 663, 1090, 16, 106, white)


def hydrant():
    prism(0, 650, -14, 750, 1300, 172, ivory, 10)
    panel(0, 525, 76, 710, 1000, 8, slate)
    panel(0, 525, 82, 692, 982, 8, porcelain)
    panel(0, 918, 88, 692, 68, 4, red)
    panel(286, 618, 93, 35, 154, 14, steel, 9)
    for x, diameter in ((-211, 136), (211, 99)):
        n = 8 if low else 16
        panel(x, 1160, 78, diameter+35, diameter+35, 12, slate, segments=n)
        panel(x, 1160, 92, diameter, diameter, 16, red, segments=n)
        if not low:
            panel(x, 1174, 99.6, diameter*.58, diameter*.46, 0.8, 'ff7652', segments=12)
    if not low:
        for i in range(5):
            panel(0, 1120+20*i, 74, 112, 7, 4, slate)
        for y in (176, 764):
            panel(-339, y, 89, 23, 89, 6, steel)


def defibrillator():
    prism(0, 200, -9, 390, 400, 156, orange, 16)
    panel(0, 200, 73, 364, 376, 8, porcelain, 16)
    panel(-18, 200, 78, 276, 242, 4, slate, 18)
    panel(-18, 199, 81, 249, 219, 2, ink, 18)
    panel(-18, 180, 83, 197, 146, 2, gold, 23)
    panel(148, 200, 82, 25, 95, 10, red, 7)
    if not low:
        panel(-18, 180, 85, 197, 21, 2, orange)
        for x in (-62, 26):
            panel(x, 266, 83, 12, 28, 2, silver)
        panel(-18, 282, 83, 100, 10, 2, silver)
        panel(154, 365, 80, 15, 15, 6, sea, segments=8)


def export(name):
    mesh = bpy.data.meshes.new('body')
    mesh.from_pydata(points, [], faces)
    mesh.update()
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for slot, color in zip(attr.data, colors):
        slot.color_srgb = [v/255 for v in bytes.fromhex(color)] + [1]
    obj = bpy.data.objects.new('body', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    path = OUT / ('concourse-' + name + ('-low' if low else '') + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_materials='NONE', export_vertex_color='ACTIVE',
                              export_all_vertex_colors=True, export_normals=True,
                              export_texcoords=False, export_animations=False)
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    points.clear()
    faces.clear()
    colors.clear()

    data = path.read_bytes()
    gltf = json.loads(data[20:20+struct.unpack_from('<I', data, 12)[0]])
    primitive, = gltf['meshes'][0]['primitives']
    bounds = gltf['accessors'][primitive['attributes']['POSITION']]
    dims = [round(b-a, 5) for a, b in zip(bounds['min'], bounds['max'])]
    assert all(abs(a-b) < 1e-5 for a, b in zip(bounds['min'], [-dims[0]/2, 0, -dims[2]/2])), path
    triangles = gltf['accessors'][primitive['indices']]['count']//3
    assert len(data) <= (25 if low else 100)*1024, path
    assert triangles <= (500 if low else 1600), (path, triangles)
    return dims, dict(file=path.name, triangles=triangles, bytes=len(data))


builders = {
    'column-square-tile': lambda: column(False, False),
    'column-square-steel': lambda: column(False, True),
    'column-round-tile': lambda: column(True, False),
    'column-round-steel': lambda: column(True, True),
    'light': batten, 'sign': direction, 'bench': bench, 'bin': sorting,
    'vending': drinks, 'kiosk': kiosk, 'display': monitor, 'poster': poster,
    'hydrant': hydrant, 'aed': defibrillator,
}
assets = []
for name, build in builders.items():
    entry = {'name': 'concourse-' + name}
    for low in (False, True):
        build()
        size, stats = export(name)
        assert entry.setdefault('size', size) == size, (name, size)
        entry['low' if low else 'normal'] = stats
    assert entry['low']['triangles'] < entry['normal']['triangles']
    assets.append(entry)
manifest = dict(units='m', axes='XYZ', up='+Y', front='+Z', origin='bottom-center', assets=assets)
(OUT/'concourse-props.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
print('Exported', len(assets)*2, 'concourse models')
