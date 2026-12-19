"""Rebuild Tokyo International Forum Exit 4 → Yurakucho D5 public concourse.
Requires /usr/bin/python3, GDAL, SciPy and Pillow; input MLIT R2 GeoJSON at pinned revision in documentation.
Pedestrian control points in local metres (+z south), never a claim of surveyed gate positions.
"""
import json,sys,pathlib,math
from osgeo import ogr
folder=pathlib.Path(sys.argv[1]); here=pathlib.Path(__file__).resolve().parents[2]
frames={'JRTokyoSta_B1':{5,326},'FORUM_B1':{39,41,44,45,46},'Yurakucho_B1':{31,33,34}}
def loc(ll):return ((ll[0]-139.7627)*90500,(35.67828-ll[1])*111000)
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
way=[[157,70],[145,70],[138,70],[138,78],[136,84],[133,94],[129,108],[99,102],[94,103],[87,132],[79,159],[68,195],[59,222],[52,244],[48,256],[49,265],[47,270],[44,274],[44,282],[61,288]]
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
im=Image.new('L',(int(285*S),int(340*S)),0);dr=ImageDraw.Draw(im)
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
dst=here/'src/commerce/links/forum-floor.ts'
dst.write_text('// Generated from MLIT R2 public corridor polygons; see scripts/shiodome-forum/prepare-forum.py and docs/stations/shiodome-forum.md.\nexport const forumFloor:number[][][][]='+json.dumps(out,separators=(',',':'))+'\nexport const forumGuide:number[][]='+json.dumps(way,separators=(',',':'))+'\n')
