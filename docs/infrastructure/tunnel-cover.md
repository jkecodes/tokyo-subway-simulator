# Tunnel cover repair

Underground station boxes and running tunnels stood above the terrain at a few stations: the
course profile (rail heights) and the tunnel zones come from several generated sources and, around
those stations, put the box roof or the tunnel roof above the DEM
(`public/data/infrastructure/ground.bin`). This repair fixes them in the course data the game
loads, with general rules, inside short windows of track. Nothing here is a visual check: the
results are measured headless against the DEM (see "Checks").

- Generator: `node scripts/infrastructure/tunnel-cover.mjs` (deterministic; `--dry` prints only,
  `--check` exits 1 when the table is stale). It reads the courses as `loadTracks()` builds them
  (without the repair), the DEM, and the station layout table `docs/stations/layouts/*.csv`
  (structure 地下/地上/高架/掘割 and platform level, checked against ja.wikipedia earlier).
- Table: `src/infrastructure/tunnel-cover.json`, applied by `repairCover()`
  (`src/infrastructure/tunnel-cover.ts`) as the last step of building a `Course`
  (`src/course.ts`), after the routes.json profile, the cover from track-structures, the private-line
  cover and the Shibuya levels. The source files (`courses.json`, `infrastructure/routes.json`,
  `track-structures.json`) are not edited, so regenerating them does not undo the repair; rerun the
  generator after regenerating them (the `--check` test fails otherwise).
- A window runs from one station centre to another (or past a course end). Inside it the table
  replaces the profile points (only where the rail changes) and the cover (tunnel/open); speeds and
  everything outside the windows stay as the sources give them. Every station the replaced profile
  passes gets its `railZ` set to the new rail.
- Lines whose game profile comes from `infrastructure/routes.json` (J, JS, JT, JH, JI, DT, MG, TQ,
  OM) carry `source: 'routes'`: their windows fit that profile, so a course built straight from
  `courses.json` (a few tests do that; their placeholder profile differs) keeps its own data. The
  other lines and the through courses get the repair either way.

## Rules

Constants: cover over a roof 1 m (plus 0.15 m for the eased profile between emitted points);
steepest new grade 29 ‰ drawn, which the profile's easing steepens to at most 34 ‰ (under the
35 ‰ the tests allow); platform depth by level from the layout table, the 25th percentile of the
underground stops with that level: B1 9 m, B2 11 m, B3 17 m, B4 23 m, B5 24 m (median; several
B5 values are the shallow Shibuya estimate).

1. **Underground station** (layout 地下, or a covered cutting 掘割 under a deck): the box (wall to
   far wall, roof = ceiling + 0.24 m, as the clearance audit measures it) keeps 1 m of earth. The
   rail goes down to the cover, and to DEM − platform depth where the layout gives the level.
   Both directions of one station take one level (the lower); stations sharing platforms take one
   level (目黒 目黒線 = the B4 platform of 南北線/三田線; 日吉 東横線 = 目黒線; 大岡山 目黒線 = 大井町線);
   a stacked station (赤坂見附) moves all four faces by the same height, so B1 stays 2.40 m over B2.
2. **Station at ground level in a tunnel zone** (layout 地上, covered by a short station-only
   tunnel zone: a station building or deck read as a tunnel): the zone is opened. Where an at-grade
   line at the same station gives the platform height, the rail takes it (大宮, 川崎); otherwise it
   stays (the platform is in a cutting). An underground station in an open zone is covered over its
   box, and on, over open track that keeps its cover, to the natural portal (目黒 目黒線, 横浜 東横線).
3. **Running tunnels**: in the tunnel runs that hold a listed station's box, and in every stretch
   whose rail the repair redraws, each tunnel sample keeps 1 m of cover. The first 60 m inside a
   portal (the drawn covered mouth, `MOUTH` in `src/infrastructure/portals.ts`) is exempt, except at
   the portals next to 四ツ谷 and at portals the repair moved. Where the cover would pull an open
   station down, the portal moves into the tunnel until the cover is there (the open track before it
   is cut by the existing portal/landscape code); otherwise the rail goes down: the lower envelope of
   the cover limits at 29 ‰, with stations level over their profile half-length.
