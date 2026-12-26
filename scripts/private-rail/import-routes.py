"""Convert ONLY sourced Tokyo atlas lines into playable routes. Python standard library.
First argument: the pinned codex/tokyo-real-rail-network geographic atlas (see docs).
Station order is independently keyed by operator maps; no guessed coordinates or joins.
"""
import argparse, bisect, gzip, hashlib, heapq, json, math, pathlib, unicodedata
from collections import defaultdict
HERE=pathlib.Path(__file__).parent
PUBLIC=HERE.parents[1]/'public'/'data'
ATLAS_HASH="b161ab7db8cce1e19b1d3004a2b1889aca7a9187e4700fc92b803d2b56e4af1e"
R=6378137; LAT=math.radians(35.68)
def xy(pt):
    lon,lat=(v/1e6 for v in pt)
    return (math.radians(lon-139.75)*R*math.cos(LAT),
       -math.log(math.tan(math.pi/4+math.radians(lat)/2)/math.tan(math.pi/4+LAT/2))*R*math.cos(LAT))
def legs(parts):
    for packed in parts:
        lon,lat=packed[:2]; prev=(lon,lat)
        for dx,dy in zip(packed[2::2],packed[3::2]):
            lon+=dx;lat+=dy; dest=(lon,lat)
            if dest!=prev:yield tuple(sorted((prev,dest)))
            prev=dest
def route(code,definition,src):
    stops=definition['stops']
    # A record may hold two stations of one name (京王線: 新宿 and 新線新宿). `pick` names the one used by its
    # fixed-point lon/lat; `skip` lists source stations this service does not call at (京王新線 初台・幡ヶ谷).
    # Every other source station must be a stop, so nothing is silently dropped.
    pick={k:tuple(v) for k,v in definition.get('pick',{}).items()}; skip=set(definition.get('skip',[]))
    stations={}
    for row in src['stations']:
        name=unicodedata.normalize('NFKC',row[2])  # MLIT writes 笹塚 with U+FA10
        if name in pick and tuple(row[3:5])!=pick[name]:continue
        assert name not in stations,(code,'duplicate station needs pick',name)
        stations[name]=row
    assert all(k in stations for k in pick),(code,'pick not found',pick)
    assert skip<=set(stations),(code,skip-set(stations))
    for k in skip:del stations[k]
    assert len(stations)==len(stops) and set(stations)=={s[0] for s in stops},(code,set(stations)^{s[0] for s in stops})
    # Nodes use original fixed-point coordinates: only exact published vertices touch.
    edges=set(legs(src['paths'])); coords={p:xy(p) for edge in edges for p in edge}
    splits=defaultdict(list); stopnodes=[]; coords=dict(coords)
    for ja,en,id in stops:
        sx,sy=xy(stations[ja][3:5]); best=None
        for i,j in sorted(edges):
            (a,b),(c,d)=coords[i],coords[j];u,v=c-a,d-b
            t=min(1,max(0,((sx-a)*u+(sy-b)*v)/(u*u+v*v)))
            x,y=a+t*u,b+t*v
            k=(math.hypot(sx-x,sy-y),i,j,t,x,y)
            if best is None or k<best:best=k
        gap,i,j,t,x,y=best
        assert gap<8,(code,ja,gap)
        if t<1e-7:k=i
        elif t>1-1e-7:k=j
        else:
            k=('station',ja);coords[k]=(x,y);splits[i,j].append((t,k))
        stopnodes.append(k)
    graph=defaultdict(dict)
    for i,j in sorted(edges):
        chain=[i,*[p for _,p in sorted(splits[i,j])],j]
        for a,b in zip(chain,chain[1:]):
            w=math.dist(coords[a],coords[b]); graph[a][b]=graph[b][a]=w
    nodes=[stopnodes[0]]; markers=[0]
    for a,b in zip(stopnodes,stopnodes[1:]):
        queue=[(0,0,a)]; dist={a:0};last={};k=0
        while queue:
            total,_,n=heapq.heappop(queue)
            if n==b:break
            if total>dist[n]:continue
            for nxt,w in graph[n].items():
                d=total+w
                if d<dist.get(nxt,float('inf')):
                    k+=1;dist[nxt]=d;last[nxt]=n;heapq.heappush(queue,(d,k,nxt))
        if b not in last:raise ValueError((code,'disconnected; refusing station chord',a,b))
        path=[];n=b
        while n!=a:path.append(n);n=last[n]
        nodes.extend(reversed(path));markers.append(len(nodes)-1)
    assert len(set(nodes))==len(nodes),(code,'unexpected backtrack')
    path=[];total=0;prev=None
    for n in nodes:
        p=coords[n]
        if prev:total+=math.dist(p,prev)
        path.append([round(p[0],2),round(p[1],2),round(total,2)]);prev=p
    assert all(a[2]<b[2] for a,b in zip(path,path[1:]))
    rows=[]
    for (ja,en,real),idx in zip(stops,markers):
        x,y,d=path[idx]
        rows.append(dict(name=ja,en=en,code=code+real[-2:],sourceCode=real,sourceStationId=stations[ja][0],d=d,x=x,y=y,id=ja))
    def directional(rev):
        p=[[x,y,round(path[-1][2]-d,2)] for x,y,d in reversed(path)] if rev else path
        rows2=[];profile=[]
        for i in (reversed(range(len(rows))) if rev else range(len(rows))):
            d=round(path[-1][2]-rows[i]['d'],2) if rev else rows[i]['d']
            # Provisional platforms and level profiles are gameplay geometry, not surveyed facts.
            span=definition['span']+12
            rows2.append(dict(d=d,i=i,side=1 if rev else -1,span=span,width=5,src=0,ground=0,railZ=0,elevationSource='model'))
            profile.append([d,0,span/2])
        return dict(path=p,stops=rows2,zones=[[0,0,definition['speed']]],water=[],profile=profile)
    return dict(path=path,stops=rows),[directional(False),directional(True)]
def main(atlas):
    raw=atlas.read_bytes()
    assert hashlib.sha256(raw).hexdigest()==ATLAS_HASH,'wrong atlas revision'
    db=json.loads(gzip.decompress(raw))
    defs=json.loads((HERE/'routes.json').read_text())
    rail_file=PUBLIC/'rail.json'; course_file=PUBLIC/'courses.json'
    rail=json.loads(rail_file.read_bytes());course=json.loads(course_file.read_bytes())
    for code,v in defs.items():
        src,=[r for r in db['lines'] if r['operator']==v['operator'] and r['name']==v['line']]
        rail[code],course[code]=route(code,v,src)
        print(code,len(rail[code]['stops']),'stations,',len(rail[code]['path']),'source points,',rail[code]['path'][-1][2],'metres')
    for file,val in [(rail_file,rail),(course_file,course)]:
        # Preserve legacy JSON byte-for-byte (JS and Python encode floats differently).
        original=file.read_text().strip()
        # Replace values in place, so a subsequent operator can append keys safely.
        decoder=json.JSONDecoder()
        for code in defs:
            key=json.dumps(code)+':'
            encoded=json.dumps(val[code],ensure_ascii=False,separators=(',',':'))
            offset=original.find(','+key)
            if offset<0:
                original=original[:-1]+','+key+encoded+'}'
            else:
                left=offset+1+len(key)
                _,right=decoder.raw_decode(original,left)
                original=original[:left]+encoded+original[right:]
        file.write_text(original)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('atlas',type=pathlib.Path);main(p.parse_args().atlas)
