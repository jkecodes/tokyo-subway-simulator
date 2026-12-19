# 渋谷: what is real, what is schematic, what is unknown

Scope: the Hanzomon/Den-en-toshi island (B3F, Z01/DT01, through route ZD), the Fukutoshin/Toyoko
platforms (B5F, F16/TQ01, through route FT), the connection between them, two street exits
(A8 and A6b) and the short street walk between those exits. The Ginza Line (G01), JR and
Inokashira platforms are **not** connected by this work. In-game line and operator names stay
the game's fictional aliases; signs go through `lineName()`.

Every fact below has a source. Anything without a source is labelled *schematic* (drawn to make
the game work) or *unknown*.

## Levels and platforms

| Fact | Source |
|---|---|
| B3F: Den-en-toshi / Hanzomon island platform. B5F: Toyoko / Fukutoshin platforms 3–6. Ginza Line terminus platforms 1–2 above ground. | [Wikipedia: Shibuya Station](https://en.wikipedia.org/wiki/Shibuya_Station) |
| A B4F connecting passage between the Hanzomon platform level and the Fukutoshin platform level. | [Tokyo Metro: Shibuya accessibility](https://www.tokyometro.jp/lang_en/station/shibuya/accessibility/index.html) |
| Platform outlines: B3 ways [664527469](https://www.openstreetmap.org/way/664527469) (ref 1) and [664527472](https://www.openstreetmap.org/way/664527472) (ref 2), level −3. B5 ways [664521490](https://www.openstreetmap.org/way/664521490) (ref 3), [664521491](https://www.openstreetmap.org/way/664521491) (ref 4), [664411290](https://www.openstreetmap.org/way/664411290) (ref 5), [664411289](https://www.openstreetmap.org/way/664411289) (ref 6), level −5. | OpenStreetMap, via the game's passenger atlas `public/data/stations/passenger-atlas.json` (© OpenStreetMap contributors, ODbL) |
| Ando-designed "地宙船" (chichūsen) with an egg-shaped atrium from B5F up to the B3F concourse. | [Gizmodo Japan](https://www.gizmodo.jp/article/post_3804/), [Tokyo Metro 2008 release](https://www.tokyometro.jp/news/2008/2008-m16.html), [乗りものニュース](https://trafficnews.jp/post/120654), [MATCHA](https://matcha-jp.com/jp/1536) |
| Relocated Ginza platform: M-shaped arch roof, pillar-free platform, widened from about 6 m to about 12 m, interior unified in white. Gates on the Meiji-dori side and the Scramble Square side. | [Tokyo Metro release 2019-10-28 (PDF)](https://www.tokyometro.jp/news/images_h/metroNews20191028_105.pdf), [tetsudo.com](https://www.tetsudo.com/report/500/) |

Which OSM ref half faces which direction is read from the OSM refs. Wikipedia's track-to-direction
table could not be reconciled with them, so the per-face direction is a **reading of the map, not a
sourced fact**:

- B3E = ref 1: toward 押上.
- B3W = ref 2: toward 中央林間.
- B5S = refs 3/4: toward 横浜.
- B5N = refs 5/6: toward 和光市.

### Rail heights (code: `src/shibuya/levels.ts`)

The ridden courses used to put DT01 and TQ01 about 10 m down, and the ZD through course 25 m
*above* the street at DT01, while Z01 and F16 were deep. One physical platform now has one rail
height per level:

- B3: −1.34 m in course altitude (the Z01 value).
- B5: −5.19 m (the F16 value).

Each course grades straight to its own next station (DT02, TQ02): about 6‰ on DT and 23‰ on TQ,
both under the 35‰ limit. The absolute depth stays the game's existing model; no surveyed rail
level was found.

## Transfers (code: `src/shibuya/plan.ts`)

| Route | Paid state | Source | What is schematic |
|---|---|---|---|
| B3 island ↔ B4 passage ↔ B5 platforms | Paid throughout, no gate | Tokyo Metro accessibility page (B4F connecting passage to the Fukutoshin Line) | Passage corridor shape, stair positions and lengths |
| B3 centre → escalator up → ハチ公改札 → underground mall → exit A8 (ハチ公広場) | Paid → one gate → unpaid | Tokyo Metro accessibility page ("Platform (Central) to Hachiko Gate", escalator; "Hachiko Gate to Exit 8"); [Tokyo Metro news 2017](https://www.tokyometro.jp/news/2017/188196.html) (up and down escalators linking the Hachiko gate area with the underground mall, and the mall with Hachiko Square at exit 8); [乗りものニュース](https://trafficnews.jp/post/89192) (old exit 8 → A8) | Gate floor (drawn at B2), the down stair beside the up escalator, all corridor shapes |
| B3 Chuo-rinkan side → escalator up → 道玄坂改札 → exit A6b (スクランブル交差点) | Paid → one gate → unpaid | Tokyo Metro accessibility page ("Platform (towards Chuo-rinkan) to Dogenzaka Gate"); Tokyo Metro news 2017 (lift linking the Dogenzaka gate area with exit 6 near the Scramble Crossing) | **Inferred:** old exit 6 → A6 is not stated by any source found. A6b is chosen because it is the OSM step-free A6 entrance nearest the crossing. Gate floor and corridor shapes are also schematic. |
| G01 (Ginza) ↔ any of the above | **Not done** | — | The Ginza platform is above ground and outside the gates. The game does not yet model the out-of-gate walk. |

Exit renumbering into areas A–D took effect on 2019-11-01:
[Tokyo Metro 2019](https://www.tokyometro.jp/news/2019/202831.html) and its
[PDF](https://www.tokyometro.jp/news/images_h/metroNews20190828_g39.pdf). Only 8 → A8 and
15 → B5 are confirmed (乗りものニュース).

### Gate rule

The walk uses the same `GuidedWalk` reader rule as Kanda:

- Every reader is an E tap, and the paid state flips at each one.
- Platform ↔ platform routes cross **no** reader.
- Platform ↔ exit routes cross exactly **one** reader. Tests assert this.

Up escalators are one-way. Coming down uses a separate stair, so the walk never rides an escalator
backwards.

## Exits and street (code: `src/shibuya/street.ts`, `src/shibuya/footways.ts`)

| Exit | OSM entrance node | Street position (game metres, x east, z south) | Headhouse |
|---|---|---|---|
| A8 | [1681068414](https://www.openstreetmap.org/node/1681068414) | (−4437.2, 2334.5) | OSM building outline, about 13 × 14 m, edge within 0.6 m of the node |
| A6b | [1681663861](https://www.openstreetmap.org/node/1681663861) | (−4475.4, 2260.0) | OSM building outline, about 7.8 × 3.4 m |

How the street is built:

- **Street walk.** A shortest path over the mapped footways (OSM ways of width ≤ 2 m in the
  game's urban pack `public/data/urban/-3_1.bin`) from A8 to A6b, about 112 m long. The path is
  draped on the GSI DEM (`public/data/infrastructure/ground.bin`) and kept clear of building
  outlines.
- **Exit structure.** The headhouse walls and roof follow the OSM outline, with the door on the
  side the entrance node sits on. The stairwell (A6b) and the escalator pair (A8) sit *inside* the
  headhouse, along the inward normal of the door edge:
  - A8: 12 × 3.6 m.
  - A6b: 7.4 × 2.3 m.
- **Terrain.** A DEM mesh on a 1.5 m grid, 170 m around the walk. It is cut only where a well opens
  and is paved around each mouth, so the street never shows the tunnel or the void below.
- Other atlas exits (A0–A7, B1–B7, C1–C3, 20a, 21, …) stay as before. They are map points, not
  playable.

## Finishes (`src/station-realism/operator-finish.ts`)

- **G01: sourced.** White walls, roof and columns, from "interior unified in white" in the 2019
  Tokyo Metro release. The roof shape is the game's existing arch, and no columns are added. The
  panel texture and the 4000 K lamp colour are *not* sourced.
- **Z01/DT01 and F16/TQ01: unverified.** No published description of the materials or colours was
  found (searched Tokyo Metro and Tokyu station pages, 乗りものニュース, MATCHA, Gizmodo, and a
  日建連 article that turned out to be about Shibuya Stream). The earlier invented details (ribbed
  panels, terrazzo plinth, louvre ceiling, "white cast shell") are replaced by plain neutral
  placeholders and labelled as such.
- **JR and Inokashira: not researched.** Values unchanged; the notes now say "unverified".

## Unknown

- B3F and B5F interior materials and colours, and lighting colour temperature.
- Which floor each gate is on (Hachiko, Dogenzaka). The source gives B2F only for Miyamasuzaka and
  B3F for Hikarie Gate 1. The game draws both at B2 for this route.
- B4 passage geometry. The positions of stairs, escalators and lifts inside the gates.
- The old → new exit mapping, other than 8 → A8 and 15 → B5.
- The real look of the A8 and A6b headhouses beyond the OSM footprint. The OSM height of 4 m looks
  like a default.
- Surveyed rail depth of the B3 and B5 levels.

## Clipping fix (code: `src/scene/way.ts`, `src/scene/clearance.ts`, `src/scene/traffic.ts`)

Two causes:

1. **Station-end liner.** At narrow-tube station ends, the "liner" box that closes the tube was a
   single box centred on the opposite track. Trains on the other track at Z01, F16 and FT drove
   through it.
2. **Opposing cars.** Opposing traffic cars were drawn overlapping into the single-tube lining
   beyond side-platform ends.

Fixes:

1. The liner is now split so it stays outside the opposite train envelope.
2. Opposing cars are separated whenever their body would leave the shared station box (`opposingBodyClear`).

`src/scene/envelope-audit.ts` checks every station mesh triangle and instanced box against both
train envelopes. `tests/shibuya-clearance.test.mjs` runs it for G, Z, F, FT, DT, TQ and ZD in both
directions, and fails on the old liner.

## Attribution

- Map data © OpenStreetMap contributors (ODbL).
- Elevation: 国土地理院 (GSI) DEM.

No photos, operator maps or logos are copied; all geometry is rebuilt from the coordinates and
facts listed above.
