"""Create display sites from the attributed crossing inventory and the SAME PBF.
No requests at game time. Install osmium from the track survey requirements.
Usage: python scripts/track-structures/crossing_sites.py /path/to/kanto.osm.pbf
"""
import collections, hashlib, json, math, pathlib, sys
import osmium as osm
ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT/'public/data'
db = json.loads((DATA/'road-rail-crossings.json').read_text())
pbf = pathlib.Path(sys.argv[1])
with pbf.open('rb') as f:
    if hashlib.file_digest(f, 'sha256').hexdigest() != db['sha256']:
        raise SystemExit("crossing inventory and road geometry must be from the same snapshot")
points = {p['node']:p for p in db['points']}
needed = {w for p in points.values() for w in p['roadWays']}
roads = {}
for w in osm.FileProcessor(pbf, osm.osm.WAY).with_filter(osm.filter.IdFilter(needed)):
    roads[w.id] = ([n.ref for n in w.nodes], w.tags.get('width',''), w.tags.get('highway',''))
adj = collections.defaultdict(set)
for refs,_,_ in roads.values():
    for a,b in zip(refs, refs[1:]):
        adj[a].add(b); adj[b].add(a)
coords = {n.id:(n.location.lon,n.location.lat) for n in osm.FileProcessor(pbf,osm.osm.NODE).with_filter(osm.filter.IdFilter(set(adj)))}
def vector(a,b):
    x,y=coords[a]; X,Y=coords[b]
    return (X-x)*111320*math.cos(math.radians((y+Y)/2)),(y-Y)*111320
parent = {n:n for n in points}
def root(n):
    while parent[n]!=n:
        parent[n]=parent[parent[n]]; n=parent[n]
    return n
def join(a,b):
    x,y=sorted([root(a),root(b)]); parent[y]=x
# Walk the same road through successive track crossings, not a radius cluster.
# Never turn at a junction; opposite carriageways are not assumed to be one.
for n in points:
    for dest in adj[n]:
        prev=n;dist=math.hypot(*vector(n,dest))
        while dist<=22:
            if dest in points:
                join(n,dest); break
            nxt=adj[dest]-{prev}
            if len(nxt)!=1: break
            q,=nxt; dist+=math.hypot(*vector(q,dest)); prev,dest=dest,q
waka=[n for n,p in points.items() if p.get('equipment',{}).get('control')=='traffic-signals']
for n in waka:join(n,waka[0])
groups=collections.defaultdict(list)
for n in sorted(points):groups[root(n)].append(n)
sites={}
for id,ns in sorted(groups.items()):
    # Axis modulo pi, projected to simulator east/south. Pool the approach
    # directions of incident road edges, not the direction of the train.
    vx=vy=0.; widths=[]; kinds=[]
    for n in ns:
        for q in adj[n]:
            x,y=vector(n,q)
            if math.hypot(x,y)>.1:
                ang=math.atan2(y,x); vx+=math.cos(2*ang);vy+=math.sin(2*ang)
        for w in points[n]['roadWays']:
            _,val,kind=roads[w];kinds.append(kind)
            try:
                width=float(val.strip().removesuffix('m').strip())
                if 2<=width<=16: widths.append(width)
            except ValueError:pass
    def equipment(k,yes):
        vals={points[n].get('equipment',{}).get(k) for n in ns}-{None}
        if not vals: return None
        if vals=={'no'}: return False
        # yes + explicit shape may coexist. Contradictory yes/no stays unknown.
        return True if vals<=set(yes) else None
    tags={points[n].get('equipment',{}).get('crossing:barrier') for n in ns}
    flags={'gate':equipment('crossing:barrier',{'full','half','double_half','yes'}),'light':equipment('crossing:light',{'yes'}),'bell':equipment('crossing:bell',{'yes'})}
    gate=('full' if 'full' in tags else ('double_half' if 'double_half' in tags else 'half' if 'half' in tags else 'yes')) if flags['gate'] else None
    sites[id]={'nodes':ns,'axis':round(math.atan2(vy,vx)/2,5),'width':round(sum(widths)/len(widths),1) if widths else 4 if set(kinds)<={'service','track','living_street'} else 6,
               **({'gate':gate} if gate else {}),**{k:True for k in ('light','bell') if flags[k]},**({'signalOnly':True} if id==root(waka[0]) else {})}
# Independently identified public photographs (see docs/level-crossings.md).
# Only presence facts; images, custom signs, textures and audio are not copied.
for site in (390307342,1030731701,427596731,1312648522):
    sites[site]["light"]=True
sites[427596731]["gate"]="yes"
routes={}
for code,rows in db['routes'].items():
    by=collections.defaultdict(list)
    for di,d,n,offset in rows:by[(di,root(n))].append((d,offset))
    # Anchor centre to the closest matched node on this directional track,
    # not the average across carriageways or a survey-only neighbour.
    routes[code]=[sorted([[min(rows,key=lambda r:r[1])[0],id] for (j,id),rows in by.items() if j==di]) for di in range(2)]
out={'source':db['source'],'license':db['license'],'sourceSha256':db['sha256'],'sites':sites,'routes':routes}
(DATA/'crossing-sites.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print('sites',len(sites),'aligned',len({i for pair in routes.values() for rows in pair for _,i in rows}))
