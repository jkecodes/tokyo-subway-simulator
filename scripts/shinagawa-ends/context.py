#!/usr/bin/env python3
"""品川 2F 東西自由通路: both ends down to street level (p48). Writes src/shinagawa-ends/context.ts.

  python3 scripts/shinagawa-ends/context.py        (Python 3 with shapely 2; no network)

Inputs are files already in the repository:
  * docs/stations/shinagawa/passage-ends.json (p47: OSM stairs / escalator / lifts, bridges, bus stops,
    GSI DEM5A ground elevations; ODbL / 国土地理院);
  * public/data/urban/*.bin (OSM building footprints and street centre lines with estimated widths, ODbL);
  * src/station-passages/public-corridors.ts (the passage guide; read, not changed here).
Frame: docs/stations/concourse/品川.json origin, x east / z south, metres (the passage's own frame).
Heights are metres above the passage floor (y 0). Every estimate is a named constant below and in
docs/stations/shinagawa/README.md ("p48 推定値"). tests/shinagawa-ends.test.mjs checks the result in TypeScript.
"""
import json, math, gzip, re
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[2]
D = json.loads((ROOT / 'docs/stations/shinagawa/passage-ends.json').read_text())

# ---- frame (same as docs/stations/shinagawa/build-passage-ends.py) ------------------------------------
LAT0, LON0 = 35.628392, 139.739249
RP = 6378137 * math.cos(math.radians(35.68)); Y0 = math.asinh(math.tan(math.radians(35.68)))
def game_xz(lat, lon): return RP * (lon - 139.75) * math.pi / 180, RP * (Y0 - math.asinh(math.tan(math.radians(lat))))
OX, OZ = game_xz(LAT0, LON0)
def local(lat, lon): x, z = game_xz(lat, lon); return (x - OX, z - OZ)

# ---- estimates (README "p48 推定値") -------------------------------------------------------------------
PASSAGE_TP = 9.8      # passage floor, metres T.P.: 港南口 ground 2.8 (DEM5A at the OSM east end) + 7.0, the rise
                      # the OSM escalator w1503807250 carries: 17.0 m plan length − 2 × 2.4 m flat landings at 30°.
RISER, TREAD = 0.17, 0.30   # station stair steps (max riser / min tread used for the step count)
MIN_LANDING = 1.5           # mid landing of a two-flight stair
STAIR_W = {'w686575955': 3.0, 'w686575951': 3.0, 'w686588779': 8.0}   # clear widths, m
ESC_HALF = 1.0              # escalator well half-width (1000-type step band 1.0 m + balustrades)
LIFT = 2.6                  # lift shaft plan size (11-person lift car 1.4 × 1.35 + walls / doors)
DECK_W = {'spine': 10.0, 'bridge': 6.0}
SIDEWALK_R, FOOTWAY_R = 2.5, 2.0   # buffer radius of OSM sidewalk / footway centre lines (5 m / 4 m wide)
CLEAR = 0.3                 # walk floors kept this far from any solid

# ---- the passage guide (src/station-passages/public-corridors.ts `shinagawa`) ----------------------------
src = (ROOT / 'src/station-passages/public-corridors.ts').read_text()
GUIDE = json.loads(re.search(r'const shinagawa:Point\[\]=(\[\[.*?\]\])', src).group(1))
HALF = 10.0
def passage_floor(path, half):
    """Same construction as floor() in public-corridors.ts: mitred offsets, 3 m caps at both ends."""
    left, right = [], []
    def unit(a, b):
        n = math.hypot(b[0] - a[0], b[1] - a[1]); return ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
    for i, (x, z) in enumerate(path):
        a = unit(path[max(0, i - 1)], path[max(1, i)]); b = unit(path[min(i, len(path) - 2)], path[min(i + 1, len(path) - 1)])
        d = 1 + a[0] * b[0] + a[1] * b[1]; nx = -(a[1] + b[1]) * half / d; nz = (a[0] + b[0]) * half / d
        cap = -3 if i == 0 else 3 if i == len(path) - 1 else 0; cx = x + cap * b[0]; cz = z + cap * b[1]
        left.append((cx + nx, cz + nz)); right.append((cx - nx, cz - nz))
    return Polygon(left + right[::-1])
