#!/usr/bin/env python3
"""Register of the Shinjuku gates and facility entrances asked for in p16, with coordinates or the reason there are none.
Usage: python3 -B scripts/shinjuku-commerce/entrances.py TMG.zip      (reads docs/stations/shinjuku-commerce/osm-entrances.json too)
Writes docs/stations/shinjuku-commerce/entrances.json.

Sources, nothing placed by hand:
  * TMG (Tokyo Metropolitan Government, Shinjuku station-area facility package, CC BY): `com-entity.geojson` names an entity and points at the
    geometry ids (`$id N`) of `geojson-level-geom-<level>.geojson`. Fare gates are `barrier=gate` polylines, one per gate row.
    The ZIP is https://www.toshiseibi.metro.tokyo.lg.jp/documents/d/toshiseibi/zip_kiban_shinjuku_terminal_pdf_shisetsu_root
    (SHA-256 fc3466270c08593a300e652c7997021f85151bf0f435e17ee9fcb7935ed4ba31, the same package as docs/stations/shinjuku-commerce/sources.md).
  * OSM (ODbL): docs/stations/shinjuku-commerce/osm-entrances.json, the elements used, with the query noted inside.
Game metres: +X east, +Z south (the repo's local Mercator). `local` = game − (−4600, −1250), the west-plaza frame of west-plaza.py.
"""
import json,math,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
R=6378137*math.cos(math.radians(35.68));Y0=math.asinh(math.tan(math.radians(35.68)))
proj=lambda lat,lon:(R*(lon-139.75)*math.pi/180,R*(Y0-math.asinh(math.tan(math.radians(lat)))))
O=(-4600.0,-1250.0)
z=zipfile.ZipFile(sys.argv[1])
def read(name):
  for i in z.infolist():
    try:n=i.filename.encode('cp437').decode('utf8')
    except Exception:n=i.filename
    if n.endswith('/'+name):return json.loads(z.read(i))
  raise SystemExit('missing '+name)
ents={e['id']:e for e in read('com-entity.geojson')['entities']}
feat={}
for lvl in ['B1F','1F','2F']:
  for f in read(f'geojson-level-geom-{lvl}.geojson')['features']:feat[(lvl,f['id'])]=f
osm={(e['type'],e['id']):e for e in json.loads((root/'docs/stations/shinjuku-commerce/osm-entrances.json').read_text(encoding='utf8'))['elements']}
def pts(g):
  out=[]
  def walk(c):
    if isinstance(c[0],(int,float)):out.append(c)
    else:
      for x in c:walk(x)
  walk(g['coordinates']);return out
def at(lat,lon):
  x,zz=proj(lat,lon);return {'lat':round(lat,7),'lon':round(lon,7),'x':round(x,1),'z':round(zz,1),'local':[round(x-O[0],1),round(zz-O[1],1)]}
def tmg(entity,level,geom):
  f=feat[(level,geom)];p=pts(f['geometry']);la=sum(q[1] for q in p)/len(p);lo=sum(q[0] for q in p)/len(p)
  box=[proj(q[1],q[0]) for q in p];xs=[b[0]-O[0] for b in box];zs=[b[1]-O[1] for b in box]
  e=ents[entity]
  return {**at(la,lo),'level':level,'source':{'tmg':{'entity':entity,'geometry':geom,'name':e['properties']['name'],'en':e.get('properties:en',{}).get('name'),'feature':f['properties'].get('barrier') or f['properties'].get('structure') or ''}},
    'extent':{'x':[round(min(xs),1),round(max(xs),1)],'z':[round(min(zs),1),round(max(zs),1)]}}
def osmx(kind,i):
  e=osm[(kind,i)];return {**at(e['lat'],e['lon']),'level':e['tags'].get('level'),'source':{'osm':{'type':kind,'id':i,'name':e['tags'].get('name'),'tags':e['tags']}}}
G=[]
def add(rid,ja,en,request,kind,rec,placed,reason=None,how=None):
  G.append({'id':rid,'ja':ja,'en':en,'request':request,'kind':kind,**rec,'placed':placed,**({'reason':reason} if reason else {}),**({'how':how} if how else {})})
