# Real exits, surfacing and transfers at every station (generic complexes)

Owner's request: 「先照 Wikipedia 把每站的月台型式改對 然後再改出口接到的連通設施(前提是出口位置都要做對)」 and 「多線共站的你要考慮怎麼轉乘」. Platform forms are in [platform-layouts.md](platform-layouts.md). This page covers the exits and transfers built on top of them, for every station that has no hand-built model. 渋谷 ([shibuya-real.md](shibuya-real.md)) and 神田 ([kanda-transfer.md](kanda-transfer.md)) keep their own walks. 蔵前's surface transfer and 銀座's arcade passages are unchanged.

No browser was available while this was built. Nothing on this page has been checked by eye. Every statement about what you see is a description of the code, not a screenshot.

## What the player can do

| Where | Control | What happens |
| --- | --- | --- |
| Unpaid concourse, past the gate, of any station with mapped exits | **Exit** list + **Walk to exit (F)** | A guided walk from the line's concourse to the **real position** of the chosen exit, then up the stair. |
| Top of that exit | **Walk the street (F)** | A separate street scene at the exit's real coordinates. You stand on the DEM terrain 2.2 m outside the exit, facing out. |
| Street | W/S walk, A/D look | Walk along mapped footways to another exit of the same station. **Go down (F)** there walks back into the station, ending at the unpaid concourse you started from. If no footway reaches another exit, you get a stroll of about 60 m. Where no street data exists, you get a 12 m apron. |
| Exit that leads into a building, underground mall, another station or a deck (survey `connects_to`) | — | The walk ends at the exit. The HUD says where it leads and that the inside is not modelled. Walk back with S. |
| Platform at a multi-line station, within 3 m of the platform stair | **Transfer** list + **Walk transfer (F)** | A guided walk to the other line's platform. It uses the line's own gates, with the same IC rule as everywhere else. On arrival, **Join platform (F)** restarts the run on that line at this station. You stand on its platform. |

The ordinary platform walker is unchanged: collision, platform edge, doors, stair, gates, fares and the ticket machine. The new walks are `GuidedWalk`s ([guided-walk.ts](../../src/station-access/guided-walk.ts)), the same class Kanda and Shibuya use. A reader is a node. One tap passes it once, in either direction. Walking into it untapped stops you there.

## Data

### Exits

- **Survey CSV** `docs/stations/exits/exits.csv` (columns `station,stop_codes,exit_id,exit_name,lat,lon,osm_node,source,connects_to,connects_detail,step_free,notes,confidence`; how it is made: [exits/README.md](exits/README.md)). It is read by `scripts/stations/build-exits.mjs` into `src/station-access/exits.generated.ts`.
  - Rows without lat/lon (592, research rows whose position is not surveyed) are dropped, because they cannot be walked to.
  - Rows with an empty `exit_id` are OSM entrance nodes without a `ref`. They are kept (id `#<node>`, labelled `OSM <node id>`, confidence low). A row with neither an id nor a node is dropped.
  - One OSM node is one exit: a second row on the same node at the same station is dropped.
  - `connects_to`: `street` (also when empty, which means "unknown"), `building`, `underground_mall`, `station_concourse`, `pedestrian_deck` or `other`. `bus_terminal` and `park` are open air, so they come up to the street.
- **Fallback:** the OSM entrance atlas `public/data/stations/passenger-atlas.json` (ODbL), for a station with no survey row. The survey already contains every atlas node within 750 m, so today the fallback is never used. No exit is invented.
- Exits are kept within 750 m of the station centre, the same rule the atlas uses.

Regenerate after the CSVs change, then commit both files:

    node scripts/stations/build-exits.mjs

`tests/station-exits.test.mjs` compares the generated file with the CSVs **only when the CSVs are tracked by git** (they are now committed).

### Transfers