STRIP = passage_floor(GUIDE, HALF)
def guide_z(x):
    for a, b in zip(GUIDE, GUIDE[1:]):
        if a[0] <= x <= b[0]: return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
    return GUIDE[-1][1]

# ---- urban pack (OSM buildings and street lines) --------------------------------------------------------
idx = json.loads((ROOT / 'public/data/urban/index.json').read_text())
cell_pack = {k: p for p, ks in idx['packs'].items() for k in ks}
packs, BUILDINGS, ROADS = {}, [], []
for i in range(math.floor((OX - 420) / 256), math.floor((OX + 520) / 256) + 1):
    for j in range(math.floor((OZ - 420) / 256), math.floor((OZ + 420) / 256) + 1):
        k = f'{i},{j}'; p = cell_pack.get(k)
        if not p: continue
        if p not in packs: packs[p] = json.loads(gzip.decompress((ROOT / f'public/data/urban/{p}.bin').read_bytes()))
        cell = packs[p].get(k)
        if not cell: continue
        pts = lambda f: [(i * 256 + f[n] * .1 - OX, j * 256 + f[n + 1] * .1 - OZ) for n in range(0, len(f) - 1, 2)]
        for h, ring, *inner in cell.get('b', []):
            g = Polygon(pts(ring), [pts(r) for r in inner]).buffer(0)
            if not g.is_empty: BUILDINGS.append((h, g))
        for w, line in cell.get('r', []):
            if len(line) >= 4: ROADS.append((w, LineString(pts(line))))
def road_near(points, width=None):
    """The urban street line closest to all of `points` (OSM footway/sidewalk ids are not in the pack)."""
    best = min((r for r in ROADS if width is None or r[0] == width), key=lambda r: max(r[1].distance(Point(p)) for p in points))
    assert max(best[1].distance(Point(p)) for p in points) < 1.5, points
    return best[1]

# ---- ground elevation: least-squares plane over the DEM5A samples of each side -----------------------------
def samples(side, keep):
    out = []
    def add(o):
        if o and o.get('groundElevationM') is not None and keep(o['localX'], o['localZ']): out.append((o['localX'], o['localZ'], o['groundElevationM']))
    for v in D[side]['verticalElements']:
        for k in ('at', 'endA', 'endB'): add(v.get(k))
    add(D['passage']['osm']['westEnd' if side == 'takanawa' else 'eastEnd'])
    return out
def plane(pts):
    n = len(pts); sx = sum(p[0] for p in pts); sz = sum(p[1] for p in pts); sy = sum(p[2] for p in pts)
    sxx = sum(p[0] ** 2 for p in pts); szz = sum(p[1] ** 2 for p in pts); sxz = sum(p[0] * p[1] for p in pts)
    sxy = sum(p[0] * p[2] for p in pts); szy = sum(p[1] * p[2] for p in pts)
    A = [[n, sx, sz], [sx, sxx, sxz], [sz, sxz, szz]]; B = [sy, sxy, szy]
    def det(m): return (m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]))
    d = det(A); out = []
    for c in range(3):
        m = [row[:] for row in A]
        for r in range(3): m[r][c] = B[r]
        out.append(det(m) / d)
    return [round(v, 5) for v in out]
TAK_PTS = samples('takanawa', lambda x, z: -145 < x < -80 and -60 < z < 30)
KON_PTS = samples('konan', lambda x, z: 140 < x < 215 and -95 < z < -20)
GROUND = {'takanawa': plane(TAK_PTS), 'konan': plane(KON_PTS)}
def ground_y(side, x, z): a, b, c = GROUND[side]; return a + b * x + c * z - PASSAGE_TP

# ---- vertical elements ----------------------------------------------------------------------------------
def vert(side, osm): return next(v for v in D[side]['verticalElements'] if v['osm'] == osm)
def xz(o): return (o['localX'], o['localZ'])
def unit(a, b): n = math.hypot(b[0] - a[0], b[1] - a[1]); return ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
def stair_run(rise):
    n = math.ceil(-rise / RISER - 1e-9); return n, n * TREAD + MIN_LANDING
