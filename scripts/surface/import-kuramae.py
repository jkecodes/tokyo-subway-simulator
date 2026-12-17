"""pyosmium: python scripts/surface/import-kuramae.py area.osm.pbf output.json.
Real entrance nodes + connected pedestrian ways only. No snapping to roads."""
import collections, heapq, json, math, sys
import osmium
west,south,east,north=139.789,35.702,139.795,35.707
start,end=1041337251,5754017600
nodes={};ways={}
class Extract(osmium.SimpleHandler):
    def node(self,n):
        if west<=n.location.lon<=east and south<=n.location.lat<=north:
            nodes[n.id]={'ll':[n.location.lon,n.location.lat],'tags':dict(n.tags)}
    def way(self,w):
        if not ('highway' in w.tags or 'building' in w.tags):return
        ns=[v.ref for v in w.nodes]
        if any(n in nodes for n in ns):ways[w.id]={'n':ns,'tags':dict(w.tags)}
def build():
    origin=nodes[start]['ll']
    def xy(k):
        lon,lat=nodes[k]['ll'];scale=math.pi*6371008.8/180
        return [round((lon-origin[0])*scale*math.cos(math.radians(origin[1])),2),round((origin[1]-lat)*scale,2)]
    graph=collections.defaultdict(list)
    for way,w in ways.items():
        t=w['tags']
        if t.get('highway') not in ('footway','path','pedestrian') or t.get('tunnel') or t.get('bridge') or t.get('level','0')!='0' or t.get('access') in ('private','no') or t.get('foot') in ('private','no'):continue
        for a,b in zip(w['n'],w['n'][1:]):
            if a in nodes and b in nodes:
                d=math.dist(xy(a),xy(b));graph[a].append((b,way,d));graph[b].append((a,way,d))
    seen=set();queue=[(0,start,[])]
    while queue:
        dist,k,path=heapq.heappop(queue)
        if k==end:break
        if k in seen:continue
        seen.add(k)
        for nxt,way,d in graph[k]:heapq.heappush(queue,(dist+d,nxt,path+[(nxt,way)]))
    else:raise ValueError('Missing contiguous pedestrian-only path; do not bridge gaps')
    ns=[start]+[key for key,_ in path];pts=[xy(k) for k in ns];buildings=[];roads=[]
    def near(pt):
        for a,b in zip(pts,pts[1:]):
            dx,dy=b[0]-a[0],b[1]-a[1]
            f=max(0,min(1,((pt[0]-a[0])*dx+(pt[1]-a[1])*dy)/(dx*dx+dy*dy)))
            if math.dist((a[0]+f*dx,a[1]+f*dy),pt)<32:return True
        return False
    for way,w in sorted(ways.items()):
        t=w['tags'];refs=w['n']
        if t.get('highway') in ('residential','tertiary','secondary','secondary_link','primary','trunk','unclassified') and not t.get('tunnel') and not t.get('bridge'):
            # Only adjacent reference pairs exist in the extract; never connect across a clipped gap.
            runs=[];run=[]
            for k in refs+[None]:
                if k in nodes:run.append(xy(k))
                elif run:
                    if len(run)>=2 and any(near(p) for p in run):runs.append(run)
                    run=[]
            for run in runs:roads.append({'osm':way,'class':t['highway'],'path':run})
            continue
        if not all(k in nodes for k in refs):continue
        pts2=[xy(k) for k in refs]
        if not any(near(p) for p in pts2):continue
        if 'building' in t and refs[0]==refs[-1] and len(refs)>=4:
            h=t.get('height','').removesuffix(' m');levels=t.get('building:levels','')
            measured=float(h) if h.replace('.','',1).isdigit() else int(levels)*3.1 if levels.isdigit() else None
            buildings.append({'osm':way,'ring':pts2[:-1],'height':measured})
    return {'license':'© OpenStreetMap contributors · ODbL 1.0','originLonLat':origin,
        'nodes':[{'osm':k,'xy':p,'crossing':nodes[k]['tags'].get('highway')=='crossing','kerb':nodes[k]['tags'].get('kerb')} for k,p in zip(ns,pts)],
        'edges':[{'osm':way,'kind':ways[way]['tags'].get('footway','entrance'),'surface':ways[way]['tags'].get('surface')} for _,way in path],'buildings':buildings,'roads':roads}
if __name__=='__main__':
    Extract().apply_file(sys.argv[1]);open(sys.argv[2],'w').write(json.dumps(build(),ensure_ascii=False,separators=(',',':'))+'\n')
