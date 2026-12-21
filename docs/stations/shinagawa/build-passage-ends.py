"""Builds passage-ends.json from one Overpass response + GSI DEM5A tiles.
  python docs/stations/shinagawa/build-passage-ends.py fetch CACHE_DIR
  python docs/stations/shinagawa/build-passage-ends.py build CACHE_DIR      -> docs/stations/shinagawa/passage-ends.json
Nothing is guessed: a field the sources do not give is null and named in `nullReasons`."""
import collections,heapq,json,math,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3];OUT=ROOT/'docs/stations/shinagawa/passage-ends.json'
UA={'User-Agent':'station-research/1.0'}
MIRRORS=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter']
BB='(35.6235,139.7335,35.6335,139.7455)'
QUERY=('[out:json][timeout:180];('+''.join(f'{s}{BB};' for s in [
 'way["highway"~"^(steps|elevator|footway|pedestrian|corridor|path)$"]','way["conveying"]','node["highway"="elevator"]','node["entrance"]','node["highway"="bus_stop"]',
 'node["public_transport"~"platform|stop_position"]["bus"="yes"]','way["bridge"]["highway"]','way["building"]','relation["building"]','node["amenity"="bus_station"]','way["amenity"="bus_station"]',
 'way["highway"~"^(primary|secondary|tertiary|trunk|residential|service|unclassified)$"]'])+');out geom tags;')
# local frame = docs/stations/concourse/品川.json "origin" (the frame src/station-passages/public-corridors.ts uses): +x east, +z south, metres
LAT0,LON0=35.628392,139.739249
RP=6378137*math.cos(math.radians(35.68));Y0=math.asinh(math.tan(math.radians(35.68)))
def game_xz(lat,lon):return RP*(lon-139.75)*math.pi/180,RP*(Y0-math.asinh(math.tan(math.radians(lat))))
OX,OZ=game_xz(LAT0,LON0)
def local(lat,lon):x,z=game_xz(lat,lon);return round(x-OX,1),round(z-OZ,1)
def lonlat(x,z):  # local metres -> WGS84 (inverse of the above)
    X=x+OX;Z=z+OZ;lon=139.75+X/RP*180/math.pi;lat=math.degrees(math.atan(math.sinh(Y0-Z/RP)));return round(lat,7),round(lon,7)
def fetch(cache):
    import requests
    cache.mkdir(parents=True,exist_ok=True);f=cache/'shinagawa.json'
    for a in range(10):
        try:
            r=requests.post(MIRRORS[a%2],data={'data':QUERY},headers=UA,timeout=200)
            if r.status_code==200 and r.text.lstrip().startswith('{'):f.write_text(r.text,encoding='utf8');print(len(r.json()['elements']),'elements');return
            print(a,r.status_code)
        except requests.RequestException as e:print(a,type(e).__name__)
        time.sleep(15)
    sys.exit('Overpass failed')
_dem={}
def ground_elevation(cache,lat,lon):
    """GSI DEM5A, 256x256 txt tile z15: bare-earth ground elevation (m a.s.l.) at the nearest cell, null on 'e' (no data)."""
    import requests
    z=15;n=2**z;fx=(lon+180)/360*n;fy=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n;tx,ty=int(fx),int(fy)
    if (tx,ty) not in _dem:
        f=cache/f'dem5a-{tx}-{ty}.txt'
        if not f.exists():
            r=requests.get(f'https://cyberjapandata.gsi.go.jp/xyz/dem5a/{z}/{tx}/{ty}.txt',headers=UA,timeout=40);r.raise_for_status();f.write_text(r.text,encoding='utf8')
        _dem[(tx,ty)]=[l.split(',') for l in f.read_text(encoding='utf8').strip().split('\n')]
    v=_dem[(tx,ty)][min(255,int((fy-ty)*256))][min(255,int((fx-tx)*256))]
    return None if v=='e' else round(float(v),1)