def stair(side, osm, top, bottom, note):
    """A straight two-flight stair from `top` (passage level) toward `bottom`; extended along its own axis
    where the OSM line is shorter than the step count needs."""
    u = unit(top, bottom); L = math.dist(top, bottom)
    for _ in range(4):
        rise = ground_y(side, bottom[0], bottom[1]); n, need = stair_run(rise)
        if L >= need - 1e-6: break
        L = need + 0.02; bottom = (top[0] + u[0] * L, top[1] + u[1] * L)
    rise = ground_y(side, bottom[0], bottom[1]); n, need = stair_run(rise)
    assert L >= need - 1e-6
    return {'id': osm, 'side': side, 'top': [round(top[0], 2), round(top[1], 2)], 'bottom': [round(bottom[0], 2), round(bottom[1], 2)],
            'width': STAIR_W[osm], 'risers': n, 'rise': round(rise, 3), 'note': note}
def band(a, b, half, s0=0.0, s1=0.0):
    u = unit(a, b); v = (-u[1], u[0]); p = (a[0] - u[0] * s0, a[1] - u[1] * s0); q = (b[0] + u[0] * s1, b[1] + u[1] * s1)
    return Polygon([(p[0] + v[0] * half, p[1] + v[1] * half), (q[0] + v[0] * half, q[1] + v[1] * half), (q[0] - v[0] * half, q[1] - v[1] * half), (p[0] - v[0] * half, p[1] - v[1] * half)])

# 高輪口 west stair w686575955: OSM top (-131.0, 11.8) -> bottom (-128.6, -4.7). The flight starts 1.5 m further
# south on its own axis, at the edge of the 2F landing where lift n6435373301 opens.
s955 = vert('takanawa', 'w686575955'); t, b = xz(s955['endA']), xz(s955['endB']); u = unit(b, t)
LAND_N = 13.3
k = (LAND_N - t[1]) / u[1]; T955 = (t[0] + u[0] * k, LAND_N)
ST955 = stair('takanawa', 'w686575955', T955, b, 'OSM line; flight starts at the 2F landing edge z 13.3 (OSM top 11.8)')
# 高輪口 east stair w686575951: OSM top (-94.1, 1.9) -> bottom (-99.9, -6.0) is 9.8 m, shorter than the
# 6.5 m rise needs: kept on its own axis and extended at the foot.
s951 = vert('takanawa', 'w686575951')
ST951 = stair('takanawa', 'w686575951', xz(s951['endA']), xz(s951['endB']), 'OSM top and axis; foot extended along the axis')
# 港南口 main stair w686588779 (incline=down, OSM top (182.3, -63.0) -> bottom (205.2, -61.2)): the flight
# starts at the east edge of the deck spine and keeps the OSM foot.
SPINE = [(192.4, -149.0), (191.3, -117.2), (185.5, -90.0), (184.5, -61.0), (183.0, -30.0), (181.8, -9.0)]
SKYWAY = [(181.8, -9.0), (178.7, 30.0), (172.2, 36.8), (159.4, 47.0)]
NTT = [(191.3, -117.2), (192.4, -149.0)]
s779 = vert('konan', 'w686588779'); b779 = xz(s779['endB'])
spine_line = LineString(SPINE[1:])
def spine_edge_x(z):  # east edge of the 10 m spine at z
    return spine_line.buffer(DECK_W['spine'] / 2, cap_style='flat', join_style='mitre').intersection(LineString([(150, z), (230, z)])).bounds[2]
T779 = (round(spine_edge_x(b779[1]), 2), b779[1])
ST779 = stair('konan', 'w686588779', T779, b779, 'OSM foot; flight starts at the deck spine east edge (OSM top 182.3 lies on the spine)')
STAIRS = [ST955, ST951, ST779]

