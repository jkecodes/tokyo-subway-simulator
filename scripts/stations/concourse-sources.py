"""p27: which real floor-plan data exists for each station of docs/stations/concourse-audit/stations.json, and the data that may be kept.

Sources looked at, per station (centre = mean of the game's stops of that name, radius R metres):
  1. OpenStreetMap (ODbL), Overpass: indoor=*, level, railway=platform, building=train_station, highway=footway with indoor/tunnel/level<0, ticket barriers.
  2. MLIT (国土交通省) 歩行空間ネットワークデータ, G空間情報センター dataset "0401", 政府標準利用規約 第2.0版 (compatible with CC BY 4.0, attribution
     required, derivatives allowed): link/node GeoJSON of the Tokyo area packages and the 区 CSV packages (千代田・港・品川・台東).
  3. 東京都 (TMG) 新宿駅周辺の施設情報等 (CC BY 4.0): Shinjuku only. Already in the repo (docs/stations/shinjuku-commerce); not downloaded here.
Writes (rerunnable; downloads go to CACHE, which is not committed):
  docs/stations/concourse-audit/data-survey.json / .csv   one row per station: what exists, floors, gates, exits, polygon yes/no, licence
  docs/stations/concourse/<station>.json                  floor polygons, anchors, paths in the format of src/shinjuku-commerce/west-footprint.ts
Usage: python scripts/stations/concourse-sources.py CACHE_DIR [station ...]
       python scripts/stations/concourse-sources.py CACHE_DIR --extra [station ...]    (p50: stations outside stations.json; reads the same sources,
           writes docs/stations/concourse/<station>.json and docs/stations/concourse-audit/data-survey-extra.json/.csv, leaves data-survey.json alone)
Nothing is wired into the game."""
import sys,os,json,csv,math,io,time,zipfile,urllib.request,urllib.parse,re,glob
from shapely.geometry import LineString,Polygon,Point,mapping
from shapely.ops import unary_union
R_EARTH=6378137*math.cos(35.68*math.pi/180);Y0=math.asinh(math.tan(35.68*math.pi/180))
def to_xy(lon,lat):return (R_EARTH*(lon-139.75)*math.pi/180,R_EARTH*(Y0-math.asinh(math.tan(lat*math.pi/180))))
def to_ll(x,z):return (139.75+x/R_EARTH*180/math.pi,math.atan(math.sinh(Y0-z/R_EARTH))*180/math.pi)
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
CACHE=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else os.path.join(ROOT,'.cache-concourse')
EXTRA='--extra' in sys.argv[2:]
ONLY=[a for a in sys.argv[2:] if a!='--extra']
os.makedirs(CACHE,exist_ok=True)
UA={'User-Agent':'station-research/1.0'}
RADIUS=int(os.environ.get('CONCOURSE_RADIUS',350))   # p50: env CONCOURSE_RADIUS widens the MLIT/OSM catchment (銀座 needs ~520 m to reach 銀座一丁目 and 東銀座)
def num(v):
    try:return float(v)
    except Exception:return 0.0
def fetch(url,path,data=None,tries=5):
    if os.path.exists(path) and os.path.getsize(path)>0:return open(path,'rb').read()
    err=None
    for i in range(tries):
        try:
            b=urllib.request.urlopen(urllib.request.Request(url,data=data,headers=UA),timeout=180).read()
            open(path,'wb').write(b);return b
        except Exception as e:err=e;time.sleep(6)
    raise RuntimeError('%s: %s'%(url,err))
stations=json.load(open(os.path.join(ROOT,'docs/stations/concourse-audit/stations.json'),encoding='utf8'))['stations']
if EXTRA:stations=[dict(station=n,rank=None) for n in ONLY]
elif ONLY:stations=[s for s in stations if s['station'] in ONLY]
rail=json.load(open(os.path.join(ROOT,'public/data/rail.json'),encoding='utf8'))
def centre(name):
    pts=[(s['x'],s['y']) for l in rail.values() for s in l['stops'] if s['name']==name]
    xs=[p[0] for p in pts];ys=[p[1] for p in pts]
    # the stops of one name can be far apart (same name, different station): take the cluster around the first
    c=pts[0];near=[p for p in pts if math.hypot(p[0]-c[0],p[1]-c[1])<600]
    return sum(p[0] for p in near)/len(near),sum(p[1] for p in near)/len(near)
