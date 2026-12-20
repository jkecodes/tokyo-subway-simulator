#!/usr/bin/env python3
"""Schematic Shinjuku west underground walk (西口地下広場 / 京王モール / 京王新線口).
Usage: python3 scripts/shinjuku-commerce/west-plaza.py   (needs shapely; reads repo data only)

Every anchor comes from data already in this repository:
  * public/data/stations/passenger-atlas.json (OSM, ODbL): platform rings and street exits;
  * public/data/rail.json: the Oedo Line Shinjuku-nishiguchi (E01) stop point.
Topology (which gate opens onto which public passage) follows ja.wikipedia 新宿駅 / 新宿西口駅,
see docs/stations/shinjuku-commerce/connections.md. Corridor outlines, widths and the single
B1 level are SCHEMATIC: the TMG indoor survey used for Subnade could not be fetched here.
Local metres: x east, z south, origin at atlas (-4600,-1250).
The JR gates and the Odakyu Ace places come from scripts/shinjuku-commerce/entrances.py (TMG gate rows), see entrances.json.
"""
import json,math
from pathlib import Path
from shapely.geometry import box,LineString,Point
from shapely.ops import unary_union
root=Path(__file__).resolve().parents[2]
atlas=json.loads((root/'public/data/stations/passenger-atlas.json').read_text())
rail=json.loads((root/'public/data/rail.json').read_text())
O=(-4600.0,-1250.0)
loc=lambda p:[round(p[0]-O[0],1),round(p[1]-O[1],1)]
def ring(way):
  p=atlas['platforms'][str(way)];return p['ring'] if 'ring' in p else p['xy']
def env(ways):
  pts=[q for w in ways for q in ring(w)];xs=[q[0] for q in pts];ys=[q[1] for q in pts]
  return min(xs),max(xs),min(ys),max(ys)
exit_=lambda node:loc(atlas['exits'][str(node)]['xy'])
# Platform-end gates (OSM rings). Odakyu B1 platforms 7-10 (level -1) and Keio 1-3 (level -3)
# are termini whose buffer ends face north; ja.wikipedia: "各階の頭端部に…西口地下改札口",
# Keio "頭端部から階段を上ると西口地下広場への出口専用の広場口改札".
ox0,ox1,oy0,_=env([497641328,497641329,497641330])
kx0,kx1,ky0,_=env([673390871,673390872,673390873])
mx0,_,my0,my1=env([499250663])          # Marunouchi B2 island; west-end stair to the west gate
sx0,sx1,sy0,sy1=env([670952109])        # Keio New Line / Toei Shinjuku B5 (centre stair to B1 gate)
ex0,ex1,ey0,ey1=env([670950120])        # Oedo Shinjuku B7
e01=next(s for s in rail['E']['stops'] if s['code']=='E01')
A={
 'odakyu':loc(((ox0+ox1)/2,oy0-3)),
 'keio':loc(((kx0+kx1)/2,ky0-3)),
 'm8w':loc((mx0+2,(my0+my1)/2)),
 'e01':loc((e01['x'],e01['y']+12)),
 's01':loc(((sx0+sx1)/2,sy0+22)),
 'e27':loc(((ex0+ex1)/2,ey0+22)),
}
ent={e['id']:e for e in json.loads((root/'docs/stations/shinjuku-commerce/entrances.json').read_text(encoding='utf8'))['entries']}
A.update({'jrw':ent['jr-west']['local'],'jrcw':ent['jr-central-west-keio']['local'],'ace-s':ent['ace-south']['local'],'ace-n':ent['ace-north']['local']})
X={k:exit_(n) for k,n in {'8':6283267069,'9':6307824564,'11':6283474658,'15':6283474644,'20':6283520293,
   'B16':6447449468,'B17':2389061855,'B18':6184963257,'D2':6283614193,'keio-a':2449165898,'keio-e':2449165902}.items()}
# Plaza: the rectangle spanned by its own street openings (exits 8, 9, 11, 15-17, 20), reaching
# east to the Keio plaza-gate line. Then one schematic corridor per documented connection.
px0=min(X['20'][0],X['9'][0])+6;pz0=X['20'][1]-4;pz1=X['8'][1]+4;px1=A['keio'][0]+4
kmx=(X['keio-a'][0]+X['keio-e'][0])/2      # Keio Mall line between its street openings
def spur(pts,r,ext=1.6):
  """Corridor along pts whose far end stops 1.6 m behind the gate anchor (room for the gate frame)."""
  (x0,z0),(x1,z1)=pts[-2],pts[-1];l=math.hypot(x1-x0,z1-z0)
  return LineString([*pts[:-1],(x1+(x1-x0)/l*ext,z1+(z1-z0)/l*ext)]).buffer(r,cap_style=2,join_style=2)
