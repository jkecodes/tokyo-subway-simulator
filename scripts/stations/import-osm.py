"""Rebuild the passenger-only station atlas from a local regional OSM PBF (pyosmium 4).
Usage: python scripts/stations/import-osm.py kanto-261216.osm.pbf
No API keys, network, private datasets or approximate station assignments."""
import csv, json, math, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path
import osmium

ROOT=Path(__file__).resolve().parents[2]
DB=ROOT/'public/data/stations'
DOC=ROOT/'docs/stations'
R=6378137; K=R*math.cos(math.radians(35.68))
def xy(lon,lat):
    return [round(math.radians(lon-139.75)*K,1),round((math.asinh(math.tan(math.radians(35.68)))-math.asinh(math.tan(math.radians(lat))))*K,1)]

def clean(s):
    return unicodedata.normalize('NFKC',s or '').replace('ケ','ヶ').replace('ノ','の').strip()

def public(tags):
    return tags.get('access','') not in ('no','private','employees','military','customers_only') and not any(tags.get(k) in ('yes','construction','abandoned','disused') for k in ('disused','abandoned','construction'))

def main(pbf):
    ids=json.loads((ROOT/'public/data/rail.json').read_text())
    tracks=json.loads((ROOT/'public/data/courses.json').read_text())
    names=defaultdict(list)
    official={}
    for line in ids.values():
        for s in line['stops']:
            n=clean(s['name']);names[n].append((s['x'],s['y']));official[n]=s['name']
    longest=sorted(names,key=len,reverse=True)
    def match(s):
        s=clean(s)
        s=re.sub(r'^(?:JR|東急電鉄|東京メトロ|都営地下鉄)\s*','',s)
        if s in names:return s
        for n in longest:
            if s.startswith(n) and re.match(r'^(?:駅|[\s（(・/]|[A-Z]?\d|[A-Z]\d|[東西南北]口)',s[len(n):]):return n
        return None
    def near(n,p,limit=750):
        return n and any(math.dist(p,pt)<=limit for pt in names[n])
    def objs(ty,*tags):
        return osmium.FileProcessor(str(pbf),ty).with_filter(osmium.filter.TagFilter(*tags))
    rels={}; member_rel=defaultdict(set); node_exits={}; platforms={}; grouped=defaultdict(lambda:{'exits':[],'platforms':[]})
    for o in objs(osmium.osm.RELATION,('public_transport','stop_area')):
        t=dict(o.tags)
        if not public(t) or t.get('bus')=='yes' or 'バス' in t.get('name','') or t.get('highway')=='bus_stop':continue
        n=match(t.get('name:ja')) or match(t.get('name'))
        if not n:continue
        rels[o.id]=n
        for m in o.members:
            if m.type in ('n','w'):member_rel[(m.type,m.ref)].add(o.id)
    # An explicit stop-position + platform pair in a rail route is independent evidence in
    # places where the stop_area relation has not yet been mapped. Reject grouped lists of
    # several stops followed by several platforms: order alone is ambiguous there.
    pairs=defaultdict(set)
    for route in objs(osmium.osm.RELATION,('route','train'),('route','subway'),('route','light_rail'),('route','tram')):
        seq=[(m.type,m.ref,m.role.split('_')[0]) for m in route.members if m.role.split('_')[0] in ('stop','platform')]
        for i,((kind,n,role),(pkind,w,prole)) in enumerate(zip(seq,seq[1:])):
            if (kind,role,pkind,prole)!=('n','stop','w','platform'):continue
            if i and seq[i-1][2]=='stop' or i+2<len(seq) and seq[i+2][2]=='platform':continue
            pairs[n].add(w)
    route_way_names=defaultdict(set)
    for node in osmium.FileProcessor(str(pbf),osmium.osm.NODE).with_filter(osmium.filter.IdFilter(pairs)):
        n=match(node.tags.get('name:ja')) or match(node.tags.get('name'))
        if near(n,xy(node.location.lon,node.location.lat),350):
            for w in pairs[node.id]:route_way_names[w].add(n)
    # Surface rail entrances often have no subway_entrance tag. Accept a tagged public doorway
    # on the actual perimeter of a named railway station building (never any nearby shop door).
    station_walls=defaultdict(set)
    for o in objs(osmium.osm.WAY,('building','train_station')):
        n=match(o.tags.get('name:ja')) or match(o.tags.get('name'))
        if n and public(o.tags):
            for p in o.nodes:station_walls[p.ref].add(n)
    for o in objs(osmium.osm.NODE,('railway','subway_entrance'),('railway','train_station_entrance'),('entrance','yes'),('entrance','main'),('entrance','exit')):
        t=dict(o.tags)
        if not public(t):continue
        memberships=member_rel.get(('n',o.id),())
        # A building doorway must be an explicit stop-area member; proximity alone is never enough.
        if t.get('railway') not in ('subway_entrance','train_station_entrance') and not memberships and o.id not in station_walls:continue
        lon,lat=o.location.lon,o.location.lat;p=xy(lon,lat)
        ns={rels[i] for i in memberships if near(rels[i],p)}
        n=match(t.get('name:ja')) or match(t.get('name'))
        ns.update(n for n in station_walls.get(o.id,()) if near(n,p,300))
        if near(n,p):ns.add(n)
        if not ns:continue
        ref=t.get('ref') or t.get('local_ref')
        if not ref:
            m=re.search(r'(?:駅\s*\(|(?:出口|Exit)\s*)([A-Za-z]?\d+[a-zA-Z]?)\)?$',clean(t.get('name')) or clean(t.get('name:en')),re.I)
            if m:ref=m[1]
        exit={'node':o.id,'lon':lon,'lat':lat,'xy':p}
        if ref:exit['ref']=ref
        if t.get('highway')=='elevator' or t.get('elevator')=='yes':exit['lift']=True
        if t.get('highway')=='steps' or t.get('steps')=='yes':exit['steps']=True
        if 'conveying' in t and t['conveying']!='no':exit['escalator']=True
        if t.get('wheelchair') in ('yes','no','limited'):exit['wheelchair']=t['wheelchair']
        node_exits[o.id]=exit
        for n in ns:
            grouped[n]['exits'].append(o.id)
    # A platform polygon must belong to a matched public-transport station relation or carry its station name.
    # Do not interpret a polyline representing an individual track/platform edge as the platform footprint.
    need=set()
    for o in objs(osmium.osm.WAY,('public_transport','platform'),('railway','platform')):
        t=dict(o.tags);memberships=member_rel.get(('w',o.id),())
        if not public(t) or t.get('bus')=='yes' or t.get('highway')=='platform':continue
        w=[i.ref for i in o.nodes]
        if len(w)<4 or len(w)>1000 or w[0]!=w[-1]:continue
        own=match(t.get('name:ja')) or match(t.get('name'))
        ns={rels[i] for i in memberships}|route_way_names[o.id]
        if own:ns.add(own)
        if not ns:continue
        platforms[o.id]=(ns,w,t);need.update(w)
    coords={}
    for o in osmium.FileProcessor(str(pbf),osmium.osm.NODE).with_filter(osmium.filter.IdFilter(need)):
        coords[o.id]=xy(o.location.lon,o.location.lat)
    footprints={}
    for i,(ns,w,t) in platforms.items():
        if not all(k in coords for k in w):continue
        # Keep the original outline, including bends/holes excluded by filtering simple closed ways.
        points=[coords[k] for k in w[:-1]];center=[sum(p[j] for p in points)/len(points) for j in (0,1)]
        ns=[n for n in ns if near(n,center,480)]
        if not ns:continue
        fp={'way':i,'ring':points}
        for key in ('level','ref'):
            if t.get(key):fp[key]=t[key]
        footprints[i]=fp
        for n in ns:grouped[n]['platforms'].append(i)
    data={'source':'OpenStreetMap contributors / ODbL 1.0','stations':{official[n]:{k:sorted(set(v)) for k,v in g.items()} for n,g in sorted(grouped.items())},'exits':dict(sorted(node_exits.items())),'platforms':dict(sorted(footprints.items()))}
    (DB/'passenger-atlas.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    with (DOC/'coverage.csv').open('w',newline='') as f:
        fields=['route','index','stop_code','station','mapped_exit_nodes','mapped_platform_footprints','course_layout_forward','course_layout_reverse','course_source_forward','course_source_reverse','status']
        writer=csv.writer(f,lineterminator='\n');writer.writerow(fields)
        for route,route_data in ids.items():
            a,b=[{s['i']:s for s in tr['stops']} for tr in tracks[route]]
            for j,s in enumerate(route_data['stops']):
                g=grouped.get(clean(s['name']),{});nexit=len(g.get('exits',[]));nplat=len(g.get('platforms',[]))
                writer.writerow([route,j,s['code'],s['name'],nexit,nplat,a[j].get('layout',''),b[j].get('layout',''),a[j].get('src',''),b[j].get('src',''),'partial' if nexit or nplat else 'unresolved'])
    print(len(ids),'routes;',sum(len(l['stops']) for l in ids.values()),'stops;',len(names),'names;',len(data['stations']),'covered;',len(node_exits),'entrances;',len(footprints),'platform footprints',flush=True)
if __name__=='__main__':main(Path(sys.argv[1]))
