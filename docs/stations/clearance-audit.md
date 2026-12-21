# Station clearance audit

Question it answers: does anything in a station clip through anything else, or stand where a
passenger has to walk (a vending machine in front of the stair, a wall across a corridor, a
platform in the train's path)?

- Test: `tests/station-clearance-audit.test.mjs` (part of `npm test`, about 60 s).
- Report: `node scripts/stations/audit-clearance.mjs` (`--all` every row, `--json out.json`,
  `--only platforms,walks,access`, `--tracks` for the informational track-crossing list below).
  Exit code 1 when there is an open (not known) finding.
- Library: `scripts/stations/clearance-lib.mjs`.

Everything is **headless and geometric**. Stations are built without a renderer: every `Batch`
primitive (box, pole, face, rod, sweep, panel) is recorded as a box in course-local metres
(d along the track, x to the right, y above the railhead); the guided views are probed through
their instanced boxes and planes. No pixels are read, nothing was looked at in a browser, and no
result here is a claim about how a frame looks.

## What is checked

### Platforms (every course × direction × stop: 2,228 platform faces)

Floor-standing fittings declare their drawn footprint in `StationFurniture.solids`
(`src/station-realism/furniture.ts`): columns (with pole sign and extinguisher), benches, vending
machines, map stands, Kanda's standing boards, end posts and stop markers. Each is checked against:

| check | rule |
|---|---|
| stair | not in the flight (its width + side walls) or on the **1.5 m** landing in front of its platform end |
| edge | not in the **1.0 m** strip along a track edge (stop markers and end posts excepted: they belong there) |
| wall | on a platform deck (not in a wall, over a track or past an end wall) |
| furniture | not overlapping another solid |
| walkway | at every 0.25 m along the own platform, a free run of at least **0.9 m** across, behind the tactile warning row (0.8 m from the edge, where the game draws the row) and off the wall-mounted strip, clear of solids and the stair |
| stair-volume | nothing (structure, lamps, beams, hanging signs, undeclared parts) inside **2.0 m** above any tread or the landing |
| undeclared | any primitive in the walking volume over a deck (0.12–2.0 m above the floor, inside the edge strips and away from the walls' 0.4 m wall-mounted strip) must lie inside a declared solid or the stair's opening; this also checks that the declared footprints are not too small |
| envelope | no station primitive inside the ridden train's envelope (inside the platform: edge − 0.066 m; outside: half the car width + 0.02 m) or the opposite train's envelope where an opposite car is drawn, sampled every 1 m along long parts. Same envelope as `src/scene/envelope-audit.ts`; gap fillers are exempt (they are made to reach the sill and keep 0.5 m off the body edge themselves) |
| terrain | an underground station's ceiling (wall to far wall) not above the terrain (DEM, `public/data/infrastructure/ground.bin`) |

Overlaps under 0.02 m are rounding.

### Guided walks (`GuidedView`, `KandaView`): 3,682 walks

Every exit walk from each line's concourse and every platform-to-platform transfer of the 642
generic complexes, all Shibuya walks and all Kanda walks (stairs, lift, escalator). The walker's
body is probed every 0.25 m at 0.3, 1.0 and 1.8 m above the walk with a 0.2 m radius against every
box, sign and floor strip of the view (not the exit-top street groups, which already skip any part
standing in the walk).

### The free walker (`AccessScene`): 2,228 concourses

The walker's reachable volume (its own clamps in `walker.ts`: ±0.99 m off the axis, ±0.47 m in the
gate lane, along the concourse and the exit stair) against everything the access scene draws there.
The walker is a camera point; 0.1 m radius. Its collision is unchanged.

## Results

Counts are findings (one per object and what it blocks; envelope rows are merged per primitive
kind and track; walk rows per box and walk). "Before" is `claude/p8-qa-polish@6cdda92` with only the
solid declarations added, so the same checks can run.

| category | before | after | where (before) |
|---|---:|---:|---|
| wall (end post on a missing opposite platform) | 54 | 0 | 27 stacked faces: 赤坂見附, 神楽坂, 根津, 千駄木, 北綾瀬, 町屋, 西日暮里, 住吉, 東新宿, 三田, 桜新町, 京急蒲田 |
| stair (column in the flight; board on the landing) | 25 | 0 | 京橋, 地下鉄成増, 六本木, 落合南長崎, 高輪ゲートウェイ (columns); 神田 JR (board) |
| furniture (overlap) | 6 | 0 | 神田 JR standing boards |
| stair-volume | 2 | 0 | 神田 JR board on the landing |
| envelope | 240 | 0 | 二子玉川, 二子新地, 高津, 溝の口 (DT/OM), 御茶ノ水 JC, 神田 JR |
| walk (guided views) | 18,300 | 0 | 3,005 of 3,682 walks at 413 stations |
| access (walker concourse) | 96 | 0 | 銀座 (gate hall pilasters) |
| edge, walkway, undeclared | 0 | 0 | — |
| terrain | 37 | 0 | 16 stations (fixed in the rail profile: `docs/infrastructure/tunnel-cover.md`) |

## Fixes (general rules, not per-station edits)

- **Quadruple track** (`platformGap`/`gapRange`, `src/station-access/geometry.ts`): where the
  opposite track's spacing changes along the platform, an island is laid out for the narrowest
  spacing (its far wall beyond the widest) and an opposite side platform beyond the widest. Before,
  the whole platform used the spacing at its centre, so at 二子玉川 the "island" was 27 m wide and the
  other DT train ran through the deck, doors and columns. The stair position and the walker's far
  bound use the same value. 16 faces move by more than 2 cm. These islands are really shared with another line
  (DT/OM, JC/JB); the far edge now faces open trackbed where the partner line is not drawn.
- **Columns near a stair** (`src/scene/station.ts`): a column is left out when its drawn footprint
  would reach the flight or its landing (the old rule tested only its centre line).
- **Stacked faces** draw no end post for the missing opposite platform.
- **Kanda JR**: the deck slab is flush with the platform edge (it stood 0.24 m into both train
  envelopes); standing boards are placed only off the landing and clear of other solids.
- **Guided walks** (`src/station-access/walk-clearance.ts`, used by `GuidedView` and `KandaView`):
  walls, rails, ceilings, slabs and treads are laid in pieces of at most 1.2 m and any piece the
  walker's body passes through is left out. At a corridor turn the incoming corridor's side wall
  used to run straight across the outgoing corridor; stairs from a schematic platform rose through
  its slab and ceiling; other corridors' floors crossed stairs. Platform floor strips are laid in
  runs that leave the stair well open; direction boards hang on the level floor before a flight
  (not over it) and any sign that would still meet the head is left out. The walk itself (route,
  readers, distances) is unchanged.
- **Guided corridor joints** (`src/station-access/corridor-joints.ts`, p41): each corridor segment
  ends 0.06–0.1 m past its nodes, so the outer side of every turn, the end face where a 4.4 m
  corridor meets a 2.6 m stair, and the walk's dead ends were open to the scene background and the
  exit's sky dome (p38 QA: "a black and light-blue block" at the corner before 銀座 A9/A10). Those
  are now closed by a faceted wall round the outer corner (with floor and ceiling), end-face strips
  beside the stair mouth and a rounded end wall; inner corners are unchanged. The concourse gate
  display goes on the run the walk crosses the gate on (not a later run lying over the same point,
  銀座 from the platform turning back past its gate line), and every prop keeps 1 m from its run's
  ends. `tests/corridor-joints.test.mjs` casts horizontal rays from the corridors of 銀座 A9/A10 and
  of every exit walk at six complexes.
- **Exit stairs that doubled back over their own approach** (`src/station-access/complex.ts`, p46):
  the stair runs from the exit (real position) in the direction the headhouse gives it, and the
  corridor used to go to its foot from the concourse axis point level with the exit, wherever that
  lay. Where the stair rose toward the concourse (an exit near the concourse axis, or one turned by
  the street data, ComplexControl.orientExits), the corridor ran under, beside or across the stair,
  and the walk clearance cut each through the other's walls (銀座 C4, 大手町 D3; 105 of 2014 exit
  walks in the plan as first built, 421 once the exits are oriented from the street data, 74 of
  those with rays leaving the station). `exitApproachClear` now checks each exit's approach; where
  it fails, the corridor goes round to a landing behind the stair foot, in line with the stair
  (directly, along the concourse, or after a turn to one side), the shortest clear one; a stair
  whose direction is still free may be turned. Exits whose approach was clear keep their route.
  The joints also close the step between a corridor's and a narrower stair's side walls on the
  inner side of a small-angle turn (up to 60°), which was open at 7 oriented exits (岩本町 A4, 亀戸,
  新宿 A18 …). Left, named in the test with the reason: 銀座 B5 (the exit top lies 1.3 m from the
  walk's start, so the top of its stair passes over it) and 東白楽 OSM 9910876113 (at grade, 0.8 m
  from the start: a 4 m level passage out and back). After: no exit walk with rays leaving the
  station, in the first-built and the oriented plan alike.
  of every exit walk at five complexes; the only openings left are where an exit stair doubles back
  across its own approach corridor (銀座 C4, raw plan before street orientation), a layout matter.