def build(cache):
    d=json.loads((cache/'shinagawa.json').read_text(encoding='utf8'));base=d['osm3s']['timestamp_osm_base'];els=d['elements']
    ways={e['id']:e for e in els if e['type']=='way' and e.get('geometry')};nodes={e['id']:e for e in els if e['type']=='node'}
    key=lambda p:(round(p['lat'],7),round(p['lon'],7))
    at=collections.defaultdict(list)
    for i,e in ways.items():
        for p in e['geometry']:at[key(p)].append(i)
    def pt(p,cache=cache,elev=True):
        la,lo=p['lat'],p['lon'];x,z=local(la,lo);return {'lat':round(la,7),'lon':round(lo,7),'localX':x,'localZ':z,'groundElevationM':ground_elevation(cache,la,lo) if elev else None}
    walk=lambda i:ways[i]['tags'].get('highway') in('footway','pedestrian','steps','path','corridor')
    adj=collections.defaultdict(list)
    def L(a,b):return math.hypot((a['lon']-b['lon'])*RP*math.pi/180,(a['lat']-b['lat'])*111320)
    for i in ways:
        if walk(i):
            g=ways[i]['geometry']
            for a,b in zip(g,g[1:]):adj[key(a)].append((key(b),L(a,b)));adj[key(b)].append((key(a),L(a,b)))
    def dij(s):
        D={s:0};pq=[(0,s)]
        while pq:
            dd,u=heapq.heappop(pq)
            if dd>D[u]:continue
            for v,w in adj[u]:
                if dd+w<D.get(v,1e9):D[v]=dd+w;heapq.heappush(pq,(dd+w,v))
        return D
    rr=ways[33847393];RW,RE=rr['geometry'][-1],rr['geometry'][0]   # Rainbow Road runs east -> west
    DW,DE=dij(key(RW)),dij(key(RE))
    def desc(i):
        t=ways[i]['tags'];o={'osm':f'w{i}','highway':t.get('highway')}
        for k in('footway','bridge','tunnel','layer','level','name'):
            if k in t:o[k]=t[k]
        return o
    def grounded(i):t=ways[i]['tags'];return not any(k in t for k in('bridge','tunnel','layer','level'))
    def end_info(p,e):
        others=[j for j in at[key(p)] if j!=e]
        o=pt(p);o['joins']=[desc(j) for j in others]
        o['groundWalks']=[f'w{j}' for j in others if grounded(j) and ways[j]['tags'].get('footway')=='sidewalk' or (grounded(j) and ways[j]['tags'].get('highway') in('footway','path'))]
        return o
    def vertical(e,side):
        t=e.get('tags',{});i=e['id']
        if e['type']=='node':
            return {'osm':f'n{i}','kind':'elevator','tags':{k:v for k,v in t.items() if k in('highway','level','layer','wheelchair','name','ref')},'at':pt(e),
                    'osmLevel':t.get('level'),'widthM':None,'directionBasis':None,'topHeightM':None,'bottomHeightM':None,
                    'joinedWays':[desc(j) for j in at[key(e)]],'nearestWayNodeM':None,'source':'OSM node (Overpass)'}
        g=e['geometry'];kind='escalator' if t.get('conveying') else 'stairs'
        a,b=end_info(g[0],i),end_info(g[-1],i)
        inc=t.get('incline')
        def upperness(info):
            j=[x for x in info['joins'] if x.get('bridge')=='yes' or x.get('level') or x.get('layer')]
            return bool(j)
        if inc in('up','down'):top,bot=(b,a) if inc=='up' else (a,b);basis=f'incline={inc} on the way (first node -> last node)'
        elif upperness(a)!=upperness(b):top,bot=(a,b) if upperness(a) else (b,a);basis='inferred: the end joined to a bridge/levelled way is the upper end'
        else:top=bot=None;basis=None
        o={'osm':f'w{i}','kind':kind,'tags':{k:v for k,v in t.items() if k in('highway','conveying','incline','handrail','bridge','layer','level','width','foot','tactile_paving','surface')},
           'endA':a,'endB':b,'top':'endA' if top is a else 'endB' if top is b else None,'bottom':'endA' if bot is a else 'endB' if bot is b else None,
           'directionBasis':basis,'widthM':float(t['width']) if 'width' in t else None,'lengthM':round(sum(L(p,q) for p,q in zip(g,g[1:])),1),
           'osmLevel':t.get('level'),'topHeightM':None,'bottomHeightM':None,
           'conveyingDirection':None if kind=='stairs' else t.get('conveying'),'source':'OSM way (Overpass)'}
        la=[x for x in(a,b)]
        o['reachableFromPassage']={'fromWestEndM':None,'fromEastEndM':None}
        wa,wb=DW.get(key(g[0])),DW.get(key(g[-1]));ea,eb=DE.get(key(g[0])),DE.get(key(g[-1]))
        o['reachableFromPassage']={'fromWestEndM':round(min(x for x in(wa,wb) if x is not None),0) if wa is not None or wb is not None else None,
                                   'fromEastEndM':round(min(x for x in(ea,eb) if x is not None),0) if ea is not None or eb is not None else None}
        return o
    # elevator nodes: which way node they coincide with
    def near_way_node(n):
        best=None
        for i in ways:
            if not walk(i):continue
            for p in ways[i]['geometry']:
                dd=L(p,n)
                if best is None or dd<best[0]:best=(dd,i)
        return best
    w_end={'lat':RW['lat'],'lon':RW['lon']};e_end={'lat':RE['lat'],'lon':RE['lon']}
    def within(e,c,r):
        g=e['geometry'] if e['type']=='way' else [e]
        return min(L(p,c) for p in g)<=r
    R_=130
    def collect(c):
        out=[]
        for e in els:
            t=e.get('tags',{})
            if e['type']=='way' and e.get('geometry') and t.get('highway')=='steps' and within(e,c,R_):out.append(vertical(e,None))
            elif e['type']=='node' and t.get('highway')=='elevator' and within(e,c,R_):
                v=vertical(e,None);nw=near_way_node(e);v['nearestWayNodeM']=round(nw[0],1) if nw else None;v['nearestWay']=f'w{nw[1]}' if nw else None;out.append(v)
        return sorted(out,key=lambda v:(v['kind'],v['osm']))
    def bridges(c):
        out=[]
        for e in els:
            t=e.get('tags',{})
            if e['type']=='way' and e.get('geometry') and t.get('bridge') and t.get('highway') in('footway','pedestrian','path','corridor') and within(e,c,R_):
                g=e['geometry'];out.append({'osm':f'w{e["id"]}','tags':{k:v for k,v in t.items() if k in('highway','bridge','layer','level','width','name','footway')},'widthM':float(t['width']) if 'width' in t else None,
                  'heightM':None,'lengthM':round(sum(L(p,q) for p,q in zip(g,g[1:])),1),'centerline':[[round(p['lat'],7),round(p['lon'],7)] for p in g]})
        return sorted(out,key=lambda b:b['osm'])
    def buildings_at(c,names=None):
        out={}
        for e in els:
            t=e.get('tags',{})
            if e['type']=='way' and e.get('geometry') and t.get('building') and t['building']!='roof' and t.get('name'):
                out[e['id']]=e
        return out
    def poly_dist(p,e):
        P=[(q['lon']*RP*math.pi/180,q['lat']*111320) for q in e['geometry']];x,z=p['lon']*RP*math.pi/180,p['lat']*111320;best=1e9;ins=False
        for a,b in zip(P,P[1:]):
            dx,dz=b[0]-a[0],b[1]-a[1];ll=dx*dx+dz*dz;t=max(0,min(1,((x-a[0])*dx+(z-a[1])*dz)/ll)) if ll else 0
            best=min(best,math.hypot(x-a[0]-t*dx,z-a[1]-t*dz))
            if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]:ins=not ins
        return best,ins
    named=buildings_at(None)
    def links(bridge_ids):
        out=[]
        for bid in bridge_ids:
            g=ways[bid]['geometry']
            for tag,p in(('start',g[0]),('end',g[-1])):
                for i,b in named.items():
                    dd,ins=poly_dist(p,b)
                    if ins or dd<12:
                        out.append({'bridge':f'w{bid}','bridgeEnd':tag,'building':b['tags'].get('name'),'buildingEn':b['tags'].get('name:en'),'osm':f'w{i}','endpoint':{'lat':round(p['lat'],7),'lon':round(p['lon'],7)},
                                    'endpointInsideOutline':ins,'distanceToOutlineM':round(dd,1),'entranceNode':None})
        # entrance nodes within 30 m of any bridge end
        for o in out:
            for n in nodes.values():
                if 'entrance' in n.get('tags',{}) and L(n,o['endpoint'])<30:o['entranceNode']={'osm':f'n{n["id"]}','tags':n['tags']};break
        return out
    def stops(box,name_re):
        out=[]
        for n in nodes.values():
            t=n.get('tags',{})
            if t.get('highway')=='bus_stop' or t.get('public_transport')=='platform' and t.get('bus')=='yes':
                x,z=local(n['lat'],n['lon'])
                if box[0]<=x<=box[1] and box[2]<=z<=box[3] and name_re in (t.get('name') or ''):
                    out.append({'osm':f'n{n["id"]}','name':t.get('name'),'nameEn':t.get('name:en'),'ref':t.get('ref'),'tags':{k:v for k,v in t.items() if k in('highway','public_transport','bus','network','operator','shelter','bench','route_ref')},'lat':round(n['lat'],7),'lon':round(n['lon'],7),'localX':x,'localZ':z})
        return sorted(out,key=lambda s:s['osm'])
    east_stops=stops((120,300,-170,40),'港南口')+stops((120,300,-170,40),'東口')
    west_stops=stops((-300,-100,-260,150),'高輪口')
    def centroid(l):return {'lat':round(sum(s['lat'] for s in l)/len(l),7),'lon':round(sum(s['lon'] for s in l)/len(l),7)} if l else None
    # the game's passage ends (src/station-passages/public-corridors.ts: shinagawa[0], shinagawa[4])
    gw,ge=(-115.4,-56.8),(202.3,-61.6)
    W=collect(w_end);E=collect(e_end)
    wbr=bridges(w_end);ebr=bridges(e_end)
    ent={n: {'osm':f'n{n}','tags':nodes[n]['tags'],**{'lat':round(nodes[n]['lat'],7),'lon':round(nodes[n]['lon'],7)}} for n in(265050703,6435518714,6810240944,4343754512) if n in nodes}
    doc={'schema':1,'station':'品川','purpose':'Ground-connection data at both ends of the 2F east-west free passage, for aligning the game passage and later building the stairs/escalators/elevators. Data only; nothing in src/ reads this file.',
     'generated':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'osmBase':base,
     'sources':{'osm':'OpenStreetMap contributors via Overpass API (ODbL 1.0), bbox '+BB,'gsi':'国土地理院 基盤地図情報 数値標高モデル 5m メッシュ (DEM5A) tiles z15, https://cyberjapandata.gsi.go.jp/xyz/dem5a/ (出典: 国土地理院)',
                'jrEast':'JR 東日本 品川駅構内図 https://www.jreast.co.jp/estation/stations/788.html and takanawa_17_siryou.pdf p.17: NOT used for numbers (the PDF returned HTTP 403 to an automated request; the station map is an image with no coordinates or heights)',
                'municipal':'品川区／港区 public data: not searched for stair-level data; no figures taken from it'},
     'frame':{'origin':{'lat':LAT0,'lon':LON0},'note':'localX east / localZ south in metres from docs/stations/concourse/品川.json origin (the frame of src/station-passages/public-corridors.ts); lat/lon are WGS84. Same projection as the game (R=6378137*cos(35.68°), reference lon 139.75).'},
     'heights':{'note':'topHeightM / bottomHeightM (relative to the passage 2F floor) and bridge heightM are null everywhere: OSM carries no ele/height on these ways and no open source with stair heights was reached. groundElevationM is the GSI DEM5A bare-earth terrain elevation (m above sea level) at the point - it is the ground level for a lower end, NOT the height of a deck, and it can sit on an embankment or under a structure.'},
     'passage':{'game':{'westEnd':{'localX':gw[0],'localZ':gw[1],**dict(zip(('lat','lon'),lonlat(*gw)))},'eastEnd':{'localX':ge[0],'localZ':ge[1],**dict(zip(('lat','lon'),lonlat(*ge)))},'source':'src/station-passages/public-corridors.ts `shinagawa` guide points [0] and [4], converted with the frame above'},
        'osm':{'name':'レインボーロード / Rainbow Road','ways':['w33847393','w726564467'],'bridge':'yes','layer':'4','widthM':20.0,'widthSource':'OSM width=20 (matches the 20 m in the JR drawing cited by docs/stations/tokyo-shinagawa-public-corridors.md)',
               'lengthM':round(sum(L(p,q) for p,q in zip(rr['geometry'],rr['geometry'][1:])),1),'westEnd':{**pt(RW),'joins':[desc(j) for j in at[key(RW)] if j!=33847393],'entranceNodes':[ent[n] for n in(265050703,6435518714) if n in ent]},
               'eastEnd':{**pt(RE),'joins':[desc(j) for j in at[key(RE)] if j!=33847393]},'centerline':[[round(p['lat'],7),round(p['lon'],7)] for p in rr['geometry']],
               'branch':{'osm':'w726564467','toEntrance':ent.get(6810240944)}},
        'gameVsOsm':{'westEndDeltaM':[round(gw[0]-local(RW['lat'],RW['lon'])[0],1),round(gw[1]-local(RW['lat'],RW['lon'])[1],1)],'eastEndDeltaM':[round(ge[0]-local(RE['lat'],RE['lon'])[0],1),round(ge[1]-local(RE['lat'],RE['lon'])[1],1)],'note':'game minus OSM Rainbow Road end, local metres (x east, z south)'}},
     'takanawa':{'name':'高輪口 (west)','searchRadiusM':R_,'searchCentre':'OSM Rainbow Road west end','verticalElements':W,'bridges':wbr,'busStops':west_stops,'busStopsCentroid':centroid(west_stops),
        'groundWalkNote':'groundWalks lists the non-bridge footway ways joined at an end; sidewalk ways carry footway=sidewalk. National Route 15 sidewalks: w218797844, w1220418970, w1241505793, w522821290.'},
     'konan':{'name':'港南口 (east)','searchRadiusM':R_,'searchCentre':'OSM Rainbow Road east end','verticalElements':E,'bridges':ebr,
        'buildingLinks':links([int(b['osm'][1:]) for b in ebr]+[33847393,1083107892]),'busStops':east_stops,'busStopsCentroid':centroid(east_stops),
        'busStationArea':None,'busStationAreaNote':'no amenity=bus_station element in OSM here; the stops above are the 港南口 bus stops'},
     'nullReasons':{},'counts':{}}
    nr=doc['nullReasons']
    nr['topHeightM/bottomHeightM']='no ele/height tag in OSM and no open source reached; not estimated'
    nr['bridges[].heightM']='same'
    nr['bridges[].widthM']='only Rainbow Road carries width (20); other bridge ways have no width tag'
    nr['verticalElements[].widthM']='no width tag on any stair/escalator in OSM (null); elevators never carry width'
    nr['verticalElements[].top/bottom/directionBasis']='null when the way has no incline tag and both ends join the same kind of way (stairs between two ground paths, or two levelled paths)'
    nr['busStationArea']='not mapped in OSM'
    def n(l,k):return sum(1 for v in l if v['kind']==k)
    for nm,l in(('takanawa',W),('konan',E)):doc['counts'][nm]={'stairs':n(l,'stairs'),'escalators':n(l,'escalator'),'elevators':n(l,'elevator'),'connectedToPassageNetwork':sum(1 for v in l if v['kind']!='elevator' and (v['reachableFromPassage']['fromWestEndM'] is not None or v['reachableFromPassage']['fromEastEndM'] is not None))}
    doc['counts']['konan']['bridgeFragments']=len(ebr);doc['counts']['takanawa']['bridgeFragments']=len(wbr)
    nulls=collections.Counter()
    def walk_nulls(o,path=''):
        if isinstance(o,dict):
            for k,v in o.items():
                if v is None:nulls[path+'.'+k if path else k]+=1
                else:walk_nulls(v,path+'.'+k if path else k)
        elif isinstance(o,list):
            for v in o:walk_nulls(v,path+'[]')
    walk_nulls(doc);doc['counts']['nullFields']=dict(sorted(nulls.items()))
    OUT.write_text(json.dumps(doc,ensure_ascii=False,indent=1)+'\n',encoding='utf8');print(OUT,OUT.stat().st_size,doc['counts'])
if __name__=='__main__':
    cache=Path(sys.argv[2]);fetch(cache) if sys.argv[1]=='fetch' else build(cache)
