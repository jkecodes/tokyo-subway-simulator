#!/usr/bin/env python3
"""Rebuild Busta public circulation from Tokyo CC BY indoor data: python3 prepare.py Shinjuku.zip . Requires GDAL + SciPy."""
import json, math, heapq, zipfile, sys
from pathlib import Path
from osgeo import ogr
z=zipfile.ZipFile(sys.argv[1]); orig=(139.7008326,35.6884574)
def xy(c):return [round((c[0]-orig[0])*90486,3),round((orig[1]-c[1])*110956,3)]
def convert(v):return xy(v) if isinstance(v[0],(int,float)) else [convert(a) for a in v]
def geom(kind,xy):return ogr.CreateGeometryFromJson(json.dumps(dict(type=kind,coordinates=xy)))
def rect(x,y,X,Y):return geom('Polygon',[[[x,y],[X,y],[X,Y],[x,Y],[x,y]]])
def point(a):return geom('Point',a)
def halo(points,r):return geom('LineString',points).Buffer(r,3)
def union(shapes):
 m=ogr.Geometry(ogr.wkbMultiPolygon)
 for g in shapes:
  for p in ([g] if g.GetGeometryName()=='POLYGON' else list(g)):m.AddGeometry(p)
 return m.UnionCascaded().Buffer(.035,2).Buffer(-.035,2)
def parts(g):return [g] if g.GetGeometryName()=='POLYGON' else [p for p in g if p.GetGeometryName()=='POLYGON']
def build(level,ids,clip,anchors,pairs):
 fs=json.loads(z.read(next(f for f in z.namelist() if f'/geojson-level-geom-{level}.' in f)))['features']
 def feature(f):return geom(f['geometry']['type'],convert(f['geometry']['coordinates'])).Buffer(0)
 walk=union([feature(f) for f in fs if f['id'] in ids]).Intersection(clip)
 obstacle=[feature(f) for f in fs if f['geometry']['type']=='Polygon' and f['properties'].get('facility') in ('elevator','inaccessiblespace','inaccessible space','stairs','unit','bathroom','escalator','wall','floor opening')]
 if obstacle:walk=walk.Difference(union(obstacle))
 walk=walk.SimplifyPreserveTopology(.055).Buffer(0)
 # Keep only the continuous public surface. Other floors, traffic lanes and
 # tenant rooms are never made walkable from a cross-level convex hull.
 g=max(parts(walk),key=lambda v:v.Area()).Clone()
 floor=[[[[round(x-9,2),round(y-7,2)] for x,y,*_ in g.GetGeometryRef(j).GetPoints()]for j in range(g.GetGeometryCount())]]
 g=geom('MultiPolygon',floor).Buffer(-.43,4)
 x,X,y,Y=g.GetEnvelope();mask=set()
 for u in range(math.floor(x),math.ceil(X)+1):
  for v in range(math.floor(y),math.ceil(Y)+1):
   if g.Contains(point([u,v])):mask.add((u,v))
 nearest=lambda p:min(mask,key=lambda n:(math.dist(n,p),n)); keyed={n:nearest([p[0]-9,p[1]-7])for n,p in anchors.items()}
 for n,(x,y) in anchors.items():
  d=math.dist([x-9,y-7],keyed[n]);assert d<4,(level,n,keyed[n],d)
 def route(a,b):
  s,t=keyed[a],keyed[b];queue=[(0,0,s)];prev={};best={s:0}
  while queue:
   _,d,k=heapq.heappop(queue)
   if k==t:break
   if d!=best[k]:continue
   for u,v in [(1,0),(-1,0),(0,1),(0,-1),(-1,-1),(-1,1),(1,-1),(1,1)]:
    n=k[0]+u,k[1]+v; dd=d+math.hypot(u,v)
    if n in mask and (k[0]+u,k[1])in mask and(k[0],k[1]+v)in mask and dd<best.get(n,1e5):
     prev[n]=k;best[n]=dd;heapq.heappush(queue,(dd+math.dist(n,t),dd,n))
  assert t in prev,(level,a,b,s,t,len(best))
  r=[t]
  while r[-1]!=s:r.append(prev[r[-1]])
  r.reverse();p=0;out=[s]
  while p<len(r)-1:
   q=p+1
   while q<len(r)-1 and g.Contains(geom('LineString',[r[p],r[q+1]])):q+=1
   out.append(r[q]);p=q
  return out
 return {'floor':floor,'anchors':keyed,'paths':{a+':'+b:route(a,b)for a,b in pairs}}
deck=build('2F',[29007951,29007952,29007953,29007954,29007962,29930815],rect(-58,-39,76,55),
 dict(jr=[9,9.5],lift=[-13,37],escalator=[21.5,26.3],koshu=[25.2-(139.7008326-139.7)*90486,358.7-(35.692-35.6884574)*110956],plaza=[10,33]),[('jr','lift'),('jr','escalator'),('jr','koshu'),('koshu','lift')])
third=build('3F',[29008385,29008394],rect(-21,18,54,54),dict(lift=[-13,37],info=[-11.8,33.2],arrivals=[20,23],taxiDirection=[36,23]),[('lift','info'),('info','arrivals'),('arrivals','taxiDirection')])
fourth=build('4F',[29008490,29008496,29008499,29008478],rect(-21,-22,70,47),dict(lift=[-13,37],escalator=[50,23],hall=[57,6],wait=[51,-12]),[('lift','escalator'),('escalator','hall'),('hall','wait')])
data={'deck':deck,'arrivals':third,'departures':fourth}
out=Path(__file__).resolve().parents[2]/'src/shinjuku-busta/levels.ts'
out.write_text('// Derived from Tokyo Metropolitan Government CC BY, see Busta source register. DO NOT edit by hand.\nexport const levels='+json.dumps(data,separators=(',',':'))+'\n')
for k,v in data.items():print(k,v['anchors'],v['paths'])
