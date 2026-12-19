"""p27: turn the raw output of concourse-audit-browser.mjs (audit-<station>.json + PNGs) into
docs/stations/concourse-audit.csv, concourse-audit.md and webp screenshots under docs/stations/concourse-audit/.
Usage: python scripts/stations/concourse-audit-report.py RAW_DIR"""
import sys,os,json,csv,glob,collections
from PIL import Image
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
RAW=os.path.abspath(sys.argv[1])
OUT=os.path.join(ROOT,'docs/stations/concourse-audit');os.makedirs(OUT,exist_ok=True)
KIND={'no-route':'走不出去（経路なし）','blocked':'走不出去（卡住）','teleport':'被瞬移','empty-lot':'地面是空地（無街景資料）','no-headhouse':'出口無建物（出口構造物なし）','buried-or-floating':'浮空／埋地（無地形）',
      'exit-offset':'出口位置不符（走道終點≠出口）','steep':'坡度過陡','no-street':'地面場景建不起來','no-complex':'車站大廳沒有建立','script-error':'腳本錯誤','far-exit':'出口位置和真實不符的疑い（走道過長）'}
stations=json.load(open(os.path.join(OUT,'stations.json'),encoding='utf8'))['stations']
order={s['station']:s['rank'] for s in stations}
rows=[];summary={};kept={}
FAR=400   # m of walking from a line's concourse to an exit: real exits of a station are rarely this far from its concourse
for f in sorted(glob.glob(os.path.join(RAW,'audit-*.json'))):
    if f.endswith('audit-all.json'):continue
    d=json.load(open(f,encoding='utf8'));name=d['station']
    probs=d['problems'];summary[name]=dict(rank=order.get(name,99),lines=len(d.get('lines',[])),exits=d.get('exits',0),trips=d.get('trips',0),problems=len(probs),kinds=collections.Counter(p['kind'] for p in probs),streetData=collections.Counter((r.get('street') or {}).get('data') for r in d.get('records',[]) if r.get('street')))
    for r in d.get('records',[]):
        if (r.get('length') or 0)>FAR:
            probs.append(dict(kind='far-exit',line=r['line'],exit=r['exit'],detail='the walk from the %s concourse to this exit is %.0f m: the exit position (OSM/survey) is far from where the line\'s schematic concourse is, so either the exit belongs to another station/complex or the concourse is placed wrongly'%(r['line'],r['length']),screenshot=''))
    summary[name]['problems']=len(probs);summary[name]['kinds']=collections.Counter(p['kind'] for p in probs)
    for p in probs:
        shot=p.get('screenshot','')
        if shot:
            n=kept.setdefault(name,0)
            src=os.path.join(RAW,shot)
            if n<4 and os.path.exists(src):
                webp=shot.replace('.png','.webp');Image.open(src).convert('RGB').save(os.path.join(OUT,webp),quality=80);kept[name]=n+1;shot=webp
            else:shot=''
        steps='PORT=<dev server> STATIONS=%s node scripts/stations/concourse-audit-browser.mjs  (line %s, exit %s%s)'%(name,p.get('line') or '-',p.get('exit') or '-',', screenshots only for the first 12 problems' if p.get('screenshot') else '')
        rows.append([name,p.get('line',''),p.get('exit',''),KIND.get(p['kind'],p['kind']),p['kind'],p.get('detail',''),shot,steps])
with open(os.path.join(ROOT,'docs/stations/concourse-audit.csv'),'w',encoding='utf8',newline='') as f:
    w=csv.writer(f);w.writerow(['station','line','exit','problem','kind','detail','screenshot','repro']);w.writerows(sorted(rows,key=lambda r:(order.get(r[0],99),r[1],r[2])))
json.dump(summary,open(os.path.join(OUT,'summary.json'),'w',encoding='utf8'),ensure_ascii=False,indent=1,default=dict)
print(len(rows),'rows;',sum(kept.values()),'screenshots')