parts=[box(px0,pz0,px1,pz1),
 spur([(px1-6,pz0+6),(px1-6,A['m8w'][1]),A['m8w']],6),                 # → Marunouchi west gate
 spur([(px1-6,pz1-6),(px1-6,A['odakyu'][1]),A['odakyu']],7),           # → Odakyu west underground gate
 spur([(A['e01'][0],pz0+6),A['e01']],5),                               # B16/B17 side → Oedo E01
 LineString([(kmx,pz1-6),(kmx,(A['s01'][1]+A['e27'][1])/2)]).buffer(6,cap_style=2),  # Keio Mall
 spur([A['e27'],A['s01']],6),spur([A['s01'],A['e27']],6),
 spur([(px1-6,A['jrw'][1]),A['jrw']],7)]                               # → JR west gate row (14.5 m long, z -15.8…-1.3)             # Keio New Line gate ↔ Oedo gate B
# 2026-12-19 works (Tokyo Metropolitan Government / Odakyu notice SNP12; tetsudo-ch.com/13047295.html):
# the JR-side passage from the Marunouchi / Oedo side to the plaza centre is closed "for the time being";
# a temporary passage runs just west of it, parallel, to the plaza centre. Its centre line is ChatGPT dot's
# (src/shinjuku-west/geometry.ts, TMG frame, mapped here by the same fit as src/shinjuku-west/frame.ts):
# the B1 Metro Promenade west to the bend, then north to the plaza centre. The closed block is the plaza's
# south-east (JR) side between those approaches and the centre; the 70 cm step at the joint is not modelled.
tmg=lambda p:(round(.999314*p[0]+.000009*p[1]+78.828303,2),round(-.000009*p[0]+1.003398*p[1]-85.936324,2))
G=json.loads((root/'src/shinjuku-west/geometry.ts').read_text().split('=',1)[1])
prom=[tmg(p) for p in G['promenade'] if p[0]<=-19.1]           # west of the Marunouchi corridor
temp=[tmg(p) for p in G['reroute']][:7]                         # bend → plaza centre (TMG -110,91)
temporary=LineString(temp).buffer(2.45,join_style=2)
promenade=LineString(prom).buffer(2.7,join_style=2)
closed=box(temp[0][0]+2.5,-101.0,px1+8,-16).difference(temporary)
floor=unary_union([*parts,promenade,temporary]).difference(closed).simplify(.05)
assert floor.geom_type=='Polygon' and not floor.interiors,floor.geom_type
def guide(*pts):return [[round(a,1),round(b,1)] for a,b in pts]
mid=lambda z:[round((px0+px1)/2,1),z]
paths={
 'e01:m8w':guide(A['e01'],(A['e01'][0],A['m8w'][1]),A['m8w']),
 # Oedo E01 / Marunouchi → plaza centre now only by the temporary passage (west, then north).
 'e01:plaza':guide(A['e01'],(A['e01'][0],-104.5),*temp,mid(0)),
 'm8w:plaza':guide(A['m8w'],(A['e01'][0],A['m8w'][1]),(A['e01'][0],-104.5),*temp,mid(0)),
 'plaza:odakyu':guide(mid(0),(px1-6,pz1-6),(px1-6,A['odakyu'][1]),A['odakyu']),
 'plaza:keio':guide(mid(0),(A['keio'][0],A['keio'][1]-4)),
 'plaza:s01':guide(mid(0),(kmx,pz1-8),(kmx,A['s01'][1]),A['s01']),
 's01:e27':guide(A['s01'],A['e27']),
 'plaza:jrw':guide(mid(0),(px1-6,A['jrw'][1]),A['jrw']),
 'plaza:jrcw':guide(mid(0),(px1-6,pz1-6),A['jrcw']),
}
for k in ('ace-s','ace-n'):assert floor.buffer(-.6).contains(Point(A[k])),k
for k,p in paths.items():
  line=LineString(p);assert floor.buffer(-.6).contains(line),k
out={'floor':[[[list(map(lambda v:round(v,1),c)) for c in floor.exterior.coords]]],'anchors':{**A,**{'exit-'+k:v for k,v in X.items()}},'paths':paths,
 'spine':guide(A['e01'],(A['e01'][0],-104.5),*temp,mid(0),(kmx,pz1-8),(kmx,A['s01'][1]),A['s01'],A['e27']),'derivation':'passenger-atlas.json (OSM ODbL) platform rings 497641328-30, 673390871-3, 499250663, 670952109, 670950120 and exit nodes; rail.json E01. Outline schematic.'}
out['closed']=[[[round(x,1),round(z,1)] for x,z in g.exterior.coords] for g in (closed.geoms if closed.geom_type=='MultiPolygon' else [closed])]
out['temporary']=[[round(x,1),round(z,1)] for x,z in temp]
o=root/'src/shinjuku-commerce/west-footprint.ts'
o.write_text('// Generated by scripts/shinjuku-commerce/west-plaza.py from repo data; SCHEMATIC outline (see docs/stations/shinjuku-commerce/connections.md).\nexport const westPlaza='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print(json.dumps({k:v for k,v in out['anchors'].items()},ensure_ascii=False));print(floor.bounds,round(floor.area))
