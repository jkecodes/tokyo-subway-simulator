"""Build through-service (直通運転) routes by joining two or three existing directional tracks.

A through route is an extra selectable line whose stops are taken from several lines. Where two parts meet,
the second part is shifted so it starts exactly where the first ends (the shift fades out over 1.5 km), the
junction is relaxed into a smooth curve, and the rail height is ramped so the grade stays gentle.
Run after build_lines.py:  python -X utf8 through.py
"""
import json, math
from pathlib import Path
from yamanote import along, project_on
from build_lines import relax, simplify, dump, ROOT

# code: parts (line code, direction 0|1, first and last stop index in that direction's track, inclusive),
#       tunnel: metres of tunnel at the start of each later part
THROUGH = {
    'FT': dict(parts=[('F', 0, 0, 15), ('TQ', 0, 0, 20)], tunnel=[0, 900], speed=100),
    'ZD': dict(parts=[('DT', 1, 0, 26), ('Z', 0, 0, 13)], tunnel=[0, 1200], speed=90),
    'NM': dict(parts=[('MG', 1, 0, 12), ('N', 0, 0, 18)], tunnel=[0, 3000], speed=90),
    'IM': dict(parts=[('MG', 1, 0, 12), ('I', 0, 0, 26)], tunnel=[0, 3000], speed=90),
    'TB': dict(parts=[('JB', 0, 0, 6), ('T', 0, 0, 22), ('JB', 0, 29, 32)], tunnel=[0, 0, 0], speed=100),
    'CJ': dict(parts=[('C', 0, 0, 18), ('JL', 0, 0, 13)], tunnel=[0, 0], speed=95),
}

def at(path, d):
    k = next((i for i in range(len(path) - 1) if path[i + 1][2] >= d), len(path) - 2)
    t = (d - path[k][2]) / max(1e-9, path[k + 1][2] - path[k][2])
    return path[k][0] + t * (path[k + 1][0] - path[k][0]), path[k][1] + t * (path[k + 1][1] - path[k][1])

def smoothstep(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)

