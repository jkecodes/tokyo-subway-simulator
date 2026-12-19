# Station exits and transfers (research tables)

Two tables for the P7 exit/transfer work, plus the research overlay they are built from.

| File | What it is |
|---|---|
| `exits.csv` | One row per real exit, entrance or gate exit of a station complex |
| `transfers.csv` | One row per line pair inside a multi-line complex (plus a few signed links to a differently named station) |
| `research.json` | The hand-entered research overlay (exit names, what each exit connects to, transfer routes, sources). `exits.csv` and `transfers.csv` are regenerated from the OSM atlas plus this file |
| `build.py`, `common.py` | The generator: `python3 -B -I docs/stations/exits/build.py .` from the repo root rewrites both CSVs from the atlas, `rail.json` and `research.json` (standard library only) |

Both CSVs are UTF-8 with LF line endings. Headers:

```
station,stop_codes,exit_id,exit_name,lat,lon,osm_node,source,connects_to,connects_detail,step_free,notes,confidence
station,from_codes,to_codes,paid,route_summary,walk_m,source,confidence
```

## Complexes

A complex is every game stop with the same Japanese station name, from `public/data/rail.json`. Two names
are used by places far apart and are split by location (stops more than 3 km apart):
入谷 (日比谷線 H vs 相模線 JG) and 小川町 (都営新宿線 S vs 八高線 JY). In `exits.csv` both halves keep the
plain station name, and `stop_codes` tells them apart. `stop_codes` lists every game stop code at the complex,
through-service route codes included.

## exits.csv

### Where the rows come from

