"""Physical road–rail crossings: a shared (not merely intersecting) OSM node.

Usage: python import_crossings.py <Geofabrik Kanto .osm.pbf>
Output is an ODbL database. No tile/API access. See docs/track-structures.md.
"""
import argparse, bisect, collections, hashlib, json, math, pathlib
import osmium as osm

ROOT=pathlib.Path(__file__).resolve().parents[2]
R=6378137*math.cos(math.radians(35.68))
M0=math.asinh(math.tan(math.radians(35.68)))
RAILS={'rail','subway','light_rail','tram'}
ROADS={'trunk','primary','secondary','tertiary','residential','unclassified','living_street','service','road','track'}
# This specific signal-only crossing is officially documented by Tokyo Metro Police.
WAKA='https://www.keishicho.metro.tokyo.lg.jp/about_mpd/shokai/ichiran/kankatsu/setagaya/koban/04.html'
ALIASES={
 'G':'銀座','M':'丸ノ内|丸ノ内線','Mb':'丸ノ内|方南町','H':'日比谷','T':'東西','C':'千代田','Y':'有楽町','Z':'半蔵門','N':'南北','F':'副都心','A':'浅草','I':'三田','S':'新宿','E':'大江戸',
 'J':'山手','JK':'京浜東北|根岸','JC':'中央','JB':'中央|総武','JA':'埼京|赤羽','JL':'常磐','JJ':'常磐','JE':'京葉','JM':'武蔵野','JN':'南武','JH':'横浜','JO':'横須賀','JS':'湘南新宿','JT':'東海道','JU':'宇都宮|東北本線','JI':'根岸','JW':'総武','JV':'青梅','JQ':'鶴見','JG':'相模','JY':'八高','JD':'川越','JP':'高崎','JX':'外房','JZ':'内房','JF':'成田','JR':'五日市',
 'TQ':'東横','DT':'田園都市','OM':'大井町','IK':'池上','TM':'多摩川','SG':'世田谷','KD':'こどもの国','MG':'目黒','SH':'新横浜'}
for code,parts in {'FT':['F','TQ'],'ZD':['Z','DT'],'NM':['N','MG'],'IM':['I','MG'],'TB':['JB','T'],'CJ':['JL','C']}.items():
    ALIASES[code]='|'.join(ALIASES[k] for k in parts)

def xy(lon,lat):
    return math.radians(lon-139.75)*R,(M0-math.asinh(math.tan(math.radians(lat))))*R
def level(tags):
    return tags.get('layer','0') in ('0','') and all(tags.get(k,'no')=='no' for k in ('bridge','tunnel'))
def roads(p):return p.with_filter(osm.filter.KeyFilter('highway'))
def rails(p):return p.with_filter(osm.filter.KeyFilter('railway'))

def collect(file):
    tagged={} # node id -> coordinate, non-identifying equipment tags
    for n in osm.FileProcessor(file,osm.osm.NODE).with_filter(osm.filter.TagFilter(('railway','level_crossing'))):
        tagged[n.id]=[n.location.lon,n.location.lat,{k:n.tags[k] for k in ('crossing:barrier','crossing:light','crossing:bell') if k in n.tags}]
    refs=collections.defaultdict(list); seek=set()
    for w in rails(osm.FileProcessor(file,osm.osm.WAY)):
        if w.tags.get('railway') not in RAILS or not level(w.tags) or w.tags.get('service') in ('yard','siding','spur','crossover'):continue
        names=';'.join(dict.fromkeys(w.tags[k] for k in ('name','name:ja','alt_name','official_name') if k in w.tags))
        if not names or any(v in names for v in ('貨物','貨線','新幹線','回送')):continue
        sg='世田谷' in names
        ids=[n.ref for n in w.nodes]
        for j,n in enumerate(ids):
            if n not in tagged and not sg:continue
            p=ids[max(0,j-1)];q=ids[min(j+1,len(ids)-1)]
            refs[n].append((w.id,names,p,q));seek.update((n,p,q))
    roadsFor=collections.defaultdict(list)
    for w in roads(osm.FileProcessor(file,osm.osm.WAY)):
        if w.tags.get('highway') not in ROADS or not level(w.tags):continue
        wakaroad=('環七' in w.tags.get('name','') or '環状七' in w.tags.get('name','') or w.tags.get('ref')=='318')
        for i in w.nodes:
            n=i.ref
            if n not in refs:continue
            special=wakaroad and any('世田谷' in r[1] for r in refs[n])
            if n in tagged or special:roadsFor[n].append((w.id,special))
    lookup={n.id:(n.location.lon,n.location.lat) for n in osm.FileProcessor(file,osm.osm.NODE).with_filter(osm.filter.IdFilter(seek))}
    return tagged,refs,roadsFor,lookup

