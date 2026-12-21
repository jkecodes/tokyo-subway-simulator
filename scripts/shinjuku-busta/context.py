#!/usr/bin/env python3
"""Surroundings of the Busta / JR New South 2F deck, in the deck's own frame (x east, z south, metres;
origin at the JR New South gate, see prepare.py). Writes src/shinjuku-busta/context.ts.

  python3 scripts/shinjuku-busta/context.py        (Python 3 with shapely 2; no network)

Inputs are files already in the repository:
  * src/shinjuku-busta/levels.ts and src/shinjuku-commerce/footprints.ts (walkable floors, TMG CC BY / OSM);
  * src/shinjuku-west/geometry.ts (TMG Koshu-kaido sidewalk line, fixes the road's direction);
  * public/data/urban/*.bin (OSM building footprints, ODbL; same packs the exit streets draw);
  * public/data/shops/新宿.json (the OSM node of Takashimaya Shinjuku, ODbL).
Nothing here is walkable: every shape is cut back from the walkable floors (and the escalator band)
before it is written, and tests/busta-deck.test.mjs checks that again in TypeScript.
"""
import json, math, gzip, re
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
from shapely import affinity

ROOT = Path(__file__).resolve().parents[2]
def ts_json(path, name):
    src = (ROOT / path).read_text()
    m = re.search(r'export const ' + name + r'\s*=\s*', src)
    return json.JSONDecoder().raw_decode(src[m.end():])[0]

levels = ts_json('src/shinjuku-busta/levels.ts', 'levels')
terrace = ts_json('src/shinjuku-commerce/footprints.ts', 'footprints')['terrace']
west = (ROOT / 'src/shinjuku-west/geometry.ts').read_text()

def polys(floor):
    return [Polygon(rings[0], rings[1:]).buffer(0) for rings in floor]
W2 = unary_union(polys(levels['deck']['floor']) + polys(terrace['floor']))
W3 = unary_union(polys(levels['arrivals']['floor']))
W4 = unary_union(polys(levels['departures']['floor']))

# ---- the direct escalator (same numbers as src/shinjuku-busta/slope.ts) ----------------------------
low = levels['deck']['anchors']['escalator']; high = levels['departures']['anchors']['escalator']
dx, dz = high[0] - low[0], high[1] - low[1]; LEN = math.hypot(dx, dz); cx, cz = dx / LEN, dz / LEN
def at(along, across=0.0): return (low[0] + cx * along - cz * across, low[1] + cz * along + cx * across)
def band(a0, a1, half): return Polygon([at(a0, -half), at(a1, -half), at(a1, half), at(a0, half)])
CUT = 1.05                                      # step band 0.76 + balustrade 0.85 + skirt
band3 = band(-1.0, LEN + 1.0, CUT)              # the 3F slab opening (the escalator passes through 3F)
band4 = band(-1.0, LEN - 0.1, CUT)              # the 4F slab opening, up to the top landing
bandAll = band(-1.0, LEN + 1.0, CUT)

# ---- frame <-> game world (src/station-access/exits.ts project) -----------------------------------
O_LON, O_LAT = 139.7008326, 35.6884574          # prepare.py origin; the frame is that origin minus (9, 7)
R = 6378137 * math.cos(math.radians(35.68)); Y0 = math.asinh(math.tan(math.radians(35.68)))
def to_ll(x, z): return (O_LAT - (z + 7) / 110956, O_LON + (x + 9) / 90486)
def project(lat, lon): return (R * math.radians(lon - 139.75), R * (Y0 - math.asinh(math.tan(math.radians(lat)))))
def from_world(wx, wz):
    lon = 139.75 + math.degrees(wx / R); lat = math.degrees(math.atan(math.sinh(Y0 - wz / R)))
    return ((lon - O_LON) * 90486 - 9, (O_LAT - lat) * 110956 - 7)

