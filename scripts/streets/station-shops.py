"""Real shops around and inside the 30 p27 stations (p33). OpenStreetMap via Overpass (ODbL).

  python scripts/streets/station-shops.py fetch --cache DIR    # one Overpass file per station (retries, two mirrors)
  python scripts/streets/station-shops.py build --cache DIR    # -> public/data/shops/<station>.json + index.json
  ... fetch|build --cache DIR --extra 銀座                         # also stations outside the 30 (exits from the atlas / exits.csv)

`build` rewrites only the stations whose cache file exists; index.json keeps the other stations' rows.

Reuses the projection, exit points and cell helpers of station-urban.py, so x/z are the metres of public/data/urban.
Rules are written in public/data/shops/README.md.
"""
import argparse,collections,importlib.util,json,math,re,sys,time
from pathlib import Path
import requests
from shapely.geometry import LineString,Point,Polygon
from shapely.ops import nearest_points
HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('su',HERE/'station-urban.py');su=importlib.util.module_from_spec(spec);spec.loader.exec_module(su)
ROOT=su.ROOT;dump=su.dump
RANGE=250      # m from a real exit
SEARCH=400     # cells fetched: whatever lies inside a station area but farther than RANGE from an exit is still found
KINDS='cafe|restaurant|fast_food|bank|atm|pharmacy'
def stations(extra=()):return su.stations()+[n for n in extra if n not in su.stations()]
def exit_points(extra=()):
    """su.exit_points() plus, for each extra station, its atlas exits and exits.csv rows (same ~40 m thinning)."""
    pts=su.exit_points();extra=[n for n in extra if n not in pts]
    if not extra:return pts
    import csv
    atlas=json.loads((ROOT/'public/data/stations/passenger-atlas.json').read_text(encoding='utf8'));raw=collections.defaultdict(list)
    for name in extra:
        for n in atlas['stations'].get(name,{}).get('exits',[]):
            e=atlas['exits'].get(str(n))
            if e:raw[name].append(tuple(su.to_xy(e['lon'],e['lat'])))
    with open(ROOT/'docs/stations/exits/exits.csv',encoding='utf8',newline='') as f:
        for r in csv.DictReader(f):
            if r['station'] in extra:
                try:raw[r['station']].append(tuple(su.to_xy(float(r['lon']),float(r['lat']))))
                except ValueError:pass
    for name,l in raw.items():
        keep=[]
        for p in l:
            if all(math.hypot(p[0]-q[0],p[1]-q[1])>40 for q in keep):keep.append(p)
        pts[name]=keep
    return pts
def query(cells):
    rows=collections.defaultdict(list)
    for i,j in cells:rows[j].append(i)
    parts=[]
    for j,l in sorted(rows.items()):
        l.sort();run=[l[0],l[0]]
        for i in l[1:]+[None]:
            if i is not None and i==run[1]+1:run[1]=i;continue
            lon0,lat0=su.to_ll(run[0]*su.CELL,(j+1)*su.CELL);lon1,lat1=su.to_ll((run[1]+1)*su.CELL,j*su.CELL)
            bb=f'({lat0:.6f},{lon0:.6f},{lat1:.6f},{lon1:.6f})'
            parts.append(f'nwr["shop"]{bb};nwr["amenity"~"^({KINDS})$"]{bb};way["railway"="station"]{bb};relation["railway"="station"]{bb};way["building"="train_station"]{bb};way["highway"]{bb};')
            if i is not None:run=[i,i]
    return '[out:json][timeout:240];('+''.join(parts)+');out geom tags;'