# ---------------------------------------------------------------- markdown
tot=collections.Counter()
for v in summary.values():tot.update(v['kinds'])
md=['# Concourse / exit audit (p27): 30 busiest stations, generic complexes','',
 'Rerun: `PORT=<dev server> CHROME=<chrome> CAPTURE_DIR=<raw dir> node scripts/stations/concourse-audit-browser.mjs` then `python scripts/stations/concourse-audit-report.py <raw dir>` (see the scripts for options). Rows: [concourse-audit.csv](concourse-audit.csv). Stations: [concourse-audit/stations.json](concourse-audit/stations.json) (source: ja.wikipedia ridership, see below).','',
 '## What was audited, and what was not','',
 '- In the real game (Vite dev server, headless Chrome, swiftshader) for every station: ride to it once so the game builds the complex, then for **every line** of the complex and **every exit** run the game\'s own `ComplexTrip` from that line\'s unpaid concourse to the exit, 0.5 m per step, load the street model exactly as the game does, go up onto the street and walk the street path.',
 '- Recorded per (line, exit): no route / blocked, jumps between steps (teleport), slope, whether the walk ends at the exit position, terrain under the exit and the street, street data quality (`urban` = OSM buildings + ways, `basemap` = roads only, `none`), headhouse placement. Screenshots for what you see (first 12 problems per station; the first 4 are kept here as webp).',
 '- **Not done by script:** climbing the platform stair key by key and tapping the gate (the concourse state is created directly; the platform walker is audited elsewhere), **walls / clipping** (the generic concourse has no wall geometry in the data, so \"walking through a wall\" cannot be detected; it needs eyes on the schematic corridors), and a comparison of exit numbers with the real station. The 渋谷 station is a hand-built walk (separate system, not in this audit).',
 '- The street side does not depend on the line, so it is audited once per exit (first line); the walk inside is audited for every line.','',
 '## Findings','']
md+=['| problem | rows |','|---|---|']+['| %s (`%s`) | %d |'%(KIND.get(k,k),k,c) for k,c in tot.most_common()]
md+=['','- **No street scene in the game has buildings except at 五反田, 品川, 押上, 目黒, 錦糸町.** Everywhere else the data is `basemap` (roads from the 1:25 000-style basemap, no buildings) or `none` (横浜, 大宮, 立川: not even roads): you come up the stair into bare terrain with a road line. That is the main reason for \"empty lot\" rows; it is a data coverage gap (`public/data/urban`), not a per-exit bug.',
 '- **Far exits:** the survey puts some exits 400-800 m from where the line\'s schematic concourse is (e.g. 東京 M line, exits 8/7/9). The generic complex places each line\'s concourse beside its platform, so for a large station like 東京 the walk is too long or the exit belongs to the next station. These rows are `far-exit`.',
 '- **Steep:** a few walks climb faster than 1.2 m per metre (stair run shorter than the schematic floor height). Schematic stairs, not a collision bug.',
 '- **No route / teleport / blocked:** none found in the 30 stations (every line reaches every exit; no step longer than the step size; no reader stops the exit walk).',
 '- **Floating / buried:** no exit or street sample lacked terrain (DEM) in the checked set.','',
 '## 30 stations','','| # | station | lines | exits (game) | trips | problems | street data (exits) |','|---|---|---|---|---|---|---|']
for n,v in sorted(summary.items(),key=lambda kv:kv[1]['rank']):
    sd=', '.join('%s %d'%(k or '-',c) for k,c in v['streetData'].items()) or '-'
    md.append('| %s | %s | %d | %d | %d | %d | %s |'%(v['rank'],n,v['lines'],v['exits'],v['trips'],v['problems'],sd))
md+=['','## Station ranking source','','ja.wikipedia has no ranking article for station ridership, so the 30 were chosen from 70 large stations of the game by each station article\'s 利用状況 (2024-2025年度 1日平均): score = 2 x JR東日本 乗車人員 + 東京メトロ 乗降人員 + 東京都交通局 乗降人員 (JR publishes boarding only; private railways are not counted). Each station\'s article URL is in `concourse-audit/stations.json`. Stations outside the 70 were not compared (e.g. 銀座, score 233 901, would rank about 31st).']
open(os.path.join(ROOT,'docs/stations/concourse-audit.md'),'w',encoding='utf8').write('\n'.join(md)+'\n')