- **Survey CSV** `docs/stations/exits/transfers.csv` (`station,from_codes,to_codes,paid,route_summary,walk_m,source,confidence`). It is in the same generator, which checks every code against `public/data/rail.json` (codes are only unique per station: JP02 is both 上野 and 上尾). Rows are split three ways:
  - **In the complex** (269 rows): both sides are stops of this station. A row matches a pair of platforms by stop code or line code, in either direction. `paid=yes` makes the walk a paid connection (no reader). `no` keeps the two gates and is not schematic, since it is sourced. `unknown` keeps the two gates and is labelled schematic.
  - **To a differently named game station** (9 rows, `streetTransferRows`: 東京→大手町 T09, 浜松町↔大門, 高輪ゲートウェイ→泉岳寺, 有楽町→日比谷, 溝の口→武蔵溝ノ口, 春日→後楽園, 京急蒲田→蒲田, 京成金町→金町). These are out-of-station walks via the street. They are kept in the table for reference but **not walked yet**: the complex walk does not cross to another station.
  - **To a line not in the game** (14 rows, e.g. 東京モノレール at 天空橋): dropped. The generated file lists each one in a comment.
- The walk for a platform-to-platform transfer uses only the two lines' own platforms, concourses, gates and the link between them. It never borrows a third line's paid area or gate, because paid/unpaid is surveyed per pair (otherwise 新橋 銀座線 → 横須賀線 entered through the 山手線 gate, and two paid links could turn a surveyed out-of-gate change into a paid one).
- Rows with confidence `low` (rule defaults such as "same operator, assumed") or a "verify" note are labelled 「要確認」 / "unverified" in the HUD.
- **Sourced complex routes** (`sourcedRoutes` in [complex-plan.ts](../../src/station-access/complex-plan.ts)), taken from the ja.wikipedia layout survey in `docs/stations/layouts`:
  - **表参道** (G02/Z02, high): two islands on one level, shared by direction. G↔Z in the same direction is **across the platform** (about 9 m, no stairs, no reader). The other island is reached through the shared paid concourse. The Chiyoda line (C04, B3) is unsourced, so it is schematic.
  - **赤坂見附** (G05/M13, high): stacked. B1 holds G toward Shibuya and M toward Ogikubo. B2 holds G toward Asakusa and M toward Ikebukuro. The same direction is across the platform. Opposite directions use the stairs between the two levels, still inside the gates.
  - **九段下** (Z06/S05, medium): since the 2013 wall removal, Z toward Oshiage and S toward Shinjuku face each other on the central island, so it is across the platform. The other pairs come from the transfer survey: one common gate for all three lines since 2020-03-14, so they are paid.
  - These routes are per direction; the survey is per line pair. The survey refines them: an agreeing row adds its source, a disagreeing row would keep the route but lower it to low confidence and say so. Today none disagrees (test).
- **A pair with no survey row** would be schematic: out through one line's gate, along the unpaid concourse, in through the other line's gate (two readers), labelled 「乗換経路は模式（改札外経由）」. With the current survey no pair is left schematic, but the corridors themselves still are.

## What is sourced and what is schematic

| Item | Source |
| --- | --- |
| Exit positions | Survey CSV, else OSM entrance nodes. Each walk ends **exactly** there (test). |
| Platform positions | The game's own track geometry at the stop (course frame, platform side). |
| Platform floors | Rail height minus the GSI DEM, rounded to 4 m floors: underground ≤ B2 with a B1 concourse, elevated ≥ 2F with a ground concourse, at grade with an upper concourse. Sourced overrides at 表参道, 赤坂見附, 九段下. |
| Corridors, stair and gate positions, widths, ceilings | Schematic. The corridor runs along the platform axis, then to the foot of the exit stair, then up the stair to the exit. |
| Street lines | `public/data/urban` packs (OSM footprints and street line work) where they exist, else the zoom-13 basemap street lines in `public/data/city13.bin`. Avenues wider than 4 m are walked on their two kerbside sidewalks, not down the middle. The basemap's building layer is merged blocks, so **no buildings are drawn** where only the basemap exists. The HUD says so. |
| Terrain | GSI DEM at every exit (all 2,014 atlas exits are inside the DEM). |
| Headhouse | The small OSM building the entrance node lies on (urban packs only), with the stair well inside it. If the node lies in the wall of a larger building, no structure is drawn and the HUD says the stair is inside that building. Otherwise a small procedural surround (walls, roof, stair well), turned until it is clear of every mapped building and every train envelope. If no orientation is clear, no structure is drawn and the reason is shown. Walls reach below the lowest ground under them and paving is draped in 1 m pieces, so nothing floats on a slope. |

## Coverage (survey of 2026-12-18)