def fetch(cache,only=None,extra=()):
    cache.mkdir(parents=True,exist_ok=True);pts=exit_points(extra)
    for name in stations(extra):
        if name not in pts:print('no exits',name);continue
        if only and name not in only:continue
        f=cache/f'{name}.json'
        if f.exists():continue
        q=query(su.cells_for(pts[name],SEARCH));ok=False
        for attempt in range(8):
            url=su.MIRRORS[attempt%2]
            try:
                r=requests.post(url,data={'data':q},headers=su.UA,timeout=260)
                if r.status_code==200 and r.text.lstrip().startswith('{'):
                    d=r.json()
                    if 'elements' in d:f.write_text(dump(d),encoding='utf8');ok=True;print(name,len(d['elements']),'elements',flush=True);break
                print(name,'attempt',attempt,r.status_code,flush=True)
            except requests.RequestException as e:print(name,'attempt',attempt,type(e).__name__,flush=True)
            time.sleep(20+10*attempt)
        if not ok:print('FAILED',name,flush=True)
        time.sleep(8)
FOOD={'supermarket','bakery','confectionery','deli','butcher','seafood','greengrocer','beverages','alcohol','wine','tea','coffee','pastry','food','convenience_store','health_food','frozen_food','farm','cheese','chocolate','ice_cream','spices','rice'}
SERVICE={'hairdresser','beauty','laundry','dry_cleaning','travel_agency','copyshop','massage','tailor','car_repair','locksmith','photo','repair','ticket','funeral_directors','nail_salon','tattoo','pet_grooming','storage_rental','printer_ink'}
def category(t):
    a=t.get('amenity');s=t.get('shop')
    if a=='cafe':return 'cafe'
    if a in('restaurant','fast_food'):return 'food'
    if a in('bank','atm'):return 'bank'
    if a=='pharmacy':return 'service'
    if s=='convenience':return 'convenience'
    if s=='yes':return 'other'
    if s in FOOD:return 'food'
    if s in SERVICE:return 'service'
    return 'retail'
def lvl(t):
    for k in('level','addr:floor','level:ref'):
        v=t.get(k)
        if v:
            m=re.match(r'\s*(-?\d+(?:\.\d+)?)',str(v).replace('B','-').replace('b','-'))
            if m:
                x=float(m.group(1));return int(x) if x==int(x) else x
    return None
def centre(e):
    if e['type']=='node':return su.to_xy(e['lon'],e['lat'])
    g=list(e.get('geometry',[]))
    for m in e.get('members',[]):g+=m.get('geometry',[]) or []
    if not g:return None
    xy=[su.to_xy(p['lon'],p['lat']) for p in g]
    xs=[p[0] for p in xy];zs=[p[1] for p in xy]
    if e['type']=='way' and len(xy)>=4 and g[0]==g[-1]:
        c=Polygon(xy).buffer(0).representative_point() if False else Polygon(xy).buffer(0).centroid
        return (c.x,c.y) if not c.is_empty else ((min(xs)+max(xs))/2,(min(zs)+max(zs))/2)
    return ((min(xs)+max(xs))/2,(min(zs)+max(zs))/2)
def station_polys(els):
    out=[]
    for e in els:
        t=e.get('tags',{})
        if not(t.get('railway')=='station' or t.get('building')=='train_station'):continue
        rings=[]
        if e['type']=='way' and len(e.get('geometry',[]))>=4 and e['geometry'][0]==e['geometry'][-1]:rings=[su.ring(e['geometry'])]
        elif e['type']=='relation':
            rings=[su.ring(m['geometry']) for m in e.get('members',[]) if m.get('role')=='outer' and len(m.get('geometry',[]))>=4 and m['geometry'][0]==m['geometry'][-1]]
        for r in rings:
            p=Polygon(r)
            if not p.is_valid:p=p.buffer(0)
            if not p.is_empty and p.geom_type=='Polygon':out.append(p.buffer(5))
    return out
