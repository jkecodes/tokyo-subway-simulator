"""Bounded, reproducible OSM/OpenMapTiles neighbourhood extract for the 3D simulator.
Run from project root with Node 24 and compile.py's Python requirements:
python scripts/streets/dense.py --cache /path/to/cache
No Overpass/planet downloads. Reuses the 19 prior source tiles. No invented outlines.
"""
import argparse,collections,gzip,hashlib,json,math,subprocess,threading,time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests,mapbox_vector_tile
from shapely.geometry import box, Polygon, LineString
from shapely.ops import clip_by_rect
from compile import CELL, TILE, OX, OZ, ROOT, SNAPSHOT, road_width, pieces

def dump(x):return json.dumps(x,separators=(',',':'),allow_nan=False)
def pointkey(x,z):return math.floor(x/CELL),math.floor(z/CELL)
def records():return json.loads(subprocess.check_output(['node',str(ROOT/'scripts/streets/urban-samples.mjs')]))
# Continuous Tokyu city neighbourhoods first, and a previously blank JR corridor.
# Bounded source area, not a claim of full Tokyo coverage. All other lines that
# actually pass through these same source squares can also use their geometry.
SPANS={'SG':(0,6000),'TM':(0,6000),'IK':(0,11000),'OM':(0,13000),
       'DT':(8500,18000),'JV':(23000,26500),'IN':(0,13500),'JQ':(0,7000),'KA':(0,3550)}
RADIUS=240
def tilekey(x,z):return math.floor((x+OX)/TILE),math.floor((z+OZ)/TILE)
def plan(samples):
 tiles=set()
 for route,(lo,hi) in SPANS.items():
  for x,z,d,_ in samples[route]:
   if not lo<=d<=hi:continue
   a,b=tilekey(x-RADIUS-100,z-RADIUS-100);c,f=tilekey(x+RADIUS+100,z+RADIUS+100)
   tiles.update((i,j) for i in range(a,c+1) for j in range(b,f+1))
 return sorted(tiles)
def chosen_cells(samples):
 wanted=set()
 for road in samples.values():
  for x,z,_,_ in road:
   a,b=pointkey(x-RADIUS,z-RADIUS);c,d=pointkey(x+RADIUS,z+RADIUS)
   for i in range(a,c+1):
    for j in range(b,d+1):
     dx=max(i*CELL-x,0,x-(i+1)*CELL);dz=max(j*CELL-z,0,z-(j+1)*CELL)
     if dx*dx+dz*dz<=RADIUS**2:wanted.add((i,j))
 return wanted
def getfiles(keys,cache):
 # Do not make automated follow-up area downloads. Stop before the provider's
 # 50 MB offline-download budget, including originals already in cache.
 cache.mkdir(exist_ok=True,parents=True);limit=48_000_000
 files={k:cache/f'14_{k[0]}_{k[1]}.pbf' for k in keys}
 total=sum(f.stat().st_size for f in files.values() if f.exists());lock=threading.Lock()
 def fetch(item):
  nonlocal total
  (i,j),f=item
  if f.exists():return
  for attempt in range(3):
   raw=bytearray()
   try:
    with requests.get(SNAPSHOT.format(z=14,x=i,y=j),headers={'User-Agent':'JKETokyoSubwaySimulator/1.0 bounded urban corridor extract'},stream=True,timeout=40) as r:
     r.raise_for_status()
     for buf in r.iter_content(65536):
      with lock:
       total+=len(buf)
       if total>limit:raise ValueError('Source byte budget exceeded')
      raw.extend(buf)
    f.write_bytes(raw);return
   except requests.RequestException:
    if attempt==2:raise
    time.sleep(1+attempt)
 if total>limit:raise ValueError('Source byte budget exceeded')
 with ThreadPoolExecutor(max_workers=2) as pool:list(pool.map(fetch,files.items()))
 print('source files',len(files),'bytes',total,flush=True)
 return files
def normring(r):
 # Normalize equivalent starts and winding after precision reduction (closed ring).
 q=[tuple(r[k:k+2]) for k in range(0,len(r)-2,2)]
 lo=min(q)
 return min(min(tuple(t[i:]+t[:i]) for i,v in enumerate(t) if v==lo) for t in (q,q[::-1]))
