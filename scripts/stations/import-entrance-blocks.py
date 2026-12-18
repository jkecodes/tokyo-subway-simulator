"""Generate ODbL footprint/road context around two modelled street entrances.
python3 scripts/stations/import-entrance-blocks.py ginza.osm kanda.osm
See docs/stations/visual-fidelity.md for bounds and limitations. No external packages."""
import json, math, re, sys, xml.etree.ElementTree as E
from pathlib import Path
root=Path(__file__).resolve().parents[2]; data={}; metadata={}
widths={'trunk':15,'primary':12,'secondary':9,'tertiary':8,'unclassified':5.8,'residential':5,'service':3.6,'living_street':4,'pedestrian':4,'footway':2.1,'path':1.6}
def num(t):
 m=re.fullmatch(r'([0-9]+(?:\.[0-9]+)?)(?: ?m)?',str(t or ''));return float(m[1]) if m else 0
def tags(w):return {v.get('k'):v.get('v') for v in w.findall('tag')}
def xy(e):
 s=6378137*math.cos(math.radians(35.68))
 return (s*math.radians(float(e.get('lon'))-139.75),s*(math.asinh(math.tan(math.radians(35.68)))-math.asinh(math.tan(math.radians(float(e.get('lat')))))))
for path,eid in zip(sys.argv[1:],('2430629070','6783449294'),strict=True):
 doc=E.parse(path);nodes={e.get('id'):e for e in doc.findall('node')};cx,cz=xy(nodes[eid]);tiles={};accepted={'b':[],'r':[],'p':[]}
 def record(field,pts,value):
  x,z=(sum(p[j] for p in pts)/len(pts) for j in [0,1]);i,j=math.floor(x/256),math.floor(z/256);k=f'{i},{j}'
  row=tiles.setdefault(k,{'b':[],'r':[],'p':[]})
  coord=[round(v,2) for x,z in pts for v in (x-i*256,z-j*256)]
  row[field].append([round(value,2),coord])
 for w in doc.findall('way'):
  t=tags(w);ids=[n.get('ref') for n in w.findall('nd')]
  if not ids or any(k not in nodes for k in ids) or eid in ids and t.get('building'):continue
  if t.get('location')=='underground' or t.get('indoor') not in (None,'no') or t.get('tunnel') not in (None,'no') or t.get('bridge') not in (None,'no') or t.get('layer','0')!='0' or t.get('level','0')!='0':continue
  pts=[xy(nodes[k]) for k in ids]
  if t.get('building') and t['building'] not in ('construction','roof','no') and ids[0]==ids[-1] and len(ids)>=4:
   p=pts[:-1];x,z=(sum(v[j] for v in p)/len(p) for j in [0,1])
   if math.hypot(x-cx,z-cz)>105:continue
   h=num(t.get('height')) or 3.2*num(t.get('building:levels'))
   if h<1 or h>120:h=0
   record('b',p,h);accepted['b'].append(int(w.get('id')))
  ht=t.get('highway')
  if ht not in widths or t.get('area')=='yes' or t.get('access') in ('no','private'):continue
  field='p' if ht in ('footway','path','pedestrian') else 'r'
  width=num(t.get('width')) or (3.0*num(t.get('lanes')) if field=='r' else 0) or widths[ht]
  count=0
  for a,b in zip(pts,pts[1:]):
   # Clip to a 210 m square before packaging; a long source way is not a crossing
   # through several districts in this two-entrance scene.
   dx,dz=b[0]-a[0],b[1]-a[1];u,v=0.,1.
   for delta,base,low,hi in [(dx,a[0],cx-105,cx+105),(dz,a[1],cz-105,cz+105)]:
    if abs(delta)<1e-10:
     if not low<=base<=hi:v=-1
    else:
     aa,bb=sorted(((low-base)/delta,(hi-base)/delta));u=max(u,aa);v=min(v,bb)
   if u>=v:continue
   line=[(a[0]+s*dx,a[1]+s*dz) for s in (u,v)]
   if math.dist(*line)<.25:continue
   count+=1;record(field,line,min(28,max(.8,width)))
  if count:accepted[field].append(int(w.get('id')))
 data[eid]=tiles;metadata[eid]=accepted;print(eid,{k:len(v) for k,v in accepted.items()})
out=root/'public/data/stations/entrance-blocks-odbl.json'
out.write_text(json.dumps({'license':'© OpenStreetMap contributors · ODbL 1.0','sourceWays':metadata,'sites':data},separators=(',',':'),ensure_ascii=False)+'\n')
