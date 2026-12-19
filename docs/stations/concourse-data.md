# Real concourse floor-plan data per station (p27)

Built by `python scripts/stations/concourse-sources.py <cache dir>` (rerunnable; downloads are cached, not committed). Per-station polygons that may be kept are in `docs/stations/concourse/<station>.json`, in the format of `src/shinjuku-commerce/west-footprint.ts` (`floor` polygons as ring lists, `anchors`, `paths`, `spine`) plus `floorMeta` (source and level of each polygon) and `origin` (the station centre in game metres; coordinates are metres from it, +x east, +z south). **Not wired into the game.** Machine-readable survey: [concourse-audit/data-survey.json](concourse-audit/data-survey.json), [data-survey.csv](concourse-audit/data-survey.csv).

## Sources and licences

| source | what it gives | licence | kept? |
|---|---|---|---|
| OpenStreetMap (Overpass) | `indoor=*`, `level`, `railway=platform`, `building=train_station`, footways with level/tunnel, ticket barriers, entrances | ODbL 1.0 (attribution, share-alike) | yes (same terms as the OSM data already in the repo) |
| 国土交通省 歩行空間ネットワークデータ (G空間情報センター dataset 0401): 東京駅周辺, 新宿駅周辺, 池袋駅周辺, 上野駅周辺, 渋谷地区・渋谷南部, 大門・千駄ヶ谷, 千代田区・港区・品川区・台東区 | walking links (centre lines, width class, escalator/stairs/elevator, roof) and nodes (floor height, entrances; the 区 CSVs also name entrances such as 御茶ノ水橋口) | 政府標準利用規約 第2.0版 (compatible with CC BY 4.0: attribution, derivatives allowed) | yes, as derived lines/polygons with attribution |
| 東京都 新宿駅周辺の施設情報等 | indoor facility GeoJSON for Shinjuku | CC BY 4.0 | already in the repo (docs/stations/shinjuku-commerce); not downloaded again |
| 東京都 都民参加…バリアフリー移動支援情報, 新宿駅西部 link/node CSV | Shinjuku west only | CC BY | not used |
| Operators' station maps (Metro 駅構内図, JR 駅構内図) | real plans | operator copyright, no open licence | **not stored**; only noted as the reference for a hand check |

MLIT centre lines carry no wall geometry. A polygon taken from them is the centre line buffered by the nominal width of the width class (1: 0.8 m, 2: 1.5 m, 3: 2.5 m, 4: 3.5 m): an estimate, marked `derived` here and in `derivation` in each file. OSM `indoor=room` polygons are mostly shops, not the concourse; a station-building outline (`building=train_station`) is the nearest thing to a concourse frame.

## 30 stations