def build(code, cfg, rail, courses):
    poly = []; kept = []      # kept: (track stop dict, rail stop dict, xy) in route order
    junction_ds = []; part_info = []
    for k, (lc, direction, a, b) in enumerate(cfg['parts']):
        t = courses[lc][direction]
        da, db = t['stops'][a]['d'], t['stops'][b]['d']
        pts = [(x, y, d) for x, y, d in t['path'] if da < d < db]
        pts = [(*at(t['path'], da), da)] + pts + [(*at(t['path'], db), db)]
        shift = (0.0, 0.0)
        if poly:
            shift = (poly[-1][0] - pts[0][0], poly[-1][1] - pts[0][1])
        def moved(x, y, d, s=shift, d0=da):
            w = 1 - smoothstep((d - d0) / 1500.0)
            return x + s[0] * w, y + s[1] * w
        seg = [moved(x, y, d) for x, y, d in pts]
        part_start = len(poly)
        poly.extend(seg if not poly else seg[1:])
        part_info.append((part_start, t, da, db, lc, direction, a, b, moved))
        for j in range(a, b + 1):
            if k > 0 and j == a: continue            # the junction stop belongs to the previous part
            s = t['stops'][j]
            sx, sy = at(t['path'], s['d'])
            sx, sy = moved(sx, sy, s['d'])
            line_stop = rail[lc]['stops'][s['i']]
            kept.append((dict(s), dict(line_stop), (sx, sy), k, s['d']))
        if k > 0: junction_ds.append(None)
    cum = along(poly)
    # junction centres: distance of the first point of each later part
    centers = [project_on(poly, cum, (poly[p[0]][0], poly[p[0]][1]))[0] for p in part_info[1:]]
    poly = relax([(x, y) for x, y, *_ in [(q[0], q[1]) for q in poly]] if False else [(q[0], q[1]) for q in poly], centers, half=420.0, iters=500) if centers else [(q[0], q[1]) for q in poly]
    poly = simplify(poly)
    cum = along(poly)
    ds = [project_on(poly, cum, xy)[0] for _, _, xy, _, _ in kept]
    ds[0] = 0.0; ds[-1] = cum[-1]
    for i in range(1, len(ds)):
        if ds[i] <= ds[i - 1]: ds[i] = ds[i - 1] + 1
    total = cum[-1]
    # rail height: ramp near each junction
    rz = [s['railZ'] for s, _, _, _, _ in kept]
    for i in range(1, len(kept)):
        if kept[i][3] != kept[i - 1][3]:
            for j in range(i, min(i + 4, len(kept))):
                gap = ds[j] - ds[j - 1]
                rz[j] = max(rz[j - 1] - .022 * gap, min(rz[j - 1] + .022 * gap, rz[j]))
    # zones
    zones = []
    for (start_i, t, da, db, lc, direction, a, b, moved), k in zip(part_info, range(len(part_info))):
        first_final = next(ds[n] for n, e in enumerate(kept) if e[3] == k) if k else 0.0
        if k:  # the junction stop was dropped; the part starts where the previous part ended
            first_final = ds[next(n for n, e in enumerate(kept) if e[3] == k) - 1]
        speed = None
        for zd, tunnel, kmh in t['zones']:
            if zd <= da: cur = (tunnel, kmh)
        entries = [[first_final, cur[0], cur[1]]]
        for zd, tunnel, kmh in t['zones']:
            if da < zd < db: entries.append([first_final + (zd - da), tunnel, kmh])
        tunnel_len = cfg['tunnel'][k]
        if tunnel_len:
            entries = [[first_final, 1, entries[0][2]]] + [e for e in entries[1:] if e[0] > first_final + tunnel_len]
            entries.insert(1, [first_final + tunnel_len, 0, entries[0][2]])
        zones.extend(entries)
    merged = []
    for z in sorted(zones, key=lambda e: e[0]):
        if merged and merged[-1][1] == z[1] and merged[-1][2] == z[2]: continue
        if merged and abs(merged[-1][0] - z[0]) < 1e-6: merged[-1] = z; continue
        merged.append([round(z[0], 2), z[1], z[2]])
    merged[0][0] = 0.0
    xy = [at([(p[0], p[1], c) for p, c in zip(poly, cum)], d) for d in ds]
    route_stops = [{**{k2: v for k2, v in rs.items() if k2 not in ('d', 'x', 'y')}, 'd': round(d, 2), 'x': round(x, 2), 'y': round(y, 2)}
                   for (_, rs, _, _, _), d, (x, y) in zip(kept, ds, xy)]
    def track(reverse):
        path = [[round(p[0], 2), round(p[1], 2), round(c, 2)] for p, c in zip(poly, cum)]
        path[-1][2] = round(total, 2)
        d2 = [round(d, 2) for d in ds]; d2[-1] = round(total, 2)
        order = list(range(len(kept)))
        zz = [list(z) for z in merged]; ww = []
        if reverse:
            path = [[x, y, round(total - c, 2)] for x, y, c in reversed(path)]
            d2 = [round(total - d, 2) for d in reversed(d2)]
            order.reverse()
            # zones are intervals: flip them
            ends = [z[0] for z in merged[1:]] + [total]
            zz = [[round(total - e, 2), z[1], z[2]] for z, e in zip(reversed(merged), reversed(ends))]
            zz[0][0] = 0.0
        out, prof = [], []
        for i, d in zip(order, d2):
            s = dict(kept[i][0]); s['d'] = d; s['i'] = i; s['railZ'] = round(rz[i], 2); s['railEstimate'] = round(rz[i], 2)
            if reverse: s['side'] = -s['side']
            out.append(s); prof.append([d, round(rz[i], 2), (s.get('span') or 200) / 2])
        return {'path': path, 'stops': out, 'zones': zz, 'water': [], 'profile': prof}
    return {'stops': route_stops, 'path': [[round(p[0], 2), round(p[1], 2), round(c, 2)] for p, c in zip(poly, cum)]}, [track(False), track(True)]

def main():
    rail = json.loads((ROOT / 'rail.json').read_text(encoding='utf-8'))
    courses = json.loads((ROOT / 'courses.json').read_text(encoding='utf-8'))
    for code, cfg in THROUGH.items():
        r, c = build(code, cfg, rail, courses)
        r['path'][-1][2] = c[0]['path'][-1][2]
        rail[code] = r; courses[code] = c
        print(code, len(r['stops']), 'stops', round(c[0]['path'][-1][2] / 1000, 1), 'km; zones', c[0]['zones'][:4])
    dump(ROOT / 'rail.json', rail); dump(ROOT / 'courses.json', courses)

if __name__ == '__main__':
    main()
