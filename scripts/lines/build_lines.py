"""Build JR East and Tokyu lines into public/data/rail.json and courses.json.

Station order, codes, names, readings and coordinates come from the Train-Display data files
(text, parsed by traindisplay.py). The track geometry comes from MLIT N02 (CC BY 4.0) via n02.py: each hop
between two stations follows the legal lines listed in CONFIG; a hop that cannot be followed becomes a chord.
The whole route is then smoothed and resampled, and every station is projected onto it.

Usage: python -X utf8 build_lines.py <Train-Display src/data folder> <N02 UTF-8 folder> [CODE ...]
"""
import json, math, re, sys, unicodedata
from pathlib import Path
import n02
import traindisplay
from yamanote import smooth, along, project_on

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'data'
JR = '東日本旅客鉄道'
TOKYU = '東急電鉄'
# code: (Train-Display id, N02 operator, legal lines, max km, trains ... see src/train/fleet.ts)
CONFIG = {
    'JK': ('keihin-tohoku', JR, {'東北線', '東海道線', '根岸線'}, 80),
    'JC': ('chuo-rapid', JR, {'中央線'}, 60),
    'JB': ('jr-chuo-sobu', JR, {'中央線', '総武線'}, 80),
    'JA': ('jr-saikyo', JR, {'山手線', '赤羽線', '東北線'}, 80),
    'JL': ('jr-joban-local', JR, {'常磐線'}, 80),
    'JJ': ('jr-joban', JR, {'常磐線', '東北線', '東海道線'}, 70),
    'JE': ('jr-keiyo', JR, {'京葉線'}, 80),
    'JM': ('jr-musashino', JR, {'武蔵野線'}, 80),
    'JN': ('jr-nambu', JR, {'南武線'}, 80),
    'JH': ('jr-yokohama', JR, {'横浜線'}, 80),
    'JO': ('jr-yokosuka', JR, {'横須賀線', '東海道線'}, 75),
    'JS': ('jr-shonan-shinjuku', JR, {'東北線', '東海道線', '山手線', '赤羽線'}, 80),
    'JT': ('jr-tokaido-east', JR, {'東海道線'}, 80),
    'JU': ('jr-utsunomiya', JR, {'東北線'}, 80),
    'JI': ('jr-negishi', JR, {'根岸線'}, 80),
    'JW': ('jr-sobu-main', JR, {'総武線', '総武本線'}, 80),
    'JV': ('jr-ome', JR, {'青梅線'}, 80),
    'JQ': ('jr-tsurumi', JR, {'鶴見線'}, 80),
    'JG': ('jr-sagami', JR, {'相模線'}, 80),
    'JY': ('jr-hachiko', JR, {'八高線', '高崎線', '両毛線'}, 80),
    'JD': ('jr-kawagoe', JR, {'川越線'}, 80),
    'JP': ('jr-takasaki', JR, {'高崎線', '東北線'}, 80),
    'JX': ('jr-sotobo', JR, {'外房線', '総武線', '総武本線'}, 80),
    'JZ': ('jr-uchibo', JR, {'内房線', '外房線', '総武線', '総武本線'}, 80),
    'JR': ('jr-itsukaichi', JR, {'五日市線', '青梅線'}, 80),
    'JF': ('jr-sobu-narita', JR, {'成田線', '総武線', '総武本線'}, 80),
    'TQ': ('tokyu-toyoko', TOKYU, {'東横線'}, 80),
    'DT': ('tokyu-denentoshi', TOKYU, {'田園都市線'}, 80),
    'OM': ('tokyu-oimachi', TOKYU, {'大井町線'}, 80),
    'IK': ('tokyu-ikegami', TOKYU, {'池上線'}, 80),
    'TM': ('tokyu-tamagawa', TOKYU, {'東急多摩川線'}, 80),
    'SG': ('tokyu-setagaya', TOKYU, {'世田谷線'}, 80),
    'KD': ('tokyu-kodomonokuni', TOKYU, {'こどもの国線'}, 80),
    'MG': ('tokyu-meguro', TOKYU, {'目黒線'}, 80),
    'SH': ('tokyu-shinyokohama', TOKYU, {'東急新横浜線'}, 80),
}
# train length in metres by code (platform span), see fleet.ts
WELD = {'JP': 200.0, 'JY': 200.0, 'JZ': 200.0}
CAR_LENGTH = {'IK': 18, 'TM': 18, 'SG': 14}
CAR_COUNT = {'JK': 10, 'JC': 10, 'JB': 10, 'JA': 10, 'JL': 10, 'JJ': 10, 'JE': 10, 'JM': 8, 'JN': 6, 'JH': 8, 'JO': 11,
             'JS': 10, 'JT': 10, 'JU': 10, 'TQ': 8, 'DT': 10, 'OM': 7, 'IK': 3, 'TM': 3, 'SG': 2, 'KD': 2, 'MG': 8, 'SH': 8, 'JI': 10, 'JW': 10, 'JV': 6, 'JQ': 3, 'JG': 4, 'JY': 4, 'JD': 10, 'JP': 10, 'JX': 10, 'JZ': 10, 'JF': 8, 'JR': 4}