def source_ring(k,r,scale):
 # Compare on the original z14/4096 grid. The v1 cells are rounded to a
 # centimetre, dense packs to a decimetre, so metre-string keys may not match.
 return normring([round(((k[ix%2]*CELL+v*scale)+(OX,OZ)[ix%2])*4096/TILE)
                  for ix,v in enumerate(r)])
def process(tile,f,wanted,old):
 i,j=tile;bx=i*TILE-OX;bz=j*TILE-OZ
 decoded=mapbox_vector_tile.decode(f.read_bytes(),default_options={'y_coord_down':True})
 cell=collections.defaultdict(lambda:{'b':{},'r':[]})
 for name in ('building','transportation'):
  layer=decoded.get(name,{});extent=layer.get('extent',4096);s=TILE/extent
  for feat in layer.get('features',[]):
   p=feat['properties'];g=feat['geometry'];typ=g['type'];co=g['coordinates']
   if name=='building':
    if p.get('hide_3d') or p.get('render_min_height',0)!=0:continue
    height=p.get('render_height',0);height=height if isinstance(height,(int,float)) and 1<=height<=600 else 0
    # OpenMapTiles packs many independent houses of the same height into one
    # MultiPolygon. Boundary-touching components can invalidate the collection
    # without invalidating their individual polygons. Validate *per polygon*.
    for rings in ([co] if typ=='Polygon' else co if typ=='MultiPolygon' else []):
     if not rings:continue
     xx,zz=zip(*rings[0]);lx,hx=min(xx),max(xx);lz,hz=min(zz),max(zz)
     # Skip all tile-edge fragments; never close a missing facade artificially.
     if min(lx,lz)<=0 or max(hx,hz)>=extent:continue
     a,b=pointkey(bx+.5*(lx+hx)*s,bz+.5*(lz+hz)*s)
     if (a,b) not in wanted:continue
     polygon=Polygon(rings[0],rings[1:])
     if not polygon.is_valid or polygon.area*s*s<5:continue
     # Local decimetres reduce download size while retaining z14 resolution.
     out=[[round(u) for x,z in ring for u in ((bx+x*s-a*CELL)*10,(bz+z*s-b*CELL)*10)] for ring in rings]
     sig=normring(out[0]);cell[a,b]['b'].setdefault(sig,[height,*out])
   else:
    w=road_width(p)
    if w is None:continue
    for line in ([co] if typ=='LineString' else co if typ=='MultiLineString' else []):
     if len(line)<2:continue
     xs,zs=zip(*line);xmin=max(0,min(xs));xmax=min(extent,max(xs));zmin=max(0,min(zs));zmax=min(extent,max(zs))
     a,b=pointkey(bx+xmin*s,bz+zmin*s);c,d=pointkey(bx+xmax*s,bz+zmax*s)
     if xmin>xmax or zmin>zmax:continue
     cells=[(k,l) for k in range(a,c+1) for l in range(b,d+1) if (k,l) in wanted and (k,l) not in old]
     if not cells:continue
     obj=LineString([(bx+x*s,bz+z*s) for x,z in line])
     for k,l in cells:
      ax=max(bx,k*CELL);ay=max(bz,l*CELL);ex=min(bx+TILE,(k+1)*CELL);ey=min(bz+TILE,(l+1)*CELL)
      if ax>=ex or ay>=ey:continue
      for path in pieces(clip_by_rect(obj,ax,ay,ex,ey),'LineString'):
       if path.length<.4:continue
       row=[round(v) for x,z in path.coords for v in ((x-k*CELL)*10,(z-l*CELL)*10)]
       cell[k,l]['r'].append([w,row])
 return cell
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--cache',required=True,type=Path);ap.add_argument('--plan',action='store_true');args=ap.parse_args()
 s=records();wanted=chosen_cells(s);keys=plan(s);print('tiles:',len(keys),'sampled routes:',len(s),flush=True)
 if len(keys)>95:raise ValueError('tile budget')
 if args.plan:return
 files=getfiles(keys,args.cache);out=ROOT/'public/data/urban';out.mkdir(exist_ok=True)
 oldindex=json.loads((ROOT/'public/data/streets/index.json').read_text());old={tuple(map(int,k.split(','))) for k in oldindex['tiles']}
 cells=collections.defaultdict(lambda:{'r':[],'b':{}});sources={}
 for n,((i,j),f) in enumerate(files.items()):
  sources[f'14/{i}/{j}']=hashlib.sha256(f.read_bytes()).hexdigest()
  for k,data in process((i,j),f,wanted,old).items():
   cells[k]['b'].update(data['b']);cells[k]['r'].extend(data['r'])
  if n%8==0:print('processed',n+1,'/',len(files),flush=True)
 packs=collections.defaultdict(dict);types=collections.Counter();centers=collections.defaultdict(list);fill=[]
 def add_center(dest,k,r):
  x=r[::2];z=r[1::2];cx=k[0]*CELL+(min(x)+max(x))*.05;cz=k[1]*CELL+(min(z)+max(z))*.05;dest[pointkey(cx,cz)].append((cx,cz))
 # Keep original geometries in cells with incomplete new source. Recover old
 # source precision before deduplication, including centroid-vs-bbox differences.
 original=set();prior=collections.defaultdict(list)
 for k in old:
  t=json.loads((ROOT/'public/data/streets'/f'{k[0]}_{k[1]}.json').read_text())
  for _,r,*_ in t['b']:
   original.add(source_ring(k,r,1))
   row=[round(v*10) for v in r];add_center(centers,k,row);add_center(prior,k,row)

 for k,data in sorted(cells.items()):
  b=[];a,j=k
  for _,row in sorted(data['b'].items()):
   outer=row[1]
   if source_ring(k,outer,.1) in original:continue
   add_center(centers,k,outer);b.append(row)
  r=[v for _,v in sorted({dump(v):v for v in data['r']}.items())]
  if not (b or r):continue
  if b:fill.append(k)
  key=f'{a},{j}';packs[a//8,j//8][key]={'b':b,'r':r}
  types['buildings']+=len(b);types['roads']+=len(r)
  types['renderHeight']+=sum(bool(row[0]) for row in b)
 index={'version':1,'cellSize':CELL,'packSize':8,'unitMeters':0.1,'packs':{},'sourceTiles':sources,'counts':dict(types),'source':SNAPSHOT,'license':'ODbL-1.0','attribution':'OpenFreeMap © OpenMapTiles; © OpenStreetMap contributors','height':'render_height is a cartographic estimate. Zero uses the renderer fallback; not surveyed architecture.'}
 for (i,j),rows in sorted(packs.items()):
  name=f'{i}_{j}';raw=gzip.compress(dump(rows).encode(),compresslevel=6,mtime=0)
  (out/(name+'.bin')).write_bytes(raw);index['packs'][name]=list(rows)
 (out/'index.json').write_text(dump(index)+'\n')
 # A positive sample requires a real building centre <=200 m, not merely a
 # downloaded square, a nearby highway, or a legacy generic skyline proxy.
 def near(x,z,lookup):
  a,b=pointkey(x-200,z-200);c,d=pointkey(x+200,z+200)
  return any((u-x)**2+(v-z)**2<=200**2 for i in range(a,c+1) for j in range(b,d+1) for u,v in lookup.get((i,j),()))
 coverage={}
 for code,road in s.items():
  coverage[code]={'outdoorM':sum(p[3] for p in road),'priorFootprintWithin200mM':sum(w for x,z,d,w in road if near(x,z,prior)),'footprintWithin200mM':sum(w for x,z,d,w in road if near(x,z,centers))}
 (out/'coverage.json').write_text(json.dumps({'method':'Forward outdoor midpoint every 100 m; real bbox-centre <=200 m including original 3-corridor collection; not a scene visibility or bidirectional metric. Through services overlap.','routes':coverage},indent=2)+'\n')
 print(dict(types),'cells',sum(map(len,packs.values())),'packs',len(packs),flush=True)
if __name__=='__main__':main()
