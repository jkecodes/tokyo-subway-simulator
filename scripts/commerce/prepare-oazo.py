"""Rebuild the limited OAZO public walking footprint. Python 3, GDAL/GEOS.
Usage: python3 scripts/commerce/prepare-oazo.py /path/to/snapshot/geojson
MLIT Tokyo indoor open data (R2); attribution/source/version in docs/stations/oazo-coredo.md.
Only mapped public passage polygons and the matching public stair landing are eligible;
shops, back offices, paid station interiors and former Tokio Marine route are excluded.
"""
import json,sys,pathlib,math
from osgeo import ogr
folder=pathlib.Path(sys.argv[1]); here=pathlib.Path(__file__).resolve().parents[2]
frames={'MaruTokyo_B1':{40,41,31},'OAZO_B1':{35,36,38,40,41,42,43,44,45,46,48,49,50},'Tozai_B2':{17,45}}
def loc(ll):return ((ll[0]-139.7640)*90500,(35.6849-ll[1])*111000)
def poly(rings):
 g=ogr.Geometry(ogr.wkbPolygon)
 for points in rings:
  r=ogr.Geometry(ogr.wkbLinearRing)
  for x,z in points:r.AddPoint_2D(x,z)
  r.CloseRings();g.AddGeometry(r)
 return g
all=ogr.Geometry(ogr.wkbMultiPolygon)
for slug,entries in frames.items():
 for i,f in enumerate(json.loads((folder/(slug+'_Space.3d.geojson')).read_text())['features']):
  if i not in entries:continue
  assert f['properties']['category'] in ('B029','B021')
  assert f['properties']['restricted']=='2' and f['properties']['nonpublic']=='2'
  all.AddGeometry(poly([[loc(p) for p in ring] for ring in f['geometry']['coordinates']]))
# Public-route control points identified on the MLIT polygons (model metres, +z south).
# Endpoints represent the unpaid approaches, not positions of live ticket readers.
way=[[76,258],[83,235],[91,227],[103,227],[114,227],[126,223],[130,210],
 [132,208],[189,223],[197,219],[211,179],[220,150],[227,143],[240,86],[242,76],
 [241,71],[244,64],[247,54],[251,45],[264,49]]
g=ogr.Geometry(ogr.wkbLineString)
for x,z in way:g.AddPoint_2D(x,z)
foot=all.UnionCascaded().Intersection(g.Buffer(9)).Buffer(.10,3).SimplifyPreserveTopology(.075)
parts=list(foot) if foot.GetGeometryName()=='MULTIPOLYGON' else [foot]
out=[[[[round(x,2),round(y,2)] for x,y,*_ in ring.GetPoints()] for ring in p] for p in sorted(parts,key=lambda x:-x.GetArea()) if p.GetArea()>5]
print('patches=',len(out),'areas=',[round(p.GetArea()) for p in parts if p.GetArea()>5])
# Trace and collision both use this geometry; retain disconnected public boundaries as solid.
# Find a continuous collision-safe route instead of pretending the approximate guide goes
# through a wall. Cost favours clearance from shop fronts / corridor edges. At 0.25 m.
from PIL import Image,ImageDraw
from scipy.ndimage import distance_transform_edt
import numpy as np,heapq
S=4
im=Image.new('L',(int(285*S),int(270*S)),0);dr=ImageDraw.Draw(im)
for rings in out:
 for k,ring in enumerate(rings):dr.polygon([(round(x*S),round(z*S)) for x,z in ring],fill=0 if k else 1)
clear=distance_transform_edt(np.array(im))/S
def pick(p):
 x,z=[round(t*S) for t in p]; ys,xs=np.where(clear[max(0,z-6*S):z+6*S+1,max(0,x-6*S):x+6*S+1]>.62)
 assert len(ys),p
 ix=np.argmin((xs-6*S)**2+(ys-6*S)**2)
 return (int(xs[ix])+x-6*S,int(ys[ix])+z-6*S)
def route(a,b):
 pq=[(0,a)];prev={};dist={a:0}
 while pq:
  cost,u=heapq.heappop(pq)
  if u==b:break
  if cost!=dist[u]:continue
  x,z=u
  for dx,dz in [(0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(-1,1),(1,-1)]:
   n=(x+dx,z+dz); margin=clear[n[1],n[0]]
   if margin<.52:continue
   c=cost+math.hypot(dx,dz)*(1+1.9/max(.3,margin)**2)
   if c<dist.get(n,1e12):dist[n]=c;prev[n]=u;heapq.heappush(pq,(c,n))
 assert b in prev,(a,b)
 u=b;xs=[u]
 while u!=a:u=prev[u];xs.append(u)
 return xs[::-1]
points=[pick(p) for p in way]
walk=[]
for a,b in zip(points,points[1:]):walk.extend(route(a,b)[:-1])
walk.append(points[-1])
# simplify within 12 cm, then verify against the earlier guard radius in game tests
path=ogr.Geometry(ogr.wkbLineString)
for x,z in walk:path.AddPoint_2D(x/S,z/S)
way=[[x,z] for x,z,*_ in path.Simplify(.12).GetPoints()]
print('route metres',path.Length(),'knots',len(way))
dst=here/'src/commerce/oazo-footprint.ts'
dst.write_text('// Generated from MLIT R2 public corridor polygons; see prepare-oazo.py and docs/stations/oazo-coredo.md.\nexport const oazoFloor:number[][][][]='+json.dumps(out,separators=(',',':'))+'\nexport const oazoGuide:number[][]='+json.dumps(way,separators=(',',':'))+'\n')
