# "You are here" inset (POV minimap)

`src/pov/map.ts` draws the inset at 8 Hz from `currentMap()` (`src/pov/location.ts`); the
per-mode pictures for guided walks live in `src/pov/walk-maps.ts`. The grid is background only.
Labels go through `layoutMap()` (`src/pov/map-layout.ts`) so no label overlaps another label,
a dot, the heading arrows, the north marker or the scale bar.

## Bug fixed (p14)

The world passes itself as the `PositionSource`. `currentMap()` had no case for the generic
station-complex trip (`world.complexTrip`: real exits and transfers at ~640 stations,
Musashi-Kosugi included), the Shibuya trip (`world.shibuya`), or the walker on its concourse
(`walker.upper`). These trips render their own scenes, so the world camera stays where the trip
began. The inset fell through to the plain walker branch: for a concourse start it drew only the
grid and a "Platform stairs" mark. For a platform start it drew the old platform and said
"Platform" while the player was really in a corridor or out on the street.

## Modes and what each draws

| Mode | Key | Path | Background | Marks | Caption |
|---|---|---|---|---|---|
| Train (cab / passenger / window) | line code | the local track | — | stations | A → B · distance |
| Platform walker | 構内模式図 | platform track | — | platform stair foot | station · ホーム |
| Concourse walker (`upper`) | 構内模式図 | stair → gate line → exit stair (walker's schematic axis) | platform outline; public passage stub | ホームへ, 改札, 出口, passage name | station · 改札内 / 改札外 / 出口階段 … |
| Complex trip, inside / return | 構内図 · Station plan | the guided walk's node polyline | all complex corridors (faint); 60 × 7 m schematic slab per face; exit headhouse at the top | destination (exit number or line + direction) first, then origin, fare gates, stairs/escalators with floors, other faces and exits in view | station · floor (B1/1F…) · 改札内/改札外 · walked / total m |
| Complex trip, street | 出口周辺 · Around the exit | the street walk | OSM buildings and street lines (urban pack, else basemap lines), headhouse outlines | this exit, the target exit, other exits in view | 出口 X · 地上 · walked / total m |
| Shibuya trip, inside / return | 構内図 | the guided walk | `shibuyaNet` corridors; mapped B3/B5 platform outlines | destination, origin, ハチ公改札 / 道玄坂改札, escalators | 渋谷 · B3 … · 改札内/改札外 · m |
| Shibuya trip, street | 出口周辺 | the A8 ↔ A6b footway | urban buildings and ways, both mapped exit shelters | A8, A6b | 出口 A8 · 地上 · m |
| Azabudai, Toranomon, Kanda, Kamata, facilities, Kuramae street | unchanged | unchanged | — | unchanged | unchanged |

For trips, the position is the walk's current sample (the point the trip's camera renders
from), and the heading comes from that active camera. All pictures are north-up in world metres
(+x east, +z south). The data is sourced the same way as the scenes: corridor routes, stair and
gate positions and slab sizes are schematic, and exit positions are surveyed or OSM.

## Tests

`tests/pov-map-modes.test.mjs` covers the train, platform, concourse (paid, unpaid, exit top),
generic exits at 表参道 and 銀座 including the street phase, the 九段下 transfer, Shibuya B3 →
A8 → street, Musashi-Kosugi New South Gate → street, and the hand-built schematics. Each mode
must give a path or an outline, the centre must lie on the path, labels must not overlap, and
no "Platform" caption may appear off the platform. No browser check was made.