# ---------------------------------------------------------------- MLIT
def load_mlit():
    res=json.loads(fetch('https://www.geospatial.jp/ckan/api/3/action/package_show?id=0401',os.path.join(CACHE,'mlit-package.json')))['result']['resources']
    byname={r['name']:r for r in res}
    areas=[('東京駅周辺(2018)','（東京都）東京駅周辺（2018年3月版仕様適用）'),('新宿駅周辺(2020)','（東京都）新宿駅周辺（2020年3月版）'),('新宿駅周辺(2018)','（東京都）新宿駅周辺（2018年3月版仕様適用）'),
           ('池袋駅周辺(2018)','（東京都）池袋駅周辺（2018年3月版仕様適用）'),('上野駅周辺(2018)','（東京都）上野駅周辺（2018年3月版仕様適用）'),('大門駅周辺(2018)','（東京都）大門駅周辺（2018年3月版仕様適用）'),
           ('千駄ヶ谷駅周辺(2018)','（東京都）千駄ヶ谷駅周辺（2018年3月版仕様適用）'),('渋谷南部','（東京都）渋谷南部'),('渋谷地区(2017)','（東京都）渋谷地区'),
           ('千代田区・中央区周辺','（東京都）皇居外苑、日本武道館を含む千代田区、中央区周辺')]
    sets=[]
    for label,prefix in areas:
        lk=[r for n,r in byname.items() if n.startswith(prefix) and 'リンクデータ' in n]
        nd=[r for n,r in byname.items() if n.startswith(prefix) and 'ノードデータ' in n]
        if not lk or not nd:continue
        L=json.loads(fetch(lk[0]['url'],os.path.join(CACHE,'mlit-%s-link.geojson'%lk[0]['id'][:8])));N=json.loads(fetch(nd[0]['url'],os.path.join(CACHE,'mlit-%s-node.geojson'%nd[0]['id'][:8])))
        nodes={f['properties']['node_id']:(f['geometry']['coordinates'][0],f['geometry']['coordinates'][1],num(f['properties'].get('floor')),f['properties'].get('in_out')) for f in N['features']}
        links=[]
        for f in L['features']:
            p=f['properties'];a=nodes.get(p['start_id']);b=nodes.get(p['end_id'])
            if not a or not b:continue
            links.append(dict(a=to_xy(a[0],a[1]),b=to_xy(b[0],b[1]),fa=num(a[2]),fb=num(b[2]),rt_struct=p.get('rt_struct'),route_type=p.get('route_type'),width=p.get('width'),roof=p.get('roof'),elevator=p.get('elevator')))
        sets.append(dict(label=label,source=lk[0]['url'].split('/download')[0],links=links,nodes=[(to_xy(v[0],v[1]),v[2],v[3]) for v in nodes.values()],format='GeoJSON'))
    for label,key,prefix in [('千代田区','5378fa90','chiyoda'),('港区','3a162f67','minato'),('品川区','3fd5496d','shinagawa'),('台東区','d093dae9','taito')]:
        r=[x for x in res if x['id'].replace('-','').startswith(key) or x['id'][:8]==key]
        r=[x for x in res if x['name'].startswith('（東京都）'+label+'データ')]
        if not r:continue
        z=fetch(r[0]['url'],os.path.join(CACHE,'mlit-%s.zip'%prefix))
        outer=zipfile.ZipFile(io.BytesIO(z))
        inner=[n for n in outer.namelist() if n.endswith('_csv.zip')]
        if not inner:continue
        csvzip=zipfile.ZipFile(io.BytesIO(outer.read(inner[0])))
        files=sorted([i for i in csvzip.infolist() if not i.is_dir()],key=lambda i:i.file_size)
        # sizes order: facility(<), entrances, ..., nodes, links. Identify by header.
        tables={}
        for i in files:
            raw=csvzip.read(i)
            try:text=raw.decode('cp932')
            except UnicodeDecodeError:text=raw.decode('utf8','replace')
            head=text.split('\n',1)[0]
            if head.startswith('ノードID'):tables['node']=text
            elif head.startswith('リンクID'):tables['link']=text
            elif head.startswith('出入口ID'):tables['gate']=text
        def dms(t):
            a=t.split('.');return int(a[0])+int(a[1])/60+float('%s.%s'%(a[2],a[3]) if len(a)>3 else a[2])/3600
        nodes={}
        for row in csv.DictReader(io.StringIO(tables['node'])):
            try:lat=dms(row['緯度']);lon=dms(row['経度'])
            except Exception:continue
            nodes[row['ノードID']]=(to_xy(lon,lat),float(row['高さ'] or 0))
        links=[]
        for row in csv.DictReader(io.StringIO(tables['link'])):
            a=nodes.get(row['起点ノードID']);b=nodes.get(row['終点ノードID'])
            if not a or not b:continue
            links.append(dict(a=a[0],b=b[0],fa=num(a[1]),fb=num(b[1]),rt_struct=None,route_type=row['経路の種類'],width=row['有効幅員'],roof=row['屋根の有無'],elevator=row['エレベーター種別']))
        gates=[]
        for row in csv.DictReader(io.StringIO(tables.get('gate',''))):
            n=nodes.get(row['対応ノードID'])
            if n:gates.append(dict(name=row['出入口の名称'],xy=n[0],height=n[1]))
        sets.append(dict(label=label+' (区データ CSV)',source=r[0]['url'].split('/download')[0],links=links,nodes=[(v[0],v[1],None) for v in nodes.values()],gates=gates,format='CSV'))
    return sets
