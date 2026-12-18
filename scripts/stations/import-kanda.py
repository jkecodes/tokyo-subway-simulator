"""Build openly licensed Kanda cartography from an OSM /api/0.6/map XML snapshot.
Usage: python scripts/stations/import-kanda.py kanda.osm
Query: https://api.openstreetmap.org/api/0.6/map?bbox=139.7690,35.6903,139.7725,35.6957
OSM geometries © OpenStreetMap contributors, ODbL 1.0. No diagram images used.
"""
import xml.etree.ElementTree as ET, sys, json, math
from pathlib import Path
root=Path(__file__).resolve().parents[2]
raw=ET.parse(sys.argv[1]); nodes={int(e.get('id')):e for e in raw.findall('node')}
ways={int(e.get('id')):e for e in raw.findall('way')}
def tags(e):return {t.get('k'):t.get('v') for t in e.findall('tag')}
def nd(e):return [int(x.get('ref')) for x in e.findall('nd')]
def xy(i):
    n=nodes[i];lon,lat=float(n.get('lon')),float(n.get('lat'));K=6378137*math.cos(math.radians(35.68))
    return [round(math.radians(lon-139.75)*K,2),round((math.asinh(math.tan(math.radians(35.68)))-math.asinh(math.tan(math.radians(lat))))*K,2)]
# Selected ordinary public WALKING ways. Both flights beside Metro exit 1 are separately
# directed; never simply reverse a one-way step or infer a gate from an operator name.
# Positive/negative levels are relative storeys; heights remain illustrative in the renderer.
levels={675836123:(-2,-2),675836124:(-2,-1),675836125:(-1,-1),1436770440:(-1,0),1436770438:(0,-1),
1436770439:(0,0),723215935:(0,0),1436770441:(0,0),1436770436:(0,0),1436770437:(0,0),1436770435:(0,0),
1418365505:(0,0),1418365506:(0,0),1418365511:(0,0),1418365492:(0,1),1418365493:(0,1),1418365495:(0,1)}
fixedJR=[1418365492,1418365493,1418365495]
escalators=[1418365491,1418365494,1418365496,1436770426,1436770427,1436770429,1436770431]
levels.update({1418365507:(0,0),1418365510:(0,0),1436770434:(0,0),
1418365491:(0,1),1418365494:(1,0),1418365496:(0,1),1436770426:(1,0),1436770427:(1,0),1436770429:(0,1),1436770431:(1,0),
1436770425:(0,0),1436770404:(0,0),1436770428:(0,0),1436770406:(0,0),1436770407:(0,0),1436770430:(0,0)})
lifts={13034233094:128292763,13205550542:128292761,13205550540:128292762}
nodesOut={};edges=[]
for wid,(lo,hi) in levels.items():
    w=ways[wid];t=tags(w);assert t.get('highway') in ('footway','steps','corridor')
    assert t.get('access') not in ('no','private') and t.get('foot') not in ('no','private')
    ids=nd(w);pts=[xy(i) for i in ids];dist=[0]
    for a,b in zip(pts,pts[1:]):dist.append(dist[-1]+math.dist(a,b))
    for k,i in enumerate(ids):
        row=[*pts[k],round(lo+(hi-lo)*dist[k]/dist[-1],3)]
        if i in nodesOut:assert nodesOut[i]==row,(i,nodesOut[i],row)
        nodesOut[i]=row
    edges.extend([a,b,wid,int(t.get('oneway')=='yes' or t.get('conveying','no')!='no')] for a,b in zip(ids,ids[1:]))
# Give each track face its own short platform walking leg. Source stair mouths are shared.
# Clip the cross-platform ray to its actual platform polygon; do not cross a track.
def inside(p,ring):
    x,y=p;c=False
    for a,b in zip(ring,ring[1:]+ring[:1]):
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:c=not c
    return c
