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
| 日吉 | TQ± / MG± / NM, IM / FT / SH± | 15.97 → 13.07 / 15.10 → 13.07 / 23.61 → 13.07 / 23.61 → 13.07 / 20.95, 20.54 → 13.07 | covered cutting, islands shared by 東横線, 目黒線 and 新横浜線; the 新横浜線 box at the south end (under the deck) sets the level |
| 新綱島 | SH± | −3.60 → −18.60 | 地下 B5 (platform about 35 m down under the 鶴見川 lowland; the B5 depth of the table is 24 m) |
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
| whole network, game data: tunnel track with roof + 0.3 m above the DEM (2 m samples) | 60.6 km | 33.9 km (35.0 km on the p17 data); 0.15 km after the network pass below |

The whole-network figure is now held by a test (see "Network pass"). Tests: `tests/tunnel-cover.test.mjs` (table current, speeds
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
- The routes.json profiles have grades up to about 50 ‰ in places (their eased 180 m points); the
  repair does not touch those outside its windows.

## Network pass

After the station windows above, the generator runs a second stage on every course (base, through
and private lines) as the game builds it, with the station repair in place, and appends its windows
to the same table. It measures, with `scripts/infrastructure/over-ground.mjs` (also
`node scripts/infrastructure/tunnel-over-ground.mjs`), the tunnel track whose roof
(`proportions(course).roof`) + 0.3 m stands above the DEM at the centreline, 2 m samples, both
directions counted, and fixes it by category. Stations keep their rail (and so the through-service,
shared and stacked levels above) except in the two re-profiled mountain sections.

- **N1 re-profile** (`REPROFILE`): 青梅線 御嶽–奥多摩 (沢井 … 奥多摩, 軍畑 kept) and 内房線 浜金谷–保田
  (君津 kept). The DEM is a 64 m lattice (GSI zoom 12; `Ground.step`), coarse in a narrow valley,
  but that was not the fault here: the routes.json profile (`scripts/infrastructure/profiles.py`, a
  centred 43 ‰ envelope over DEM samples along the path, where the path crosses the hillside
  tunnels) floated the stations 26–128 m over the DEM (奥多摩 rail 486 m; the station stands at
  343 m) and some 7 km of JV and 4 km of JZ open track 15–150 m in the air. Every station there is
  地上 (layout table): it gets the DEM + 0.45 m (the 'surface' height of profiles.py), one level for
  both directions; the rail between two stations is one even grade (at most 11 ‰), then lowered at
  ≤ 29 ‰ to keep 1 m over every tunnel roof outside the 60 m portal mouths. Open track there that the
  structure data leave 'unknown' and that is more than 15 m under the DEM for 60 m or more is a tunnel
  (closed: JV 1.0 km by 奥多摩/白丸 each way, JZ 0.13 km by 浜金谷). 奥沢橋梁 (軍畑–二俣尾) is not touched.
  A local terrain raise (a ridge over the tunnels) was not needed: after the re-profile the coarse
  DEM shows only at a few valley-side portals, which N2 moves (JV/JZ 1.0 km in 26 stretches).
- **N2 portals**: over-ground tunnel samples that run into a portal (gaps up to 8 m joined) are open
  track: a cutting, a road overbridge or a station deck. The portal moves into the tunnel until the
  roof is under the DEM (the existing portal code draws the cut and the covered mouth there). A
  course end is no portal. It does not open a platform that is underground (layout 地下, or no
  layout row), a covered cutting of the station repair (`lower`/`close`), or a station whose centre
  is in the tunnel (built as an underground box); it does open the platform ends of 地上/高架/掘割
  stations (新宿 中央線, 信濃町, 目白, 原宿, 大船, 藤沢, 市が尾, 武蔵野線 新小平/新秋津/東浦和, 古淵). The code has
  no drawn road bridge over the track, so a short cover under a road becomes open track.
- **N3 interior**: what is left inside a tunnel is lowered to 1 m of cover at ≤ 29 ‰ from the
  over-ground samples, every station fixed (a cap that would pull a station below its level is
  raised to what the station allows). Where the original knots stay, a changed stretch follows the
  original chord cut by that cover cone, so no knot is added on an old steep slope (the eased
  profile is level at each knot: a knot on a 43 ‰ chord makes it 50 ‰ beside it). Two rounds pick up
  the centimetres the eased emission leaves over.
- Station additions for the same goal (in `PLAN`): 新綱島 (SH02) `lower` to B5, and 日吉 新横浜線 (SH03)
  joins the 日吉 group (one level for the islands it shares with 東横線/目黒線).
- A network window whose rail differs between the game's course and courses.json (the Shibuya
  levels on the FT course by 代官山) carries `game: true` and is skipped for a course built straight
  from courses.json.

