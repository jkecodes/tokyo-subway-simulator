"""Before (p27 raw) / after (p28) audit comparison -> docs/stations/concourse-audit/p28/summary.json"""
import json,glob,collections,csv
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];R=ROOT/'docs/stations/concourse-audit'
rows=[];T=collections.Counter();tb=ta=0
size={r['station']:r for r in csv.DictReader(open(ROOT/'docs/stations/urban-extension.csv',encoding='utf8'))}
def cnt(d):
    c=collections.Counter(p['kind'] for p in d['problems'])
    h=collections.Counter(('doorway' if 'doorway' in p['detail'] else 'blocked') for p in d['problems'] if p['kind']=='no-headhouse')
    data=collections.Counter(r['street']['data'] for r in d.get('records',[]) if r.get('street'))
    bl=[r['street']['buildingsNear80'] for r in d.get('records',[]) if r.get('street')]
    return c,h,data,bl
for f in sorted(glob.glob(str(R/'raw/audit-*.json'))):
    b=json.load(open(f,encoding='utf8'));n=Path(f).name[6:]
    a=json.load(open(R/'p28'/('audit-'+n),encoding='utf8'))
    cb,hb,db,_=cnt(b);ca,ha,da,bl=cnt(a);s=n[:-5];tb+=b['trips'];ta+=a['trips']
    rows.append({'station':s,'empty_before':cb['empty-lot'],'empty_after':ca['empty-lot'],'street_data_before':dict(db),'street_data_after':dict(da),
      'no_headhouse_before':cb['no-headhouse'],'no_headhouse_after':ca['no-headhouse'],'after_doorway_in_building':ha['doorway'],'after_blocked':ha['blocked'],
      'steep_before':cb['steep'],'steep_after':ca['steep'],'street_exits_checked':len(bl),'exits_with_no_building_within_80m_after':sum(1 for x in bl if x==0),
      'median_buildings_within_80m_after':sorted(bl)[len(bl)//2] if bl else None,'new_cells':int(size[s]['new_cells']),'gzip_bytes':int(size[s]['gzip_bytes'])})
    for k in('empty_before','empty_after','no_headhouse_before','no_headhouse_after','after_doorway_in_building','after_blocked','steep_before','steep_after'):T[k]+=rows[-1][k]
json.dump({'rows':rows,'total':dict(T),'tripsBefore':tb,'tripsAfter':ta},open(R/'p28/summary.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
print(dict(T),tb,ta)
for r in rows:print(r['station'],r['empty_before'],'->',r['empty_after'],'house',r['no_headhouse_before'],'->',r['no_headhouse_after'],'(door',r['after_doorway_in_building'],'blk',r['after_blocked'],') steep',r['steep_before'],r['steep_after'],'bld80 med',r['median_buildings_within_80m_after'],'zero',r['exits_with_no_building_within_80m_after'])
