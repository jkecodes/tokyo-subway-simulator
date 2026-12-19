"""Build docs/stations/exits/{exits,transfers}.csv from the OSM atlas + research overlay.
Usage (from the repo root): python3 -I docs/stations/exits/build.py .  -- regenerates exits.csv and transfers.csv from the atlas, rail.json and research.json."""
import csv, json, math, re, sys, collections
from pathlib import Path
ROOT = Path(sys.argv[1])
OUT = ROOT / 'docs/stations/exits'
atlas = json.load(open(ROOT / 'public/data/stations/passenger-atlas.json'))
rail = json.load(open(ROOT / 'public/data/rail.json'))
cov = list(csv.DictReader(open(ROOT / 'docs/stations/coverage.csv')))

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import complexes, prefix, OP, LINE
CX = complexes(str(ROOT))   # (name, codes, pts); same name >3 km apart = separate complexes
def ckey(n, codes): return n if sum(1 for c in CX if c[0] == n) == 1 else f"{n}#{prefix(codes[0])}"
stations = collections.OrderedDict((ckey(n, c), c) for n, c, p in CX)
pts = {ckey(n, c): p for n, c, p in CX}
names = {ckey(n, c): n for n, c, p in CX}

HDR = 'station,stop_codes,exit_id,exit_name,lat,lon,osm_node,source,connects_to,connects_detail,step_free,notes,confidence'.split(',')
THDR = 'station,from_codes,to_codes,paid,route_summary,walk_m,source,confidence'.split(',')

research = json.load(open(OUT / 'research.json')) if (OUT / 'research.json').exists() else {'exits': [], 'transfers': []}

def step(e):
    if e.get('lift') or e.get('escalator'):
        return 'yes'
    return 'unknown'

rows = []
for name, codes in stations.items():
    srow = atlas['stations'].get(names[name], {'exits': []})
    exits = []
    for nid in srow['exits']:
        e = atlas['exits'].get(str(nid))
        if not e:
            continue
        if pts[name] and min(math.hypot(e['xy'][0] - x, e['xy'][1] - y) for x, y in pts[name]) > 750:
            continue
        exits.append(e)
    refcount = collections.Counter(e.get('ref') for e in exits if e.get('ref'))
    for e in sorted(exits, key=lambda e: (e.get('ref') is None, str(e.get('ref')), e['node'])):
        ref = e.get('ref') or ''
        notes = []
        m = re.match(r'^(.*?)\s*\((閉鎖中|工事中)\)$', ref)
        if m:
            ref = m.group(1); notes.append(m.group(2))
        if not ref:
            notes.append('OSM entrance without ref tag; exit number not known from OSM')
        elif refcount[e.get('ref')] > 1:
            notes.append(f'{refcount[e.get("ref")]} OSM nodes carry this ref (separate stair/lift doors, or same number at different operators)')
        tags = [k for k in ('lift', 'escalator', 'steps') if e.get(k)]
        if tags:
            notes.append('OSM tags: ' + ' '.join(tags))
        if e.get('wheelchair'):
            notes.append('wheelchair=' + e['wheelchair'])
        rows.append(dict(station=names[name], key=name, stop_codes=' '.join(codes), exit_id=ref, exit_name='',
                         lat=f"{e['lat']:.7f}", lon=f"{e['lon']:.7f}", osm_node=str(e['node']),
                         source=f"https://www.openstreetmap.org/node/{e['node']}",
                         connects_to='', connects_detail='', step_free=step(e), notes='; '.join(notes),
                         confidence='medium' if ref else 'low'))

idx = collections.defaultdict(list)
for r in rows:
    idx[(r['key'], r['exit_id'])].append(r)
added = 0
for x in research['exits']:
    st = x['station']
    if st not in stations:
        print('WARN unknown station', st); continue
    key = (st, x['exit_id'])
    targets = [r for r in idx.get(key, []) if not x.get('osm_node') or r['osm_node'] == str(x['osm_node'])]
    if not targets and x.get('osm_node'):
        targets = [r for r in rows if r['key'] == st and r['osm_node'] == str(x['osm_node'])]
    if targets:
        for r in targets:
            for k in ('exit_name', 'connects_to', 'connects_detail', 'step_free'):
                if x.get(k):
                    r[k] = x[k]
            if x.get('exit_id') and not r['exit_id']:
                r['exit_id'] = x['exit_id']
            if x.get('source'):
                r['source'] = r['source'] + ' ' + x['source']
            if x.get('notes'):
                r['notes'] = (r['notes'] + '; ' if r['notes'] else '') + x['notes']
            r['confidence'] = x.get('confidence', 'high' if r['exit_id'] else r['confidence'])
    else:
        added += 1
        r = dict(station=names[st], key=st, stop_codes=' '.join(stations[st]), exit_id=x['exit_id'], exit_name=x.get('exit_name', ''),
                 lat=x.get('lat', ''), lon=x.get('lon', ''), osm_node=str(x.get('osm_node', '')), source=x.get('source', ''),
                 connects_to=x.get('connects_to', ''), connects_detail=x.get('connects_detail', ''),
                 step_free=x.get('step_free', 'unknown'),
                 notes=x.get('notes', 'no OSM node in atlas; position not surveyed'),
                 confidence=x.get('confidence', 'low'))
        rows.append(r); idx[key].append(r)