# 港南口 escalator w1503807250 (conveying=yes, direction not tagged: modelled up only). OSM (143.9,-69.4) ->
# (160.8,-68.0) lies inside the 20 m passage; it is run parallel to the passage, in its own well just
# north of the passage wall, from the same x.
e = vert('konan', 'w1503807250'); ea, eb = xz(e['endA']), xz(e['endB'])
def north_edge(x): return guide_z(x) - HALF
ESC_TOP = (ea[0], round(north_edge(ea[0]) - 0.15 - ESC_HALF, 2))
ESC_BOT = (eb[0], round(ESC_TOP[1] + (eb[0] - ea[0]) * (GUIDE[-1][1] - GUIDE[3][1]) / (GUIDE[-1][0] - GUIDE[3][0]), 2))
ESC_RISE = round(ground_y('konan', *ESC_BOT), 3)
ESC_FLAT = 2.4
ESC = {'id': 'w1503807250', 'top': list(ESC_TOP), 'bottom': list(ESC_BOT), 'half': ESC_HALF, 'flat': ESC_FLAT, 'rise': ESC_RISE,
       'shift': [round(ESC_TOP[1] - ea[1], 2), round(ESC_BOT[1] - eb[1], 2)]}
ESC_BAND = band(ESC_TOP, ESC_BOT, ESC_HALF)

# Lifts (高輪口, OSM level=0;1): shaft centred on the OSM node.
def lift(osm, door2, doorG):
    v = vert('takanawa', osm); c = xz(v['at']); h = LIFT / 2
    return {'id': osm, 'at': [round(c[0], 2), round(c[1], 2)], 'shaft': [round(c[0] - h, 2), round(c[1] - h, 2), round(c[0] + h, 2), round(c[1] + h, 2)],
            'door2f': door2, 'doorGround': doorG}
L301 = lift('n6435373301', 'south', 'north'); L302 = lift('n6435373302', 'north', 'south')
LIFTS = [L301, L302]
def shaft(l): return box(*l['shaft'])

# ---- 2F: the enclosed passage + 高輪口 2F, and the open 港南口 deck ------------------------------------------
FACADE_X = 158.4   # JR Shinagawa East Building east face across the passage (urban footprint: x 158.0 at z -61, 158.9 at z -72)
t951 = tuple(ST951['top']); u951 = unit(t951, tuple(ST951['bottom'])); a951 = (u951[1] * -1, u951[0])  # across
def landing_behind(top, u, half, depth):
    a = (-u[1], u[0]); p = lambda s, w: (top[0] - u[0] * s + a[0] * w, top[1] - u[1] * s + a[1] * w)
    return Polygon([p(0, -half), p(0, half), p(depth, half), p(depth, -half)])
TAK2F = unary_union([
    box(-124.0, -50.0, -112.0, LAND_N + 5.7),          # arm south from the passage's west end
    box(-133.5, LAND_N, -112.0, LAND_N + 5.7),         # 2F landing: west stair head, lift n6435373301
    box(-112.5, -27.0, -88.0, -16.9),                  # branch east toward the 京急 side: lift n6435373302 opens on its south side
    box(-92.0, -17.5, -86.0, 4.0),                     # spur south
    landing_behind(t951, u951, 2.0, 3.5),              # east stair head
])
ENCLOSED = unary_union([STRIP.intersection(box(-200, -200, FACADE_X, 200)), TAK2F]).buffer(0)
DECK = unary_union([
    STRIP.intersection(box(FACADE_X - 0.4, -200, 400, 200)),
    LineString(SPINE[1:]).buffer(DECK_W['spine'] / 2, cap_style='flat', join_style='mitre'),
    LineString(NTT).buffer(DECK_W['bridge'] / 2, cap_style='flat', join_style='mitre'),
    LineString(SKYWAY).buffer(DECK_W['bridge'] / 2, cap_style='flat', join_style='mitre'),
]).buffer(0)
# close hairline slits where the bands meet end to end (they would read as edges, with parapets across the walk)
ENCLOSED = ENCLOSED.buffer(0.05, join_style='mitre').buffer(-0.05, join_style='mitre')
DECK = DECK.buffer(0.8).buffer(-0.8).simplify(0.03)     # also fills the V notches where the bands meet at an angle
for g in (ENCLOSED, DECK): assert g.geom_type == 'Polygon' and not g.interiors, g.geom_type
WALK2F = unary_union([ENCLOSED, DECK])
# the deck slab runs 0.45 m past the walk edge: the parapets and the board posts stand on it
DECK_SLAB = DECK.buffer(0.45, join_style='mitre').difference(band(tuple(ST779['top']), tuple(ST779['bottom']), ST779['width'] / 2 + .3)).difference(ENCLOSED)
DECK_SLAB = max(getattr(DECK_SLAB, 'geoms', [DECK_SLAB]), key=lambda p: p.area)
DECK_RIM = DECK_SLAB.difference(DECK)

