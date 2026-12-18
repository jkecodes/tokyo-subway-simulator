# Station exits: cover, ground connection and exit forms (#6)

**Scope.** The street side of every underground station: the procedural walkable exit flight,
what lies beyond its end barrier, and the housings drawn at surveyed OSM entrance points.
No walking, collision, gate, fare or ticket logic changed. Everything added is visual
geometry in the station batch.

## Why the tunnel showed

Three openings, all in the procedural access path:

1. **Platform stair.** `coveredRoof` cuts the station roof open above the ascending flight so
   the stair has headroom, but nothing closed the hole above it. Near the top of the climb the
   eye passes the slab edge and looks into the unlit space above the station box: the upper
   faces of the platform ceiling and the tunnel/track sections.
2. **Exit flight and top landing.** `AccessScene` encloses the concourse (walls and ceiling up
   to the start of the exit flight) but the 18-step exit flight and its landing have only
   handrails. Underground the drawn terrain is culled (`CorridorLandscape.update` stays
   inactive in long tunnels), so around and above that flight there was nothing but the dark
   background and, below, the outside of the station and tunnel geometry.
3. **No street.** At the top the walk simply stops at a barrier in that void. The landing is
   rarely at street level: on the Ginza Line it is within about 2.5 m of the DEM surface, on
   deeper lines it is typically 10–30 m below it (Oedo, Fukutoshin, Namboku).

## How it is covered

`placeStreetMarkers` (called from `Station`) now calls `templateExit` first
(`src/station-access/exit-shaft.ts`):

- **Stairwell lid** (`stairwellCover`, `src/station-access/canopy.ts`): side walls just outside
  `stairOpening`, an end wall, a flat lid just above the platform ceiling, a soffit that follows
  the stair 2.6 m above the nosing line, and a header up to the concourse ceiling.
- **Shaft.** Lined side walls (inner face 1.38 m from the walk axis; the walk floor is 2.64 m
  wide and the walker is bounded to ±0.99 m) and a ceiling 2.75 m above the nosing line along the
  exit flight, with ceiling lamps.
- **Visual climb to the street.** From 0.45 m beyond the end barrier a non-walkable stair (19
  risers max per flight, 1.5 m landings) or, for climbs over 7.5 m in glazed/building/lift forms
  and any climb over 14 m, an escalator beside a stair, rises inside the same shaft to the drawn
  street level. The mouth height is solved as a fixed point (climb length moves the mouth, which
  moves the ground under it).
- **Street housing** at the top of that climb (or directly over the landing when the landing is
  already at or above the street, mode `shallow`). The housing reaches back until the shaft
  ceiling is a paving depth below the street, so no part of the shaft pokes through the ground.
  Its back wall sits on the ceiling below it (concourse or climb), never across the walk.
- **Ground apron.** Paving around the housing footprint, a kerb, a short carriageway with lane
  marks, bollards and a tactile strip to the mouth. Its level is the highest drawn terrain under
  the plot (+3 cm); the front and side blocks drop to the lowest drawn terrain (never deeper than
  6.5 m above the railhead, clear of the tunnel box). Behind the housing, where the shaft or
  concourse lies underneath, the paving is a thin slab above it.
- **Fallback.** With no terrain and no station ground estimate, or if the housing/apron/road span
  would sit over a non-tunnel stretch of track, the walk ends in a closed, lit landing hall with
  an end wall (`closed` mode) instead of a street.

The street level is the drawn surface (`groundAt`, i.e. `CorridorLandscape.surface`), falling back
to the station's `ground` estimate. It is not a survey of the real street.

## Exit forms

`src/station-access/exit-archetypes.ts` (pure) and `exit-housing.ts` (geometry):

| Form | Construction | Materials (own keys + procedural finishes) |
| --- | --- | --- |
| `canopy` | Stone parapets, slim posts, cantilevered mono-pitch roof, line-colour fascia | `sf-granite`, `sf-roof-sheet`, `exit-enamel`, `steel` |
| `glass` | Full-height glazing in a dark anodised frame, glass roof, line-colour light strip | `glass`, `exit-anodized`, `sf-terrazzo` |
| `building` | Hall cut into the ground floor of a 3–6 storey block, portal frame, awning, shopfronts | `exit-render`, `sf-cast-concrete`, `sf-terrazzo` |
| `kiosk` | Solid tiled hut, terracotta dado, clerestory windows, stepped hipped roof | `sf-glazed-tile`, `sf-terracotta`, `sf-roof-sheet` |
| `lift` | Enamel and glass stair housing with an attached glass lift tower | `exit-enamel`, `sf-brushed-steel`, `glass` |