add('jr-west','JR 西改札（JR西口）','JR West Gate','JR 西改札','fare-gate-row',tmg(1759788,'B1F',28993975),'end',how='JR gate row 14.5 m long on B1; an arrival end (code JC05) at the east end of a new schematic corridor from the plaza')
add('jr-west-osm','JR西口（OSM）','JR West Gate (OSM node)','JR 西改札','entrance-node',osmx('node',11200889196),'no','kept as a cross-check: the OSM node is 34 m east of the TMG gate row, on the JR side of it')
add('jr-central-west-keio','JR 中央西口（京王口）','JR Central West Exit (Keio side)','中央西改札','fare-gate-row',tmg(1759782,'B1F',28993978),'end',how='diagonal gate row at the corner where the plaza walk turns east to the Odakyu gate; arrival end (code J17)')
add('jr-central-west-exit-only','JR 中央西口（出口専用）','JR Central West Exit (exit only)','中央西改札','fare-gate-row',tmg(1759777,'B1F',28993986),'no','exit-only gate (cannot be entered), 27 m north of the Odakyu corridor, with no mapped public passage to the plaza in the repo sources')
add('jr-odakyu-central','JR/小田急線 中央地下連絡口','JR / Odakyu central underground passage','中央西改札 ↔ 小田急','fare-gate-row',tmg(1759773,'B1F',29087940),'verification','within 3 m of the existing Odakyu west-underground anchor of west-plaza.py (atlas-derived), which therefore marks this passage; the TMG row named 小田急線 西口地下改札口 is 37 m west of it')
add('odakyu-west-underground','小田急線 西口地下改札口','Odakyu west underground gate','小田急エース／小田急','fare-gate-row',tmg(1759377,'B1F',28993982),'verification','position cross-check only: the existing anchor is the atlas platform end, not this row')
add('ace-south','小田急エース 南館 B1（J・マーケット エース南店）','Odakyu Ace south wing B1 (J Market south shop)','小田急エース','shop-in-building',tmg(1759791,'B1F',28993754),'place','TMG records the shop, not the building entrance: the place marks where the Ace south wing B1 is, inside the plaza floor')
add('ace-north','小田急エース 北館 B1（J・マーケット エース北店）','Odakyu Ace north wing B1 (J Market north shop)','小田急エース','shop-in-building',tmg(1759790,'B1F',28993849),'place','as above, north wing')
add('ace-osm','小田急エース（OSM room）','Odakyu Ace (OSM room)','小田急エース','facility-centre',osmx('way',673575577),'no','room centroid, no entrance node; kept as a cross-check of the two shop positions')
add('lumine1-entrance','ルミネ口（ルミネ1）','Lumine 1 entrance','ルミネ入口','entrance-node',osmx('node',13623129577),'no','coordinate exists (OSM entrance=yes) but no source in the repo says which public passage reaches it from the west plaza; placing it would invent the link')
add('lumine1-keio-gate','京王線 ルミネ口','Keio Line Lumine gate','ルミネ入口','fare-gate-row',tmg(1760628,'B1F',29070276),'no','a Keio fare gate (paid side), not a public entrance')
add('lumine1-building','ルミネ１','Lumine 1','ルミネ','facility-centre',tmg(1759570,'B1F',28994005),'no','building centroid only')
for i,n in enumerate([11963437865,11964628083,11965084508,12022971361],1):
  add(f'eato-lumine-{i}','イイトルミネ入口','EATo LUMINE entrance','ルミネ入口','entrance-node',osmx('node',n),'no','OSM entrance (customers only); same missing public link as Lumine 1')
add('lumine-est','ルミネエスト','Lumine Est','ルミネエスト入口','facility-centre',osmx('relation',16502754),'no','OSM building relation and TMG polygon only; the entrances are not mapped in either source (only interior footways), and it lies on the east side, outside the west plaza')
add('lumine-est-tmg','ルミネエスト（TMG 1F）','Lumine Est (TMG 1F polygon)','ルミネエスト入口','facility-centre',tmg(1759800,'1F',29010549),'no','1F polygon centroid, no entrance')
add('newoman','NEWoMan','NEWoMan','NEWoMan入口','facility-centre',osmx('way',541888594),'no','OSM room (level 1) only, no entrance node; sits on the south side by the JR New South gates, outside the west plaza')
add('jr-new-south','JR 新南口','JR New South gate','NEWoMan／バスタ新宿','fare-gate-row',tmg(1759778,'2F',[g[0] for g in ents[1759778]['properties']['geometry'] if isinstance(g[0],int)][0]),'no','context for NEWoMan and Busta: both are reached from the 2F gates; the repo already has the J17 deck walk (south site)')
add('busta-station','バスタ新宿','Busta Shinjuku (bus terminal)','バスタ新宿入口','facility-centre',osmx('way',137189956),'no','OSM bus_station area (level 2) and bus stops (level 3), not an entrance; on the deck south of Koshu-kaido above the JR New South gates (Wikipedia), outside the west plaza')
for g in G:
  if g['placed']=='no' and 'reason' not in g:raise SystemExit(g['id'])
out={'schema':'docs/stations/shinjuku-commerce/connections.md','game_frame':'+X east, +Z south, metres, origin 139.75E 35.68N; local = game - (-4600,-1250)','entries':G}
(root/'docs/stations/shinjuku-commerce/entrances.json').write_text(json.dumps(out,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
for g in G:print(g['placed'].ljust(12),g['id'].ljust(26),g['local'],g['level'])
