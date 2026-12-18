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

- **Survey CSV** `docs/stations/exits/exits.csv` (columns `station,stop_codes,exit_id,exit_name,lat,lon,osm_node,source,connects_to,connects_detail,step_free,notes,confidence`). It is being produced separately. It is read by `scripts/stations/build-exits.mjs` into `src/station-access/exits.generated.ts`. Rows without lat/lon are dropped, because they cannot be walked to. `connects_to` must be one of `street` (default), `building`, `underground_mall`, `station_concourse` or `pedestrian_deck`.
- **Fallback:** the OSM entrance atlas `public/data/stations/passenger-atlas.json` (ODbL). It is used for any station with no survey row. Exits without a `ref` are labelled `OSM <node id>`. No exit is invented.
- Exits are kept within 750 m of the station centre, the same rule the atlas uses.

Regenerate after the CSVs change, then commit both files:

    node scripts/stations/build-exits.mjs

`tests/station-exits.test.mjs` compares the generated file with the CSVs **only when the CSVs are tracked by git**. An untracked survey is still being written. On this branch the CSVs are not committed, so the generated table is empty and every station uses the atlas.

### Transfers

- **Survey CSV** `docs/stations/exits/transfers.csv` (`station,from_codes,to_codes,paid,route_summary,walk_m,source,confidence`). It is in the same generator. A row matches a pair of platforms by stop code or line code, in either direction. `paid=yes` makes the walk a paid connection (no reader). `no` keeps the two gates. `unknown` keeps the two gates and is labelled schematic.
- **Sourced complex routes** (`sourcedRoutes` in [complex-plan.ts](../../src/station-access/complex-plan.ts)), taken from the ja.wikipedia layout survey in `docs/stations/layouts`:
  - **表参道** (G02/Z02, high): two islands on one level, shared by direction. G↔Z in the same direction is **across the platform** (about 9 m, no stairs, no reader). The other island is reached through the shared paid concourse. The Chiyoda line (C04, B3) is unsourced, so it is schematic.
  - **赤坂見附** (G05/M13, high): stacked. B1 holds G toward Shibuya and M toward Ogikubo. B2 holds G toward Asakusa and M toward Ikebukuro. The same direction is across the platform. Opposite directions use the stairs between the two levels, still inside the gates.
  - **九段下** (Z06/S05, medium): since the 2013 wall removal, Z toward Oshiage and S toward Shinjuku face each other on the central island, so it is across the platform. The other pairs (Z↔S in other directions, and anything with T) are unsourced, so they are schematic via the gates.
- **Everything else** is schematic. You go out through one line's gate, along the unpaid concourse, and in through the other line's gate. That means two readers. The HUD labels it 「乗換経路は模式（改札外経由）」 / "schematic transfer, via the unpaid concourse", because the real station may have a paid connection or a transfer gate.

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

## Coverage (atlas only; the survey CSV will change these numbers)

- 642 station complexes (all named stops on game courses, except 渋谷 and 神田). 417 have mapped exits, 2,014 exits in total. 225 stations have no mapped exit in the atlas, so they offer no exit walk until the survey covers them.
- Exit street data: 145 exits in urban packs (footprints + streets), 1,575 basemap streets only, 294 no street lines. Those 294 get the 12 m apron.
- Headhouses (no mapped buildings considered): 2,007 procedural, 7 none, because every orientation met a train envelope.
- 148 multi-line complexes and 2,952 directed platform-to-platform transfers. 18 are sourced paid connections; the rest are schematic via two gates until `transfers.csv` arrives.

## Tests

- `tests/station-exits.test.mjs`: CSV parsing (quoted fields, drops, validation) on a fixture; survey-over-atlas precedence; projection identical to the atlas importer; transfer row lookup; generated table in sync with tracked CSVs.
- `tests/station-complex.test.mjs`:
  - Every exit route, from every face's concourse (0 readers) and platform (1 reader), ends exactly at the exit's position and at street level.
  - Every transfer connects platform to platform along graph edges. An untapped reader stops the walk. Paid links have 0 readers. Schematic ones go out through one line's gate and in through the other's, `onCross` = [exit, enter].
  - The three sourced complexes behave as described.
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
- No exit walk at stations whose exits are not in the atlas (225) until the survey CSV is committed and regenerated.
- From the spawn to the nearest mapped footway node the walk is a straight line (at most 25 m). In urban-pack areas it can cut through a building corner or the headhouse.
- Street scenes outside the urban packs have no buildings, only streets and terrain.
- Transfers between the two directions of the same line are not offered. Lifts and escalators are not modelled on the generic walks.
- A transfer walk starts only near the platform stair foot, not anywhere on the platform.
- Mobile performance at big complexes is unmeasured. Courses for other lines are built one per frame after alighting, and again for envelope checks when an exit walk starts.
