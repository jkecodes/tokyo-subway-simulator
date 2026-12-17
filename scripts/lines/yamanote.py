"""Yamanote loop geometry from MLIT N02 (CC BY 4.0), single track, with chord fallback.

Usage: python -X utf8 yamanote.py <N02 UTF-8 folder> <out.json>
Stops are in 内回り (inner loop) order starting and ending at Tokyo, so the loop is a linear line
like the Oedo line. Output: stop points projected onto one stitched polyline, with metres along it.
"""
import json, math, sys
from pathlib import Path
import n02

NAMES = ('東京 神田 秋葉原 御徒町 上野 鶯谷 日暮里 西日暮里 田端 駒込 巣鴨 大塚 池袋 目白 高田馬場 新大久保 新宿 代々木 '
         '原宿 渋谷 恵比寿 目黒 五反田 大崎 品川 高輪ゲートウェイ 田町 浜松町 新橋 有楽町 東京').split()
EN = ('Tokyo Kanda Akihabara Okachimachi Ueno Uguisudani Nippori Nishi-nippori Tabata Komagome Sugamo Otsuka Ikebukuro '
      'Mejiro Takadanobaba Shin-okubo Shinjuku Yoyogi Harajuku Shibuya Ebisu Meguro Gotanda Osaki Shinagawa '
      'Takanawa-gateway Tamachi Hamamatsucho Shimbashi Yurakucho Tokyo').split()
NUMBER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 1]
HOPS = {  # legal line(s) to route along for the hop that starts at index i
    **{i: {'東北線'} for i in range(0, 0)},
}
def lines_for(i):
    a = NAMES[i]
    if i == 0: return {'東北線', '中央線'}          # Tokyo -> Kanda
    if i <= 7: return {'東北線'}                     # Kanda .. Nishi-nippori -> Tabata
    if i <= 24: return {'山手線'}                    # Tabata .. Osaki -> Shinagawa
    return {'東海道線'}                              # Shinagawa .. Yurakucho -> Tokyo

def build(folder):
    st, sec = n02.load(folder)
    box = (139.68, 35.60, 139.80, 35.76)
    def graph(ls):
        g = n02.Graph()
        for f in sec:
            p = f['properties']
            if p['N02_004'] != '東日本旅客鉄道' or p['N02_003'] not in ls: continue
            geo = f['geometry']; parts = geo['coordinates'] if geo['type'] == 'MultiLineString' else [geo['coordinates']]
            for part in parts:
                if any(box[0] <= x <= box[2] and box[1] <= y <= box[3] for x, y in part): g.add(part)
        g.weld(6.0)
        return g
    def pt(n, ls):
        for pref in (ls, {'山手線', '東北線', '東海道線', '中央線'}):
            for f in st:
                p = f['properties']
                if p['N02_004'] == '東日本旅客鉄道' and p['N02_005'] == n and p['N02_003'] in pref:
                    g = f['geometry']; pts = g['coordinates'] if g['type'] == 'LineString' else g['coordinates'][0]
                    return n02.project(sum(c[0] for c in pts) / len(pts), sum(c[1] for c in pts) / len(pts))
    poly = []; notes = []
    cache = {}
    pts = []
    for i in range(len(NAMES)):
        pts.append(pt(NAMES[i], lines_for(min(i, len(NAMES) - 2))))
    for i in range(len(NAMES) - 1):
        ls = frozenset(lines_for(i))
        g = cache.get(ls) or cache.setdefault(ls, graph(ls))
        a, b = pts[i], pts[i + 1]
        chord = math.dist(a, b)
        na, _ = g.nearest(a); nb, _ = g.nearest(b)
        path = g.path(na, nb) if na != nb else None
        L = sum(math.dist(p, q) for p, q in zip(path, path[1:])) if path else None
        if path is None or L > chord * 1.6 + 250 or L < chord * .75:
            notes.append(f'{NAMES[i]}->{NAMES[i+1]}: chord {chord:.0f} m (path {None if L is None else round(L)})')
            path = [a, b]
        poly.extend(path if not poly else path[1:])
    return smooth(poly), pts, notes

def smooth(poly, rounds=4):
    """Chaikin corner cutting. Chords between stations meet the real track at an angle; this turns those
    kinks into gentle curves so a 220 m train does not bend at a platform. Ends stay fixed."""
    # Drop near-duplicate vertices first so a corner is not cut twice.
    pts = [poly[0]]
    for p in poly[1:]:
        if math.dist(p, pts[-1]) > 2.0: pts.append(p)
    for _ in range(rounds):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            out.append((.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]))
            out.append((.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]))
        out.append(pts[-1])
        pts = out
    # Even spacing keeps the data small and the grade/curvature sampling regular.
    cum = [0.0]
    for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + math.dist(a, b))
    step = 30.0; n = max(2, round(cum[-1] / step)); out = []; k = 0
    for i in range(n + 1):
        d = cum[-1] * i / n
        while k < len(cum) - 2 and cum[k + 1] < d: k += 1
        t = (d - cum[k]) / max(1e-9, cum[k + 1] - cum[k])
        out.append((pts[k][0] + t * (pts[k + 1][0] - pts[k][0]), pts[k][1] + t * (pts[k + 1][1] - pts[k][1])))
    return out

def along(poly):
    cum = [0.0]
    for a, b in zip(poly, poly[1:]): cum.append(cum[-1] + math.dist(a, b))
    return cum

def project_on(poly, cum, p):
    """Distance along the polyline of the point closest to p, and how far p is from the line."""
    best, bd, bo = 1e18, 0.0, 0.0
    for k in range(len(poly) - 1):
        ax, ay = poly[k]; bx, by = poly[k + 1]
        dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
        t = 0 if L2 == 0 else max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2))
        q = (ax + t * dx, ay + t * dy); d = math.dist(p, q)
        if d < best: best, bd, bo = d, cum[k] + t * math.sqrt(L2), d
    return bd, bo

if __name__ == '__main__':
    poly, pts, notes = build(sys.argv[1])
    cum = along(poly)
    stops = []; offs = []; floor = 0.0
    for p in pts:
        # keep the order along the loop: search only ahead of the previous stop
        d, o = project_on(poly, cum, p)
        stops.append(d); offs.append(o)
    stops[-1] = cum[-1]          # the loop closes at Tokyo again
    out = {'polyline': poly, 'cum': cum, 'stops': stops, 'offsets': offs, 'notes': notes}
    Path(sys.argv[2]).write_text(json.dumps(out), encoding='utf-8')
    print('total', round(cum[-1]), 'm; hops', [round(b - a) for a, b in zip(stops, stops[1:])])
    print('station offsets m', [round(o) for o in offs])
    print('\n'.join(notes))
