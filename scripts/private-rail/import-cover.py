"""Sample only positively tagged, named passenger ways of the same private line.
The separate ODbL cover overlay never modifies MLIT geometry. Unmatched = unknown,
not proof of surface. Python 3.11+, pyosmium. Usage: import-cover.py kanto.osm.pbf
With a later extract: import-cover.py kanto.osm.pbf --only OH,KO,KS --date 2026-12-25
replaces only those routes, keeps every other run byte for byte, and records the
later extract (date, SHA-256) under "later". REVIEWED spans, where the sample
contradicts the operator's own floor map, are applied last and listed in the file.
"""
import bisect,collections,hashlib,json,math,pathlib,sys
import osmium as osm
HERE=pathlib.Path(__file__).parent; ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'lines'))
from n02 import project
NAMES={'IN':('井の頭線',),'SW':('西武多摩川線','多摩川線'),'KA':('亀戸線',),'OT':('小田急多摩線','多摩線'),'KM':('金町線',),'AP':('京急空港線','空港線'),
  'OH':('小田急小田原線','小田原線'),'KO':('京王線',),'KS':('京成本線',)}
# code, start m, end m (None = end of line), kind, why, operator source
REVIEWED=[
  ('OH',0,60,'tunnel','MLIT line end lies beyond the OSM track ends; tracks 8-9 (local trains) are on B1F','https://www.odakyu.jp/station/shinjuku/homeview/'),
  ('OH',82416,None,'unknown','tunnel=yes is the passage over the tracks; platforms 7-10 are on 1F','https://www.odakyu.jp/station/odawara/homeview/'),
]
def review(code,runs):
    for c,a,z,kind,*_ in REVIEWED:
        if c!=code:continue
        at=lambda d:next(k for s,k in reversed(runs) if s<=d)
        edges=sorted({s for s,_ in runs}|{a}|({z} if z else set()))
        new=[[s,kind if s>=a and (z is None or s<z) else at(s)] for s in edges]
        runs=[r for i,r in enumerate(new) if not i or new[i-1][1]!=r[1]]
    return runs
def classify(tags):
    if tags.get('tunnel','no')!='no':return 'tunnel'
    if tags.get('location')=='underground':return 'tunnel'
    if tags.get('bridge','no')!='no':return 'elevated'
    if tags.get('embankment','no')!='no':return 'embankment'
    if tags.get('cutting','no')!='no':return 'cutting'
    return 'unknown'
def main(file,only=None,date=None):
    ways=[]; refs=set()
    for w in osm.FileProcessor(file,osm.osm.WAY).with_filter(osm.filter.KeyFilter('railway')):
        if w.tags.get('railway')!='rail' or w.tags.get('service'):continue
        name=';'.join(w.tags.get(k,'') for k in ['name','name:ja','official_name'])
        for code,labels in NAMES.items():
            if not any(l in name for l in labels):continue
            ns=[n.ref for n in w.nodes];ways.append((code,ns,classify(w.tags)));refs.update(ns)
    loc={n.id:project(n.location.lon,n.location.lat) for n in osm.FileProcessor(file,osm.osm.NODE).with_filter(osm.filter.IdFilter(refs))}
    grids=collections.defaultdict(lambda:collections.defaultdict(list))
    for code,ids,kind in ways:
        for i,j in zip(ids,ids[1:]):
            a,b=loc.get(i),loc.get(j)
            if a is None or b is None:continue
            u,v=b[0]-a[0],b[1]-a[1];L=math.hypot(u,v)
            if L<.01:continue
            for xx in range(math.floor((min(a[0],b[0])-26)/100),math.floor((max(a[0],b[0])+26)/100)+1):
                for yy in range(math.floor((min(a[1],b[1])-26)/100),math.floor((max(a[1],b[1])+26)/100)+1):
                    grids[code][xx,yy].append((*a,u/L,v/L,L,kind))
    rail=json.loads((ROOT/'public/data/rail.json').read_bytes()); result={}
    for code,grid in grids.items():
        if code not in rail:continue
        path=rail[code]['path'];cums=[p[2] for p in path];runs=[]
        for d in range(0,math.ceil(cums[-1]),12):
            m=(d+min(d+12,cums[-1]))/2; pi=bisect.bisect_right(cums,m)-1
            a,b=path[pi:pi+2];t=(m-a[2])/(b[2]-a[2]);u,v=b[0]-a[0],b[1]-a[1]
            x,y=a[0]+t*u,a[1]+t*v;L=math.hypot(u,v);u/=L;v/=L; matches=[]
            for ax,ay,vx,vy,n,tag in grid[math.floor(x/100),math.floor(y/100)]:
                q=(x-ax)*vx+(y-ay)*vy
                if abs(u*vx+v*vy)<.94 or not -2<=q<=n+2:continue
                q=max(0,min(n,q));off=math.hypot(x-ax-q*vx,y-ay-q*vy)
                if off<=25:matches.append((off,tag))
            kinds={k for dist,k in matches if dist<=min(matches)[0]+6}
            kind=next(iter(kinds)) if len(kinds)==1 else 'unknown'
            if not runs or runs[-1][1]!=kind:runs.append([d,kind])
        result[code]=review(code,runs)
    assert set(result)==set(NAMES),result.keys()
    sha=hashlib.sha256(pathlib.Path(file).read_bytes()).hexdigest()
    if only:
        meta=json.loads((ROOT/'src/private-rail/cover.json').read_bytes())
        for code in only:meta['routes'][code]=result[code]
        meta['later']=[x for x in meta.get('later',[]) if not set(x['routes'])&set(only)]+[{'routes':only,'extract':date,'sha256':sha}]
    else:meta={'license':'ODbL-1.0','source':'OpenStreetMap contributors / Geofabrik Kanto','sha256':sha,'routes':result}
    meta['reviewed']=[dict(zip(('route','from','to','kind','why','source'),r)) for r in REVIEWED]
    (ROOT/'src/private-rail/cover.json').write_bytes((json.dumps(meta,separators=(',',':'))+'\n').encode())
    for code,r in result.items():
        if not only or code in only:print(code,collections.Counter(k for _,k in r))
if __name__=='__main__':
    import argparse
    a=argparse.ArgumentParser();a.add_argument('file');a.add_argument('--only');a.add_argument('--date');a=a.parse_args()
    if a.only and not a.date:sys.exit('--only needs --date (the extract date)')
    main(a.file,a.only.split(',') if a.only else None,a.date)
