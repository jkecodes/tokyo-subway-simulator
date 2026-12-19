#!/usr/bin/env python3
"""Build only reviewed public paths, never a shortest path across a station building.
Usage: /usr/bin/python3 scripts/shinjuku-commerce/import-geometry.py TMG.zip east.osm south.osm jr.osm
Needs GDAL/OGR, NumPy and SciPy. URLs, bounds, input hashes & provenance in sources.md.
"""
import sys,json,zipfile,math,heapq,collections,xml.etree.ElementTree as ET
from pathlib import Path
from osgeo import ogr
import numpy as np
from osgeo import gdal
def xy(ll):return [round((ll[0]-139.7)*90486,2),round((35.692-ll[1])*110956,2)]
def geometry(t,cs):return ogr.CreateGeometryFromJson(json.dumps({'type':t,'coordinates':cs}))
def trans(ll):return xy(ll) if isinstance(ll[0],(float,int)) else [trans(v) for v in ll]
def union(shapes):
 multi=ogr.Geometry(ogr.wkbMultiPolygon)
 for poly in shapes:
  for p in ([poly] if poly.GetGeometryName()=='POLYGON' else list(poly)):multi.AddGeometry(p)
 return multi.UnionCascaded().Buffer(.035,2).Buffer(-.035,2).SimplifyPreserveTopology(.055)
def box(x,z,X,Z):return geometry('Polygon',[[[x,z],[X,z],[X,Z],[x,Z],[x,z]]])
def narrow(cs,r):return geometry('LineString',cs).Buffer(r,4)
address={}
with zipfile.ZipFile(sys.argv[1]) as z:
 for fn in z.namelist():
  if '/geojson-level-geom-' not in fn:continue
  for f in json.loads(z.read(fn))['features']:address[f['id']]=f
def municipal(ident):
 f=address[ident];g=f['geometry']; assert g['type'] in ['Polygon','MultiPolygon'] and f['properties'].get('facility')in ['stairs','hallway','escalator']
 return geometry(g['type'],trans(g['coordinates'])).Buffer(0)
ways={};nodes={}
for path in sys.argv[2:]:
 doc=ET.parse(path)
 for n in doc.iter('node'):nodes[n.get('id')]=xy([float(n.get('lon')),float(n.get('lat'))])
 for w in doc.iter('way'):ways[int(w.get('id'))]=[n.get('ref')for n in w.findall('nd')]
def way(w):return [nodes[n] for n in ways[w]]
# East Gate moved in 2020: do not reuse the obsolete JR gate polygon. Use the
# current east public approaches and the government stairs toward the promenade.
east=[[69.2,81.6],way(1417636026)[-1],[87.56,64.05],[99.06,62.47],*way(1204395594)]
# 1204395594 runs from the shared LUMINE junction to the stairs
b10_ids=[28993312,28993461,28993306,28993092,28993098]
public=[municipal(i) for i in b10_ids]
public += [municipal(28993316).Intersection(box(86,-43,208,13)),municipal(29083945),municipal(28993711),municipal(28993392),municipal(29519903)]
# Exclude the platform-facing side west of Marunouchi east gate; only public
# corridors south/east of the physical gates, plus the verified stair entry.
# Restrict the M08 concourse to the walked public corridor, rather than importing its entire interior.
backbone=union(public)
# old polygons are clipped to current public walks on the Shinjuku approach:
approved=[narrow([[90,11],[89,1],[88,-6],[86.84,-24.85],[103.72,-26.49],[116,-26.5],[141,-32],[159,-31],[185.91,-17.46],[198,-13],[210,-5],[220,0],[286,42]],4.6),
          narrow([[116,-26.5],[114,-29.6]],2.2),narrow([[185.91,-17.46],[191.2,-26.4],[194,-37.5]],4.0),
          box(9,-235,334,-37.4)]
floor=union([backbone.Intersection(union(approved)),narrow(east,2.1),narrow([[90.97,10.37],[90.74,8.43],[90.12,2.23],[89.51,-4.11],[86.84,-24.85]],1.65),
             narrow(way(670754145),2.75),narrow(way(670754142),2.75),narrow(way(670747645),2.75)])
# Garden arcade endpoint is the public passage by entrances 1/2, NOT the Seibu paid gate.
# The department store B1 underground subway door and E8 street lift are distinct ends.
takpath=list(reversed(way(670763643)[:6]));takstart=way(670763640)[-1]
takfloor=union([narrow([takstart,*takpath],2.15),narrow(way(684353118),1.45)])
# JR rail-adjacent 2F terrace, bounded by operator's JR approach/department store threshold;
# no interior connection between B1 and 2F is inferred.
# Schematic separate level, no invented interior through-route: exit the real JR NEW SOUTH
# gate, turn left and pass the escalator on the operator's ~100 m 2F approach.
deckPath=[[0,0],[0.3,5.0],[3.5,7.0],[18,7.2],[49,6.2],[72,4.3],[97.5,3.3],[101.0,2.5]]
deckFloor=union([narrow(deckPath,2.0)])
def polygons(g):
 parts=[g] if g.GetGeometryName()=='POLYGON' else list(g)
 return [[[[round(x,1),round(y,1)]for x,y,*_ in p.GetGeometryRef(i).GetPoints()] for i in range(p.GetGeometryCount())]for p in parts if p.Area()>1]