SPEED = {'JK': 90, 'JC': 95, 'JB': 95, 'JA': 100, 'JL': 95, 'JJ': 110, 'JE': 100, 'JM': 100, 'JN': 90, 'JH': 90,
         'JO': 110, 'JS': 110, 'JT': 110, 'JU': 110, 'TQ': 100, 'DT': 90, 'OM': 85, 'IK': 70, 'TM': 70, 'SG': 40,
         'KD': 70, 'MG': 90, 'SH': 90, 'JI': 90, 'JW': 110, 'JV': 90, 'JQ': 75, 'JG': 85, 'JY': 85, 'JD': 90, 'JP': 110, 'JX': 110, 'JZ': 110, 'JF': 100, 'JR': 85}

def n02_station(stations, operator, legal, name):
    for f in stations:
        p = f['properties']
        if p['N02_004'] == operator and p['N02_005'] == name and p['N02_003'] in legal:
            g = f['geometry']; pts = g['coordinates'] if g['type'] == 'LineString' else g['coordinates'][0]
            return sum(c[1] for c in pts) / len(pts), sum(c[0] for c in pts) / len(pts)
    return None

def simplify(pts, eps=.8, longest=90.0):
    """Douglas-Peucker, then split any segment longer than `longest` so distance sampling stays fine."""
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        ax, ay = pts[i]; bx, by = pts[j]
        dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy) or 1.0
        best, bk = -1.0, -1
        for k in range(i + 1, j):
            d = abs((pts[k][0] - ax) * dy - (pts[k][1] - ay) * dx) / n
            if d > best: best, bk = d, k
        if best > eps:
            keep[bk] = True; stack.append((i, bk)); stack.append((bk, j))
    kept = [p for p, k in zip(pts, keep) if k]
    out = [kept[0]]
    for a, b in zip(kept, kept[1:]):
        m = int(math.dist(a, b) // longest)
        for t in range(1, m + 1):
            f = t / (m + 1)
            out.append((a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])))
        out.append(b)
    return out

def resample(poly, step=10.0):
    cum = along(poly)
    n = max(2, round(cum[-1] / step)); out = []; k = 0
    for i in range(n + 1):
        d = cum[-1] * i / n
        while k < len(cum) - 2 and cum[k + 1] < d: k += 1
        t = (d - cum[k]) / max(1e-9, cum[k + 1] - cum[k])
        out.append((poly[k][0] + t * (poly[k + 1][0] - poly[k][0]), poly[k][1] + t * (poly[k + 1][1] - poly[k][1])))
    return out

def turning(poly, cum, d0, d1):
    """Total absolute heading change in degrees between two distances along the polyline."""
    pts = [p for p, c in zip(poly, cum) if d0 <= c <= d1]
    hs = [math.atan2(b[1] - a[1], b[0] - a[0]) for a, b in zip(pts, pts[1:])]
    return math.degrees(sum(abs((b - a + math.pi) % (2 * math.pi) - math.pi) for a, b in zip(hs, hs[1:])))