# ---------------------------------------------------------------- floor-plan data survey (needs data-survey.json from concourse-sources.py)
sv=os.path.join(OUT,'data-survey.json')
if os.path.exists(sv):
    data={r['station']:r for r in json.load(open(sv,encoding='utf8'))}
    def best(r):
        o=r.get('osm') or {};m=r['mlit']
        if o.get('station_building_ways') and m:return '部分（OSM 站體輪廓＋MLIT 步行網路）'
        if m:return '部分（MLIT 步行網路，中心線）'
        if o.get('station_building_ways') or o.get('indoor_ways'):return '少（OSM 輪廓／室內房間）'
        return '無'
    t=['# Real concourse floor-plan data per station (p27)','',
     'Built by `python scripts/stations/concourse-sources.py <cache dir>` (rerunnable; downloads are cached, not committed). Per-station polygons that may be kept are in `docs/stations/concourse/<station>.json`, in the format of `src/shinjuku-commerce/west-footprint.ts` (`floor` polygons as ring lists, `anchors`, `paths`, `spine`) plus `floorMeta` (source and level of each polygon) and `origin` (the station centre in game metres; coordinates are metres from it, +x east, +z south). **Not wired into the game.** Machine-readable survey: [concourse-audit/data-survey.json](concourse-audit/data-survey.json), [data-survey.csv](concourse-audit/data-survey.csv).','',
     '## Sources and licences','',
     '| source | what it gives | licence | kept? |','|---|---|---|---|',
     '| OpenStreetMap (Overpass) | `indoor=*`, `level`, `railway=platform`, `building=train_station`, footways with level/tunnel, ticket barriers, entrances | ODbL 1.0 (attribution, share-alike) | yes (same terms as the OSM data already in the repo) |',
     '| 国土交通省 歩行空間ネットワークデータ (G空間情報センター dataset 0401): 東京駅周辺, 新宿駅周辺, 池袋駅周辺, 上野駅周辺, 渋谷地区・渋谷南部, 大門・千駄ヶ谷, 千代田区・港区・品川区・台東区 | walking links (centre lines, width class, escalator/stairs/elevator, roof) and nodes (floor height, entrances; the 区 CSVs also name entrances such as 御茶ノ水橋口) | 政府標準利用規約 第2.0版 (compatible with CC BY 4.0: attribution, derivatives allowed) | yes, as derived lines/polygons with attribution |',
     '| 東京都 新宿駅周辺の施設情報等 | indoor facility GeoJSON for Shinjuku | CC BY 4.0 | already in the repo (docs/stations/shinjuku-commerce); not downloaded again |',
     '| 東京都 都民参加…バリアフリー移動支援情報, 新宿駅西部 link/node CSV | Shinjuku west only | CC BY | not used |',
     '| Operators\' station maps (Metro 駅構内図, JR 駅構内図) | real plans | operator copyright, no open licence | **not stored**; only noted as the reference for a hand check |','',
     'MLIT centre lines carry no wall geometry. A polygon taken from them is the centre line buffered by the nominal width of the width class (1: 0.8 m, 2: 1.5 m, 3: 2.5 m, 4: 3.5 m): an estimate, marked `derived` here and in `derivation` in each file. OSM `indoor=room` polygons are mostly shops, not the concourse; a station-building outline (`building=train_station`) is the nearest thing to a concourse frame.','',
     '## 30 stations','','| # | station | plan data | OSM indoor / station bldg / platform+level / barriers | MLIT datasets within 350 m | floors seen | named entrances / gates (MLIT) | polygon file |','|---|---|---|---|---|---|---|---|']
    for n,v in sorted(summary.items(),key=lambda kv:kv[1]['rank']):
        r=data.get(n)
        if not r:continue
        o=r.get('osm') or {}
        t.append('| %d | %s | %s | %s / %s / %s / %s | %s | %s | %d | %s |'%(v['rank'],n,best(r),o.get('indoor_ways','?'),o.get('station_building_ways','?'),o.get('platform_with_level','?'),o.get('ticket_barrier_nodes','?'),'; '.join(m['dataset'] for m in r['mlit']) or '-',' '.join(r['floors'][:8]) or '-',len(r['gates']),('`'+r['file']+'`') if r.get('file') else '-'))
    t+=['','Floors are the raw `level` tags (OSM) and node floor heights in storeys (MLIT, negative = below ground). "Gates" here are MLIT named entrances (出入口) and OSM `railway=ticket_barrier` nodes; no source gives fare-gate positions for these stations except Shinjuku (TMG, already in the repo).']
    open(os.path.join(ROOT,'docs/stations/concourse-data.md'),'w',encoding='utf8').write('\n'.join(t)+'\n')