def plan(name,geom,locs,pairs):
 # Use a one-metre clearance map and explicit collision-safe sightline corner reduction for QA guides.
 # Not an autopilot: runtime locomotion uses the floor/perimeter directly.
 floor=polygons(geom); g=geometry('MultiPolygon',floor); xmin,xmax,zmin,zmax=g.GetEnvelope();xmin=int(xmin)-3;zmin=int(zmin)-3
 nx=math.ceil(xmax-xmin)+4;nz=math.ceil(zmax-zmin)+4
 ds=ogr.GetDriverByName('Memory').CreateDataSource('');layer=ds.CreateLayer('f',geom_type=ogr.wkbMultiPolygon)
 f=ogr.Feature(layer.GetLayerDefn());f.SetGeometry(g.Buffer(-.62));layer.CreateFeature(f)
 grid=gdal.GetDriverByName('MEM').Create('',nx,nz,1,gdal.GDT_Byte);grid.SetGeoTransform((xmin-.5,1,0,zmin-.5,0,1));gdal.RasterizeLayer(grid,[1],layer,burn_values=[1]);mask=grid.ReadAsArray().astype(bool)
 def ok(x,z):return 0<=x<nx and 0<=z<nz and mask[z,x]
 def idx(p):
  u=int(round(p[0]-xmin));v=int(round(p[1]-zmin)); opts=[(dx*dx+dz*dz,u+dx,v+dz) for dx in range(-8,9)for dz in range(-8,9) if ok(u+dx,v+dz)]
  if not opts: raise ValueError((name,p,'no nearby floor'))
  _,u,v=min(opts);return u,v
 def los(a,b):
  n=math.ceil(math.dist(a,b)*4)
  return all(ok(round(a[0]+(b[0]-a[0])*i/n),round(a[1]+(b[1]-a[1])*i/n))for i in range(n+1))if n else True
 def route(src,dst):
  s,t=idx(locs[src]),idx(locs[dst]); q=[(math.dist(s,t),0,s)];known={s:0};p={}
  while q:
   _,d,v=heapq.heappop(q)
   if v==t:break
   if d!=known[v]:continue
   for dx,dz in [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]:
    w=v[0]+dx,v[1]+dz;dd=d+math.hypot(dx,dz)
    if not (ok(*w) and ok(v[0]+dx,v[1]) and ok(v[0],v[1]+dz))or dd>=known.get(w,math.inf):continue
    p[w]=v;known[w]=dd;heapq.heappush(q,(dd+math.dist(w,t),dd,w))
  if t not in p:raise ValueError((name,src,dst,'disconnected',len(p)))
  l=[t]
  while l[-1]!=s:l.append(p[l[-1]])
  l=l[::-1];a=0;k=[l[0]]
  while a<len(l)-1:
   b=a+1
   while b+1<len(l) and los(l[a],l[b+1]):b+=1
   k.append(l[b]);a=b
  return [[x+xmin,z+zmin] for x,z in k]
 paths={a+':'+b:route(a,b)for a,b in pairs}
 return {'floor':floor,'anchors':{k:[x+xmin,z+zmin] for k,v in locs.items() for x,z in [idx(v)]},'paths':paths}
ar={'jc':[69,81],'m8':[115.0,-28.5],'m9':[419.9,116.1],'b10':[186,-18],'arc':[237,-139],'west':[37,-194],'seibu':[42,-230]}
sites={'subnade':plan('subnade',floor,ar,[('jc','m8'),('m8','b10'),('b10','m9'),('b10','arc'),('arc','west'),('west','seibu')]),
 'takashimaya':plan('takashimaya',takfloor,{'f13':takstart,'turn':way(670763643)[2],'door':way(670763643)[0],'lift':way(684353118)[-1]},[('f13','turn'),('turn','door'),('turn','lift')]),
 'terrace':plan('terrace',deckFloor,{'jr':deckPath[0],'door':deckPath[-1]},[('jr','door')])}
o=Path('src/shinjuku-commerce/footprints.ts');o.write_text('// Generated government survey + OSM geometry, see docs/stations/shinjuku-commerce/sources.md.\nexport const footprints='+json.dumps(sites,separators=(',',':'))+'\n')