# ---- Koshu-kaido: the TMG sidewalk (shinjuku-west, TMG frame) fixes its line -------------------------
street = json.loads(re.search(r'"street":(\[\[.*?\]\])', west).group(1))
tmg = lambda p: (p[0] - 84.34, p[1] - 400.07)      # TMG frame -> deck frame (koshu anchor check below)
side = [tmg(p) for p in street]
assert math.dist(side[-1], levels['deck']['anchors']['koshu']) < 0.5, side[-1]
a, b = side[-4], side[-3]                          # (-91.4,-46.7) -> (-71.8,-52.8): the sidewalk along the road
ux, uz = b[0] - a[0], b[1] - a[1]; ul = math.hypot(ux, uz); ux, uz = ux / ul, uz / ul
nx, nz = uz, -ux                                   # north of the sidewalk (toward the carriageway)
def road_band(o0, o1, s0=-260, s1=300):
    p = lambda s, o: (a[0] + ux * s + nx * o, a[1] + uz * s + nz * o)
    return Polygon([p(s0, o0), p(s1, o0), p(s1, o1), p(s0, o1)])
ROAD_SIDEWALK = road_band(-2.5, 3.0)               # TMG sidewalk is about 5 m wide here
ROAD = road_band(3.0, 27.0)                         # carriageway, about six lanes and a median
ROAD_NORTH = road_band(27.0, 32.0)                  # north sidewalk
ROAD_ALL = unary_union([ROAD_SIDEWALK, ROAD, ROAD_NORTH])
NORTH_OF_ROAD = road_band(-2.5, 400)

clear = lambda g, r=.03: g.buffer(r, join_style='mitre')
# The TMG Koshu-kaido sidewalk (its own walkable site, shinjuku-west-koshu) meets the deck's NW corner.
SIDEWALK = unary_union([Polygon([tmg(p) for p in r[0]], [[tmg(p) for p in h] for h in r[1:]]).buffer(0)
                        for r in json.loads(re.search(r'"streetFloor":(\[\[\[\[.*?\]\]\]\])', west).group(1))])
walk_any = unary_union([W2, W3, W4, bandAll, SIDEWALK])

# ---- station building between the deck arms (JR New South concourse / NEWoMan side) ----------------
# Only its massing: the deck arms, the gate recess and the plaza edge bound it; it rises to the 3F soffit.
outline = Polygon([(-31.35, -140), (50, -140), (50, -46), (52, -37), (60, 2.9), (57.6, 3.45), (48.9, 4.17), (18, 5.17), (4.1, 4.97),
                   (2.25, 3.78), (2.05, -0.1), (2.05, -2.2), (-2.05, -2.2), (-2.08, 3.3), (-6, 4.5), (-5.5, 12.3),
                   (-11, 13.5), (-10.8, 15.6), (-48.9, 22.6), (-62, -40), (-44.6, -43.5), (-31.35, -46)])
STATION = outline.difference(clear(W2, .01)).difference(ROAD_ALL).difference(NORTH_OF_ROAD.difference(ROAD_ALL))
STATION = max(getattr(STATION, 'geoms', [STATION]), key=lambda g: g.area)

# ---- OSM buildings around (urban packs, game world -> deck frame) ---------------------------------------
idx = json.loads((ROOT / 'public/data/urban/index.json').read_text())
cell_pack = {k: p for p, ks in idx['packs'].items() for k in ks}
gx, gz = project(*to_ll(0, 10))
raw, packs = [], {}
for i in range(math.floor((gx - 300) / 256), math.floor((gx + 300) / 256) + 1):
    for j in range(math.floor((gz - 300) / 256), math.floor((gz + 300) / 256) + 1):
        k = f'{i},{j}'; p = cell_pack.get(k)
        if not p: continue
        if p not in packs: packs[p] = json.loads(gzip.decompress((ROOT / f'public/data/urban/{p}.bin').read_bytes()))
        cell = packs[p].get(k)
        if not cell: continue
        for hgt, ring, *inner in cell['b']:
            pts = lambda flat: [from_world(i * 256 + flat[n] * .1, j * 256 + flat[n + 1] * .1) for n in range(0, len(flat) - 1, 2)]
            g = Polygon(pts(ring), [pts(r) for r in inner]).buffer(0)
            if not g.is_empty and g.distance(Point(0, 10)) <= 260: raw.append((hgt, g))

