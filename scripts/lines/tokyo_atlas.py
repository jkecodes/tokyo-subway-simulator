"""Create the map-only Tokyo rail atlas. Requires Python 3.10+ and shapely 2.x.

Usage: python scripts/lines/tokyo_atlas.py N02-25_GML.zip N03-20250101_13_GML.zip
See docs/tokyo-rail-atlas.md. No imported/private project, API keys or network at runtime.
"""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import zipfile
from shapely import union_all
from shapely.geometry import box, shape
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[2]
N02_SHA = 'aaf76af133b2e771e538fabc4646d2e443dc1d5a67b221382a28d744e706cc9f'
N03_SHA = 'e73a70ca903c5a37daba66158ee5de7c48bb7cd7d45f31f7fa4a178c9456702f'
SCALE = 1_000_000
# N03 land polygons cut through Tokyo Bay canals (e.g. Oi Keibajo-mae station).
# These verified end-to-end Tokyo-only operators retain original N02 over-water
# tracks. See more precise attribution and operator/ward references in the docs.
BAY_LINES = {('東京モノレール','東京モノレール羽田空港線'),('ゆりかもめ','東京臨海新交通臨海線'),('東京臨海高速鉄道','臨海副都心線')}


def members(path, sha, suffix):
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f'Unexpected source archive (SHA-256): {path}')
    with zipfile.ZipFile(path) as archive:
        member, = [name for name in archive.namelist() if name.endswith(suffix)]
        return json.loads(archive.read(member))['features']


def parts(geom):
    if geom.geom_type == 'LineString':
        if geom.length > 0:
            yield geom
    elif geom.geom_type in ('GeometryCollection', 'MultiLineString'):
        for child in geom.geoms:
            yield from parts(child)


def packed(line):
    # A path always starts at an absolute JGD2011 lon/lat. Following pairs are deltas in microdegrees.
    out, old = [], None
    for x, y, *_ in line.coords:
        xy = (round(x*SCALE), round(y*SCALE))
        if xy == old:
            continue
        out.extend(xy if old is None else (xy[0] - old[0], xy[1] - old[1]))
        old = xy
    return out if len(out) >= 4 else None


def key(f):
    p = f['properties']
    return tuple(p['N02_' + i] for i in ('004', '003', '001', '002'))


def main(rail_zip, area_zip, dest):
    rail = members(rail_zip, N02_SHA, '/UTF-8/N02-25_RailroadSection.geojson')
    station = members(rail_zip, N02_SHA, '/UTF-8/N02-25_Station.geojson')
    areas = members(area_zip, N03_SHA, 'N03-20250101_13.geojson')
    assert all(f['properties']['N03_001'] == '東京都' for f in areas)
    boundary = union_all([shape(f['geometry']) for f in areas])
    inside = prep(boundary)
    by_line, by_stop = defaultdict(list), defaultdict(list)
    for f in rail:
        by_line[key(f)].append(f)
    for f in station:
        by_stop[key(f)].append(f)
    lines = []
    for k in sorted(by_line):
        geometries = [p for f in by_line[k] for p in parts(shape(f['geometry']))]
        # Avoid constructing artificial links between source parts even when they share a station.
        if not any(inside.intersects(g) for g in geometries):
            continue
        full, local = [], []
        for g in geometries:
            p = packed(g)
            if not p:
                continue
            idx = len(full)
            full.append(p)
            if k[:2] in BAY_LINES or inside.covers(g):
                local.append(idx)  # byte-for-byte same geometry as full
            elif inside.intersects(g):
                local.extend(v for s in parts(g.intersection(boundary)) if (v := packed(s)))
        if not local:  # a single isolated contact with the border is not a line inside Tokyo
            continue
        stops = []
        for f in by_stop[k]:
            g = shape(f['geometry'])
            # A representative point ON the longest mapped station section, not a vertex average.
            section = max(parts(g), key=lambda l:l.length)
            pt = section.interpolate(.5, normalized=True)
            p = f['properties']
            stops.append([p['N02_005c'], p['N02_005g'], p['N02_005'],
                          round(pt.x*SCALE), round(pt.y*SCALE), int(k[:2] in BAY_LINES or inside.intersects(g))])
        lines.append(dict(operator=k[0], name=k[1], railClass=k[2], operatorClass=k[3],
                          paths=full, tokyo=local, stations=sorted(stops)))
    # Confirm every in-prefecture station was accounted for (including projects on the boundary).
    known = {(l['operator'],l['name'],l['railClass'],l['operatorClass']) for l in lines}
    unresolved = [dict(operator=key(f)[0], line=key(f)[1], station=f['properties']['N02_005'],
                       id=f['properties']['N02_005c']) for f in station
                  if key(f) not in known and inside.intersects(shape(f['geometry']))]
    totals = dict(operators=len({l['operator'] for l in lines}), legalLineRecords=len(lines),
                  tokyoStationRecords=sum(s[5] for l in lines for s in l['stations']),
                  tokyoStationGroups=len({s[1] for l in lines for s in l['stations'] if s[5]}),
                  fullStationRecords=sum(len(l['stations']) for l in lines),
                  fullPathParts=sum(len(l['paths']) for l in lines), tokyoPathParts=sum(len(l['tokyo']) for l in lines))
    common = dict(schema=1, asOf='2025-12-31', boundaryAsOf='2025-01-01', totals=totals,
                  unmatchedLocalStations=unresolved, scale=SCALE)
    dataset = dict(**common, lines=lines)
    dest.mkdir(parents=True,exist_ok=True)
    # Only contextual outlines close to this Tokyo railway network (not national map tiles).
    # Metropolitan islands without rail are deliberately not included in the map view.
    local_points = [(s[3]/SCALE,s[4]/SCALE) for l in lines for s in l['stations'] if s[5]]
    nearby = box(min(x for x,y in local_points)-.15,min(y for x,y in local_points)-.15,
                 max(x for x,y in local_points)+.15,max(y for x,y in local_points)+.15)
    outline = [packed(ring) for poly in boundary.geoms if nearby.intersects(poly) and poly.area>.0001
               for ring in [poly.simplify(.0005,preserve_topology=True).exterior]]
    (dest/'tokyo-outline.json').write_text(json.dumps(outline,separators=(',',':'))+'\n')
    raw = json.dumps(dataset,ensure_ascii=False,separators=(',',':')).encode()
    (dest/'network.bin').write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    crosswalk = json.loads((Path(__file__).with_name('atlas-crosswalk.json')).read_text())
    inventory = [dict(simulatorRelatedServiceCodes=crosswalk.get(l['operator'],{}).get(l['name'],[]),operator=l['operator'],name=l['name'],railClass=l['railClass'],operatorClass=l['operatorClass'],
                      tokyoStations=sum(s[5] for s in l['stations']),fullStations=len(l['stations']),
                      tokyoParts=len(l['tokyo']),fullParts=len(l['paths'])) for l in lines]
    (dest/'inventory.json').write_text(json.dumps(dict(**common,lines=inventory),ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(totals), 'Unmatched stations:', unresolved)


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('rail',type=Path); p.add_argument('area',type=Path)
    p.add_argument('--out',type=Path,default=ROOT/'public/data/rail-atlas')
    a=p.parse_args(); main(a.rail,a.area,a.out)