def relax(poly, centers, half=260.0, iters=160):
    """Diffuse the track around each platform so a 200 m train does not sit on a kink or a loop of the data."""
    pts = resample(poly); step = 10.0
    for c in centers:
        a, b = max(1, int((c - half) / step)), min(len(pts) - 2, int((c + half) / step))
        for _ in range(iters):
            new = {i: ((pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4) for i in range(a, b + 1)}
            for i, p in new.items(): pts[i] = p
    return pts

def forward_only(path, a, b):
    """Drop vertices that go backwards along the hop (spurs, sidings and crossovers the shortest path touched)."""
    ux, uy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(ux, uy) or 1.0
    ux, uy = ux / n, uy / n
    out = [path[0]]; best = (path[0][0] - a[0]) * ux + (path[0][1] - a[1]) * uy
    for p in path[1:]:
        t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy
        if t > best + 1.0:
            out.append(p); best = t
    if out[-1] != path[-1]: out.append(path[-1])
    return out

def route(code, td, st, sec):
    tdid, operator, legal, max_km = CONFIG[code]
    line = td[tdid]
    stops = []
    for s in line['stations']:
        lat, lng = s['lat'], s['lng']
        if lat is None:
            found = n02_station(st, operator, legal, s['ja']) or n02_station(st, operator, legal | {'山手線', '東北線', '東海道線'}, s['ja'])
            if not found: continue
            lat, lng = found
        stops.append({**s, 'lat': lat, 'lng': lng, 'xy': n02.project(lng, lat)})
    g = n02.Graph()
    xs = [p['xy'][0] for p in stops]; ys = [p['xy'][1] for p in stops]
    pad = 4000
    for f in sec:
        p = f['properties']
        if p['N02_004'] != operator or p['N02_003'] not in legal: continue
        geo = f['geometry']; parts = geo['coordinates'] if geo['type'] == 'MultiLineString' else [geo['coordinates']]
        for part in parts:
            pts = [n02.project(c[0], c[1]) for c in part]
            if any(min(xs) - pad <= x <= max(xs) + pad and min(ys) - pad <= y <= max(ys) + pad for x, y in pts): g.add(part)
    g.weld(WELD.get(code, 6.0))
    poly = []; notes = []
    for a, b in zip(stops, stops[1:]):
        chord = math.dist(a['xy'], b['xy'])
        na, _ = g.nearest(a['xy']); nb, _ = g.nearest(b['xy'])
        path = g.path(na, nb) if na != nb else None
        L = sum(math.dist(p, q) for p, q in zip(path, path[1:])) if path else None
        # A hop that is much longer than the straight line has jumped to another track; one that is much
        # shorter means both ends snapped to the same spot. Use the chord for those.
        if path is None or L > chord * 1.45 + 200 or L < chord * .75:
            notes.append(f"{a['ja']}->{b['ja']}: chord {chord:.0f} m (path {None if L is None else round(L)})")
            path = [a['xy'], b['xy']]
        path = forward_only(path, a['xy'], b['xy'])
        poly.extend(path if not poly else path[1:])
    poly = smooth(poly)
    cum = along(poly)
    poly = relax(poly, [project_on(poly, cum, p['xy'])[0] for p in stops])
    cum = along(poly)
    # Platforms that still sit on a bend get a second, wider pass.
    sharp = [d for d in (project_on(poly, cum, p['xy'])[0] for p in stops) if turning(poly, cum, d - 200, d + 200) > 18]
    if sharp:
        poly = relax(poly, sharp, half=420.0, iters=500)
        cum = along(poly)
    ds = []; offs = []
    for s in stops:
        d, o = project_on(poly, cum, s['xy']); ds.append(d); offs.append(o)
    # keep the stations in order along the line even if a projection jumped
    for i in range(1, len(ds)):
        if ds[i] < ds[i - 1]: ds[i] = ds[i - 1] + 1
    # truncate at the last station within max_km
    keep = [i for i, d in enumerate(ds) if d - ds[0] <= max_km * 1000]
    stops, ds, offs = [stops[i] for i in keep], [ds[i] for i in keep], [offs[i] for i in keep]
    # cut the polyline to [ds[0], ds[-1]] on the track itself (not at the off-track station points) and re-zero
    start, end = ds[0], ds[-1]
    def at(d):
        k = next((i for i in range(len(poly) - 1) if cum[i + 1] >= d), len(poly) - 2)
        t = (d - cum[k]) / max(1e-9, cum[k + 1] - cum[k])
        return (poly[k][0] + t * (poly[k + 1][0] - poly[k][0]), poly[k][1] + t * (poly[k + 1][1] - poly[k][1]))
    cut = [at(start)] + [p for p, c in zip(poly, cum) if start + .5 < c < end - .5] + [at(end)]
    cut = simplify(cut)
    cc = along(cut)
    out = list(zip(cut, cc))
    # re-measure each station on the simplified track so the stored distances match the stored path exactly
    ds = [project_on(cut, cc, p['xy'])[0] for p in stops]
    ds[0] = 0.0; ds[-1] = cc[-1]
    for i in range(1, len(ds)):
        if ds[i] <= ds[i - 1]: ds[i] = ds[i - 1] + 1
    return line, stops, ds, out, offs, notes

def tracks_for(code, stops, ds, pts, ground):
    total = pts[-1][1]
    span = CAR_COUNT[code] * CAR_LENGTH.get(code, 20) + 10
    def at(d):
        k = next((i for i in range(len(pts) - 1) if pts[i + 1][1] >= d), len(pts) - 2)
        t = (d - pts[k][1]) / max(1e-9, pts[k + 1][1] - pts[k][1])
        return pts[k][0][0] + t * (pts[k + 1][0][0] - pts[k][0][0]), pts[k][0][1] + t * (pts[k + 1][0][1] - pts[k][0][1])
    xy = [at(d) for d in ds]
    def track(reverse):
        path = [[round(p[0], 2), round(p[1], 2), round(c, 2)] for p, c in pts]
        path[-1][2] = round(total, 2)
        d2 = [round(d, 2) for d in ds]; d2[-1] = round(total, 2)
        order = list(range(len(stops)))
        if reverse:
            path = [[x, y, round(total - c, 2)] for x, y, c in reversed(path)]
            d2 = [round(total - d, 2) for d in reversed(d2)]
            order.reverse()
        out, prof = [], []
        for i, d in zip(order, d2):
            g = round(ground(*xy[i]), 2); rz = round(g + 6, 2)
            out.append({'side': 1 if reverse else -1, 'src': 0, 'span': span, 'width': 5.5, 'd': d, 'i': i, 'layout': 'side',
                        'ground': g, 'elevationSource': 'model', 'railEstimate': rz, 'railZ': rz})
            prof.append([d, rz, span / 2])
        return {'path': path, 'stops': out, 'zones': [[0.0, 0, SPEED[code]]], 'water': [], 'profile': prof}
    return [track(False), track(True)], xy

def ground_fn(courses, skip):
    known = []
    for code, pair in courses.items():
        if code in skip: continue
        tr = pair[0]
        for s in tr['stops']:
            if 'ground' not in s: continue
            d = s['d']; p = tr['path']
            k = next((i for i in range(len(p) - 1) if p[i + 1][2] >= d), len(p) - 2)
            t = (d - p[k][2]) / max(1e-9, p[k + 1][2] - p[k][2])
            known.append((p[k][0] + t * (p[k + 1][0] - p[k][0]), p[k][1] + t * (p[k + 1][1] - p[k][1]), s['ground']))
    def ground(x, y):
        near = sorted((math.dist((x, y), (a, b)), g) for a, b, g in known)[:4]
        if near[0][0] < 1: return near[0][1]
        w = [1 / (d * d) for d, _ in near]
        return sum(wi * g for wi, (_, g) in zip(w, near)) / sum(w)
    return ground

def plain_en(name):
    """ASCII spelling in the game's style: no macrons, lower case after a hyphen (Nishi-ogikubo)."""
    t = ''.join(c for c in unicodedata.normalize('NFD', name) if unicodedata.category(c) != 'Mn')
    return re.sub(r'-([A-Z])', lambda m: '-' + m.group(1).lower(), t)

def dump(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')

def main(tdfolder, n02folder, codes):
    td = traindisplay.load_all(tdfolder)
    st, sec = n02.load(n02folder)
    rail = json.loads((ROOT / 'rail.json').read_text(encoding='utf-8'))
    courses = json.loads((ROOT / 'courses.json').read_text(encoding='utf-8'))
    ground = ground_fn(courses, set(CONFIG) | {'J'})
    # A station keeps the English name it already has anywhere else in the game.
    known = {s['name']: s['en'] for c, l in rail.items() if c not in CONFIG for s in l['stops']}
    report = []
    for code in codes:
        line, stops, ds, pts, offs, notes = route(code, td, st, sec)
        for s in stops: s['en'] = known.setdefault(s['ja'], plain_en(s['en']))
        for s in stops:
            n = re.search(r'(\d+)$', s['code'])
            s['code'] = f"{code}{int(n.group(1)):02d}" if n else s['code']
        pair, xy = tracks_for(code, stops, ds, pts, ground)
        total = pts[-1][1]
        rail[code] = {
            'stops': [{'name': s['ja'], 'en': s['en'], 'code': s['code'], 'd': round(d, 2), 'x': round(x, 2), 'y': round(y, 2),
                       'id': s['en'].replace('-', '').replace(' ', ''), **({'kana': s['furi']} if s['furi'] else {})}
                      for s, d, (x, y) in zip(stops, ds, xy)],
            'path': [[round(p[0], 2), round(p[1], 2), round(c, 2)] for p, c in pts],
        }
        rail[code]['path'][-1][2] = round(total, 2)
        courses[code] = pair
        report.append(f"{code} {line['nameJa']}: {len(stops)} stops, {total / 1000:.1f} km, chords {len(notes)}, max offset {max(offs):.0f} m, points {len(pts)}")
        for n in notes: report.append('    ' + n)
    dump(ROOT / 'rail.json', rail)
    dump(ROOT / 'courses.json', courses)
    print('\n'.join(report))

if __name__ == '__main__':
    codes = sys.argv[3:] or list(CONFIG)
    main(sys.argv[1], sys.argv[2], codes)