# ---- Takashimaya Times Square: its OSM footprint, and the 2F JR entrance at the terrace's end ------------------------------------
shops = json.loads((ROOT / 'public/data/shops/新宿.json').read_text())['shops']
node = next(s for s in shops if s['osm'] == 'n1315058862')       # 高島屋 (department_store)
tk = from_world(node['x'], node['z'])
# The OSM footprint that holds the department store node (Times Square, with its OSM height). The schematic
# terrace ends 4-5 m north of it (x 103): a two-storey entrance block joins the end to the store's north face.
tk_h, TK_OSM = next((h, g) for h, g in raw if g.contains(Point(tk)))
raw = [(h, g) for h, g in raw if g is not TK_OSM]
TAKASHIMAYA = TK_OSM.difference(clear(walk_any, .3))
TK_DOOR = box(103.4, -2.5, 113, 12).difference(clear(walk_any, .3)).difference(TAKASHIMAYA)
TK_ALL = unary_union([TAKASHIMAYA, TK_DOOR])
assert TAKASHIMAYA.contains(Point(tk)), tk

# ---- the 2F deck: holes, gaps, aprons ---------------------------------------------------------------
deck_rings = levels['deck']['floor'][0]
lift = levels['deck']['anchors']['lift']
holes = []
for ring in deck_rings[1:]:
    h = Polygon(ring).buffer(0)
    kind = 'lift' if h.distance(Point(lift)) < 3 else 'well' if h.intersects(band(0, LEN, .1)) else 'core'
    holes.append((kind, h))
HOLES = unary_union([h for _, h in holes])

def clip_edges(xmin=None, xmax=None, zmin=None, zmax=None):
    """W2 boundary intervals lying on the TMG import's clip rectangle (the deck continues past it)."""
    out = []
    for g in getattr(W2, 'geoms', [W2]):
        cs = list(g.exterior.coords)
        for p, q in zip(cs, cs[1:]):
            for v, idx in ((xmin, 0), (xmax, 0), (zmin, 1), (zmax, 1)):
                if v is not None and abs(p[idx] - v) < .02 and abs(q[idx] - v) < .02 and math.dist(p, q) > .5:
                    out.append((idx, v, sorted((p[1 - idx], q[1 - idx]))))
    return out
aprons = []
for idx, v, (s0, s1) in clip_edges(xmax=67.0, zmax=48.0, zmin=-46.0):
    if idx == 0: piece = box(v, s0, v + 10, s1)                     # east edge, 10 m further east
    elif v > 0: piece = box(s0, v, s1, v + 10)                      # south edge, 10 m further south
    else: piece = box(min(s0, -68 if s0 < -50 else s0), -200, s1, v + 3).difference(NORTH_OF_ROAD)  # north edge, up to Koshu-kaido
    piece = piece.difference(W2).difference(STATION).difference(TK_ALL)
    aprons += [g for g in getattr(piece, 'geoms', [piece]) if g.area > 1 and g.distance(W2) < .1]
# The terrace's rounded end at the Takashimaya 2F JR entrance: paved up to the store's facade.
DOOR = box(100, -1.5, 103.4, 7.5).difference(W2)
APRON = unary_union(aprons + [SIDEWALK.difference(W2), DOOR])
# Small pockets left between the aprons, the sidewalk and the deck edge are paved too (no see-through slots).
_d = unary_union([W2, APRON])
APRON = unary_union([APRON] + [Polygon(r).difference(W2) for g in getattr(_d, 'geoms', [_d]) for r in g.interiors
                               if Polygon(r).area < 60 and not Polygon(r).intersects(HOLES.buffer(-.05))])

