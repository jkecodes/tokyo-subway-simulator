"""Map GSI railway-state attributes onto *existing* directional simulator paths.

Uses only needed z14 tiles from the official PMTiles archive, via HTTP Range.
The downloaded source is version-pinned. Raw map tiles are never shipped.
See docs/track-structures.md for attribution, method and uncertainty.
"""
import argparse, collections, concurrent.futures, functools, gzip, hashlib
import json, math, pathlib, time, urllib.request
from mapbox_vector_tile.decoder import TileData
from pmtiles.tile import deserialize_header, deserialize_directory, find_tile, zxy_to_tileid

ROOT = pathlib.Path(__file__).resolve().parents[2]
URL = 'https://cyberjapandata.gsi.go.jp/xyz/optimal_bvmap-v1/optimal_bvmap-v1.pmtiles'
ZOOM = 14
LAT, LON = 35.68, 139.75
ORIGIN = ((LON + 180) / 360 * 2**ZOOM, (1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) * 2**(ZOOM-1))
UNIT = 2 * math.pi * 6378137 * math.cos(math.radians(LAT)) / 2**ZOOM
SAMPLE = 12
MAX_OFFSET = 20
GRID = 64
KINDS = {'通常部': 'surface', '橋・高架': 'elevated', 'トンネル': 'tunnel', '地下': 'underground'}
METRO = set('GMHTCYZNFAISE') | {'Mb'}
THROUGH = {'FT','ZD','NM','IM','TB','CJ'}
TOKYU = {'DT','TQ','OM','IK','TM','SG','KD','MG','SH'}

def ranges(offset, size):
    return '%d-%d' % (offset, offset+size-1)

def download(offset, size, etag=None):
    span = ranges(offset, size)
    # Distinct URLs permit intermediary caches that cannot serve different Range
    # values under a single cache key. Verify Content-Range, length and ETag.
    headers = {'Range': 'bytes='+span, 'User-Agent':'Tokyo-rail-sim/track-structures-1'}
    if etag: headers['If-Match'] = etag
    for attempt in range(3):
        try:
            req=urllib.request.Request(URL+'?chunk=%d-%d'%(offset,size), headers=headers)
            with urllib.request.urlopen(req,timeout=35) as r:
                if r.status!=206 or not r.headers['Content-Range'].startswith('bytes '+span+'/'):
                    raise ValueError('server did not supply requested range')
                if etag and r.headers['ETag'] != etag: raise ValueError('archive changed during import')
                data=r.read(size+1)
                if len(data)!=size: raise ValueError('wrong response size')
                return data, r.headers['ETag']
        except (OSError, ValueError):
            if attempt==2: raise
            time.sleep(2**attempt)

def unpack(payload):
    decoder=TileData(gzip.decompress(payload) if payload.startswith(b'\x1f\x8b') else payload)
    records=[]
    for layer in decoder.tile.layers:
        if layer.name != 'RailCL': continue
        for f in layer.features:
            if f.type != 2: continue
            p={layer.keys[k]:decoder.parse_value(layer.values[v]) for k,v in zip(f.tags[::2],f.tags[1::2])}
            if p.get('vt_code')!=8201: continue
            geom=decoder.parse_geometry(f.geometry, f.type, layer.extent, True, None)
            for path in (geom['coordinates'] if geom['type']=='MultiLineString' else [geom['coordinates']]):
                records.append([p.get('vt_rtcode',''),p.get('vt_railstate',''),path,layer.extent])
    return records

def tiles_for(courses):
    # Include immediately adjacent tiles at edges: rail match distance is 20 m.
    tiles=set()
    for pair in courses.values():
        for tr in pair:
            # A few simplified or chord geometries have long edges. Sample them
            # too, rather than assuming every crossed tile contains a vertex.
            path=tr['path']
            for a,b in zip(path,path[1:]):
                n=max(1, math.ceil((b[2]-a[2])/100))
                for j in range(n+1):
                    f=j/n; x=a[0]+(b[0]-a[0])*f; y=a[1]+(b[1]-a[1])*f
                    for dx,dy in ((-25,-25),(-25,25),(25,-25),(25,25)):
                        tiles.add((math.floor(ORIGIN[0]+(x+dx)/UNIT),math.floor(ORIGIN[1]+(y+dy)/UNIT)))
    return sorted(tiles)

