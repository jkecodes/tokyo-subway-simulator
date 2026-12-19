"""Station kit. Run with Blender 5.3 from repository root in a clean session.
Coordinates below use metres, y up and +z toward the viewer. One vertex-colour
mesh per reusable part. Export selection only, leaving existing objects alone.
"""
import bpy
import math
from pathlib import Path

out = Path.cwd() / 'public' / 'models'
dark, metal, shell = '23313c', '83959f', 'e6e7df'
jade, sun, glass, wood = '257a79', 'ffad4b', '98d5dc', 'c08456'
vertices, faces, colors, objects = [], [], [], []
sides = (-1, 1)


def extrusion(profile, y, h, color):
    n = len(profile)
    a = len(vertices)
    for height in [y-h/2, y+h/2]:
        for x, z in profile:
            vertices.append((x, -z, height))
            colors.append(color)
    faces.append(tuple(range(a, a+n)))
    faces.append(tuple(reversed(range(a+n, a+2*n))))
    for i in range(n):
        j = (i+1) % n
        faces.append((a+i, a+n+i, a+n+j, a+j))


def block(x, y, z, w, h, d, color, bevel=0):
    a, b = w/2, d/2
    r = min(a*.8, b*.8, bevel)
    ring = [(-a,-b), (a,-b), (a,b), (-a,b)]
    if r and not low:
        ring = [(-a+r,-b), (a-r,-b), (a,-b+r), (a,b-r),
                (a-r,b), (-a+r,b), (-a,b-r), (-a,-b+r)]
    extrusion([(x+i,z+j) for i,j in ring], y, h, color)


def round_post(x, y, z, r, h, color, count=12):
    step = 2*math.pi/count
    extrusion([(x+r*math.cos(i*step), z+r*math.sin(i*step)) for i in range(count)], y, h, color)