anchors={}
for key,stair,polygon,vec in [('M1',6329152324,675833386,(1,-2.5)),('M2',6329152324,675833385,(-1,-2.5)),
 ('R1',13034233069,128292763,(1,-.37)),('R2',13034233069,128292763,(-1,.37)),
 ('R3',13034233070,128292761,(1,-.37)),('R4',13034233070,128292761,(-1,.37)),
 ('R5',13034233075,128292762,(1,-.37)),('R6',13034233075,128292762,(-1,.37))]:
    ring=[xy(i) for i in nd(ways[polygon])];x,z,level=nodesOut[stair]
    options=[(x+vec[0]*k,z+vec[1]*k) for k in (3,2,1,.6)]
    # Real island is oriented diagonally. For the Metro's narrow platform end use an
    # interior point on the line to its polygon centroid so both face markers stay on deck.
    if key[0]=='M':
        ring=ring[:-1];cx=sum(p[0] for p in ring)/len(ring);cz=sum(p[1] for p in ring)/len(ring)
        length=math.dist((cx,cz),(x,z));options=[(x+(cx-x)*5/length,z+(cz-z)*5/length)]
    pt=next(p for p in options if inside(p,ring));anchors[key]=[*map(lambda n:round(n,2),pt),level]
    edges.append([key,stair,polygon,0])
# Explicit barriers on path, independently matched to operator's floor diagrams.
gates={i for i in nodesOut if tags(nodes[i]).get('barrier')=='turnstile' or tags(nodes[i]).get('amenity')=='ticket_validator'}
assert gates=={6329181638,13205550551,13205550553},gates
roads=[];blocks=[]
for wid,w in ways.items():
    t=tags(w);ids=nd(w)
    if not ids or not all(i in nodes for i in ids):continue
    p=[xy(i) for i in ids]
    if not any(1774<x<2010 and -1730<z<-1180 for x,z in p):continue
    if t.get('highway') in ('residential','primary','secondary','tertiary','pedestrian','unclassified','service') and not t.get('tunnel'):
        roads.append([wid,t['highway'],t.get('name',''),p])
    if t.get('building') and len(ids)>3 and ids[0]==ids[-1]:blocks.append([wid,p[:-1]])
exits={}
for i,n in nodes.items():
    t=tags(n);x,z=xy(i)
    if t.get('railway') in ('train_station_entrance','subway_entrance') and 1800<x<1960 and -1720<z<-1180:
        s=t.get('ref') or t.get('name')
        if s and (t.get('ref') in list('123456') or s in ('東口','北口','西口','南口')):exits[i]=[s,x,z]
# Join the source's mapped lift/one-way escalator upper mouths only to their own
# island's passenger face. These short local deck walks cross no track; not surveyed corridors.
upper={128292763:[(13034233094,True),(13034233065,False),(13205550528,False),(13205550530,False)],
       128292761:[(13205550542,True),(13034233074,False),(13205550533,False)],
       128292762:[(13205550540,True),(13034233079,False),(13205550535,False)]}
for polygon,ends in upper.items():
    ring=[xy(i) for i in nd(ways[polygon])]
    for i,islift in ends:
        key=i
        if islift:
            assert tags(nodes[i]).get('highway')=='elevator'
            key='lift'+str(i);nodesOut[key]=[*nodesOut[i][:2],1]
            edges.append([i,key,i,0])
        for face,source in [(a[0],a[2]) for a in edges if a[0] in anchors and a[2]==polygon][:2]:
            a,b=anchors[face][:2],nodesOut[key][:2]
            assert all(inside((a[0]+(b[0]-a[0])*k/20,a[1]+(b[1]-a[1])*k/20),ring) for k in range(21))
            edges.append([key,face,polygon,0])
file=root/'src/kanda/kanda-odbl.json'
file.write_text(json.dumps({'license':'© OpenStreetMap contributors · ODbL 1.0','nodes':{**nodesOut,**anchors},'edges':edges,'gates':sorted(gates),'fixedJR':fixedJR,'escalators':escalators,'lifts':list(lifts),'exits':exits,'roads':roads,'blocks':blocks},ensure_ascii=False,separators=(',',':'))+'\n')
print(file.name,file.stat().st_size,'bytes',len(roads),'ways',len(blocks),'buildings',len(exits),'exits')