The `exit-*` materials are registered on the shared kit by `ensureExitMaterials`; colours come
from `exitPalette` (per form, tinted per operator family — Metro, Toei, JR, private — with a small
stable per-station variation, plus the line colour as accent).

**Template exit per station.** `lineArchetypes` walks each line in stop order: a stop never takes
its previous stop's form or its next stop's fixed form; operator families weight the forms
differently. Fixed forms for some hubs (stylistic choices, not surveys): 銀座 glass, 新橋 canopy,
渋谷 building, 新宿 lift, 東京 building, 表参道 glass, 上野 kiosk, 浅草 kiosk, 日本橋 lift,
大手町 canopy, 六本木 glass. Ginza Line from Omotesando to Asakusa:

| G02 表参道 | G03 外苑前 | G04 青山一丁目 | G05 赤坂見附 | G06 溜池山王 | G07 虎ノ門 | G08 新橋 | G09 銀座 | G10 京橋 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| glass | building | kiosk | canopy | kiosk | glass | canopy | glass | canopy |

| G11 日本橋 | G12 三越前 | G13 神田 | G14 末広町 | G15 上野広小路 | G16 上野 | G17 稲荷町 | G18 田原町 | G19 浅草 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| lift | building | canopy | glass | canopy | kiosk | canopy | building | kiosk |

G01 渋谷 on the Ginza Line is elevated, so it has no template exit; on F, Z and the other
underground lines 渋谷 uses `building` (with an escalator for its 12–16 m climb).

**Surveyed entrances.** Each OSM entrance (except the two named fronts, Ginza A3 and JR Kanda
north, which keep `entrance-fronts.ts`) gets a housing facing away from the complex centre, with
a short descent into a dark return (at surface stations: an at-grade floor and doors). Lift-tagged
entrances get a lift tower; the others follow the station form with a deterministic minority of a
second form (`entranceArchetype`).

## Exit numbers

Plates show the surveyed `ref` (`exitRef`, `1;2` → `1・2`) and 出口 / Exit, in an original layout
with no operator mark, using the bundled Noto Sans JP. The template housing shows the id of the
surveyed exit nearest its landing (`primaryExit`) plus the station name, facing the street and,
inside, facing the climb. **In-station signs should use `templateExitRef(course, st, survey)`
from `exit-shaft.ts` so their number matches.** Surveyed housings print plates for the 16 labelled
entrances nearest the station centre (each printed plate is a texture and a draw call; Shinjuku
lists 86); the rest show a blank plate.

## Checks

`npm test` runs `tests/exit-archetypes.test.mjs`: deterministic choice; every form used, none on
half the stations, no line repeats a neighbour; each housing covers its stair opening (roof over
and walls beside every point of the mouth, rear closed); the apron tiles the plot and drops to
the lowest terrain; the stairwell lid stays outside the stair and above 2.3 m headroom; for every
underground station on G, F, E, A and N, no template part or apron block enters the walk (platform
stair, concourse, exit flight, landing: 2.25 m above the walk floor, full floor width) and the
street housing floor equals the drawn street level; pitched parts land on their slope in both
emitters; and the street side builds finite instanced geometry. Run once against all lines too
during development.

## Not done / limits

- No browser screenshots in this pass (no Chromium in the build environment). Visual QA should
  walk out at 銀座, 新橋, a deep station (e.g. F16 渋谷 or E28 都庁前) and a shallow one (G02).
- The template housing stands above the procedural flight, not at a real exit: where terrain is
  drawn (the A3 / Kanda inspection views, near portals) it can land in a roadway or overlap an
  OSM building or a surveyed entrance.
- Street level comes from the 64 m DEM; terrain is still culled underground, so outside the
  apron the street view from the top is the usual dark fog.
- Elevated/surface stations and the at-grade JR Kanda exit get no template enclosure.
- The visual climb is not walkable; the walk still ends at its barrier.
