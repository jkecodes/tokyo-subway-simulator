"""Station-surroundings extension of public/data/urban (p28).

Adds OSM building outlines (height / levels) and streets / footways within ~400 m of every
real exit of the p27 concourse-audit stations, in the same pack format dense.py writes
(8x8 groups of 256 m cells, gzip JSON, integer decimetres local to the cell).

  python scripts/streets/station-urban.py plan                 # exits, cells, existing coverage
  python scripts/streets/station-urban.py fetch --cache DIR     # Overpass (ODbL), one file per station
  python scripts/streets/station-urban.py build --cache DIR     # merge into public/data/urban

Street widths (p32), first rule that applies, see public/data/urban/README.md for the sources:
  1. OSM `width` (or `est_width`) tag in metres; 2. `lanes` x lane width of the road class (Road Structure Ordinance art. 5);
  3. class table minus the pavement drawn beside it (`sidewalk*=separate` or a mapped footway=sidewalk), 2.0 m a side (art. 11);
  4. the class table as before.

Overpass only; no tile downloads. Existing cells are never overwritten: a cell already listed
in public/data/urban/index.json keeps its data, and cells present in the legacy
public/data/streets index (3 corridors) are left to that source.
"""
import argparse,collections,csv,gzip,json,math,sys,time
from pathlib import Path
import requests
from shapely.geometry import LineString,Polygon,MultiPolygon
from shapely.ops import clip_by_rect,unary_union
sys.path.insert(0,str(Path(__file__).parent))
from compile import CELL,ROOT,pieces

R=6378137*math.cos(math.radians(35.68));Y0=math.asinh(math.tan(math.radians(35.68)))
def to_xy(lon,lat):return (R*(lon-139.75)*math.pi/180,R*(Y0-math.asinh(math.tan(lat*math.pi/180))))
def to_ll(x,z):return (139.75+x/R*180/math.pi,math.atan(math.sinh(Y0-z/R))*180/math.pi)
RADIUS=400
MIRRORS=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter']
UA={'User-Agent':'station-research/1.0'}
def dump(x):return json.dumps(x,separators=(',',':'),allow_nan=False)
def stations():
    d=json.loads((ROOT/'docs/stations/concourse-audit/stations.json').read_text(encoding='utf8'))
    return [s['station'] for s in sorted(d['stations'],key=lambda s:s['rank'])]
def exit_points():
    atlas=json.loads((ROOT/'public/data/stations/passenger-atlas.json').read_text(encoding='utf8'))
    pts=collections.defaultdict(list)
    for name in stations():
        for n in atlas['stations'].get(name,{}).get('exits',[]):
            e=atlas['exits'].get(str(n))
            if e:pts[name].append(tuple(to_xy(e['lon'],e['lat'])))
    with open(ROOT/'docs/stations/exits/exits.csv',encoding='utf8',newline='') as f:
        for r in csv.DictReader(f):
            if r['station'] in pts or r['station'] in stations():
                try:pts[r['station']].append(tuple(to_xy(float(r['lon']),float(r['lat']))))
                except ValueError:pass
    out={}
    for name,l in pts.items():
        keep=[]
        for p in l:
            if all(math.hypot(p[0]-q[0],p[1]-q[1])>40 for q in keep):keep.append(p)   # thin to ~40 m
        out[name]=keep
    return out
def cells_for(points,radius=RADIUS):
    out=set()
    for x,z in points:
        for i in range(math.floor((x-radius)/CELL),math.floor((x+radius)/CELL)+1):
            for j in range(math.floor((z-radius)/CELL),math.floor((z+radius)/CELL)+1):
                dx=max(i*CELL-x,0,x-(i+1)*CELL);dz=max(j*CELL-z,0,z-(j+1)*CELL)
                if dx*dx+dz*dz<=radius*radius:out.add((i,j))
    return out
BASE='fb395258696fe0eeb986f9b90b8307ecfda38fb7'   # p27: public/data/urban before the station extension; its cells are never touched
def base_index():
    import subprocess
    return json.loads(subprocess.check_output(['git','show',BASE+':public/data/urban/index.json'],cwd=ROOT).decode('utf8'))
def existing():
    idx=base_index()
    have={tuple(map(int,k.split(','))) for v in idx['packs'].values() for k in v}
    old=json.loads((ROOT/'public/data/streets/index.json').read_text(encoding='utf8'))
    return have,{tuple(map(int,k.split(','))) for k in old['tiles']}