4. **Redrawing**: between two stations of which one moves, or where the cover cut into the rail,
   the stretch is redrawn as one even grade from level region to level region, then cut by the
   cover limits; emitted as few points as keep it within 5 cm (Douglas–Peucker). A stretch the
   repair does not touch keeps its exact original points.
5. **Through courses** (NM/IM on 目黒線, FT on 東横線, ZD on 田園都市線, TB on 東西線): inside their
   windows, a station shared with the base line takes the base line's repaired rail; a window's end
   station does so only where the stretch beyond it (to the through course's own next station)
   stays under 25 ‰. Then the same rules on the through course's own track and cover. Where its
   track needs a station lower still, the base line follows and both are solved again (目黒線 洗足:
   4 cm; たまプラーザ: 5 cm).

## Changes

Rail at the platform (m above the model datum), old → new. "+"/"−" are the course directions.

| station | course | old → new | why |
|---|---|---|---|
| 赤坂見附 | G+ / G− / M+ / M− | 10.40 → 8.52 / 8.01 → 6.13 / 10.35 → 8.47 / 7.95 → 6.07 | stacked B1/B2 box under the Benkei-bori lowland; one change for all four faces |
| 四ツ谷 | M± | unchanged (19.53, open over the moat) | portals moved (below) |
| 目黒 (山手線) | J± | unchanged | 264/276 m tunnel zone over the platform opened (地上, in a cutting) |
| 目黒 (目黒線) | MG+ / MG− | 24.05 / 24.87 → 8.44 | B4 platform shared with N01/I01 (8.44); was an open station at +24 m |
| 目黒 | NM±, IM± | 34.22 → 8.44 | same platform; the through courses had it 6 m above the street inside a tunnel |
| 不動前 | NM+ / NM− (IM same) | 28.82 → 9.80 / 9.17 | = 目黒線 |
| 武蔵小山 | NM±, IM± | 29.57 → 16.36 | = 目黒線 (MG already fine) |
| 西小山 | MG± (NM, IM same) | 15.75 → 13.75 (NM/IM 27.03 → 13.75) | B2 depth |
| 洗足 | MG+ / MG− (NM, IM same) | 26.72 / 25.90 → 24.84 (NM/IM 24.78 → 24.84) | box cover (the box starts at a portal) |
| 大岡山 | MG+ / MG− (NM, IM same) | 26.41 / 28.86 → 24.47 | island shared with 大井町線 OM08 (24.47, unchanged) |
| 奥沢, 元住吉 | NM±, IM± | 24.01 → 30.81, 23.54 → 13.02 | = 目黒線 (window stations) |
| 日吉 | TQ± / MG± / NM, IM / FT | 15.97 → 15.10 / 15.10 / 23.61 → 15.10 / 23.61 → 15.10 | covered cutting, islands shared by 東横線 and 目黒線 |
| 元住吉, 綱島 | FT± | 23.53 → 12.89, 23.71 → 11.35 | = 東横線 (window stations) |
| 東白楽 | FT+ / FT− | 23.84 → 13.53 / 13.89 | = 東横線 |
| 反町 | TQ+ / TQ− (FT same) | 8.05 / 6.07 → −11.43 (FT 23.86 → −11.43) | 地下 B4 (NATM): DEM 11.57 − 23 m |
| 横浜 | TQ+ / TQ− (FT same) | 7.69 / 5.83 → −16.76 (FT 23.88 → −16.76) | 地下 B5; was left in a 24 m open zone at the course end |
| たまプラーザ | DT+ / DT− (ZD same) | 44.66 / 42.29 → 38.45 (ZD 21.72 → 38.45) | covered cutting, B1 depth and box cover |
| あざみ野 | ZD+ / ZD− | 24.00 → 36.30 / 36.08 | = 田園都市線 |
| 三軒茶屋, 駒沢大学, 桜新町, 用賀 | ZD± | 25.17 → 21.59, 24.53 → 30.95, 31.64 → 30.36, 31.99 → 26.52 | = 田園都市線 (DT itself was fine) |
| 二子玉川 | ZD+ / ZD− | 21.49 → 16.43 / 17.57 | = 田園都市線 |
| 東陽町, 南砂町, 西葛西 | TB± | −9.00 → −13.60, −9.03/−8.28 → −12.43, 5.42 → 7.40 | = 東西線 (T itself was fine; T− 南砂町 −12.41 → −12.43, one level for both directions) |
| 大宮 (湘南新宿ライン) | JS+ / JS− | 6.31 / 5.01 → 12.70 | 地上 beside 京浜東北線 JK47 (12.70); tunnel zone opened |
| 川崎 (東海道線) | JT+ / JT− | −3.05 / −3.33 → 3.20 | 地上 beside 南武線 JN01 (3.20); tunnel zone opened |
| 八王子みなみ野 | JH± | unchanged | 地上: 72/60 m tunnel zone opened |
| 洋光台 | JI± | unchanged | 地上: 84/72 m tunnel zone opened |
| 港南台 | JI± | unchanged | 168 m tunnel zone at grade (the station deck) by the exits opened |

Cover (tunnel/open) changes, metres along the course:

| course | change | where |
|---|---|---|
| M+ / M− | open 10358–10472 and 10672–10742 / 13528–13596 and 13796–13908 | 四ツ谷: the box was partly in the tunnel zone; portals moved 70–78 m into the tunnel on each side |
| TQ+ / TQ−, FT+ / FT− | open 22236–22432 / 1574–1774 (about 200 m) | 東白楽: portal toward 反町 moved until the cover is there |
| OM+ / OM− | open 4296–4564 / 7670–7942 (about 270 m) | 北千束 side of 大岡山: portal moved into the tunnel |
| MG+, MG−, NM, IM | tunnel over the 目黒 box, and 66–78 m on toward 不動前 | natural portal |
| TQ±, FT± | tunnel over the 横浜 box (24–30 m) | — |
| J±, JS±, JT±, JH±, JI± | open (see the station table) | — |

## Checks

| measure | before | after |
|---|---:|---:|
| clearance audit, terrain findings (station box roof above the DEM) | 37 faces, 16 stations, worst 23.34 m (反町 FT) | 0 |
| smallest earth over a listed underground box | −23.34 m | listed boxes ≥ 1.10 m (大宮 JP07, not listed and not changed: 0.53 m) |
| exit-headhouse test, stations with a tunnel box within 25 m of an exit above the DEM | 四ツ谷, 赤坂見附, 目黒 | none |
| tunnel samples in the runs holding a listed station, roof + 0.3 m above the DEM, outside portal mouths | — | 0 |
| whole network, game data: tunnel track with roof + 0.3 m above the DEM (2 m samples) | 60.6 km | 33.9 km |

The whole-network figure is informational: most of what is left is outside the listed stations
(mountain lines JV/JZ/JO with tunnel zones through valleys, other 丸ノ内線 stretches near 中野坂上,
御茶ノ水 and 後楽園, 東西線, JR lines with short at-grade "tunnels" that are road bridges or station
decks). Those are not changed here. Tests: `tests/tunnel-cover.test.mjs` (table current, speeds
kept, through-course and shared-platform levels, 赤坂見附 stacking, opened/covered stations, 四ツ谷
portals, loader vs raw data inside the windows), `tests/station-clearance-audit.test.mjs` (no
terrain finding), `tests/exit-headhouse.test.mjs` (no tunnel box by an exit above the DEM),
`tests/portal-clearance.test.mjs` (open approaches and portal parts clear of the trains).

## Known limits

- 横浜 (東横線) is the course end; the DEM there sets its B5 depth (−16.76). 反町 → 横浜 now
  falls 5 m, as in reality, where the model had 横浜 above 反町.
- Through courses outside their windows keep their own placeholder profiles (田園都市線 ZD beyond
  たまプラーザ's neighbours, 東横線 FT between 綱島 and 東白楽, 目黒線 NM/IM between 奥沢 and 元住吉),
  so the same station can still differ between a through course and its base line there. ZD's
  鷺沼 keeps its own rail (21.74, the base line has 61.29): pulling it up would make the stretch to
  ZD's 宮前平 80 ‰.
- 日吉 新横浜線 (SH03, open, 20.95) shares the islands but is not in the table; it stays.
- The routes.json profiles have grades up to about 50 ‰ in places (their eased 180 m points); the
  repair does not touch those outside its windows.