def build(cache,extra=()):
    pts=exit_points(extra);out=ROOT/'public/data/shops';out.mkdir(parents=True,exist_ok=True)
    old=out/'index.json';prev=json.loads(old.read_text(encoding='utf8')) if old.exists() else {}
    index={'stations':dict(prev.get('stations',{}))};stamp=prev.get('osmBase','')
    for name in stations(extra):
        f=cache/f'{name}.json'
        if not f.exists():print('no cache',name);continue
        d=json.loads(f.read_text(encoding='utf8'));stamp=max(stamp,d.get('osm3s',{}).get('timestamp_osm_base',''));els=d['elements']
        polys=station_polys(els);ex=[Point(p) for p in pts[name]]
        roads=[]
        for e in els:
            t=e.get('tags',{})
            if e['type']=='way' and 'highway' in t and len(e.get('geometry',[]))>=2:
                w=su.road_width(t)
                if w:roads.append((LineString(su.ring(e['geometry'])),w))
        shops={}
        for e in els:
            t=e.get('tags',{})
            if not('shop' in t or t.get('amenity') in KINDS.split('|')):continue
            if t.get('shop') in('vending_machine','vacant','no','disused','office') or t.get('amenity')=='vending_machine':continue
            if t.get('office') and 'shop' not in t:continue
            nm=t.get('name') or t.get('name:ja')
            if not nm and t.get('shop') in(None,'yes'):continue   # no name and no usable kind
            c=centre(e)
            if not c:continue
            pt=Point(c);near=min((pt.distance(x) for x in ex),default=1e9)
            ins=any(p.contains(pt) for p in polys);lv=lvl(t)
            inst=ins or 'indoor' in t or (lv is not None and lv<0 and near<=150)
            if near>RANGE and not inst:continue
            r={'osm':('n' if e['type']=='node' else 'w' if e['type']=='way' else 'r')+str(e['id']),'name':nm or None}
            if t.get('name:en'):r['name:en']=t['name:en']
            if t.get('brand'):r['brand']=t['brand']
            r['kind']=t.get('shop') or t.get('amenity');r['category']=category(t)
            r['x']=round(c[0],1);r['z']=round(c[1],1);r['level']=lv;r['inStation']=bool(inst)
            if t.get('opening_hours'):r['opening_hours']=t['opening_hours']
            if e['type']!='node' and roads:
                best=None
                for line,w in roads:
                    dd=pt.distance(line)
                    if dd<=100 and(best is None or dd<best[0]):best=(dd,line,w)
                if best:
                    dd,line,w=best;q=nearest_points(line,pt)[0]
                    if dd>0:
                        k=min(w/2,dd)/dd;r['front']={'x':round(q.x+(c[0]-q.x)*k,1),'z':round(q.y+(c[1]-q.y)*k,1)}
                    else:r['front']={'x':round(q.x,1),'z':round(q.y,1)}
            if r['name'] is None:del r['name']
            shops[r['osm']]=r
        rows=sorted(shops.values(),key=lambda r:(not r['inStation'],r.get('name','~'),r['osm']))
        doc={'station':name,'source':'OpenStreetMap contributors via Overpass API (ODbL 1.0)','osmBase':d.get('osm3s',{}).get('timestamp_osm_base',''),'rangeM':RANGE,'shops':rows}
        fp=out/f'{name}.json';fp.write_text(dump(doc)+'\n',encoding='utf8')
        index['stations'][name]={'file':f'{name}.json','shops':len(rows),'inStation':sum(r['inStation'] for r in rows),'named':sum('name' in r for r in rows),'withFront':sum('front' in r for r in rows),'bytes':fp.stat().st_size,'exits':len(pts[name])}
    total=sum(v['shops'] for v in index['stations'].values())
    index.update({'osmBase':stamp,'license':'ODbL-1.0','attribution':'© OpenStreetMap contributors','totalShops':total,'totalBytes':sum(v['bytes'] for v in index['stations'].values()),
        'categories':['convenience','food','cafe','retail','service','bank','other']})
    (out/'index.json').write_text(json.dumps(index,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
    for n,v in index['stations'].items():print(n,v)
    print('total',total,index['totalBytes'])
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('cmd',choices=['fetch','build']);ap.add_argument('--cache',type=Path,required=True);ap.add_argument('--only',nargs='*');ap.add_argument('--extra',nargs='*',default=[]);a=ap.parse_args()
    fetch(a.cache,a.only,a.extra) if a.cmd=='fetch' else build(a.cache,a.extra)