def query(cells):
    """One bbox clause per run of adjacent cells in a row: exactly the cells that touch a 400 m exit circle."""
    rows=collections.defaultdict(list)
    for i,j in cells:rows[j].append(i)
    parts=[]
    for j,l in sorted(rows.items()):
        l.sort();run=[l[0],l[0]]
        for i in l[1:]+[None]:
            if i is not None and i==run[1]+1:run[1]=i;continue
            lon0,lat0=to_ll(run[0]*CELL,(j+1)*CELL);lon1,lat1=to_ll((run[1]+1)*CELL,j*CELL)
            bb=f'({lat0:.6f},{lon0:.6f},{lat1:.6f},{lon1:.6f})'
            parts.append(f'way["building"]{bb};relation["building"]["type"="multipolygon"]{bb};way["highway"]{bb};')
            if i is not None:run=[i,i]
    return '[out:json][timeout:240];('+''.join(parts)+');out geom tags;'
def fetch(cache,only=None):
    cache.mkdir(parents=True,exist_ok=True);pts=exit_points()
    for name in stations():
        if only and name not in only:continue
        f=cache/f'{name}.json'
        if f.exists():continue
        q=query(cells_for(pts[name]));ok=False
        for attempt in range(6):
            url=MIRRORS[attempt%2]
            try:
                r=requests.post(url,data={'data':q},headers=UA,timeout=240)
                if r.status_code==200 and r.text.lstrip().startswith('{'):
                    d=r.json()
                    if 'elements' in d:f.write_text(dump(d),encoding='utf8');ok=True;print(name,len(d['elements']),'elements',url.split('/')[2],flush=True);break
                print(name,'attempt',attempt,r.status_code,r.text[:80].replace('\n',' '),flush=True)
            except requests.RequestException as e:print(name,'attempt',attempt,type(e).__name__,flush=True)
            time.sleep(20+10*attempt)
        if not ok:print('FAILED',name,flush=True)
        time.sleep(8)
def plan():
    pts=exit_points();have,old=existing();allc=set();rows=[]
    for name in stations():
        c=cells_for(pts[name]);allc|=c
        rows.append((name,len(pts[name]),len(c),len(c&have),len(c&old-have)))
    print('station exits cells inUrban inLegacyOnly');[print(*r) for r in rows]
    print('total cells',len(allc),'already urban',len(allc&have),'legacy-only',len(allc&old-have))
    return pts
# ---------------------------------------------------------------- build
WIDTH={'motorway':17,'motorway_link':9,'trunk':14,'trunk_link':7,'primary':11,'primary_link':7,'secondary':9,'secondary_link':6,
       'tertiary':7,'tertiary_link':5,'residential':4.5,'unclassified':4.5,'living_street':4,'service':3.2,'pedestrian':3,
       'footway':1.5,'path':1.5,'track':2.4,'cycleway':1.5,'road':4.5}
# Lane width by class, metres: Road Structure Ordinance (道路構造令, Cabinet Order 320 of 1970) art. 5 para. 4 --
# type 1 (motorways) 3.5; type 4 (urban) class 1 3.25, classes 2-3 3.0. Arterials -> class 1, other roads -> 3.0.
LANE={'motorway':3.5,'motorway_link':3.5,'trunk':3.25,'trunk_link':3.25,'primary':3.25,'primary_link':3.25,'secondary':3.25,'secondary_link':3.25}
LANE_DEFAULT=3.0
SIDEWALK=2.0      # art. 11 para. 3: pavement at least 2 m wide (3.5 m where pedestrian traffic is heavy)
CARRIAGE=set(WIDTH)-{'pedestrian','footway','path','cycleway','track'}   # classes that have a carriageway
def lane_width(hw):return LANE.get(hw,LANE_DEFAULT)
def tag_width(t):
    for k in('width','est_width'):
        v=num(t.get(k,''))
        if v is not None and 1<=v<=40:return v
def separate_sides(t):
    """Sides (0-2) the tags say have a separately mapped pavement."""
    both=t.get('sidewalk')=='separate' or t.get('sidewalk:both')=='separate'
    return 2 if both else (t.get('sidewalk:left')=='separate')+(t.get('sidewalk:right')=='separate')