def fetch_tiles(tiles, cache, offline_etag=None):
    if offline_etag:
        folder=cache/hashlib.sha256(offline_etag.encode()).hexdigest()[:20]
        files=[(xy,folder/('%s-%s.json.gz'%xy)) for xy in tiles]
        if not all(f.is_file() for _,f in files):raise ValueError('incomplete offline cache')
        return offline_etag,files
    header,etag=download(0,127)
    if not etag: raise ValueError('archive lacks version identity')
    cache=cache/hashlib.sha256(etag.encode()).hexdigest()[:20]
    cache.mkdir(parents=True,exist_ok=True)
    dest=lambda xy: cache/('%s-%s.json.gz'%xy)
    h=deserialize_header(header)
    @functools.lru_cache(maxsize=100)
    def directory(o,s):
        return deserialize_directory(download(o,s,etag)[0])
    root=directory(h['root_offset'],h['root_length'])
    todo=[]
    for x,y in tiles:
        if dest((x,y)).exists():continue
        t=zxy_to_tileid(ZOOM,x,y); d=root
        for _ in range(4):
            e=find_tile(d,t)
            if not e: dest((x,y)).write_bytes(gzip.compress(b'[]',mtime=0)); break
            if e.run_length:
                todo.append((h['tile_data_offset']+e.offset,e.length,(x,y)));break
            d=directory(h['leaf_directory_offset']+e.offset,e.length)
        else: raise ValueError('unsupported archive directory depth')
    # Cluster nearby requested ranges to reduce load without downloading the country.
    groups=[]
    for row in sorted(todo):
        o,s,_=row
        if not groups or o-(groups[-1][-1][0]+groups[-1][-1][1])>24576 or o+s-groups[-1][0][0]>900_000:
            groups.append([])
        groups[-1].append(row)
    print('GSI',etag,'tiles:',len(tiles),'uncached:',len(todo),'range requests:',len(groups),flush=True)
    def batch(rows):
        first=rows[0][0]; last=rows[-1][0]+rows[-1][1]
        data=download(first,last-first,etag)[0]
        for o,s,xy in rows:
            rec=unpack(data[o-first:o-first+s])
            path=dest(xy); temp=path.with_suffix('.partial')
            temp.write_bytes(gzip.compress(json.dumps(rec,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
            temp.replace(path)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for i,_ in enumerate(pool.map(batch,groups)):
            if i%25==0: print('fetched block',i+1,'/',len(groups),flush=True)
    return etag,[(xy,dest(xy)) for xy in tiles]

def index_tiles(files):
    grid=collections.defaultdict(list); values=collections.Counter()
    for (tx,ty),path in files:
        for rt,state,pts,extent in json.loads(gzip.decompress(path.read_bytes())):
            values[(rt,state)]+=1
            # Don't throw away unrecognised states: a nearby unsupported feature
            # should make a match ambiguous rather than proving a parallel track.
            kind=KINDS.get(state,'unknown')
            xy=[((tx-ORIGIN[0]+u/extent)*UNIT,(ty-ORIGIN[1]+v/extent)*UNIT) for u,v in pts]
            for (ax,ay),(bx,by) in zip(xy,xy[1:]):
                dx,dy=bx-ax,by-ay; norm=math.hypot(dx,dy)
                if norm<.01: continue
                row=(ax,ay,dx/norm,dy/norm,norm,kind,rt)
                for i in range(math.floor((min(ax,bx)-MAX_OFFSET)/GRID),math.floor((max(ax,bx)+MAX_OFFSET)/GRID)+1):
                    for j in range(math.floor((min(ay,by)-MAX_OFFSET)/GRID),math.floor((max(ay,by)+MAX_OFFSET)/GRID)+1): grid[i,j].append(row)
    print('source states',values,flush=True)
    return grid

def sample(grid,x,y,ux,uy):
    candidates={}
    for ax,ay,vx,vy,n,k,rt in grid.get((math.floor(x/GRID),math.floor(y/GRID)),()):
        dot=abs(vx*ux+vy*uy)
        if dot < .94: continue  # reject crossing tracks (>20°)
        f=(x-ax)*vx+(y-ay)*vy
        if f < -3 or f>n+3: continue
        f=max(0,min(n,f)); offset=math.hypot(x-ax-vx*f,y-ay-vy*f)
        if offset>MAX_OFFSET:continue
        key=(k,rt); candidates[key]=min(offset,candidates.get(key,1.e9))
    return candidates

def classify(candidates,code):
    # Through services cross operator classes. Only accept consensus there.
    def family(rt):
        if code in THROUGH: return rt in ('JR','JR以外','地下鉄')
        if code in METRO: return rt in ('地下鉄','JR以外')
        if code=='SG': return rt in ('路面','JR以外')
        if code in TOKYU: return rt in ('JR以外','地下鉄')
        return rt=='JR'
    vals={k:v for k,v in candidates.items() if family(k[1])}
    if not vals:return 'unknown'
    nearest=min(vals.values())
    near={k for (k,rt),v in vals.items() if v<=nearest+12}
    # Underground and tunnel are both dark, but preserve descriptive precision
    # only where one class is unambiguous.
    if len(near)==1:return next(iter(near))
    if near<= {'tunnel','underground'}:return 'underground'
    return 'unknown'

def runs(tr,code,grid):
    path=tr['path']; length=tr['stops'][-1]['d']; out=[]; j=0
    for start in range(0,math.ceil(length),SAMPLE):
        d=(start+min(length,start+SAMPLE))/2
        while j+2<len(path) and path[j+1][2]<=d:j+=1
        a,b=path[j:j+2]; f=max(0,min(1,(d-a[2])/max(.00001,b[2]-a[2])))
        dx,dy=b[0]-a[0],b[1]-a[1]; n=math.hypot(dx,dy)
        k=classify(sample(grid,a[0]+dx*f,a[1]+dy*f,dx/n,dy/n),code) if n else 'unknown'
        if not out or out[-1][1]!=k:out.append([start,k])
    return out

def main():
    p=argparse.ArgumentParser();p.add_argument('--cache',type=pathlib.Path,required=True)
    p.add_argument('--cached-etag',help='reuse this complete cached version without any network request')
    args=p.parse_args()
    courses=json.loads((ROOT/'public/data/courses.json').read_bytes())
    etag,files=fetch_tiles(tiles_for(courses),args.cache,args.cached_etag)
    grid=index_tiles(files)
    results={code:[runs(t,code,grid) for t in pair] for code,pair in courses.items()}
    artifact={'source':'GSI optimal_bvmap-v1 / RailCL / z14','etag':etag,'sampleMetres':SAMPLE,'routes':results}
    (ROOT/'public/data/track-structures.json').write_text(json.dumps(artifact,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(results),'routes')
if __name__=='__main__':main()