# ---- ground: 高輪口 street and 港南口 plaza ------------------------------------------------------------------
CARRIAGEWAY = unary_union([r.buffer(w / 2, cap_style='flat') for w, r in ROADS if w >= 3])
def stair_band(s): return band(tuple(s['top']), tuple(s['bottom']), s['width'] / 2 + 0.25)
def stair_foot(s):  # the paved area in front of a stair foot
    u = unit(tuple(s['top']), tuple(s['bottom'])); b0 = tuple(s['bottom'])
    return band(b0, (b0[0] + u[0] * 3, b0[1] + u[1] * 3), s['width'] / 2 + 0.5)
def lift_apron(l):
    x0, z0, x1, z1 = l['shaft']; c = l['at']
    return box(c[0] - 1.3, z0 - 3.2, c[0] + 1.3, z0) if l['doorGround'] == 'north' else box(c[0] - 1.3, z1, c[0] + 1.3, z1 + 3.2)
SOLID_G = unary_union([stair_band(s) for s in STAIRS] + [shaft(l) for l in LIFTS] + [ESC_BAND.buffer(0.15)])
BLD = [(h, g) for h, g in BUILDINGS]

r181 = road_near([(-139.0, 42.0), (-140.0, -20.0)], 1.5); r177 = road_near([(-142.0, -94.0), (-138.0, -22.0)], 1.5)
r175 = road_near([(-119.0, -33.0), (-118.0, -46.0)], 1.5); r182 = road_near([(-127.0, 12.0), (-127.0, -29.0)], 1.5)
r184 = road_near([(-99.0, -16.0), (-129.0, -4.0)], 1.5)
TAK_RAW = unary_union([
    r181.intersection(box(-200, -40, 0, 36)).buffer(SIDEWALK_R), r177.intersection(box(-200, -75, 0, -20)).buffer(SIDEWALK_R),
    r175.intersection(box(-141.5, -60, 0, 0)).buffer(FOOTWAY_R), r182.intersection(box(-200, -40, 0, 9.0)).buffer(2.5, cap_style='flat'), r184.buffer(FOOTWAY_R),
    box(-139.5, -68.0, -118.6, -34.0),                 # 高輪口 forecourt under the passage's west end (no building in OSM)
    box(-109.0, -13.0, -99.5, -3.0),                   # paving round the 京急-side stair foot to the footway (the flight crosses its line)
    *[stair_foot(s) for s in (ST955, ST951)], *[lift_apron(l) for l in LIFTS]])
r279 = road_near([(175.0, -12.0), (181.0, -109.0)], 1.5); r281 = road_near([(158.0, -64.0), (182.0, -63.0)], 1.5)
r366 = road_near([(206.0, -68.0), (205.0, -55.0)], 1.5)
ISLAND = Polygon(list(r366.coords)).buffer(0) if r366.is_ring else Polygon(list(r366.coords) + [r366.coords[0]]).buffer(0)
ESC_FOOT = box(ESC_BOT[0] - 0.6, ESC_BOT[1] - 1.9, ESC_BOT[0] + 5.5, -62.0)
CROSS = band((180.0, -69.0), (207.0, -69.0), 1.6)         # crossing to the bus island, north of the main stair
KON_RAW = unary_union([
    r279.intersection(box(150, -112, 250, -10)).buffer(SIDEWALK_R), r281.buffer(FOOTWAY_R), r366.buffer(FOOTWAY_R),
    ISLAND, ESC_FOOT, CROSS, stair_foot(ST779)])