- 642 station complexes (all named stops on game courses, except 渋谷 and 神田). 417 have walkable exits, 2,014 exits in total, all from the survey (1,290 with a ref, 724 OSM nodes without one; 740 low confidence). The survey's research added names or destinations to 54 of them; the rest have `connects_to` unknown and are walked as street exits. 225 stations still have no exit walk: their survey rows (592) have no coordinates.
- Transfers: 2,952 directed platform-to-platform transfers at 148 multi-line complexes. 18 are the sourced layout routes, 2,934 come from the survey, 0 are left schematic. 1,860 paid, 1,092 via two gates. 392 are labelled unverified (low confidence or "verify").
- Exit street data: 145 exits in urban packs (footprints + streets), 1,575 basemap streets only, 294 no street lines. Those 294 get the 12 m apron.
- Headhouses (no mapped buildings considered): 2,007 procedural, 7 none, because every orientation met a train envelope.

## Tests

- `tests/station-exits.test.mjs`: CSV parsing (quoted fields, drops, ref-less OSM rows kept, validation of stop codes) on a fixture; transfer rows split into in-complex / out-of-station / not in game; survey-over-atlas precedence; one node one exit; projection identical to the atlas importer; transfer row lookup; generated table in sync with the committed CSVs.
- `tests/station-complex.test.mjs`:
  - Every exit route, from every face's concourse (0 readers) and platform (1 reader), ends exactly at the exit's position: at street level, or for an exit that stays below (underground mall, another station's concourse) on the concourse of the line its corridor leaves from (an underground mall joins an underground concourse where there is one).
  - Every transfer connects platform to platform along graph edges. An untapped reader stops the walk. Paid links have 0 readers. Unpaid ones go out through one line's own gate and in through the other's, `onCross` = [exit, enter].
  - The three sourced complexes behave as described, and the survey agrees with them; the survey-only pairs at 表参道 (G↔C) and 九段下 are paid.
  - Survey paid/unpaid decides (新橋 G↔A two gates, high; JR↔JR paid); low-confidence links are flagged unverified.
  - No headhouse at any station intersects any train envelope. This is checked independently of the placement code, against every course frame within 30 m.
  - At 12 sample stations, the spawn eye is 1.64 m over the drawn terrain mesh and the DEM. It is 2.2 m outside the exit, not inside the walls, and facing out. A footway route ends at the target exit's spawn on terrain.
  - A full concourse → exit → street → other exit → concourse trip at 表参道.

## How to check in game

1. Ride any metro line to e.g. 表参道 (G02), alight (G), and walk the stair and gate (tap E).
2. Past the gate, the HUD shows **出口 / Exit** with a list. Pick an exit and press F, or the button.
3. W walks the corridor and the stair. At the top, press F to step onto the street. Look around with A/D or the mouse, then walk with W.
4. If the HUD names another exit as the target, walk to it and press F to go down. Keep walking to return to the concourse, then press F.
5. For a transfer: on the platform at 表参道 / 赤坂見附 / 九段下, stand near the platform stair (the HUD arrow counts down metres). Pick the line in **乗換 / Transfer** and press F. At 表参道, Ginza toward Shibuya → Hanzomon toward Shibuya is a short walk across the platform. At the end, press F to restart on that line.
6. The 渋谷, 神田, 蔵前 and 銀座 walks are unchanged and should behave as before.

## Known limits

- The corridors inside the station are schematic. They are not the real passages, only real at their ends (platform and exit).
- No exit walk at the 225 stations whose survey rows have no coordinates (592 rows). Positions must be surveyed, not guessed.
- `connects_to` is unknown for most exits (empty is walked as a street exit), so many exits that really lead into a building or mall come up to the street here.
- Out-of-station transfers to a differently named station (9 survey rows) are not walked; transfers to lines not in the game (14) are dropped.
- Paid/unpaid for many pairs is a rule default (e.g. Metro↔Toei not on Tokyo Metro's list defaults to paid, low); those are labelled unverified.
- From the spawn to the nearest mapped footway node the walk is a straight line (at most 25 m). In urban-pack areas it can cut through a building corner or the headhouse.
- Street scenes outside the urban packs have no buildings, only streets and terrain.
- Transfers between the two directions of the same line are not offered. Lifts and escalators are not modelled on the generic walks.
- A transfer walk starts only near the platform stair foot, not anywhere on the platform.
- Mobile performance at big complexes is unmeasured. Courses for other lines are built one per frame after alighting, and again for envelope checks when an exit walk starts.