- **Under and around flights** (`src/station-access/guided-view.ts`, p46): with the exit stairs
  turned to their street data as the game does (`ComplexControl.orientExits`), 銀座 A9's stair rises
  back at ~127° beside the end of its corridor, and from the QA spawn (`?qa-spawn=ginza-a9-corridor`,
  looking right) the space under its treads was open to the scene background (p43 QA: "a dark void
  under the stair"). Every flight now stands on a closed base: skirts carry its side walls down to the
  lower floor (or onto the ceiling of a corridor of that floor it crosses above), a floor runs under
  it and an end wall stands under its top step. A bulkhead across each stair mouth closes the band
  between the corridor ceiling and the flight's own ceiling (or the street), a stair to the street
  keeps its side walls up to the street in two parts (the part in a crossing corridor gives way, the
  part above that corridor's ceiling stays), and none of it is in the walk. `tests/corridor-joints.test.mjs`
  now also casts rays in 3D (up, down, along flights) from eye height along whole walks, 銀座 A9/A10
  raw and street-oriented (the QA spawn pose every 1°) and every exit walk at five more complexes as
  the game orients them; a ray may only leave through a street opening.
- **Ginza gate hall**: pilasters set 0.07 m further out, half into the side walls.

## Known exceptions

- **Terrain (rail profile vs DEM)**: none left. The 37 faces at 16 stations (赤坂見附, 目黒, たまプラーザ,
  八王子みなみ野, 大宮, 川崎, 洗足, 大岡山, 反町, 日吉, 用賀, 三軒茶屋, 西小山, 武蔵小山, 南砂町, 洋光台; up to
  23 m at 反町 on FT) were fixed in the course profile and cover by the tunnel cover repair
  (`docs/infrastructure/tunnel-cover.md`); `KNOWN` in `scripts/stations/clearance-lib.mjs` is empty
  and the test asserts no terrain finding.
- **Other courses' tracks** (`--tracks`, informational, not in the test): only the ridden course and
  its opposite track (at `gapAt`) are drawn at a time, so another course's polyline crossing a
  platform is never on screen with it. The list mostly shows the two directions of one line digitised
  as separate polylines; it is a lead for course-data work, not a clipping.
- **Not covered**: the platform walker has no collision with furniture (by design; not added); the
  exit street walk and headhouses are covered by `tests/exit-headhouse.test.mjs`; the Station's
  ceiling slab thickness above the drawn ceiling is not modelled; track sections (`way.ts`) are
  covered by the existing envelope tests, not here.