def ground_walk(raw, keep_points):
    g = raw.difference(CARRIAGEWAY.difference(CROSS)).difference(SOLID_G.buffer(CLEAR))
    # Buildings are not cut out of the walks: where an OSM footway runs through a footprint (the station hull,
    # the 京急 forecourt blocks) the building's ground storey is carved back instead (an arcade, CUT_G below).
    parts = [p for p in getattr(g, 'geoms', [g]) if p.area > 1]
    main = max(parts, key=lambda p: p.area)
    # pockets left between overlapping footway buffers are paving too: only solids stay holes
    main = Polygon(main.exterior).difference(SOLID_G.buffer(CLEAR))
    main = max(getattr(main, 'geoms', [main]), key=lambda p: p.area)
    for p in keep_points: assert main.buffer(-0.25).contains(Point(p)), ('not on the walk', p)
    # close slits and self-touching corners left by the cuts (the game's point-in-polygon test would read them as gaps)
    # and drop pockets that hang on by a neck narrower than a walker (0.4 m): open by 0.21 m
    main = main.buffer(0.03, join_style='mitre').buffer(-0.03, join_style='mitre')
    main = main.buffer(-0.21, join_style='mitre').buffer(0.21, join_style='mitre').simplify(0.05)
    main = max(getattr(main, 'geoms', [main]), key=lambda p: p.area)
    assert main.is_valid
    return orient(main, 1)

# thresholds (each must stand on both floors it joins)
def along(p, u, s): return (round(p[0] + u[0] * s, 2), round(p[1] + u[1] * s, 2))
TH = {}
for s in STAIRS:
    u = unit(tuple(s['top']), tuple(s['bottom']))
    TH[s['id']] = {'top': along(tuple(s['top']), u, -0.9), 'bottom': along(tuple(s['bottom']), u, 0.9)}
for l in LIFTS:
    x0, z0, x1, z1 = l['shaft']; c = l['at']
    n2 = (c[0], z1 + 1.0) if l['door2f'] == 'south' else (c[0], z0 - 1.0)
    nG = (c[0], z0 - 1.0) if l['doorGround'] == 'north' else (c[0], z1 + 1.0)
    TH[l['id']] = {'2f': n2, 'ground': nG}
ue = unit(ESC_TOP, ESC_BOT)
TH['w1503807250'] = {'top': along(ESC_TOP, ue, -0.9), 'bottom': along(ESC_BOT, ue, 1.3)}
# the escalator's top landing reaches into the passage through the wall opening: the walker steps across
ESC_APRON = Polygon([(ESC_TOP[0] - 2.2, ESC_TOP[1] - ESC_HALF), (ESC_TOP[0] - .3, ESC_TOP[1] - ESC_HALF), (ESC_TOP[0] - .3, north_edge(ESC_TOP[0]) + 1.4), (ESC_TOP[0] - 2.2, north_edge(ESC_TOP[0] - 2.2) + 1.4)])
TH['w1503807250']['top'] = (round(ESC_TOP[0] - 1.1, 2), round(north_edge(ESC_TOP[0] - 1.1) + 0.6, 2))

TAK = ground_walk(TAK_RAW, [TH[s['id']]['bottom'] for s in (ST955, ST951)] + [TH[l['id']]['ground'] for l in LIFTS])
KON = ground_walk(KON_RAW, [TH['w686588779']['bottom'], TH['w1503807250']['bottom']])
for p in [TH[s['id']]['top'] for s in STAIRS] + [TH[l['id']]['2f'] for l in LIFTS] + [TH['w1503807250']['top']]:
    assert WALK2F.buffer(-0.25).contains(Point(p)), ('2F threshold', p)
for l in LIFTS: assert not shaft(l).intersects(WALK2F.buffer(-0.01)), l['id']
for s in STAIRS: assert not stair_band(s).buffer(-0.3).intersects(WALK2F), s['id']

# openings: wall pieces of the enclosed 2F not drawn (stair heads, the escalator top, the east mouth)
def opening_at(top, u, half):
    a = (-u[1], u[0]); p = lambda s, w: (top[0] + u[0] * s + a[0] * w, top[1] + u[1] * s + a[1] * w)
    return Polygon([p(-.4, -half), p(-.4, half), p(.4, half), p(.4, -half)])
OPENINGS = [opening_at(tuple(s['top']), unit(tuple(s['top']), tuple(s['bottom'])), s['width'] / 2 + .05) for s in (ST955, ST951)]
OPENINGS.append(box(ESC_TOP[0] - 2.3, north_edge(ESC_TOP[0]) - .4, ESC_TOP[0] + .2, north_edge(ESC_TOP[0]) + .4))
OPENINGS.append(box(FACADE_X - .3, -100, FACADE_X + .3, -20))

