"""Build route geometry from the National Land Numerical Information railway data (N02).

Source: Ministry of Land, Infrastructure, Transport and Tourism, "Railway Data" N02-25, CC BY 4.0.
https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html

N02 stores one centre line per legal line and no station order or numbering. A route such as the
Yamanote loop is therefore stitched from several legal lines (Tokaido, Yamanote and Tohoku). Station
order and numbers are supplied by the route definitions, not by N02.

Coordinates follow the project's convention: local Mercator metres centred on 139.75 E, 35.68 N,
x east, y south.
"""
import heapq
import json
import math
import sys
from pathlib import Path

ORIGIN_LON, ORIGIN_LAT = 139.75, 35.68
R = 6378137.0


def project(lon, lat):
    x = math.radians(lon - ORIGIN_LON) * R
    y = -(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
          - math.log(math.tan(math.pi / 4 + math.radians(ORIGIN_LAT) / 2))) * R
    # Mercator stretches distances; scale back to ground metres at this latitude.
    k = math.cos(math.radians(ORIGIN_LAT))
    return x * k, y * k


def load(folder):
    folder = Path(folder)
    stations = json.loads((folder / 'N02-25_Station.geojson').read_text(encoding='utf-8'))['features']
    sections = json.loads((folder / 'N02-25_RailroadSection.geojson').read_text(encoding='utf-8'))['features']
    return stations, sections


def segments_of(sections, operator, line_name, box=None):
    """LineString coordinate lists for one legal line, optionally limited to a lon/lat box."""
    out = []
    for f in sections:
        p = f['properties']
        if p['N02_004'] != operator or p['N02_003'] != line_name:
            continue
        coords = f['geometry']['coordinates']
        if f['geometry']['type'] == 'MultiLineString':
            parts = coords
        else:
            parts = [coords]
        for part in parts:
            if box is not None:
                lon0, lat0, lon1, lat1 = box
                if not any(lon0 <= c[0] <= lon1 and lat0 <= c[1] <= lat1 for c in part):
                    continue
            out.append(part)
    return out


def station_point(stations, operator, line_name, name):
    """Centre of the first matching station platform, projected to metres."""
    for f in stations:
        p = f['properties']
        if p['N02_004'] == operator and p['N02_003'] == line_name and p['N02_005'] == name:
            g = f['geometry']
            pts = g['coordinates'] if g['type'] == 'LineString' else g['coordinates'][0]
            lon = sum(c[0] for c in pts) / len(pts)
            lat = sum(c[1] for c in pts) / len(pts)
            return project(lon, lat)
    return None


class Graph:
    def __init__(self):
        self.nodes = {}
        self.xy = []
        self.edges = []

    def node(self, xy):
        key = (round(xy[0], 1), round(xy[1], 1))
        if key not in self.nodes:
            self.nodes[key] = len(self.xy)
            self.xy.append(xy)
            self.edges.append([])
        return self.nodes[key]

    def add(self, coords):
        pts = [project(c[0], c[1]) for c in coords]
        for a, b in zip(pts, pts[1:]):
            i, j = self.node(a), self.node(b)
            if i == j:
                continue
            w = math.dist(a, b)
            self.edges[i].append((j, w))
            self.edges[j].append((i, w))

    def weld(self, tolerance=6.0):
        """Join nodes of different legal lines that meet within `tolerance` metres."""
        n = len(self.xy)
        for i in range(n):
            xi, yi = self.xy[i]
            for j in range(i + 1, n):
                d = math.hypot(self.xy[j][0] - xi, self.xy[j][1] - yi)
                if d <= tolerance and all(k != j for k, _ in self.edges[i]):
                    self.edges[i].append((j, d))
                    self.edges[j].append((i, d))

    def nearest(self, xy):
        best, bi = 1e18, -1
        for i, p in enumerate(self.xy):
            d = (p[0] - xy[0]) ** 2 + (p[1] - xy[1]) ** 2
            if d < best:
                best, bi = d, i
        return bi, math.sqrt(best)

    def path(self, a, b):
        dist = {a: 0.0}
        prev = {}
        queue = [(0.0, a)]
        while queue:
            d, i = heapq.heappop(queue)
            if i == b:
                break
            if d > dist.get(i, 1e18):
                continue
            for j, w in self.edges[i]:
                nd = d + w
                if nd < dist.get(j, 1e18):
                    dist[j] = nd
                    prev[j] = i
                    heapq.heappush(queue, (nd, j))
        if b not in dist:
            return None
        out = [b]
        while out[-1] != a:
            out.append(prev[out[-1]])
        return [self.xy[i] for i in reversed(out)]


def route_polyline(graph, stops_xy):
    """Follow the graph from stop to stop. Returns the polyline and each stop's distance along it."""
    line = []
    chain = []
    for k, xy in enumerate(stops_xy):
        node, off = graph.nearest(xy)
        chain.append((node, off))
    for (a, _), (b, _) in zip(chain, chain[1:]):
        seg = graph.path(a, b) if a != b else [graph.xy[a]]
        if seg is None:
            raise RuntimeError('no rail path between consecutive stops')
        line.extend(seg if not line else seg[1:])
    return line, chain


def resample(points, step=25.0):
    """Evenly spaced points; the original corners are kept where they are sharper than the step."""
    cum = [0.0]
    for a, b in zip(points, points[1:]):
        cum.append(cum[-1] + math.dist(a, b))
    return cum


if __name__ == '__main__':
    print('library module; see build_lines.py', file=sys.stderr)