# ---------------------------------------------------------------- OSM
def overpass(name,lat,lon):
    q='''[out:json][timeout:90];(way["indoor"](around:%d,%f,%f);way["highway"]["indoor"](around:%d,%f,%f);way["railway"="platform"](around:%d,%f,%f);way["building"="train_station"](around:%d,%f,%f);way["public_transport"="station"](around:%d,%f,%f);way["highway"="footway"]["level"](around:%d,%f,%f);way["highway"="footway"]["tunnel"~"yes|building_passage"](around:%d,%f,%f);node["railway"="ticket_barrier"](around:%d,%f,%f);node["barrier"="gate"]["railway"](around:%d,%f,%f);node["railway"="subway_entrance"](around:%d,%f,%f););out tags geom;'''%tuple(v for _ in range(10) for v in (RADIUS,lat,lon))
    for mirror in ['https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass-api.de/api/interpreter']:
        try:return json.loads(fetch(mirror,os.path.join(CACHE,'osm-%s.json'%name),data=urllib.parse.urlencode({'data':q}).encode(),tries=3))
        except Exception as e:err=e
    raise err
def lvl(tags):
    v=tags.get('level') or tags.get('repeat_on') or tags.get('layer')
    return str(v) if v is not None else None
# ---------------------------------------------------------------- run
mlit=load_mlit()
out=[]
os.makedirs(os.path.join(ROOT,'docs/stations/concourse'),exist_ok=True)
exits_csv=list(csv.DictReader(open(os.path.join(ROOT,'docs/stations/exits/exits.csv'),encoding='utf8')))
for st in stations:
    name=st['station'];cx,cz=centre(name);lon,lat=to_ll(cx,cz)
    row=dict(station=name,rank=st['rank'],centre=[round(lat,6),round(lon,6)],sources=[],floors=[],gates=[],exits=0,polygon='no',polygon_source='',license_note='',notes=[])
    row['exits']=len([e for e in exits_csv if e['station']==name and e['lat']])
    # --- OSM
    try:
        osm=overpass(name,lat,lon)
        ways=[e for e in osm['elements'] if e['type']=='way'];nodes=[e for e in osm['elements'] if e['type']=='node']
        indoor=[w for w in ways if 'indoor' in w['tags']]
        corridors=[w for w in ways if w['tags'].get('indoor') in('corridor','area','room') or (w['tags'].get('highway') and 'indoor' in w['tags'])]
        platforms=[w for w in ways if w['tags'].get('railway')=='platform']
        stationb=[w for w in ways if w['tags'].get('building')=='train_station' or w['tags'].get('public_transport')=='station']
        under=[w for w in ways if w['tags'].get('highway')=='footway' and (w['tags'].get('tunnel') in('yes','building_passage') or (lvl(w['tags']) or '0').split(';')[0].lstrip('-').isdigit() and (lvl(w['tags']) or '0').startswith('-'))]
        levels=sorted({l for w in ways for l in [lvl(w['tags'])] if l})
        barriers=[n for n in nodes if n['tags'].get('railway')=='ticket_barrier' or n['tags'].get('barrier')=='gate']
        row['osm']=dict(indoor_ways=len(indoor),indoor_corridor_area_room=len(corridors),platform_ways=len(platforms),platform_with_level=len([w for w in platforms if lvl(w['tags'])]),station_building_ways=len(stationb),underground_or_level_footways=len(under),levels=levels,ticket_barrier_nodes=len(barriers),subway_entrance_nodes=len([n for n in nodes if n['tags'].get('railway')=='subway_entrance']))
        row['sources'].append('OSM (ODbL)');row['floors']+=levels
        row['gates']+=[dict(source='OSM',x=round(to_xy(n['lon'],n['lat'])[0]-cx,1),z=round(to_xy(n['lon'],n['lat'])[1]-cz,1)) for n in barriers]
        osm_polys=[]
        for w in indoor+stationb:
            g=w.get('geometry',[])
            if len(g)>=4 and g[0]==g[-1]:osm_polys.append((w,[[round(to_xy(p['lon'],p['lat'])[0]-cx,1),round(to_xy(p['lon'],p['lat'])[1]-cz,1)] for p in g]))
        row['osm_polygons']=len(osm_polys)
    except Exception as e:
        row['osm']=None;row['notes'].append('OSM query failed: %s'%str(e)[:80]);osm_polys=[]
    # --- MLIT
    row['mlit']=[]
    mlit_under=[];mlit_gates=[]
    for s in mlit:
        near=[l for l in s['links'] if math.hypot((l['a'][0]+l['b'][0])/2-cx,(l['a'][1]+l['b'][1])/2-cz)<RADIUS]
        if len(near)<5:continue
        under=[l for l in near if (l['fa'] or 0)<0 or (l['fb'] or 0)<0]
        floors=sorted({round(l['fa'] or 0,1) for l in near}|{round(l['fb'] or 0,1) for l in near})
        info=dict(dataset=s['label'],source=s['source'],format=s['format'],links_in_350m=len(near),links_with_underground_node=len(under),node_floors=floors,stairs=len([l for l in near if str(l['route_type'])=='7' or l['route_type']=='階段']),escalator_or_elevator=len([l for l in near if str(l['route_type']) in('5','6')]))
        g=[x for x in s.get('gates',[]) if math.hypot(x['xy'][0]-cx,x['xy'][1]-cz)<RADIUS]
        if g:info['named_entrances_in_350m']=[x['name'] for x in g]
        row['mlit'].append(info);row['sources'].append('MLIT 歩行空間ネットワークデータ ('+s['label']+')');row['floors']+=[str(f) for f in floors if f]
        mlit_gates+=[dict(source='MLIT',name=x['name'],x=round(x['xy'][0]-cx,1),z=round(x['xy'][1]-cz,1)) for x in g]
        mlit_under.append((s,near,under))
    row['gates']+=mlit_gates
    if name=='新宿':row['sources'].append('東京都 新宿駅周辺の施設情報等 (CC BY 4.0; in repo: docs/stations/shinjuku-commerce)');row['notes'].append('west plaza polygon already in src/shinjuku-commerce/west-footprint.ts')
    # --- polygon + file
    floor=[];meta=[];paths={};anchors={}
    derivation=[]
    if osm_polys:
        for w,ring in osm_polys[:150]:
            floor.append([ring]);t=w['tags'];meta.append(dict(src='osm',way=w['id'],indoor=t.get('indoor'),level=lvl(t),building=t.get('building'),name=t.get('name')))
        row['polygon']='yes (OSM outlines: %d)'%len(osm_polys);row['polygon_source']='OSM'
        derivation.append('OSM ways with indoor=* or building=train_station / public_transport=station that are closed rings (ODbL)')
    if mlit_under and any(u for _,_,u in mlit_under):
        s,near,under=max(mlit_under,key=lambda t:len(t[2]))
        W={'1':.8,'2':1.5,'3':2.5,'4':3.5}
        polys=[]
        for i,l in enumerate(under[:(5000 if EXTRA else 400)]):
            try:
                ls=LineString([(l['a'][0]-cx,l['a'][1]-cz),(l['b'][0]-cx,l['b'][1]-cz)])
                if ls.length<.5:continue
                p=ls.buffer(W.get(str(l['width']),2.0)/2,cap_style=2)
                polys.append(p)
            except Exception:pass
        if polys:
            u=unary_union(polys);geoms=list(u.geoms) if hasattr(u,'geoms') else [u]
            for g in geoms:
                if g.geom_type=='Polygon' and g.area>4:meta.append(dict(src='mlit',level='below ground (node floor < 0)'));floor.append([[ [round(x,1),round(y,1)] for x,y in g.exterior.coords]]+[[ [round(x,1),round(y,1)] for x,y in h.coords] for h in g.interiors])
            for i,l in enumerate(under[:(5000 if EXTRA else 300)]):paths['mlit:%d'%i]=[[round(l['a'][0]-cx,1),round(l['a'][1]-cz,1)],[round(l['b'][0]-cx,1),round(l['b'][1]-cz,1)]]
            row['polygon']=(row['polygon']+' + ' if row['polygon']!='no' else '')+'derived (MLIT underground links buffered by the width class: %d links, approximate)'%len(under)
            row['polygon_source']=(row['polygon_source']+' + ' if row['polygon_source'] else '')+'MLIT ('+s['label']+')'
            derivation.append('MLIT 歩行空間ネットワークデータ links with a node below ground, buffered by the nominal width of the width class (1:0.8, 2:1.5, 3:2.5, 4:3.5 m) - the data holds centre lines only, so the outline is an estimate')
    for g in (sorted(row['gates'],key=lambda g:math.hypot(g['x'],g['z']))[:150] if EXTRA else row['gates'][:30]):anchors['gate:'+(g.get('name') or g['source'])+':%d'%len(anchors)]=[g['x'],g['z']]
    for e in exits_csv:
        if e['station']==name and e['lat']:
            x,z=to_xy(float(e['lon']),float(e['lat']));anchors['exit-'+(e['exit_id'] or 'osm'+e['osm_node'])]=[round(x-cx,1),round(z-cz,1)]
    if floor or anchors:
        doc=dict(floor=floor,floorMeta=meta,anchors=anchors,paths=paths,spine=[],origin=dict(station=name,game_xz=[round(cx,1),round(cz,1)],lat=round(lat,6),lon=round(lon,6),note='coordinates are metres from the origin, +x east, +z south (game axes)'),
                 derivation='; '.join(derivation) or 'exits only',attribution=[a for a in ['© OpenStreetMap contributors, ODbL 1.0' if 'OSM' in row['polygon_source'] else '','国土交通省 歩行空間ネットワークデータ (政府標準利用規約 第2.0版, CC BY 4.0 compatible)' if 'MLIT' in row['polygon_source'] else ''] if a])
        if floor:
            open(os.path.join(ROOT,'docs/stations/concourse/%s.json'%name),'w',encoding='utf8').write(json.dumps(doc,ensure_ascii=False,separators=(',',':'))+'\n')
            row['file']='docs/stations/concourse/%s.json'%name
    row['floors']=sorted(set(row['floors']))
    row['license_note']='OSM: ODbL 1.0 (attribution + share-alike); MLIT: 政府標準利用規約 2.0 (CC BY 4.0 compatible, attribution)'+('; TMG: CC BY 4.0' if name=='新宿' else '')
    out.append(row);print(name,row['polygon'],len(row['gates']),row['floors'][:6])
json.dump(out,open(os.path.join(ROOT,'docs/stations/concourse-audit/data-survey%s.json'%('-extra' if EXTRA else '')),'w',encoding='utf8'),ensure_ascii=False,indent=1)
with open(os.path.join(ROOT,'docs/stations/concourse-audit/data-survey%s.csv'%('-extra' if EXTRA else '')),'w',encoding='utf8',newline='') as f:
    w=csv.writer(f);w.writerow(['station','osm_indoor_ways','osm_platform_with_level','osm_station_buildings','osm_ticket_barriers','mlit_datasets','floors','gates_known','exits_in_game_data','polygon','polygon_source','file','licence'])
    for r in out:
        o=r.get('osm') or {}
        w.writerow([r['station'],o.get('indoor_ways',''),o.get('platform_with_level',''),o.get('station_building_ways',''),o.get('ticket_barrier_nodes',''),'; '.join(m['dataset'] for m in r['mlit']),' '.join(r['floors']),len(r['gates']),r['exits'],r['polygon'],r['polygon_source'],r.get('file',''),r['license_note']])
