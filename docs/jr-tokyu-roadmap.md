# JR East (Tokyo area) and Tokyu lines: status and design

Status: **not implemented.** Only the data-conversion scaffold (`scripts/lines/n02.py`) exists. Nothing
here changes the game yet.

## What the engine needs for one new line

| Piece | Where | Notes |
| --- | --- | --- |
| Route code and display data | `src/lines.ts` `meta`, `lines`, `branches`; `src/identity.ts` `routes` | Codes are one letter today. The game shows fictional line and operator names, so every new line needs one. |
| Map stops and path | `public/data/rail.json` | `stops[{name,en,code,d,x,y}]`, `path[[x,y,d]]`, local Mercator metres, x east, y south. |
| Directional track | `public/data/courses.json` | Per direction: `path[x,z,d]`, `stops`, `zones[d,tunnel,kmh]`, `profile[d,altitude,half]`. |
| Rolling stock | `src/train/fleet.ts` | One `car(...)` row per series (E235 for Yamanote, Tokyu 5000 for Den-en-toshi, and so on). |
| Sound and signs | `public/audio/rail.js`, `src/scene/signs.ts` | Per-line parameters and transfer discs. |
| Tests | `tests/*.test.mjs` | Several assert 14 lines (`identity`, `smoke`). |

## Data source

`scripts/lines/n02.py` reads the MLIT railway data N02-25 (CC BY 4.0). It has geometry and station names
for Yamanote, Chuo, Sobu, Keihin-Tohoku (as Tokaido/Tohoku), Saikyo, Joban and all Tokyu lines. It has
**no station order, no station numbers and no distances.** Those must be supplied by the route
definition (for example JY01 Tokyo ... JY30 Yurakucho) and checked against a published source.

Findings from the Yamanote trial:
- The loop is split across four legal lines (Yamanote, Tokaido, Tohoku, Chuo). Stitching needs a 30 m weld
  tolerance.
- The naive shortest path hops between parallel tracks: 37.4 km against the real 34.5 km, and stations
  sit up to 148 m from the centre line. Restrict the route to one track and project stops onto it before
  using the distances.
- The engine is linear. A loop is modelled like the Oedo line: the first station repeats at the end.

## Through service (直通運転)

The game has none. A train whose destination is outside the playable track only runs to the boundary
station (`src/main.ts`, "Playable as far as ..."). Plan: build **through routes** as extra selectable
routes, the way the Marunouchi branch (`Mb`) already is, by joining two directional tracks at the boundary
station (offset `d`, concatenate `path`, `stops`, `zones`, `profile`). The engine then sees one long line.

Pairs to build (check each against the operators before shipping):
- Fukutoshin + Tokyu Toyoko (Shibuya), then Minatomirai.
- Hanzomon + Tokyu Den-en-toshi (Shibuya).
- Namboku and Mita + Tokyu Meguro (Meguro).
- Tozai + JR Chuo-Sobu local (Nakano, Nishi-funabashi).
- Chiyoda + JR Joban local (Ayase) and Odakyu (Yoyogi-uehara).

Open questions: a through train mixes rolling stock from both companies; the fleet table is one series per
route. Scenery data (`buildings.bin`, `riverside.bin`) only covers the existing corridors, so new surface
routes will look empty until that is extended.

## Order of work

1. Yamanote as a single-track pilot: fix the route, add fleet/identity/meta, make it boot and ride.
2. The other JR lines, one at a time.
3. Tokyu lines.
4. Through routes.
5. Update tests that count lines.