Before/after, km of tunnel track with roof + 0.3 m above the DEM (game data, both directions):

| category | before | after | what was done |
|---|---:|---:|---|
| (a) real tunnels, rail too high | 6.44 | 0 | lowered (N3), about 40 stretches by 0.1–8.8 m: 丸ノ内線 中野坂上–西新宿 (5.8 m), 茗荷谷–新大塚 (3.4 m); 東西線 落合 and 神楽坂 sides (2.2 m); 三田線 板橋区役所前–板橋本町 (2.1 m); 千代田線 乃木坂 (2.2 m); 目黒線 田園調布 (4.2 m); 横浜線 相原–八王子みなみ野 (8.8 m); 新横浜線 新綱島 side (3.9 m) |
| (b) mis-flagged: short covers and station decks | 3.77 | 0 | opened (N2): whole tunnels ≤ 120 m (road overbridges) and the platform ends above |
| (b) mis-flagged: portal approaches | 15.34 | 0 | portal moved into the tunnel (N2), about 290 stretches, most under 120 m; the long ones: 東西線 中野 (640 m each way), 新宿線 船堀 (470 m) and 東大島 (240 m), 丸ノ内線 後楽園 and 御茶ノ水 (below), 銀座線 渋谷 (200 m), 中央線 四ツ谷/新宿 (180–230 m), 武蔵野線 南浦和 (180–190 m) |
| (c) mountain lines (JV, JZ) | 9.33 | 0 | re-profiled (N1), then N2/N3 there |
| remaining | 0.15 | 0.15 | listed below |
| total | 35.04 | 0.15 | |

(d) 丸ノ内線 and 東西線, against ja.wikipedia (東京メトロ丸ノ内線: above ground 茗荷谷–後楽園 1,797 m with the
安藤坂 road tunnel between, 御茶ノ水 122 m over the 神田川 and the JR lines, 四ツ谷 258 m):

- 茗荷谷 → 後楽園 → 本郷三丁目 (M+) is now open 1,320 m from 茗荷谷, covered 58 m (安藤坂), open 782 m on to
  the tunnel before 本郷三丁目: close to the 1,133 m + tunnel + 664 m of the article. M− the same.
- 御茶ノ水: the open stretch over the 神田川 now runs 426 m toward 淡路町 (was 152 m): longer than the real
  122 m, because the model's rail comes down from the bridge over some 400 m into the 神田 lowland
  (淡路町 is shallow), where the coarse DEM of the valley edge leaves no room for a covered roof.
  Lowering it would need a grade over 35 ‰ next to a fixed station; listed as a known limit.
- 茗荷谷 → 新大塚 is a real tunnel: lowered (3.4 m), not opened.
- 東西線: 中野 (on the JR viaduct, the model's rail stays up for about 640 m before going down: the
  portal moved there); 落合 and 神楽坂: lowered. 南砂町–西葛西 and 東陽町 had nothing over the ground
  after the station repair.

Remaining (the test allows these and nothing else, `ALLOWED` in `scripts/infrastructure/over-ground.mjs`):

| run | length | why |
|---|---:|---|
| AP+ / AP− by 大鳥居 | 78 / 76 m (3.7 m over) | 京急空港線 carries a flat placeholder profile (every rail at 0 m; the private-rail import has no heights, `profiled()` false); 大鳥居 is underground, but there is no profile to lower without inventing one |

Tests (`tests/tunnel-cover.test.mjs`): the network-wide figure on the game's courses is under 1 km
and every run left is in `ALLOWED`; the re-profiled stations are at the surface, one level for both
directions, with grades under 35 ‰ inside the sections and 奥沢橋梁 unchanged; 日吉 新横浜線 = 東横線.

Known limits of the network pass:

- New course data (missing stations added to rail.json/courses.json, for instance JZ13–17) change
  the windows: rerun the generator (the `--check` test fails until then).
- Moving a portal opens the track to the sky where the 64 m DEM is lower than the real ground (narrow
  valleys, moats, cliff feet). A drawn road bridge or a local terrain overlay would show those
  better; neither exists in the code.
- JZ along the 房総 coast now shows open track up to 37 m under the DEM at the foot of the coastal
  hills (2.5 km each way, structure 'surface' in the data, so not closed): the DEM cells there take
  in the cliff above the track. The landscape code keeps the ground under open track below the rail.
- Out of scope, seen while measuring (not tunnel cover, unchanged): 総武快速線 JF 東京–馬喰町 and the
  横須賀線 JO 東京 platforms (地下 B5) are open at ground level in the course data; several private
  lines (IN, SW and the ZD placeholder) run 10–60 m under the DEM on open track.
