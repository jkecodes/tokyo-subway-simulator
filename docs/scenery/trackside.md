# Line-side scenery (路景)

Before this work the open track had rails, formation (ballast, embankments, viaduct
decks, cut walls), buildings and terrain. Catenary frames existed only on the generic
viaduct formation, every 30 m, on every line including the third-rail Ginza and
Marunouchi lines. This adds the line-side layer: catenary, edges, equipment, slope
vegetation and street furniture near the line.

Code: `src/scene/trackside.ts` (line side), `src/streets/furniture.ts` (streets).
Hooks: four lines in `src/scene/world.ts` (import, field, `update` in the track streaming
block, `dispose`), a few lines in `src/streets/corridor.ts`. `src/scene/way.ts` now
exports `plate`, `neighbours`, `room`, `CUT_WALL` and no longer draws the viaduct
frames (trackside draws all frames with one rule).

**Everything here is generic and schematic.** Positions come from spacing rules applied
to the course's own geometry, structure, crossing and speed data. They are not a
survey of real masts, signals, km posts, boards, poles or trees, and no claim is made
that a real object stands at any drawn position. All shapes and sign designs are
original and simple; no operator artwork or game asset is copied.

## Where things go

`formationAt(c,d)` mirrors the branches of `trackSection()`:

| formation | what trackSection draws there | line-side additions |
|---|---|---|
| `station` (platform) | station model | nothing (12 m kept beyond each platform end; masts from 6 m) |
| `tunnel` | tunnel lining, its own lamps, signals, km plates | nothing (8 m kept from each portal) |
| `bridge` (Ōme trestle, Jōban truss, Tōzai truss) | bridge structure | nothing |
| `crossing` (level crossing roadway ± 3 m) | crossing deck | nothing |
| `open` (surveyed profile, surface/embankment) | ballast, embankment slopes | portal frames (posts 2.7 m out, 2.35 m inside a portal approach cut), fences, signals, boards, troughs, km posts, slope shrubs |
| `mapped` (mapped neighbouring ways) | ridden rails + mapped ways | multi-track frames, wires over the mapped ways, equipment where the left side has room |
| `deck` (everything else: generic viaduct/cut formation) | parapets 2.48–2.71 m, cut walls 2.83 m | portal frames (posts 2.29 m out), noise barriers on viaduct/elevated, signals, boards, troughs, km posts, shrubs on the fill behind cut walls |

Also excluded: within 160 m of a course-data hairpin (radius under 20 m, where the drawn
path folds back on itself, e.g. Yamanote ↓ near d≈1 km, Saikyō ↓ near 48.2 km) and
wherever the radius is under 100 m within 30 m.

## Elements and rules

**Catenary (overhead lines only).** `overhead(c)` is `line.train.wire>0`: Ginza (G),
Marunouchi (M) and the Hōnanchō branch (Mb) run on a third rail and get no masts,
insulators or wires (tested). The contact and messenger wires over the ridden and
opposite tracks are still drawn by `rails()`; trackside adds what holds them:

- Spacing `mastSpacing = clamp(25 + R/40, 25, 50)` m (R = curve radius): 50 m on
  straight track and gentle curves (R ≥ 1000 m), 35 m at R = 400 m, 25–27 m on the
  sharpest curves. A run starts with a mast at the end of a station, portal, bridge or
  crossing and closes with one before the next.
- Portal frame: two posts (0.2 m steel, concrete footing at the ground or deck), a beam
  at 6.3 m over both tracks, an insulator and hanger down to each contact wire.
- Multi-track (mapped ways at the same level ±1.2 m within 18 m): one frame spanning all
  of them, posts 2.6 m outside the outermost, hangers to each way's wire. Left out (tried
  ±10 m first) where a post would stand within a train half-width + 0.45 m of the
  ridden/opposite track or within 2.4 m of any other mapped way, where a way at another
  level lies under the beam, or where the frame would exceed 34 m.
- Wires over mapped neighbouring ways (`adjacentWays` lays their rails): contact +
  messenger at wire height above each way's own (visual) railhead, not over crossovers
  or far yard tracks (> 25 m), and not where the visual heights would put the wire
  through the ridden, opposite or another mapped way's envelope.
- No frames over the long Tōzai river crossing (the old rule) and on trusses.

**Edges.**
- Fences (chain-link panels 1.4 m, posts every 2.5 m): `open` formation only, 3.4 m out
  at grade, at the toe of an embankment (0.6 m beyond `2.4 + 1.4·h`), following the DEM
  ground; not beside a mapped way (`room()`), not in a portal approach cut.
- Noise barriers: translucent panels 0.86–2.16 m above the rail with posts every 2 m and
  a cap rail, on top of the existing parapet, on `deck` stretches whose structure is
  `viaduct` or `elevated`; not over water (rivers keep the open parapet), not where the
  track spacing changes quickly, not beside a mapped way. Real noise barriers vary;
  this is one uniform schematic choice.
- Cut walls and their coping already exist (`cutWalls` in way.ts, portals.ts); not
  duplicated.

**Equipment (schematic, not real signal positions).**
- Signals, left of the ridden track (2.3 m on decks, 2.45 m elsewhere), 4-lamp head:
  a departure signal 10 m past each platform end (green), a home signal 90 m before the
  next platform (yellow), block signals between them at most ~600 m apart (green).
  Aspects are static; they do not follow other trains. Shifted forward up to 40 m to a
  spot where they fit; never within 60 m of another signal or 4 m of a mast.