def drawn_sides(line,sidewalks):
    """Sides (0-2) of `line` with a mapped footway=sidewalk beside it: at least half of the samples (every 10 m, at least the
    middle) have one within 12 m on that side."""
    if not sidewalks:return 0
    n=max(1,int(line.length//10));hits={1:0,-1:0}
    for q in range(n):
        d=(q+.5)*line.length/n;p=line.interpolate(d);a=line.interpolate(max(0,d-2));b=line.interpolate(min(line.length,d+2))
        tx,tz=b.x-a.x,b.y-a.y
        for side in (1,-1):
            for w in sidewalks:
                if w.distance(p)>12:continue
                c=w.interpolate(w.project(p))
                if side*(tx*(c.y-p.y)-tz*(c.x-p.x))>0:hits[side]+=1;break
    return sum(1 for v in hits.values() if v>=max(1,n/2))
def road_width(t,sidewalks=None,why=None):
    """Width in metres of an OSM highway way for the pack, or None when it is not drawn (bridge, tunnel, indoor, other level)."""
    if t.get('bridge') not in (None,'no') or t.get('tunnel') not in (None,'no') or t.get('indoor') in ('yes','room','area','corridor'):return
    if t.get('layer') not in (None,'0') or t.get('level') not in (None,'0'):return
    hw=t.get('highway')
    if hw not in WIDTH:return
    def done(w,rule):
        if why is not None:why[rule]=why.get(rule,0)+1
        return w
    w=tag_width(t)
    if w is not None:return done(w,'1 width tag')
    if hw in CARRIAGE:
        n=num(t.get('lanes',''))
        if n and 1<=n<=12:return done(round(n*lane_width(hw),2),'2 lanes x lane width')
        sides=separate_sides(t)
        if sides==0 and sidewalks is not None:sides=sidewalks()
        if sides:return done(round(max(lane_width(hw),WIDTH[hw]-SIDEWALK*sides),2),'3 class table minus pavement')
    return done(WIDTH[hw],'4 class table')
def num(v):
    try:return float(str(v).replace('m','').strip().split(';')[0])
    except ValueError:return None
def height(t):
    h=num(t.get('height',''))
    if h is None and t.get('building:levels'):
        n=num(t['building:levels']);h=n*3.1 if n else None
    return h if h and 1<=h<=600 else 0
def skip_building(t):
    if t.get('building')in('no','roof') :return True
    # elevated (layer>=1) outlines are decks / bridges / station hulls over something else; extruded from the ground they would wall off what is under them
    if num(t.get('layer')) is not None and num(t['layer'])!=0:return True
    if num(t.get('level')) is not None and num(t['level'])<0:return True
    if t.get('location')=='underground':return True
    if num(t.get('min_height','0')) or num(t.get('building:min_level','0')):return True
    return False
def ring(geom):return [to_xy(p['lon'],p['lat']) for p in geom]
RULES={};WIDTHS={}
def build(cache,write=True):
    RULES.clear();WIDTHS.clear()
    pts=exit_points();have,old=existing();idx=base_index()
    want={};stationcells={}
    for name in stations():
        c=cells_for(pts[name]);stationcells[name]=c
        for k in c:want.setdefault(k,[]).append(name)
    cell=collections.defaultdict(lambda:{'b':{},'r':{}});stat=collections.defaultdict(collections.Counter);stamp=''
    def target(k):return k in want and k not in have
    for name in stations():
        f=cache/f'{name}.json'
        if not f.exists():print('no cache',name);continue
        d=json.loads(f.read_text(encoding='utf8'));stamp=max(stamp,d.get('osm3s',{}).get('timestamp_osm_base',''))
        sw=[LineString(ring(e['geometry'])) for e in d['elements'] if e['type']=='way' and e.get('tags',{}).get('footway')=='sidewalk' and len(e.get('geometry',[]))>=2]
        for e in d['elements']:
            t=e.get('tags',{})
            if e['type']=='way' and 'highway' in t:
                if e['id'] not in WIDTHS:WIDTHS[e['id']]=road_width(t,(lambda:drawn_sides(LineString(ring(e['geometry'])),sw)) if len(e.get('geometry',[]))>=2 else None,RULES)
                w=WIDTHS[e['id']]   # one width per way, however many station fetches contain it
                if w is None or len(e.get('geometry',[]))<2:continue
                line=LineString(ring(e['geometry']))
                x0,z0,x1,z1=line.bounds
                for i in range(math.floor(x0/CELL),math.floor(x1/CELL)+1):
                    for j in range(math.floor(z0/CELL),math.floor(z1/CELL)+1):
                        k=(i,j)
                        if k not in stationcells[name] or not target(k):continue
                        for p in pieces(clip_by_rect(line,i*CELL,j*CELL,(i+1)*CELL,(j+1)*CELL),'LineString'):
                            if p.length<.4:continue
                            row=[round(v) for x,z in p.coords for v in ((x-i*CELL)*10,(z-j*CELL)*10)]
                            cell[k]['r'][dump([w,row])]=[w,row]   # exact duplicates (same way fetched for two stations) collapse, as dense.py does
            elif 'building' in t and not skip_building(t):
                rings=[]
                if e['type']=='way' and len(e.get('geometry',[]))>=4:rings=[[ring(e['geometry'])]]
                elif e['type']=='relation':
                    outs=[ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='outer' and m.get('geometry') and len(m['geometry'])>=4 and m['geometry'][0]==m['geometry'][-1]]
                    ins=[ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='inner' and m.get('geometry') and len(m['geometry'])>=4 and m['geometry'][0]==m['geometry'][-1]]
                    rings=[[o]+[h for h in ins if Polygon(o).buffer(0).contains(Polygon(h).representative_point())] for o in outs if len(o)>=4]
                for rs in rings:
                    try:poly=Polygon(rs[0],rs[1:])
                    except ValueError:continue
                    if not poly.is_valid:poly=poly.buffer(0)
                    if poly.is_empty or poly.geom_type!='Polygon' or poly.area<5:continue
                    x0,z0,x1,z1=poly.bounds;cx=(x0+x1)/2;cz=(z0+z1)/2;k=(math.floor(cx/CELL),math.floor(cz/CELL))
                    if k not in stationcells[name] or not target(k):continue
                    out=[[round(v) for x,z in r for v in ((x-k[0]*CELL)*10,(z-k[1]*CELL)*10)] for r in rs]
                    out=[o if o[:2]==o[-2:] else o+o[:2] for o in out]   # rings stay closed (tests/urban-packs checks it)
                    if any(len(o)<6 for o in out):continue
                    key=(e['type'],e['id'])
                    if key not in cell[k]['b']:cell[k]['b'][key]=[height(t),*out];stat[name]['buildings']+=1
    packs=collections.defaultdict(dict);new=0;sizes=collections.Counter()
    for k,data in sorted(cell.items()):
        b=[v for _,v in sorted(data['b'].items())];r=[v for _,v in sorted(data['r'].items())]
        if not(b or r):continue
        packs[k[0]//8,k[1]//8][f'{k[0]},{k[1]}']={'b':b,'r':r};new+=1
    print('new cells',new,'packs touched',len(packs),flush=True);print('width rule used (ways):',dict(sorted(RULES.items())),flush=True)
    if not write:return stat
    out=ROOT/'public/data/urban'
    for (i,j),rows in sorted(packs.items()):
        name=f'{i}_{j}';fp=out/(name+'.bin')
        merged=json.loads(gzip.decompress(fp.read_bytes())) if fp.exists() else {}
        merged.update(rows)   # new cells only; existing cells are never overwritten (target())
        raw=gzip.compress(dump(merged).encode(),compresslevel=6,mtime=0);fp.write_bytes(raw)
        cur=idx['packs'].setdefault(name,[]);cur[:]=sorted(set(cur)|set(rows),key=lambda s:tuple(map(int,s.split(','))))
    c=idx['counts'];c['buildings']+=sum(len(v['b']) for r in packs.values() for v in r.values());c['roads']+=sum(len(v['r']) for r in packs.values() for v in r.values())
    c['renderHeight']+=sum(1 for r in packs.values() for v in r.values() for b in v['b'] if b[0])
    idx['stationExtension']={'script':'scripts/streets/station-urban.py','radiusM':RADIUS,'source':'OpenStreetMap via Overpass API','osmBase':stamp,'license':'ODbL-1.0','attribution':'© OpenStreetMap contributors','cells':new,
        'height':'height tag, else building:levels x 3.1 m, else 0 (renderer fallback). Not surveyed architecture.'}
    (out/'index.json').write_text(dump(idx)+'\n',encoding='utf8')
    return stat
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('cmd',choices=['plan','fetch','build']);ap.add_argument('--cache',type=Path);ap.add_argument('--only',nargs='*');a=ap.parse_args()
    if a.cmd=='plan':plan()
    elif a.cmd=='fetch':fetch(a.cache,a.only)
    else:
        st=build(a.cache)
        for n,c in st.items():print(n,dict(c))