order = {n: i for i, n in enumerate(stations)}
rows.sort(key=lambda r: (order[r['key']], r['exit_id'] == '', r['exit_id']))
with open(OUT / 'exits.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, HDR, lineterminator='\n', extrasaction='ignore'); w.writeheader(); w.writerows(rows)
import itertools
MTT = 'https://www.tokyometro.jp/ticket/guide/transfertime/index.html'
METRO_OUT = {'上野': {frozenset('GH')}, '三越前': {frozenset('GZ')}, '渋谷': {frozenset('GF')}, '新宿三丁目': {frozenset('MF')},
             '池袋': {frozenset('MY'), frozenset('FY')}, '飯田橋': {frozenset('TY'), frozenset('TN')}}
TOEI_OUT = {'浅草': 'A', '日本橋': 'A', '新橋': 'A', '新宿三丁目': 'S', '大手町': 'I', '人形町': 'A', '東銀座': 'A', '日比谷': 'I',
            '神保町': 'IS', '市ケ谷': 'S', '中野坂上': 'E', '青山一丁目': 'E', '六本木': 'E', '麻布十番': 'E', '月島': 'E', '門前仲町': 'E',
            '本郷三丁目': 'E', '飯田橋': 'E', '清澄白河': 'E', '住吉': 'S', '押上': 'A', '東新宿': 'E', '新宿': 'SE'}
def groups(codes):
    g = collections.OrderedDict()
    for c in codes:
        p = prefix(c); k = 'JR' if OP[p] == 'JR' else p
        g.setdefault(k, []).append(c)
    return g
def gname(k): return 'JR' if k == 'JR' else LINE[k]
trs = []; tidx = {}
for key, codes in stations.items():
    g = groups(codes)
    jr = [p for p in dict.fromkeys(prefix(c) for c in codes) if OP[p] == 'JR']
    pairs = []
    if len(jr) > 1:
        pairs.append(('JR', 'JR'))
    pairs += list(itertools.combinations(list(g), 2))
    for a, b in pairs:
        oa = 'JR' if a == 'JR' else OP[a]; ob = 'JR' if b == 'JR' else OP[b]
        if a == b:
            row = dict(paid='yes', route_summary='JR East lines (' + '/'.join(LINE[p] for p in jr) + ') share one paid area; change inside the gates',
                       source='rule: one JR East station', confidence='medium')
        elif oa == ob == 'Metro' and frozenset((a, b)) not in METRO_OUT.get(names[key], set()):
            row = dict(paid='yes', route_summary='Metro lines change inside the paid area (station not on Metro list of out-of-gate/60-min transfers)',
                       source=MTT, confidence='medium')
        elif oa == ob == 'Metro':
            row = dict(paid='no', route_summary='out-of-gate transfer, 60-min limit (orange transfer gate for paper tickets)', source=MTT, confidence='medium')
        elif {oa, ob} == {'Metro', 'Toei'}:
            t = a if oa == 'Toei' else b
            if t in TOEI_OUT.get(names[key], ''):
                row = dict(paid='no', route_summary='Metro↔Toei out-of-gate transfer (IC fare continues if re-entered within 60 min)', source=MTT, confidence='high')
            else:
                row = dict(paid='yes', route_summary='Metro↔Toei shared concourse/platform or transfer gates (station not on the Metro list of out-of-gate Toei transfers)', source=MTT, confidence='low')
        elif oa == ob:
            row = dict(paid='yes', route_summary=f'same operator ({oa}); assumed inside the paid area, not yet checked',
                       source='rule: same operator (unverified)', confidence='low')
        else:
            row = dict(paid='unknown', route_summary=f'{oa} {gname(a)} <-> {ob} {gname(b)}: not yet researched', source='', confidence='low')
        row.update(station=names[key], from_codes=' '.join(g[a]), to_codes=' '.join(g[b]), walk_m='')
        trs.append(row); tidx[(key, a, b)] = row; tidx[(key, b, a)] = row
for t in research['transfers']:
    norm = lambda x: 'JR' if OP.get(x) == 'JR' else x
    t = dict(t, **{'from': norm(t['from']), 'to': norm(t['to'])})
    k = (t['station'], t['from'], t['to'])
    if k in tidx:
        r = tidx[k]
    else:
        st = t['station']
        if st not in stations: print('WARN transfer station', st); continue
        def codes_of(x):
            if x in groups(stations[st]): return ' '.join(groups(stations[st])[x])
            return x  # free text, e.g. another station name
        r = dict(station=t.get('label', names.get(st, st)), from_codes=codes_of(t['from']), to_codes=codes_of(t['to']))
        trs.append(r); tidx[k] = r
    for f in ('paid', 'route_summary', 'walk_m', 'source', 'confidence'):
        if f in t: r[f] = str(t[f])
trs = [{k: str(r.get(k, '')) for k in THDR} for r in trs]
with open(OUT / 'transfers.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, THDR, lineterminator='\n'); w.writeheader(); w.writerows(trs)
cov_st = {r['key'] for r in rows}
zero = [n for n in stations if not any(r['key'] == n and r['osm_node'] for r in rows)]
print('exit rows', len(rows), 'added', added, 'stations with rows', len(cov_st), '/', len(stations),
      'zero-exit filled', sum(1 for n in zero if n in cov_st), '/', len(zero), 'transfers', len(trs))
print('transfer paid', collections.Counter(r['paid'] for r in trs), collections.Counter(r['confidence'] for r in trs))
print('confidence', collections.Counter(r['confidence'] for r in rows))
print('connects', collections.Counter(r['connects_to'] for r in rows))