1. **OSM atlas rows**: every entrance node in `public/data/stations/passenger-atlas.json` (OSM, ODbL,
   Geofabrik Kanto 2026-12-16) for the complex, kept only if it lies within 750 m of one of the complex's stops
   (the renderer's own rule). `exit_id` is the node's `ref` tag ("(閉鎖中)" moved into `notes`); `lat`/`lon`
   and `osm_node` come from the node; `step_free` is `yes` only where OSM tags a lift or escalator.
   A node with no `ref` has an empty `exit_id`, confidence `low`.
2. **Research rows**: exits and gates named in the sources below. Where the name matches an atlas `ref`,
   the research fields are merged into that atlas row (so it keeps its coordinates). Otherwise the row is added
   with **empty `lat`/`lon`/`osm_node`**: its position has not been surveyed and must not be guessed.

   A research row gets a position only when `research.json` carries `lat`, `lon` and `osm_node` for it, taken from an
   OSM `railway=subway_entrance` node whose `ref`/`local_ref` (or a name that is only the exit number) equals the
   Wikipedia exit number, lies within 750 m of the complex and is not nearer another complex (such rows are `high`:
   Wikipedia and OSM agree). A row that still has no position says why in `notes`, starting with `no coordinates:`
   (signed JR/private ground-level exits are not `subway_entrance` nodes; or OSM numbers that station's exits differently).

   Second pass, for signed JR/private ground-level exits (北口, 中央口 …): an OSM `railway=train_station_entrance` node
   (OSM has no `railway=station_entrance` tag) is used only when its `name` equals the exit name exactly, it lies within
   400 m of the complex, the complex is the nearest one to the node, and exactly one such node exists. These rows are
   `medium` (a name match, not an exit number) and the note says so.

For JR and private ground stations the exit is named as signed (北口, 南口, 中央改札, 公園口 …), with the gate
in `exit_name`. For subway lines the numbered exit is used (A1, 3, B5 …); where a subway line has no numbered
exits at that station (銀座線 渋谷), its gates are listed instead.

### Columns

- `connects_to`: `street`, `building`, `underground_mall`, `station_concourse`, `pedestrian_deck`,
  `bus_terminal`, `park`, `other`, or **empty when no source says** (all un-researched atlas rows). An empty value
  is "unknown", not "street".
- `step_free`: `yes` / `no` / `unknown` (yes = the source or OSM states a lift or escalator for that exit).
- `confidence`: `high` = two independent sources agree; `medium` = one source (an OSM node with a ref, or a
  Wikipedia statement); `low` = OSM node without a ref, or a source that only implies the fact.

## transfers.csv

Every pair of physical lines in a complex gets a row. All JR East lines in one station are one group (they share
one paid area), and each Metro/Toei/Tokyu line is its own group, so a JR row's `from_codes`/`to_codes` lists all
JR stop codes there. The `JR`↔`JR` row (same codes on both sides) describes changing between JR lines.

`paid` = `yes` when you stay in the paid area (same platform, in-gate passage, or a 連絡改札 transfer gate);
`no` when you must pass out through the gates (改札外乗換, street, another operator's concourse).

### Rules used where no station page was read

| Pair | Value | Source |
|---|---|---|
| JR ↔ JR in one station | yes, medium | one JR East station = one paid area |
| Metro ↔ Metro | yes, medium, unless the station is on Tokyo Metro's list of out-of-gate / 60-min transfers (上野 G–H, 三越前 G–Z, 渋谷 G–F, 新宿三丁目 M–F, 池袋 M–Y and F–Y, 飯田橋 T–Y and T–N), which get no | [Tokyo Metro 乗換時間の制限](https://www.tokyometro.jp/ticket/guide/transfertime/index.html) |
| Metro ↔ Toei | no, high, where that page lists the station as an IC out-of-gate pair; otherwise yes, low (shared or transfer-gate stations such as 九段下, 目黒, 白金台, 白金高輪) | same page |
| other same-operator pairs (Tokyu ↔ Tokyu, Toei ↔ Toei) | yes, low | assumed, not checked |

Station-specific research overrides these rules. Rows that leave the complex use free text in `to_codes`
(23 rows). Some go to a differently named game station (東京 ↔ 大手町 東西線 T09, 有楽町 ↔ 日比谷 H08/C09/I08,
浜松町 ↔ 大門 A09/E20, 高輪ゲートウェイ ↔ 泉岳寺 A07, 春日 ↔ 後楽園 M22/N11, 京急蒲田 ↔ 蒲田, 京成金町 ↔ 金町 JL21;
all these codes exist in `rail.json`). The rest go to a line that is not in the game (東京モノレール at 天空橋 and
羽田空港第3ターミナル, 千葉都市モノレール at 都賀, 京成本線 at 京成高砂, 東武伊勢崎線 at 曳舟, 京王 at 小田急永山,
小田急多摩センター and 白糸台, 南武支線 at 浜川崎, 東武 at 越生, 寄居 and 小川町, 小湊鐵道 at 五井, JR南武線 at 溝の口).

## Sources

- OpenStreetMap via the repository atlas (ODbL). The live OSM API and Overpass could not be used from this
  environment (both refused automated fetches; `download.geofabrik.de` is not reachable), so no new OSM nodes
  were added: **stations with no atlas nodes have no coordinates.**
- ja.wikipedia station articles (駅構造, 出口, のりかえ sections), read through a summarising fetcher; the copies
  served were dated 2025-04. Each row lists the article URL. Facts newer than that copy may be missing.
- Tokyo Metro's out-of-gate transfer list (above).
- Tokyo Metro and Toei station pages were tried; their exit lists are images or scripts and gave no usable text.

## Known gaps

- Atlas rows without research have empty `connects_to`.
- Research rows without an atlas match have no coordinates (all of the formerly zero-exit stations).
- Five complexes still have no rows at all: 山下 (SG08), 松原 (SG09), 池ノ上 (IN04), 新代田 (IN06) and
  競艇場前 (SW05). Their Wikipedia articles describe no exits or gates.
- Small JR/private stations whose article names only one 改札口 get one row; extra exits may exist.
- Free-text transfer rows link to stations or lines outside the complex and cannot be resolved to stop codes
  automatically.
- Wikipedia rarely maps numbered subway exits to streets or buildings, so many subway exits stay `connects_to` empty.
- Where a station page gave no route, `route_summary` says so and the row is `low`.
- Points flagged "verify" in `route_summary` are places where the fetched summary and other knowledge disagree
  (for example 武蔵小杉 南武線 ↔ 横須賀線, 市ケ谷 新宿線 transfer gates, 池袋 有楽町線 ↔ 副都心線).

## Counts (rebuild of 2026-12-18)

| | |
|---|---|
| exit rows | 2656 (2064 with coordinates, 592 research rows without) |
| row origin | 1995 atlas only, 69 atlas + research merged, 592 research only |
| complexes with at least one exit row | 641 of 646 |
| formerly zero-exit complexes now with rows | 222 of 227 |
| exit confidence | medium 1762, low 894, high 0 |
| `connects_to` | empty 1995, street 407, bus_terminal 98, building 68, pedestrian_deck 35, underground_mall 20, station_concourse 20, other 9, park 4 |
| `step_free` | yes 261, no 15, unknown 2380 |
| transfer rows | 292 (paid yes 166, no 126; confidence medium 188, high 52, low 52) |