def part(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attr = mesh.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for row, color in zip(attr.data, colors):
        row.color_srgb = [v/255 for v in bytes.fromhex(color)] + [1]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    objects.append(obj)
    vertices.clear()
    faces.clear()
    colors.clear()


def export(name):
    if vertices:
        part('body')
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    path = out / (name + ('-low' if low else '') + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_materials='NONE', export_vertex_color='ACTIVE',
                              export_all_vertex_colors=True, export_normals=True,
                              export_texcoords=False, export_animations=False)
    for obj in objects:
        mesh = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    objects.clear()


def platform():
    block(0,.98,-.035,.86,1.76,.748,shell,.055)
    block(0,.09,0,.84,.18,.835,dark,.045)
    block(0,1.36,.355,.79,.83,.05,dark)
    block(0,1.794,.356,.78,.048,.055,jade)
    for j in range(3):
        block(0,1.001+j*.25,.39,.747,.037,.044,glass)
        for i in range(4 if low else 7):
            x = (i-1.5)*.177 if low else (i-3)*.103
            col = [sun,jade,'e47862',glass,'fce7be'][((i*3)+j)%5]
            if low:
                block(x,1.125+j*.25,.387,.131,.154,.04,col)
            else:
                round_post(x,1.122+j*.25,.385,.032,.155,col,8)
                round_post(x,1.205+j*.25,.385,.021,.018,shell,6)
                block(x,1.12+j*.25,.413,.045,.041,.008,shell)
    block(0,.35,.363,.685,.22,.084,dark,.027)
    block(0,.275,.407,.65,.035,.021,metal)
    block(.19,.769,.37,.264,.236,.076,jade,.023)
    block(.19,.795,.409,.18,.062,.016,glass)
    if not low:
        for i in range(5):
            block(-.19,.68+i*.029,.342,.28,.013,.021,metal)
    export('vending')

    block(0,.87,0,.88,1.48,.66,shell,.052)
    block(0,1.21,.326,.845,.8,.06,dark,.028)
    block(0,.44,.337,.78,.38,.022,metal)
    if not low:
        for s in sides:
            block(s*.39,1.21,.357,.023,.76,.018,jade)
            block(s*.405,.45,.327,.021,.63,.023,dark)
    export('ticket')

    block(0,.47,0,.48,.935,1.61,shell,.115)
    block(0,.087,0,.462,.174,1.57,dark,.09)
    block(0,.96,0,.5,.15,1.68,dark,.1)
    for s in sides:
        block(0,.69,s*.816,.29,.39,.045,jade,.02)
        block(0,.735,s*.838,.145,.039,.004,glass)
        if not low:
            block(s*.24,.835,0,.012,.062,1.39,jade)
            for i in range(4):
                block(s*.24,.27+i*.036,.43,.008,.014,.31,metal)
    export('gate')

    block(0,.346,0,2.32,.09,.18,dark)
    for s in sides:
        block(s*.86,.18,0,.09,.36,.28,metal,.035)
        block(s*.86,.032,0,.24,.064,.41,dark,.045)
        block(s*1.215,.498,0,.058,.225,.092,metal)
        block(s*1.215,.624,.012,.07,.054,.4,wood,.025)
    for i in range(5):
        x=(i-2)*.48
        block(x,.433,.012,.454,.087,.476,wood,.055)
        block(x,.647,-.207,.45,.42,.086,jade,.032)
        if not low:
            block(x,.857,-.202,.45,.051,.09,metal,.028)
            for z in [-.09,.035,.16]:
                block(x,.477,z,.385,.003,.009,'885437')
    export('bench')

    block(0,.425,0,.316,.84,.531,metal,.045)
    block(0,.09,0,.31,.18,.53,dark)
    block(0,.881,0,.32,.104,.54,jade,.042)
    block(0,.74,.265,.259,.176,.026,dark,.012)
    block(0,.622,.264,.224,.03,.028,sun)
    if not low:
        for i in range(4):
            block(-.09+i*.06,.34,.271,.01,.38,.005,shell)
    export('bin')

    for y,h,r,col in [(1.6,3.16,.265,shell),(.168,.336,.286,metal),(3.03,.34,.3,dark),(2.78,.11,.28,jade)]:
        round_post(0,y,0,r,h,col,8 if low else 16)
    if not low:
        for y in [.39,1.04,2.12,2.66]:
            round_post(0,y,0,.269,.022,metal)
    export('column')

    for s in sides:
        block(s*1.22,.61,0,.087,1.22,.082,metal,.018)
        block(s*1.22,.07,0,.193,.14,.146,dark,.024)
        if not low:
            block(s*1.22,1.139,0,.164,.137,.104,jade)
    block(0,1.59,0,3.52,.78,.11,dark,.03)
    if not low:
        block(0,1.958,0,3.49,.044,.119,metal)
    export('sign-stand')

    block(0,.155,0,.958,.31,.055,shell,.012)
    block(0,1.24,0,.96,.069,.067,metal)
    for s in sides:
        block(s*.457,.63,0,.046,1.26,.057,dark)
        if not low:
            block(s*.457,.94,0,.047,.135,.06,sun)
    if not low:
        for y in [.08,.23]:
            block(0,y,0,.855,.018,.059,metal)
    export('platform-door')

def track():
    for s in sides:
        block(0,3.4,s*.085,.2,6.8,.03,metal)
    block(0,3.4,0,.041,6.8,.14,'627281')
    if not low:
        for i in range(7):
            block(0,.7+i*.96,0,.193,.06,.193,dark)
        block(0,1,0,.2,.18,.2,sun)
    export('mast')

    block(0,0,-.012,.36,1.1,.2,dark,.045)
    block(0,0,.1,.50,1.24,.025,'172026')
    if not low:
        for i in range(4):
            y=.38-i*.25
            block(0,y+.093,.123,.235,.026,.062,metal,.02)
            for s in sides:
                block(.1*s,y+.048,.12,.025,.078,.05,dark)
    export('signal')

    block(0,.435,0,.296,.83,.6,metal,.042)
    block(0,.876,0,.3,.048,.62,shell)
    block(0,.082,0,.3,.164,.59,dark)
    for s in sides:
        block(.15*s,.5,0,.014,.594,.48,shell)
        if not low:
            for i in range(4):
                block(.159*s,.61+i*.033,0,.01,.014,.309,dark)
            block(.16*s,.407,.165,.015,.113,.04,jade)
    export('switch-box')

    block(0,.705,0,.07,1.39,.11,metal)
    block(0,.265,0,.055,.53,2,'91abb0')
    block(0,1.357,0,.061,.066,2,metal)
    if not low:
        for i in range(5):
            block(0,.08+i*.09,0,.069,.028,2,'647d82')
    export('noise-wall')


def house(kind, variant):
    # Canonical example, split into fitted modules so real exit footprints remain authoritative.
    open_air = kind == 'open-stair'
    portal = kind == 'facade-portal'
    glazed = kind == 'glazed-canopy'
    h = {'glazed-canopy':3.1, 'concrete-box':3.25, 'open-stair':1,
         'facade-portal':3.6, 'station-gate':4.15}[kind]
    length = .55 if portal else 5
    band = 'dd803f' if variant else '287e84'
    lining = 'e6d9bf' if variant else 'd4dee0'
    for s in sides:
        x=s*1.69
        if glazed:
            for z in [-2.42,0,2.42]:
                block(x,h/2,z,.16,h,.16,dark,.03)
                block(x,.247,z,.2,.506,.2,band,.03)
                if not low:
                    block(x,h-.31,z,.18,.08,.18,metal)
                part('post' if not objects else 'support'+str(len(objects)))
            block(x,.19,0,.19,.38,length,metal)
            block(x,h-.15,0,.18,.30,length,band)
            for z in [-1.22,1.22]:
                block(x,1.56,z,.025,2.36,2.26,glass)
        else:
            thick = .45 if portal else .28
            block(x,h/2,0,thick*.9,h,length-.026,lining,.046)
            block(x,h*.103,0,thick,h*.214,length,dark,.043)
            block(x,h*.86,0,thick,h*.09,length-.01,band,.026)
            if variant:
                block(x,h*.695,0,thick,h*.033,length-.009,metal)
            if variant and not low:
                for i in range(3):
                    block(x,h*(.31+.08*i),length*.32,thick,h*.031,length*.22,dark)
            if not low:
                for i in range(1,6 if not portal else 3):
                    z = length*(i/(6 if not portal else 3)-.5)
                    block(x,h*.52,z,thick*.965,h*.56,.027,metal)
            part('wall' if s<0 else 'opposite')
        if open_air:
            block(x,1.12,0,.081,.081,length,dark,.026)
            for z in [-2,0,2]:
                block(x,1.04,z,.066,.16,.066,metal)
    if open_air:
        block(0,.5,-2.4,3.34,1,.2,lining)
        block(-1.68,1.32,2.42,.12,2.64,.12,metal)
        block(-1.68,2.64,2.42,.18,.44,.7,band)
    else:
        block(0,h-.22,length/2,3.68,.44,.29,dark,.04)
        block(0,h-.32,length/2,3.68,.086,.31,band)
        if not low:
            for i in range(3 if variant else 1):
                block(-1.53+i*.13,h-.13,length/2,.075,.148,.32,sun)
        part('header')
        block(0,h+.1,0,3.88,.2,length+.51,lining,.102)
        if not low:
            for i in range(4 if variant else 2):
                block(0,h+.205,(i-1.5)*length/5,3.8,.04,.062,metal)
    export(kind+'-'+str(variant+1))


for low in [False,True]:
    platform()
    track()
    for kind in ['glazed-canopy','concrete-box','open-stair','facade-portal','station-gate']:
        for variant in range(2):
            house(kind,variant)
print('Exported 44 station meshes with Blender', bpy.app.version_string)