def route_index(courses,cover):
    grid=collections.defaultdict(list);size=64
    for code,pair in courses.items():
        for direction,t in enumerate(pair):
            runs=cover[code][direction]; dist=[u for u,_ in runs]
            for a,b in zip(t['path'],t['path'][1:]):
                dx,dy=b[0]-a[0],b[1]-a[1]; n=math.hypot(dx,dy)
                if n<.01:continue
                row=(code,direction,a,b,dx/n,dy/n,n,dist,runs)
                for i in range(math.floor((min(a[0],b[0])-85)/size),math.floor((max(a[0],b[0])+85)/size)+1):
                    for j in range(math.floor((min(a[1],b[1])-85)/size),math.floor((max(a[1],b[1])+85)/size)+1):
                        grid[i,j].append(row)
    return grid

def main():
    p=argparse.ArgumentParser();p.add_argument('pbf',type=pathlib.Path)
    p.add_argument('--output',type=pathlib.Path,default=ROOT/'public/data/road-rail-crossings.json');args=p.parse_args()
    data=ROOT/'public/data'; courses=json.loads((data/'courses.json').read_bytes())
    cover=json.loads((data/'track-structures.json').read_bytes())['routes']
    grid=route_index(courses,cover)
    tagged,refs,roadsfor,coords=collect(args.pbf)
    points=[];locations=collections.defaultdict(list);unplaced=collections.defaultdict(list)
    for node,roadrec in sorted(roadsfor.items()):
        if node not in coords:continue
        lon,lat=coords[node];x,y=xy(lon,lat); matches={};rail_ids=set()
        for way,names,p,q in refs[node]:
            if p not in coords or q not in coords:continue
            ax,ay=xy(*coords[p]);bx,by=xy(*coords[q]);n=math.hypot(bx-ax,by-ay)
            if n<.01:continue
            for code,di,a,b,ux,uy,length,ds,runs in grid[math.floor(x/64),math.floor(y/64)]:
                if not any(alias in names for alias in ALIASES.get(code,'?').split('|')):continue
                if abs((bx-ax)*ux+(by-ay)*uy)/n<.94:continue
                k=max(0,min(length,(x-a[0])*ux+(y-a[1])*uy))
                delta=math.hypot(a[0]+ux*k-x,a[1]+uy*k-y)
                if delta>85:continue
                d=a[2]+k/length*(b[2]-a[2])
                kind=runs[max(0,bisect.bisect_right(ds,d)-1)][1]
                if kind not in ('surface','cutting','embankment','unknown'):continue
                key=(code,di);rail_ids.add(way)
                if key not in matches or delta<matches[key][0]:matches[key]=(delta,d)
        if not matches:continue
        special=any(sp for _,sp in roadrec)
        equipment=tagged.get(node,(0,0,{}))[2].copy()
        if special:equipment={'control':'traffic-signals','crossing:barrier':'no','crossing:bell':'no','source':WAKA}
        points.append({'node':node,'lon':lon,'lat':lat,'railWays':sorted(rail_ids),'roadWays':sorted({w for w,_ in roadrec}),**({'equipment':equipment} if equipment else {})})
        for (code,di),(off,d) in matches.items():
            (locations if off<=14 else unplaced)[code].append([di,round(d,1),node,round(off,1)])
    routes={c:sorted(locations[c]) for c in sorted(courses)}
    result={'source':'OpenStreetMap contributors / Geofabrik Kanto','license':'ODbL-1.0','sourceFile':args.pbf.name,
            'sha256':hashlib.file_digest(args.pbf.open('rb'),'sha256').hexdigest(),'points':points,'routes':routes,'surveyOnly':{c:sorted(rows) for c,rows in sorted(unplaced.items())}}
    args.output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    print('crossing nodes',len(points),'matched routes',sum(bool(v) for v in routes.values()),'SG unique nodes',len({v[2] for v in routes['SG']}))
if __name__=='__main__':main()