# ---- piers under the deck: every 14 m on the centre line, not in a carriageway; a hole in the street walk ----
PIERS = []
for line, w in ((LineString(SPINE), 'spine'), (LineString(SKYWAY), 'bridge'), (LineString(NTT), 'bridge')):
    n = int(line.length // 14)
    for i in range(1, n + 1):
        p = line.interpolate(i * line.length / (n + 1)); q = (round(p.x, 2), round(p.y, 2))
        if CARRIAGEWAY.buffer(0.6).contains(Point(q)) or SOLID_G.buffer(1.2).contains(Point(q)): continue
        if any(b.contains(Point(q)) for h, b in BLD if b.area < 20000): continue
        if any(Point(q).distance(Point(v)) < 2.5 for v in [TH['w686588779']['bottom'], TH['w1503807250']['bottom']]): continue
        PIERS.append(q)
PIER = 0.9
def pier(q): return box(q[0] - PIER / 2, q[1] - PIER / 2, q[0] + PIER / 2, q[1] + PIER / 2)
KON = orient(KON.difference(unary_union([pier(q).buffer(CLEAR) for q in PIERS])), 1)
assert KON.geom_type == 'Polygon' and KON.is_valid


# ---- buildings around (ground to its OSM height); bands cut back from walks and the stair / lift / escalator volumes ----
CUT_G = unary_union([TAK, KON, SOLID_G]).buffer(CLEAR)
CUT_2F = unary_union([WALK2F, SOLID_G, ESC_APRON]).buffer(CLEAR)
def ring_list(g):
    out = []
    for p in getattr(g, 'geoms', [g]):
        if p.geom_type != 'Polygon' or p.area < 0.5: continue
        p = orient(p.simplify(0.05), 1)
        out.append([[[round(x, 2), round(z, 2)] for x, z in p.exterior.coords]] + [[[round(x, 2), round(z, 2)] for x, z in r.coords] for r in p.interiors])
    return out
CENTRES = [(-118.0, -20.0), (185.0, -60.0)]
OUT_B = []
for h, b in BUILDINGS:
    if min(b.distance(Point(c)) for c in CENTRES) > 230: continue
    side = 'takanawa' if b.centroid.x < 20 else 'konan'
    c = b.representative_point(); g0 = ground_y(side, c.x, c.y)
    top = g0 + (h if h > 0 else 10.0)
    bands = []
    def add(y0, y1, cut):
        if y1 - y0 < .05: return
        g = b.difference(cut) if cut is not None else b
        r = ring_list(g)
        if r: bands.append({'y0': round(y0, 2), 'y1': round(y1, 2), 'polys': r})
    if b.area >= 20000:   # the station hull below the passage: only the ground walks cut it (an arcade)
        add(g0, min(top, -1.0), CUT_G); add(-1.0, top, CUT_2F) if top > -1.0 else None
    else:
        add(g0, min(top, -1.0), CUT_G)
        if top > -1.0: add(-1.0, min(top, 4.7), CUT_2F.union(CUT_G))
        if top > 4.7: add(4.7, top, None)
    if bands: OUT_B.append({'h': h, 'side': side, 'bands': bands})

ROAD_OUT = []
for w, r in ROADS:
    if w < 3 or min(r.distance(Point(c)) for c in CENTRES) > 260: continue
    ROAD_OUT.append([w, [[round(x, 2), round(z, 2)] for x, z in r.coords]])
CROSSINGS = [[[round(x, 2), round(z, 2)] for x, z in CROSS.intersection(CARRIAGEWAY).exterior.coords]] if not CROSS.intersection(CARRIAGEWAY).is_empty and CROSS.intersection(CARRIAGEWAY).geom_type == 'Polygon' else []

# bus stops on the walks (pole at the kerb, just outside the floor)
def stops(side, walk):
    out = []
    for s in D[side]['busStops']:
        p = Point(s['localX'], s['localZ'])
        if walk.distance(p) > 3.5: continue
        q = walk.exterior.interpolate(walk.exterior.project(p)); dx, dz = q.x - p.x, q.y - p.y; n = math.hypot(dx, dz) or 1
        # outward normal of the kerb: from the floor toward the stop side
        c = walk.exterior.interpolate(walk.exterior.project(p) + .5); d = walk.exterior.interpolate(walk.exterior.project(p) - .5)
        tx, tz = c.x - d.x, c.y - d.y; tl = math.hypot(tx, tz); nx, nz = tz / tl, -tx / tl
        if walk.contains(Point(q.x + nx * .3, q.y + nz * .3)): nx, nz = -nx, -nz
        out.append({'name': s['name'], 'routes': s['tags'].get('route_ref'), 'osm': s['osm'], 'at': [round(q.x + nx * .35, 2), round(q.y + nz * .35, 2)], 'face': [round(-nx, 3), round(-nz, 3)]})
    return out
BUS = {'takanawa': stops('takanawa', TAK), 'konan': stops('konan', KON)}
assert len(BUS['takanawa']) >= 2 and len(BUS['konan']) >= 3, BUS

out = {
    'passageTP': PASSAGE_TP, 'ground': GROUND, 'facadeX': FACADE_X, 'landingN': LAND_N,
    'enclosed': ring_list(ENCLOSED)[0], 'deck': ring_list(DECK)[0], 'deckSlab': ring_list(DECK_SLAB)[0], 'deckRim': ring_list(DECK_RIM),
    'takanawa': ring_list(TAK)[0], 'konan': ring_list(KON)[0],
    'openings': [ring_list(o)[0][0] for o in OPENINGS],
    'stairs': STAIRS, 'escalator': ESC, 'escApron': ring_list(ESC_APRON)[0][0], 'lifts': LIFTS, 'thresholds': {k: {a: list(b) for a, b in v.items()} for k, v in TH.items()},
    'spine': [list(p) for p in SPINE], 'skyway': [list(p) for p in SKYWAY], 'ntt': [list(p) for p in NTT], 'piers': [list(p) for p in PIERS],
    'buildings': OUT_B, 'roads': ROAD_OUT, 'crossings': CROSSINGS, 'bus': BUS,
    'dem': {'takanawa': [list(p) for p in TAK_PTS], 'konan': [list(p) for p in KON_PTS]},
    'osm': {'westEnd': [D['passage']['osm']['westEnd']['localX'], D['passage']['osm']['westEnd']['localZ']],
            'eastEnd': [D['passage']['osm']['eastEnd']['localX'], D['passage']['osm']['eastEnd']['localZ']],
            'stairs': {v: [xz(vert(s, v)['endA']), xz(vert(s, v)['endB'])] for s, v in (('takanawa', 'w686575955'), ('takanawa', 'w686575951'), ('konan', 'w686588779'), ('konan', 'w1503807250'))},
            'lifts': {v: xz(vert('takanawa', v)['at']) for v in ('n6435373301', 'n6435373302')}},
}
for k in ('enclosed', 'deck', 'takanawa', 'konan'):
    rr = out[k]; assert Polygon(rr[0], rr[1:]).is_valid, k
text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
(ROOT / 'src/shinagawa-ends').mkdir(exist_ok=True)
(ROOT / 'src/shinagawa-ends/context.ts').write_text(
    '// Generated by scripts/shinagawa-ends/context.py from repository data (OSM ODbL via docs/stations/shinagawa/passage-ends.json\n'
    '// and public/data/urban; GSI DEM5A elevations). Estimates: docs/stations/shinagawa/README.md "p48 推定値". DO NOT edit by hand.\n'
    'export const context=' + text + ' as const\n')
print('plane takanawa', GROUND['takanawa'], 'konan', GROUND['konan'])
print('stairs', [(s['id'], s['top'], s['bottom'], s['risers'], s['rise'], round(math.dist(s['top'], s['bottom']), 2)) for s in STAIRS])
print('escalator', ESC); print('lifts', LIFTS); print('thresholds', TH)
print('areas 2F enclosed %.0f deck %.0f takanawa %.0f konan %.0f; buildings %d roads %d piers %d bus %s' % (ENCLOSED.area, DECK.area, TAK.area, KON.area, len(OUT_B), len(ROAD_OUT), len(PIERS), {k: len(v) for k, v in BUS.items()}))
print('bytes', len(text))