| # | station | plan data | OSM indoor / station bldg / platform+level / barriers | MLIT datasets within 350 m | floors seen | named entrances / gates (MLIT) | polygon file |
|---|---|---|---|---|---|---|---|
| 1 | 新宿 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 1975 / 4 / 24 / 0 | 新宿駅周辺(2020); 新宿駅周辺(2018) | -0.5 -1 -1-6 -1.0 -1;-2 -1;-4 -1;0 -2 | 0 | `docs/stations/concourse/新宿.json` |
| 2 | 渋谷 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 293 / 5 / 9 / 0 | 千駄ヶ谷駅周辺(2018); 渋谷南部; 渋谷地区(2017) | -1 -1;1 -2 -2;0;6;10 -3 -4 -4;-5 -5 | 0 | `docs/stations/concourse/渋谷.json` |
| 3 | 池袋 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 18 / 2 / 6 / 0 | 池袋駅周辺(2018) | -0.5 -1 -1.0 -2 -3 -4 0 0.5 | 0 | `docs/stations/concourse/池袋.json` |
| 4 | 東京 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 519 / 1 / 2 / 0 | 東京駅周辺(2018); 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1;-2 -1;0 -2 -3 -4 | 68 | `docs/stations/concourse/東京.json` |
| 5 | 新橋 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 75 / 3 / 7 / 0 | 千代田区 (区データ CSV); 港区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -5 0 | 59 | `docs/stations/concourse/新橋.json` |
| 6 | 横浜 | 少（OSM 輪廓／室內房間） | 13 / 2 / 0 / 0 | - | -1 -2 -3 0 1 3 8 | 0 | `docs/stations/concourse/横浜.json` |
| 7 | 北千住 | 少（OSM 輪廓／室內房間） | 57 / 3 / 8 / 0 | - | -1 -2 0 1 2 3 | 0 | `docs/stations/concourse/北千住.json` |
| 8 | 品川 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 0 / 1 / 4 / 0 | 港区 (区データ CSV) | -1 1 1.0 1.5 2 2.0 | 17 | `docs/stations/concourse/品川.json` |
| 9 | 秋葉原 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 136 / 5 / 12 / 0 | 千代田区 (区データ CSV) | -0.5 -1 -1.0 -2 -3 -4 0 0;1 | 45 | `docs/stations/concourse/秋葉原.json` |
| 10 | 高田馬場 | 少（OSM 輪廓／室內房間） | 5 / 1 / 3 / 0 | - | -1 1 1;2 2 | 0 | `docs/stations/concourse/高田馬場.json` |
| 11 | 上野 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 94 / 3 / 11 / 0 | 上野駅周辺(2018); 台東区 (区データ CSV) | -0.5 -1 -1.0 -2 0 0.5 0;1 0;1.2 | 90 | `docs/stations/concourse/上野.json` |
| 12 | 大宮 | 少（OSM 輪廓／室內房間） | 0 / 2 / 5 / 0 | - | -1 1 3 | 0 | `docs/stations/concourse/大宮.json` |
| 13 | 大手町 | 部分（MLIT 步行網路，中心線） | 106 / 0 / 11 / 0 | 東京駅周辺(2018); 千代田区・中央区周辺; 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -1;-2 -2 -2.0 -3 | 194 | `docs/stations/concourse/大手町.json` |
| 14 | 有楽町 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 148 / 2 / 17 / 3 | 東京駅周辺(2018); 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -1;-2 -1;-3 -2 -2.0 | 220 | `docs/stations/concourse/有楽町.json` |
| 15 | 押上 | 少（OSM 輪廓／室內房間） | 50 / 0 / 6 / 0 | - | -1 -2 -3 -3;-2 -4 0 1 2 | 0 | `docs/stations/concourse/押上.json` |
| 16 | 中野 | 少（OSM 輪廓／室內房間） | 52 / 2 / 0 / 0 | - | -1 0 0;1 1 1;2 2 | 0 | `docs/stations/concourse/中野.json` |
| 17 | 目黒 | 少（OSM 輪廓／室內房間） | 1 / 0 / 3 / 0 | - | -1 -3 -4 1 | 0 | - |
| 18 | 川崎 | 少（OSM 輪廓／室內房間） | 28 / 13 / 3 / 0 | - | -1 0 1 2 3 4 | 0 | `docs/stations/concourse/川崎.json` |
| 19 | 西日暮里 | 少（OSM 輪廓／室內房間） | 3 / 1 / 2 / 0 | - | -1 -2 3 5 | 0 | `docs/stations/concourse/西日暮里.json` |
| 20 | 恵比寿 | 少（OSM 輪廓／室內房間） | 3 / 1 / 2 / 0 | - | -1 -2 2 5 | 0 | `docs/stations/concourse/恵比寿.json` |
| 21 | 神保町 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 6 / 1 / 6 / 0 | 東京駅周辺(2018); 千代田区・中央区周辺; 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -3 1 | 70 | `docs/stations/concourse/神保町.json` |
| 22 | 市ケ谷 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 58 / 2 / 4 / 0 | 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1;-3 -2 -2;-3 -2;-4 -3 | 41 | `docs/stations/concourse/市ケ谷.json` |
| 23 | 飯田橋 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 2 / 2 / 11 / 0 | 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -2.5 -3 | 48 | `docs/stations/concourse/飯田橋.json` |
| 24 | 立川 | 少（OSM 輪廓／室內房間） | 18 / 3 / 2 / 0 | - | 0 0;1 1 1;2 2 3 | 0 | `docs/stations/concourse/立川.json` |
| 25 | 錦糸町 | 少（OSM 輪廓／室內房間） | 3 / 2 / 3 / 0 | - | -1 1 2 | 0 | `docs/stations/concourse/錦糸町.json` |
| 26 | 四ツ谷 | 部分（OSM 站體輪廓＋MLIT 步行網路） | 13 / 2 / 4 / 0 | 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -3 1 | 24 | `docs/stations/concourse/四ツ谷.json` |
| 27 | 九段下 | 部分（MLIT 步行網路，中心線） | 1 / 0 / 6 / 0 | 東京駅周辺(2018); 千代田区・中央区周辺; 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -2.5 -3 | 71 | `docs/stations/concourse/九段下.json` |
| 28 | 五反田 | 少（OSM 輪廓／室內房間） | 24 / 3 / 3 / 0 | - | -1 -1;0 -2 -2;-1 1 3 | 0 | `docs/stations/concourse/五反田.json` |
| 29 | 日本橋 | 部分（MLIT 步行網路，中心線） | 148 / 0 / 8 / 0 | 東京駅周辺(2018); 千代田区・中央区周辺; 千代田区 (区データ CSV) | -0.5 -1 -1.0 -1.5 -2 -2.0 -2.5 -3 | 63 | `docs/stations/concourse/日本橋.json` |
| 30 | 日暮里 | 少（OSM 輪廓／室內房間） | 16 / 3 / 5 / 0 | - | 0 0;1 1 2 3 5 | 0 | `docs/stations/concourse/日暮里.json` |

Floors are the raw `level` tags (OSM) and node floor heights in storeys (MLIT, negative = below ground). "Gates" here are MLIT named entrances (出入口) and OSM `railway=ticket_barrier` nodes; no source gives fare-gate positions for these stations except Shinjuku (TMG, already in the repo).