closing = W2.buffer(4, join_style='mitre', mitre_limit=2).buffer(-4, join_style='mitre', mitre_limit=2)
GAPS = closing.difference(clear(W2, .01)).difference(STATION).difference(HOLES).difference(TK_ALL).difference(APRON).difference(ROAD_ALL)
GAPS = [g for g in getattr(GAPS, 'geoms', [GAPS]) if g.area > .05]
DECK = unary_union([W2, HOLES, APRON] + GAPS)        # the 2F structure: walk, holes, planted strips, aprons

# ---- parapets: open edges of the 2F structure ---------------------------------------------------------
solid = unary_union([STATION, TK_ALL, ROAD_ALL])
joins = unary_union([SIDEWALK.buffer(.3), Point(0, 0).buffer(3.2), DOOR.buffer(.3)])  # and the JR gate recess, the Takashimaya door        # where the Koshu-kaido sidewalk site joins: no rail across it
rails = []
for g in getattr(DECK, 'geoms', [DECK]):
    for ring in [g.exterior, *g.interiors]:
        cs = list(ring.coords)
        for p, q in zip(cs, cs[1:]):
            L = math.dist(p, q)
            if L < .05: continue
            n = max(1, math.ceil(L / 2.4))
            for i in range(n):
                s, t = i / n, (i + 1) / n
                A = (p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s); B = (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
                m = ((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); ex, ez = (B[0] - A[0]) / L * n, (B[1] - A[1]) / L * n
                out = (ez, -ex)
                if DECK.contains(Point(m[0] + out[0] * .3, m[1] + out[1] * .3)): out = (-ez, ex)
                if DECK.contains(Point(m[0] + out[0] * .3, m[1] + out[1] * .3)): continue    # interior seam
                if solid.distance(LineString([A, B])) < .35: continue                       # a building or the road there
                if joins.contains(Point(m)): continue
                rails.append([round(A[0], 2), round(A[1], 2), round(B[0], 2), round(B[1], 2), round(out[0], 3), round(out[1], 3)])

# ---- piers under the decks, on a grid that avoids the buildings ----------------------------------
piers = []
inside = DECK.buffer(-.9)
for i in range(-80, 81, 9):
    for j in range(-60, 61, 9):
        p = Point(i + 2.5, j + 1.5)
        if inside.contains(p) and not STATION.buffer(1).contains(p) and not TK_ALL.buffer(1).contains(p):
            piers.append([round(p.x, 2), round(p.y, 2)])
# Under the terrace bridge over the tracks (too narrow for the grid): every 10 m along its centreline.
tp = LineString(terrace['paths']['jr:door'])
for k in range(0, int(tp.length), 10):
    p = tp.interpolate(k)
    if inside.buffer(.6).contains(p) and not STATION.buffer(1).contains(p) and min([math.dist((p.x, p.y), q) for q in piers] or [99]) > 5:
        piers.append([round(p.x, 2), round(p.y, 2)])
road_inside = ROAD_ALL.buffer(-1.5)
for s in range(-120, 160, 14):
    for o in (1.0, 15.0, 29.0):
        p = Point(a[0] + ux * s + nx * o, a[1] + uz * s + nz * o)
        if road_inside.contains(p) and not STATION.buffer(1).contains(p) and abs(p.x) < 140:
            piers.append([round(p.x, 2), round(p.y, 2)])

osm, dropped = [], 0
for hgt, g in raw:
    keep = g.difference(clear(unary_union([walk_any, DECK, ROAD_ALL, TK_ALL, STATION]), .3))
    parts = [q for q in getattr(keep, 'geoms', [keep]) if isinstance(q, Polygon) and q.area > 5]
    if not parts: dropped += 1
    for q in parts: osm.append([round(hgt if hgt > 0 else 9.0, 1), q])

def hole_top(kind, h):
    if kind == 'lift': return 12.6 if h.intersection(W4).area < .5 else 8.55   # shaft up through 3F (and 4F if clear)
    if kind == 'well': return .45                                               # planted plinth beside the escalator
    return 4.1                                                                  # core / tenant unit up to the 3F soffit
# The escalator is drawn on the 2F deck only where its band has left the walkable deck floor.
deck_from = next(round(t / 10, 2) for t in range(0, int(LEN * 10)) if not band(t / 10, t / 10 + .05, .95).intersects(W2))
# 4F hall envelope (glass), seen from the 2F deck and from the escalator: W4's outline except at the escalator.
walls4, mullions4 = [], []
for g in getattr(W4, 'geoms', [W4]):
    g = orient(g, 1)                                 # exterior counter-clockwise: (dz, -dx) points out
    for ring in [g.exterior, *g.interiors]:
        cs = list(ring.coords)
        for p, q in zip(cs, cs[1:]):
            if math.dist(p, q) > .05 and not bandAll.buffer(.3).intersects(LineString([p, q])):
                walls4.append([round(p[0], 2), round(p[1], 2), round(q[0], 2), round(q[1], 2)])
                L4 = math.dist(p, q); m = (p[0] + (q[1] - p[1]) / L4 * .24, p[1] - (q[0] - p[0]) / L4 * .24)
                if not W4.buffer(.42).contains(Point(m)): mullions4.append([round(m[0], 2), round(m[1], 2)])
def rings(g, nd=2):
    g = g.simplify(.01)
    gs = getattr(g, 'geoms', [g])
    out = []
    for q in gs:
        if not isinstance(q, Polygon) or q.area < .02: continue
        q = q.buffer(0)
        for r in getattr(q, 'geoms', [q]):
            out.append([[[round(x, nd), round(z, nd)] for x, z in list(rr.coords)[:-1]] for rr in [r.exterior, *r.interiors]])
    return out

data = {
    'escalator': {'low': low, 'high': high, 'cut': CUT, 'deckFrom': deck_from},
    'station': rings(STATION), 'takashimaya': rings(TAKASHIMAYA), 'takashimayaHeight': round(tk_h, 1), 'takashimayaDoor': rings(TK_DOOR),
    'takashimayaNode': [round(tk[0], 1), round(tk[1], 1)],
    'road': {'sidewalk': rings(ROAD_SIDEWALK.difference(STATION).difference(APRON)), 'carriageway': rings(ROAD.difference(APRON)), 'north': rings(ROAD_NORTH)},
    'walls4': walls4, 'mullions4': mullions4,
    'holes': [{'kind': k, 'top': hole_top(k, h), 'rings': rings(h.difference(bandAll) if k == 'well' else h)} for k, h in holes],
    'gaps': [r for g in GAPS for r in rings(g)], 'aprons': rings(APRON), 'deck': rings(DECK),
    'slab3': rings(W3.difference(band3)), 'slab4': rings(W4.difference(band4)),
    'rails': rails, 'piers': piers,
    'osm': [[h, r] for h, g in osm for r in rings(g, 1)],
}
out = ROOT / 'src/shinjuku-busta/context.ts'
out.write_text('// Generated by scripts/shinjuku-busta/context.py from repository data (TMG CC BY floors; OSM ODbL footprints\n'
               '// and the Takashimaya node via public/data/urban and public/data/shops). DO NOT edit by hand.\n'
               'export const context=' + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + '\n')
print('station', round(STATION.area), 'takashimaya', round(TAKASHIMAYA.area), 'node', tk)
print('holes', [(k, round(h.area, 1)) for k, h in holes])
print('gaps', len(GAPS), round(sum(g.area for g in GAPS), 1), 'aprons', round(APRON.area), 'rails', len(rails), 'piers', len(piers))
print('osm kept', len(osm), 'dropped (all inside the walk/deck)', dropped, 'bytes', out.stat().st_size)
