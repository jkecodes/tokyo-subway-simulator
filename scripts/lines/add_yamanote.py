"""Write the Yamanote line ('J') into public/data/rail.json and courses.json.

Run yamanote.py first (python -X utf8 yamanote.py <N02 folder> ym.json), then:
  python -X utf8 add_yamanote.py ym.json
Idempotent: replaces key 'J' only. Elevations are estimates (nearest existing stop ground + 6 m).
"""
import json, math, sys
from pathlib import Path
from yamanote import NAMES, EN, NUMBER

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'data'
SPAN = 220.0   # 11 cars x 20 m
SPEED = 90

def dump(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')

def main(ymfile):
    ym = json.loads(Path(ymfile).read_text(encoding='utf-8'))
    poly, cum, stops = ym['polyline'], ym['cum'], ym['stops']
    total = cum[-1]
    rail = json.loads((ROOT / 'rail.json').read_text(encoding='utf-8'))
    courses = json.loads((ROOT / 'courses.json').read_text(encoding='utf-8'))

    # station positions on the track (x east, y south)
    def at(d):
        k = max(0, min(len(cum) - 2, next((i for i in range(len(cum) - 1) if cum[i + 1] >= d), len(cum) - 2)))
        t = (d - cum[k]) / max(1e-9, cum[k + 1] - cum[k])
        return poly[k][0] + t * (poly[k + 1][0] - poly[k][0]), poly[k][1] + t * (poly[k + 1][1] - poly[k][1])
    xy = [at(d) for d in stops]

    # ground height: inverse-distance weights over existing stops (derived from GSI by the project)
    known = []
    for code, pair in courses.items():
        if code == 'J': continue
        tr = pair[0]
        for s in tr['stops']:
            if 'ground' not in s: continue
            # position of that stop along its own path
            d = s['d']; p = tr['path']
            k = next((i for i in range(len(p) - 1) if p[i + 1][2] >= d), len(p) - 2)
            t = (d - p[k][2]) / max(1e-9, p[k + 1][2] - p[k][2])
            known.append((p[k][0] + t * (p[k + 1][0] - p[k][0]), p[k][1] + t * (p[k + 1][1] - p[k][1]), s['ground']))
    def ground(x, y):
        near = sorted(((math.hypot(x - a, y - b), g) for a, b, g in known))[:4]
        if near[0][0] < 1: return near[0][1]
        w = [1 / (d * d) for d, _ in near]
        return sum(wi * g for wi, (_, g) in zip(w, near)) / sum(w)

    ids = [e.replace('-', '') for e in EN]
    pub = [round(d, 2) for d in stops]   # kept physical so stops sit exactly on the map path
    rail['J'] = {
        'stops': [{'name': n, 'en': e, 'code': f'J{NUMBER[i]:02d}', 'd': pub[i], 'x': round(xy[i][0], 2),
                   'y': round(xy[i][1], 2), 'id': ids[i]} for i, (n, e) in enumerate(zip(NAMES, EN))],
        'path': [[round(x, 2), round(y, 2), round(c, 2)] for (x, y), c in zip(poly, cum)],
    }
    rail['J']['path'][-1][2] = pub[-1]
    rail['J']['path'][0][2] = 0

    def track(reverse):
        pts = []
        last = -1.0
        for (x, y), c in zip(poly, cum):
            if c - last < 1.0 and pts: continue
            pts.append([round(x, 2), round(y, 2), round(c, 2)]); last = c
        pts[-1][2] = round(total, 2)
        ds = [round(d, 2) for d in stops]; ds[-1] = round(total, 2)
        order = list(range(len(NAMES)))
        if reverse:
            pts = [[x, y, round(total - c, 2)] for x, y, c in reversed(pts)]
            ds = [round(total - d, 2) for d in reversed(ds)]
            order.reverse()
        out_stops, prof = [], []
        for j, (i, d) in enumerate(zip(order, ds)):
            g = round(ground(*xy[i]), 2)
            rail_z = round(g + 6, 2)
            out_stops.append({'side': 1 if reverse else -1, 'src': 0, 'span': SPAN, 'width': 5.5, 'd': d, 'i': i,
                              'layout': 'side', 'ground': g, 'elevationSource': 'model',
                              'railEstimate': rail_z, 'railZ': rail_z})
            prof.append([d, rail_z, SPAN / 2])
        return {'path': pts, 'stops': out_stops, 'zones': [[0.0, 0, SPEED]], 'water': [], 'profile': prof}
    courses['J'] = [track(False), track(True)]
    dump(ROOT / 'rail.json', rail)
    dump(ROOT / 'courses.json', courses)
    print('J: stops', len(NAMES), 'length', round(total), 'm; path points', len(courses['J'][0]['path']))

if __name__ == '__main__':
    main(sys.argv[1])
