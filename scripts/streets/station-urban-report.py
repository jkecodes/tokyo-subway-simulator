"""Write docs/stations/urban-extension.md from the p28 audit summary + sizes; convert the ground shots to webp.
  python scripts/streets/station-urban-report.py SHOT_DIR   (SHOT_DIR holds <station>-ground.png from concourse-audit-browser.mjs SHOTS=...)"""
import json,sys,csv
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[2];shots=Path(sys.argv[1]);out=ROOT/'docs/stations/urban-extension'
out.mkdir(exist_ok=True)
S=json.loads((ROOT/'docs/stations/concourse-audit/p28/summary.json').read_text(encoding='utf8'));T=S['total']
rank=json.loads((ROOT/'docs/stations/concourse-audit/stations.json').read_text(encoding='utf8'))['stations']
order={s['station']:s['rank'] for s in rank}
rows=sorted(S['rows'],key=lambda r:order[r['station']])
def kb(n):return f'{n/1024:.0f}'
import os
now=sum(f.stat().st_size for f in (ROOT/'public/data/urban').iterdir())
tot=[r for r in csv.DictReader(open(ROOT/'docs/stations/urban-extension.csv',encoding='utf8')) if r['station']=='TOTAL'][0];tot={'new_cells':int(tot['new_cells']),'buildings':int(tot['buildings']),'roads':int(tot['roads'])}
lines=[]
nb=sum(1 for r in rows if 'basemap' in r['street_data_before']);none=', '.join(r['station'] for r in rows if 'none' in r['street_data_before']);nn=len(none.split(', ')) if none else 0
for r in rows:
    f=shots/f"{r['station']}-ground.png";link='—'
    if f.exists():
        Image.open(f).convert('RGB').save(out/f"{r['station']}.webp",'WEBP',quality=80);link=f"[webp](urban-extension/{r['station']}.webp)"
    sd=lambda d:'/'.join(f'{k} {v}' for k,v in d.items()) or '—'
    lines.append(f"| {order[r['station']]} | {r['station']} | {sd(r['street_data_before'])} | {sd(r['street_data_after'])} | {r['empty_before']} → {r['empty_after']} | {r['new_cells']} | {kb(r['gzip_bytes'])} | {r['median_buildings_within_80m_after'] if r['median_buildings_within_80m_after'] is not None else '—'} | {r['no_headhouse_before']} → {r['no_headhouse_after']} | {link} |")
md=f"""# Urban data around the exits of the 30 audited stations (p28)

Before p28 the ground above many exits was bare: the game found no `public/data/urban` cell within 260 m and fell back to the simplified zoom-13 basemap (streets only, no buildings) or to nothing. `scripts/streets/station-urban.py` fetched OpenStreetMap buildings and streets (Overpass API, ODbL 1.0, © OpenStreetMap contributors) for every 256 m cell within 400 m of an exit of the p27 stations and added them to `public/data/urban` in the existing pack format; see `public/data/urban/README.md` for the rules (heights, exclusions, widths) and the rebuild commands. Existing cells were not touched.

## Result (p27 audit script re-run, same 2,626 trips)

* `empty-lot` rows: **{T['empty_before']} → {T['empty_after']}**. Every street exit of the 29 stations with a generic complex now loads `urban` data (before: {nb} stations had the basemap only, {nn} had nothing: {none}).
* Size of `public/data/urban`: 6,373,247 bytes → {now:,} bytes on disk (+{(now-6373247)/1e6:.1f} MB, +{(now-6373247)/6373247*100:.0f} %); {tot['new_cells']} new cells, {tot['buildings']:,} buildings, {tot['roads']:,} street segments, 42 packs touched (10 existing packs gained cells, 32 packs are new). Elevated outlines (`layer`≠0, 168 buildings) and exact duplicate road rows (same OSM way fetched for two neighbouring stations) are left out.
* **Side effect, needs a decision:** `no-headhouse` rows {T['no_headhouse_before']} → {T['no_headhouse_after']}. {T['after_doorway_in_building']} are the game's own design (the entrance node lies in the wall of a larger mapped building, so the stair is inside it); {T['after_blocked']} are exits where every orientation of the procedural headhouse meets a train envelope or a now-mapped building. See "Open points".
* `steep` rows {T['steep_before']} → {T['steep_after']}: the street data changes where the exit headhouses can stand and so which way a few stairs run; no walk was edited.
* 渋谷 has a hand-built walk (no generic complex), so it is not in the audit; its street cells already existed.

| # | Station | Street data before | Street data after | empty-lot | New cells | New data (gzip KB, cells counted for the first station that needs them) | Buildings ≤80 m of an exit (median) | no-headhouse | Ground at an exit |
|---|---|---|---|---|---|---|---|---|---|
""" + "\n".join(lines) + f"""
Per-station numbers: `docs/stations/urban-extension.csv`; audit files before / after: `docs/stations/concourse-audit/raw/` and `…/p28/`; table above: `docs/stations/concourse-audit/p28/summary.json`. Each picture is the view at the top of the exit with the most buildings within 80 m that has a headhouse (`SHOTS=<audit dir> node scripts/stations/concourse-audit-browser.mjs`).

## Open points

1. **Headhouse placement against real buildings.** With real footprints, `npm test` fails 3 tests in `tests/exit-headhouse.test.mjs` (they pass on the p27 data): (a) 120 of 2,011 exits (6.0 %, limit 5 %; p27 data 84 = 4.2 %) have the surveyed point inside an *estimated* carriageway (OSM residential streets are 4.5 m wide in the width table, as in `compile.py`, and the game treats everything wider than 4 m as carriageway); (b) 九段下 3b, where the exit lies 0.8 m from the wall of the 26-storey 北の丸スクエア (the game's doorway rule only catches entrances within 0.6 m of an outline), and (c) 銀座 A2, where a small mapped outline sits on the exit and the stair cannot be fitted into it, block the view from the stair. These are placement rules in `src/station-access/exit-street.ts`, not data errors, and were not changed. A trial fix for (c) that stops the replaced shelter from being drawn made A2 pass, after which 銀座 A11 (a facade about 1 m outside the door) failed; it was not kept. Dropping elevated outlines (`layer`≠0) from the data did remove 63 of the 175 "no headhouse" rows (they were decks and station hulls extruded to the ground) but did not change these three failures.
2. Heights are the OSM `height` tag, else storeys × 3.1 m, else the renderer fallback; many Tokyo buildings carry neither.
3. OSM outlines inside 大手町 / 東京 / 有楽町 are large merged blocks, so those stations show few (median 4–5) but large buildings within 80 m.
"""
(ROOT/'docs/stations/urban-extension.md').write_text(md,encoding='utf8')
print(len(lines),'rows')