- Location box beside each signal (detail).
- Cable trough along the left shoulder, 1.9–2.18 m out, below the envelope (detail).
- km posts at each 100 m of the route chainage (`c.chainage`), same plate texture and
  numbering as the tunnel km plates (detail).
- Speed boards (original design: number on white, amber bar where the limit falls,
  green bar where it rises) where the speed in force changes for at least 60 m. The speed
  in force is the course zone limit (`c.limit`) or the curve speed from the same formula
  the course's advisory uses (`max(28, 3.6·√(1.02/|curvature|))`), lowest over one train
  length, rounded down to 5 km/h. The zone limits are what the simulation enforces; the
  curve values are the game's own advisory, not published restrictions.

**Vegetation (detail).** Low shrubs (icosahedra, deterministic size, hue, rotation) on
embankment slopes between shoulder and toe, and on the level fill behind cut walls
3.5–7 m out. Not beside mapped ways or other drawn obstacles. Sparse by design.

**Streets near the line** (`src/streets/furniture.ts`; only where street tiles exist:
`public/data/streets` and the urban packs, ODbL):
- Utility poles every 30 m on the left edge of roads 3.5–12 m wide (0.35 m inside the
  carriageway), 10.5 m concrete pole with crossarm and a lower telecom arm; about one in
  six has a transformer can. Three conductors and a telecom cable between consecutive
  poles with a 0.35 m sag (one `LineSegments` per tile).
- Street trees on both sides of roads ≥ 12 m wide, 1.3 m inside the edge, every 9 m
  (7 m at high quality).
- Nothing within 12 m (+5 m sample allowance) of the open course centreline (so nothing
  in the track envelope, on a level crossing or under a viaduct), inside a surveyed
  building footprint, or clashing with the legacy building blocks (`Skyline.clashes`).
  Other railways that are not the ridden course are not known to this filter.

## Determinism, streaming, quality

- Placement is a pure function of the course data and distance (km posts and masts from
  the cached per-course plan; shrubs seeded by line, direction and distance; street
  furniture hashed from coordinates). Tested by building the same section twice from two
  `Course` instances.
- `Trackside` streams 120 m sections over the same window as the 60 m track batches
  (`halfTrain+105` m behind, `halfTrain+330` m ahead: 7 sections for a 10-car train).
  Each section is two `Batch`es: `main` and `detail`.
- Quality: `low` → structure only (frames, wires, fences, barriers, signals, boards; no
  troughs, boxes, km posts, shrubs; no street furniture). `auto` → everything, detail
  visible within 200 m of the train. `high` → denser shrubs and street trees, detail
  reach 300 m. A quality change rebuilds at the next 60 m step.
- The plan is built once per course on first use: 20–27 ms on the longest JR courses
  (headless Node measurement).

## Performance (headless counts, not GPU timings)

Per 120 m open section (auto): 9–9.5 draw calls (6–6.3 at low; detail adds ~3), max 17;
105–210 instances; 18–44 KB of instance/vertex data; 0.4–0.6 ms to build. Window of 7
sections: about 65 draw calls, ~1,500 instances, ≤ 0.3 MB. For comparison the track
batches already use about 9 draw calls per 60 m (~120 over their window). Shadow-casting
meshes are drawn again in the shadow pass (off at low quality).

Street furniture: at most 4 draw calls per 256 m tile (poles, transformers, wires,
trees), none at low quality. Over the DT/JV/SG street corridors: 31–35 poles per km of
narrow road (41 a tile on DT), ~220 trees per km of wide road.

## Tests

- `tests/trackside-clearance.test.mjs`: 11 lines × 2 directions (Tōzai viaduct;
  Yamanote, Musashino at grade; Chūō/Sōbu and Den-en-toshi/Ōimachi mapped ways; Tōbu;
  Saikyō hairpin; Chūō east trestle; Marunouchi third rail), 30 sections each, every
  instance and triangle in track-local coordinates: nothing in the ridden, opposite or a
  mapped way's envelope (half width + 0.15 m, 0.45 m to roof + 0.05 m), nothing but
  wires in a tunnel, on a platform (+3 m), on a bridge deck or crossing roadway.
  `TRACKSIDE_FULL=1 node --test tests/trackside-clearance.test.mjs` audits every open
  section of all 62 lines in both directions (about 2 minutes; 0 findings at commit).
- `tests/trackside-rules.test.mjs`: no masts on G/M/Mb and nothing above 4.3 m there;
  masts on every overhead line with open track; spacing and per-km counts; signals,
  km posts and boards per km and legal values; determinism; quality levels; streaming.
- `tests/trackside-streets.test.mjs`: DT/JV/SG corridors: clearance from the track and
  buildings, determinism, density, ≤ 4 draw calls a tile.

## Limits

- Not visually verified: there is no browser in this environment. Heights, colours and
  densities are chosen from numbers, not from looking at frames.
- Buildings: trackside objects keep to the formation (≤ 3.4 m out, shrubs ≤ 7.5 m) and
  are not tested against building footprints; a building drawn within that strip could
  touch a fence or shrub.
- Single-track trestle, trusses, level crossings and long Tōzai river spans have no
  masts, so the wire spans those gaps unsupported.
- Visual heights of mapped neighbouring ways are not surveyed; where they disagree with
  the ridden track, frames and wires are left out rather than drawn through a train.
- Signals show a fixed aspect; no interlocking. Boards include the game's curve advisory.
- Street furniture only where street tiles exist, and knows only the ridden course
  (another railway's track is not avoided).
- Station-end transitions rely on the station model; open-air platforms keep the
  hangers `rails()` already draws.
