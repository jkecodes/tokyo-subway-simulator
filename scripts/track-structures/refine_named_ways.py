"""Refine GSI against named OSM passenger ways, not neighbouring stacked tracks."""
import argparse,bisect,collections,gzip,hashlib,json,math,pathlib
import osmium as osm
from import_gsi import ROOT,SAMPLE,GRID,tiles_for,index_tiles,sample,classify,fetch_tiles
from import_crossings import ALIASES,RAILS,xy
DARK={'underground','tunnel'}
def explicit(tags):
    if tags.get('tunnel','no')!='no':return 'tunnel'
    if tags.get('location')=='underground':return 'underground'
    if tags.get('bridge')=='viaduct':return 'viaduct'
    if tags.get('bridge','no')!='no':return 'elevated'
    if tags.get('cutting','no')!='no':return 'cutting'
    if tags.get('embankment','no')!='no':return 'embankment'
    return None
def named_grid(file):
    ways=[];needed=set()
    for w in osm.FileProcessor(file,osm.osm.WAY).with_filter(osm.filter.KeyFilter('railway')):
        if w.tags.get('railway') not in RAILS or w.tags.get('service') in ('siding','spur','yard','crossover'):continue
        name=';'.join(w.tags[k] for k in ('name','name:ja','official_name') if k in w.tags)
        if not name or any(s in name for s in ('新幹線','貨物','貨線','回送')):continue
        allowed=frozenset(c for c,v in ALIASES.items() if any(a in name for a in v.split('|')))
        if not allowed:continue
        ids=[n.ref for n in w.nodes];ways.append((ids,allowed,explicit(w.tags)));needed.update(ids)
    loc={n.id:xy(n.location.lon,n.location.lat) for n in osm.FileProcessor(file,osm.osm.NODE).with_filter(osm.filter.IdFilter(needed))}
    grid=collections.defaultdict(list); radius=45
    for ids,allowed,kind in ways:
        for i,j in zip(ids,ids[1:]):
            if i not in loc or j not in loc:continue
            (ax,ay),(bx,by)=loc[i],loc[j];l=math.hypot(bx-ax,by-ay)
            if l<.01:continue
            row=(ax,ay,(bx-ax)/l,(by-ay)/l,l,allowed,kind)
            for x in range(math.floor((min(ax,bx)-radius)/GRID),math.floor((max(ax,bx)+radius)/GRID)+1):
                for y in range(math.floor((min(ay,by)-radius)/GRID),math.floor((max(ay,by)+radius)/GRID)+1):grid[x,y].append(row)
    return grid
def refined(gsi,osmgrid,x,y,ux,uy,code,before):
    near=[]
    for ax,ay,vx,vy,n,allowed,kind in osmgrid.get((math.floor(x/GRID),math.floor(y/GRID)),()):
        if code not in allowed or abs(vx*ux+vy*uy)<.94:continue
        f=(x-ax)*vx+(y-ay)*vy
        if not -3<=f<=n+3:continue
        f=max(0,min(n,f));px=ax+vx*f;py=ay+vy*f;dist=math.hypot(x-px,y-py)
        if dist<=45:near.append((dist,px,py,vx,vy,kind))
    if not near:
        # A simulator chord can follow an entirely different stacked corridor.
        # An operator-family-only dark match is insufficient proof for an
        # added route (e.g. Yokosuka tracks beneath Yamanote near Yurakucho).
        return 'unknown' if before in DARK and code not in (set('GMHTCYZNFAISE')|{'Mb'}) else before
    closest=min(row[0] for row in near); votes=set()
    for d,px,py,vx,vy,k in near:
        if d>closest+8:continue
        # A named OSM bridge/tunnel/cutting/embankment is affirmative evidence.
        # A missing tag is NOT evidence of surface. GSI at the named way must
        # show an ordinary or elevated formation before assigning an open type.
        # For a dark GSI response do not use absence of an OSM tunnel tag to
        # disprove the GSI map; treat the disagreement as unresolved.
        if k is None:
            k=classify(sample(gsi,px,py,vx,vy),code)
            if k in DARK:k='unknown'
        votes.add(k)
    if len(votes)==1:return next(iter(votes))
    if votes<=DARK:return 'underground'
    if votes<= {'viaduct','elevated'}:return 'elevated'
    if votes<= {'surface','cutting','embankment'}:return 'surface'
    return 'unknown'
def main():
    p=argparse.ArgumentParser();p.add_argument('pbf',type=pathlib.Path);p.add_argument('--cache',required=True,type=pathlib.Path);a=p.parse_args()
    data=ROOT/'public/data'; fn=data/'track-structures.json';t=json.loads(fn.read_bytes())
    if 'namedWayCheck' in t:raise SystemExit('Regenerate the base GSI table before refining.')
    courses=json.loads((data/'courses.json').read_bytes())
    _,tiles=fetch_tiles(tiles_for(courses),a.cache,t['etag']);gsi=index_tiles(tiles)
    named=named_grid(a.pbf);print('named cells',len(named),flush=True)
    for code,pair in courses.items():
        for dr,tr in enumerate(pair):
            old=t['routes'][code][dr]; ds=[d for d,_ in old];out=[];pi=0;path=tr['path'];total=tr['stops'][-1]['d']
            for start in range(0,math.ceil(total),SAMPLE):
                d=(start+min(total,start+SAMPLE))*.5
                while pi+2<len(path) and path[pi+1][2]<=d:pi+=1
                a0,b=path[pi:pi+2]; dx,dy=b[0]-a0[0],b[1]-a0[1];n=math.hypot(dx,dy)
                f=max(0,min(1,(d-a0[2])/max(.00001,b[2]-a0[2])));before=old[bisect.bisect_right(ds,d)-1][1]
                k=refined(gsi,named,a0[0]+f*dx,a0[1]+f*dy,dx/n,dy/n,code,before) if n else 'unknown'
                if not out or out[-1][1]!=k:out.append([start,k])
            t['routes'][code][dr]=out
    with a.pbf.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
    t['namedWayCheck']={'source':'OpenStreetMap contributors / Geofabrik Kanto','license':'ODbL-1.0','snapshot':a.pbf.name,'sha256':digest}
    fn.write_text(json.dumps(t,ensure_ascii=False,separators=(',',':'))+'\n')
if __name__=='__main__':main()
