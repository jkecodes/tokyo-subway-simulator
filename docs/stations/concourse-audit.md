# Concourse / exit audit (p27): 30 busiest stations, generic complexes

Rerun: `PORT=<dev server> CHROME=<chrome> CAPTURE_DIR=<raw dir> node scripts/stations/concourse-audit-browser.mjs` then `python scripts/stations/concourse-audit-report.py <raw dir>` (see the scripts for options). Rows: [concourse-audit.csv](concourse-audit.csv). Stations: [concourse-audit/stations.json](concourse-audit/stations.json) (source: ja.wikipedia ridership, see below).

## What was audited, and what was not

- In the real game (Vite dev server, headless Chrome, swiftshader) for every station: ride to it once so the game builds the complex, then for **every line** of the complex and **every exit** run the game's own `ComplexTrip` from that line's unpaid concourse to the exit, 0.5 m per step, load the street model exactly as the game does, go up onto the street and walk the street path.
- Recorded per (line, exit): no route / blocked, jumps between steps (teleport), slope, whether the walk ends at the exit position, terrain under the exit and the street, street data quality (`urban` = OSM buildings + ways, `basemap` = roads only, `none`), headhouse placement. Screenshots for what you see (first 12 problems per station; the first 4 are kept here as webp).
- **Not done by script:** climbing the platform stair key by key and tapping the gate (the concourse state is created directly; the platform walker is audited elsewhere), **walls / clipping** (the generic concourse has no wall geometry in the data, so "walking through a wall" cannot be detected; it needs eyes on the schematic corridors), and a comparison of exit numbers with the real station. The 渋谷 station is a hand-built walk (separate system, not in this audit).
- The street side does not depend on the line, so it is audited once per exit (first line); the walk inside is audited for every line.

## Findings

| problem | rows |
|---|---|
| 出口位置和真實不符的疑い（走道過長） (`far-exit`) | 748 |
| 地面是空地（無街景資料） (`empty-lot`) | 431 |
| 坡度過陡 (`steep`) | 36 |
| 出口無建物（出口構造物なし） (`no-headhouse`) | 18 |
| 車站大廳沒有建立 (`no-complex`) | 1 |

- **No street scene in the game has buildings except at 五反田, 品川, 押上, 目黒, 錦糸町.** Everywhere else the data is `basemap` (roads from the 1:25 000-style basemap, no buildings) or `none` (横浜, 大宮, 立川: not even roads): you come up the stair into bare terrain with a road line. That is the main reason for "empty lot" rows; it is a data coverage gap (`public/data/urban`), not a per-exit bug.
- **Far exits:** the survey puts some exits 400-800 m from where the line's schematic concourse is (e.g. 東京 M line, exits 8/7/9). The generic complex places each line's concourse beside its platform, so for a large station like 東京 the walk is too long or the exit belongs to the next station. These rows are `far-exit`.
- **Steep:** a few walks climb faster than 1.2 m per metre (stair run shorter than the schematic floor height). Schematic stairs, not a collision bug.
- **No route / teleport / blocked:** none found in the 30 stations (every line reaches every exit; no step longer than the step size; no reader stops the exit walk).
- **Floating / buried:** no exit or street sample lacked terrain (DEM) in the checked set.

## 30 stations

| # | station | lines | exits (game) | trips | problems | street data (exits) |
|---|---|---|---|---|---|---|
| 1 | 新宿 | 8 | 82 | 656 | 436 | basemap 80 |
| 2 | 渋谷 | 0 | 0 | 0 | 1 | - |
| 3 | 池袋 | 6 | 46 | 276 | 85 | basemap 46 |
| 4 | 東京 | 10 | 32 | 320 | 237 | basemap 32 |
| 5 | 新橋 | 6 | 27 | 162 | 27 | basemap 26 |
| 6 | 横浜 | 6 | 40 | 240 | 53 | none 40 |
| 7 | 北千住 | 3 | 9 | 27 | 10 | basemap 9 |
| 8 | 品川 | 4 | 2 | 8 | 2 | urban 2 |
| 9 | 秋葉原 | 4 | 13 | 52 | 14 | basemap 12 |
| 10 | 高田馬場 | 2 | 10 | 20 | 10 | basemap 10 |
| 11 | 上野 | 7 | 21 | 147 | 65 | basemap 20 |
| 12 | 大宮 | 6 | 1 | 6 | 2 | none 1 |
| 13 | 大手町 | 5 | 41 | 205 | 137 | basemap 41 |
| 14 | 有楽町 | 3 | 14 | 42 | 13 | basemap 13 |
| 15 | 押上 | 2 | 7 | 14 | 1 | urban 7 |
| 16 | 中野 | 3 | 2 | 6 | 2 | basemap 2 |
| 17 | 目黒 | 4 | 3 | 12 | 3 | urban 3 |
| 18 | 川崎 | 3 | 2 | 6 | 4 | basemap 2 |
| 19 | 西日暮里 | 3 | 6 | 18 | 6 | basemap 6 |
| 20 | 恵比寿 | 4 | 11 | 44 | 12 | basemap 11 |
| 21 | 神保町 | 3 | 9 | 27 | 9 | basemap 9 |
| 22 | 市ケ谷 | 4 | 14 | 56 | 18 | basemap 14 |
| 23 | 飯田橋 | 5 | 19 | 95 | 39 | basemap 19 |
| 24 | 立川 | 3 | 2 | 6 | 2 | none 2 |
| 25 | 錦糸町 | 3 | 7 | 21 | 5 | urban 5 |
| 26 | 四ツ谷 | 4 | 7 | 28 | 5 | basemap 5 |
| 27 | 九段下 | 3 | 8 | 24 | 8 | basemap 8 |
| 28 | 五反田 | 3 | 12 | 36 | 2 | urban 12 |
| 29 | 日本橋 | 3 | 19 | 57 | 21 | basemap 18 |
| 30 | 日暮里 | 3 | 5 | 15 | 5 | basemap 5 |

## Station ranking source

ja.wikipedia has no ranking article for station ridership, so the 30 were chosen from 70 large stations of the game by each station article's 利用状況 (2024-2025年度 1日平均): score = 2 x JR東日本 乗車人員 + 東京メトロ 乗降人員 + 東京都交通局 乗降人員 (JR publishes boarding only; private railways are not counted). Each station's article URL is in `concourse-audit/stations.json`. Stations outside the 70 were not compared (e.g. 銀座, score 233 901, would rank about 31st).
