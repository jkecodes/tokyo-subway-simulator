"""Compile source-backed surface streets and complete building footprints.

Requires Python 3 and requests, mapbox-vector-tile, shapely>=2.
OpenFreeMap's OpenMapTiles zoom-14 snapshot retains road class, layer, brunnel,
and indoor tags (the existing low-detail city*.bin does not).
The default intentionally bounded release covers three representative corridors;
new ranges require a checked source budget, not a whole-country download.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import time

import mapbox_vector_tile
import requests
from shapely.geometry import LineString, box, shape
from shapely.ops import transform, unary_union

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = 'https://tiles.openfreemap.org/planet/20261214_190122_pt/{z}/{x}/{y}.pbf'
RANGES = {'SG': (0, 4893.04), 'DT': (8700, 11300), 'JV': (23000, 26500)}
ZOOM = 14
CELL = 256
BUFFER = 640
SCALE = 6378137 * math.cos(math.radians(35.68))
WORLD = 2 * math.pi * SCALE
OX = SCALE * (math.pi + math.radians(139.75))
OZ = SCALE * (math.pi - math.asinh(math.tan(math.radians(35.68))))
TILE = WORLD / (2 ** ZOOM)
WIDTHS = {'minor': 4.5, 'service': 3.2, 'track': 2.4, 'path': 1.5,
          'tertiary': 7, 'secondary': 9, 'primary': 11, 'trunk': 14,
          'motorway': 17, 'residential': 4.5, 'unclassified': 4.5}

def read_course():
    courses = json.loads((ROOT/'public/data/courses.json').read_text())
    paths = {}
    for route,(a,b) in RANGES.items():
        points = courses[route][0]['path']
        # d is the simulator's authoritative distance in the packaged path.
        def at(d):
            for p,q in zip(points,points[1:]):
                if p[2] <= d <= q[2]:
                    t=(d-p[2])/(q[2]-p[2]) if q[2]!=p[2] else 0
                    return tuple(p[k]+(q[k]-p[k])*t for k in range(2))
            return tuple(points[-1][:2])
        paths[route] = LineString([at(a),*(p[:2] for p in points if a<p[2]<b),at(b)])
    return paths

def pieces(g, kind):
    if g.is_empty: return
    if g.geom_type == kind:
        yield g
    elif hasattr(g,'geoms'):
        for item in g.geoms: yield from pieces(item,kind)

def cells(bounds, size, xoff=0,zoff=0):
    a,b,c,d=bounds
    for i in range(math.floor((a+xoff)/size),math.floor((c+xoff)/size)+1):
        for j in range(math.floor((b+zoff)/size),math.floor((d+zoff)/size)+1):
            yield i,j

def tile_box(i,j):
    return box(i*TILE-OX,j*TILE-OZ,(i+1)*TILE-OX,(j+1)*TILE-OZ)

def local(coords,i,j):
    return [round(p,2) for x,z in coords for p in (x-i*CELL,z-j*CELL)]

def road_width(props):
    if any(k in props and props[k] not in (None,'',0,'0',False) for k in ('brunnel','layer','indoor','level')): return
    klass=props.get('class')
    sub=props.get('subclass')
    if sub in ('steps','platform','corridor','elevator'): return
    return WIDTHS.get(klass)

def download(key,cache):
    i,j=key
    f=cache/f'{ZOOM}_{i}_{j}.pbf'
    if not f.exists():
        url=SNAPSHOT.format(z=ZOOM,x=i,y=j)
        for n in range(3):
            try:
                response=requests.get(url,headers={'User-Agent':'Tokyo subway simulator bounded static source extraction'},timeout=25)
                response.raise_for_status()
                f.write_bytes(response.content)
                break
            except requests.RequestException:
                if n==2:raise
                time.sleep(1+n*2)
    return key,f.read_bytes()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--cache',required=True,type=Path)
    parser.add_argument('--out',type=Path,default=ROOT/'public/data/streets')
    args=parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    args.out.mkdir(parents=True,exist_ok=True)
    paths=read_course()
    route_areas={route:p.buffer(BUFFER) for route,p in paths.items()}
    corridor=unary_union(list(route_areas.values()))
    selected=sorted((i,j) for i,j in cells(corridor.bounds,TILE,OX,OZ) if tile_box(i,j).intersects(corridor))
    if not selected or len(selected)>30: raise RuntimeError(f'Unexpected tile count: {len(selected)}')
    print('Source tiles:',len(selected),selected,flush=True)
    data=defaultdict(lambda:{'r':[],'b':[]})
    sources={}
    with ThreadPoolExecutor(max_workers=2) as pool:
      for (i,j),raw in pool.map(lambda key:download(key,args.cache),selected):
        sources[f'{ZOOM}/{i}/{j}']=hashlib.sha256(raw).hexdigest()
        core=tile_box(i,j)
        decoded=mapbox_vector_tile.decode(raw,default_options={'y_coord_down':True})
        for layername in ('transportation','building'):
          layer=decoded.get(layername,{})
          unit=TILE/layer.get('extent',4096)
          for feature in layer.get('features',[]):
            props=feature['properties']
            width=road_width(props) if layername=='transportation' else None
            if layername=='transportation' and width is None: continue
            if layername=='building' and (props.get('hide_3d') or props.get('render_min_height',0)!=0 or props.get('render_height',0)<0): continue
            g=shape(feature['geometry'])
            if not g.is_valid: continue
            geom=transform(lambda x,z:(x*unit+i*TILE-OX,z*unit+j*TILE-OZ),g)
            if not geom.is_valid or not geom.intersects(corridor):continue
            if layername=='transportation':
              # Source tile interiors are disjoint. Clipping prevents duplicate
              # tile-buffer copies; smaller runtime cells stream by locality.
              clipped=geom.intersection(core).intersection(corridor)
              for line in pieces(clipped,'LineString'):
                for a,b in cells(line.bounds,CELL):
                  cut=line.intersection(box(a*CELL,b*CELL,(a+1)*CELL,(b+1)*CELL))
                  for part in pieces(cut,'LineString'):
                    if part.length<0.3: continue
                    data[a,b]['r'].append([width,local(part.coords,a,b)])
            else:
              for p in pieces(geom,'Polygon'):
                # Reject fragments at original MVT tile edges rather than
                # inventing walls across an unknown missing polygon segment.
                if not core.contains(p) or p.area<5: continue
                if not p.intersects(corridor):continue
                center=p.centroid
                a,b=math.floor(center.x/CELL),math.floor(center.y/CELL)
                rings=[local(r.coords,a,b) for r in (p.exterior,*p.interiors)]
                if any(len(r)<8 for r in rings):continue
                # Preserve plausible source-derived OpenMapTiles heights but treat
                # them as cartographic estimates; no claim of surveyed height.
                h=props.get('render_height',0)
                h=round(float(h),2) if isinstance(h,(int,float)) and 1<=h<=600 else 0
                data[a,b]['b'].append([h,*rings])
        print('Processed',i,j,flush=True)
    keys=[]
    counts={'roads':0,'buildings':0,'cartographicHeight':0,'fallbackHeight':0}
    route_counts={}
    for (i,j),tile in sorted(data.items()):
        # Canonical records remove identical buffered or repeated features.
        for k in ('r','b'):
            unique={json.dumps(v,separators=(',',':')):v for v in tile[k]}
            tile[k]=[unique[key] for key in sorted(unique)]
        if not tile['r'] and not tile['b']:continue
        keys.append(f'{i},{j}')
        counts['roads']+=len(tile['r']);counts['buildings']+=len(tile['b'])
        counts['cartographicHeight']+=sum(row[0]>0 for row in tile['b']);counts['fallbackHeight']+=sum(row[0]==0 for row in tile['b'])
        (args.out/f'{i}_{j}.json').write_text(json.dumps(tile,separators=(',',':'))+'\n')
    for route,area in route_areas.items():
        near=[v for (i,j),v in data.items() if box(i*CELL,j*CELL,(i+1)*CELL,(j+1)*CELL).intersects(area)]
        route_counts[route]={'distanceRangeMeters':list(RANGES[route]),'tiles':len(near),'roadPieces':sum(len(v['r']) for v in near),'buildingFootprints':sum(len(v['b']) for v in near)}
    index={'version':1,'tileSize':CELL,'tiles':keys,'source':{'template':SNAPSHOT,'zoom':ZOOM,'attribution':'OpenFreeMap © OpenMapTiles; © OpenStreetMap contributors','license':'ODbL 1.0','osmCopyright':'https://www.openstreetmap.org/copyright','licenseUrl':'https://opendatacommons.org/licenses/odbl/1-0/','tilesSha256':sources},'corridorMeters':BUFFER,'heightNote':'Positive values are OpenMapTiles render_height cartographic estimates (1–600m); zero means runtime fallback. Not surveyed heights.','coverage':route_counts,'counts':counts}
    (args.out/'index.json').write_text(json.dumps(index,indent=2)+'\n')
    print(counts,route_counts,'runtime cells',len(keys),flush=True)

if __name__=='__main__': main()
