# Station body finishes by station and operator (#6)

Platform walls, columns, ceilings, lamp colour and sign backing now come from a **finish profile** per platform face instead of one shared tile/cement/porcelain look. `src/station-realism/operator-finish.ts` (pure data, no three.js) resolves `stationFinish(stop, lineCode)`; `src/scene/station.ts` reads it when it builds the platform.

- **Detailed profiles** for every platform face of 銀座, 新橋 and 渋谷 that exists in `public/data/rail.json` (18 faces, 12 profiles).
- **Operator-group palettes** for all other faces: Tokyo Metro, Toei, JR, Tokyu and private railways. Each private operator gets a faint accent from its route colour.
- 908 distinct platform faces (name/code) are in the data. All of them resolve to a profile. `tests/station-finish.test.mjs` fails if any face falls back to a generic material.

The group is taken from the **platform's own station code** (`G09`, `TQ01`, `IN01`, `Mb03`…), not from the route being driven. A through route (FT, ZD, NM, IM, TB, CJ) therefore shows the owner of the platform it calls at.

## Materials and honesty

- Every surface uses the existing 12 original procedural finishes in `src/scene/station-surfaces.ts` (see [custom-finishes.md](custom-finishes.md)). Variety comes from the choice of finish, tint, repeat scale, plinth (dado), column cladding form, ceiling member pattern, and lamp colour/pitch.
- **No new textures were added.** The kit stays at its 2.5 MiB ceiling, and a station only generates the 2–5 finishes its profile names.
- No photos, traced artwork, logos or fonts are used. No palette reproduces an operator's corporate identity; the fictional on-screen branding (`src/identity.ts`, [wayfinding-marks.md](../wayfinding-marks.md)) is unchanged.
- **These are artistic interpretations, not surveys.** Colours, tile sizes, column spacing and ceiling patterns were not measured at any real station. Where a profile mentions a real design idea (Shimbashi's brick viaduct, Shibuya's white Fukutoshin/Toyoko shell, Ginza's gate motifs), it borrows only the general idea. Unlike the evidence-backed reviews in [visual-fidelity.md](visual-fidelity.md), these profiles carry no source verification. They exist so each operator and each example station is visibly distinct, as the owner asked in #6.

## Example stations

| Face(s) | Profile | What you see |
|---|---|---|
| 銀座 G09 | `ginza-g09` | Keeps the reviewed charcoal wall bays with street prints, jade-lit light posts and warm 0xffebcf lamps. The charcoal wall becomes dark satin aluminium (`sf-ginza-facet`), and the ceiling becomes dark aluminium with lengthwise slats at the same 1.44 m pitch. Sign backing keeps its old colour. |
| 銀座 M16 | `ginza-m16` | Bright white offset glazed tile over a warm dark granite plinth, and brushed-steel column cladding in 1.2 m panels. The satin-aluminium **lattice** ceiling has diagonal ribs that form triangles, repeating the reviewed triangular gate ceiling. Lighting is 4000 K. |
| 銀座 H09 | `ginza-h09` | Silver brushed stainless wall, round brushed-steel columns, and square satin-aluminium **coffers** that repeat the square gate ceiling. Lighting is cooler, 5000 K, at a 2.5 m pitch. |
| 新橋 G08 | `shimbashi-g08` | A "railway birthplace" interpretation: running-bond red clay wainscot up to 1.36 m, cream glazed tile above, brick-clad columns in 1 m courses, and a concrete slat ceiling. Lighting is warm, 3300 K. |
| 新橋 A10 | `shimbashi-a10` | Toei small-square mosaic with a faint rose cast over a grey stone plinth. Glazed-tile column cladding, a 1 m ceiling grid, and 4600 K light. |
| 新橋 J29 / JK24 / JT02 | `shimbashi-jr` | Elevated platforms: brick-faced parapets recall the red-brick viaduct, with painted steel posts and a corrugated canopy on 2.4 m purlins. Lighting is 5200 K. |
| 新橋 JO18 | `shimbashi-jo` | Written for the deep Sobu/Yokosuka platform: pale perforated panels over a stone plinth and a 1.5 m ceiling grid. The current course data treats JO18 as open-air, so it appears on the low parapet and canopy. |
| 渋谷 G01 | `shibuya-g01` | Keeps the bespoke white arched roof. The arch surface becomes fine white perforated panel, and the parapet becomes pale perforated panel. Lighting is 4000 K. |
| 渋谷 Z01 / DT01 | `shibuya-dt-z` | One Tokyu-managed platform shared by the Hanzomon and Den-en-toshi lines (also on the ZD through route). Horizontal ribbed panels over a pale terrazzo plinth, perforated column cladding, and a fine 0.25 m metal louvre. Lighting is 3800 K. |
| 渋谷 F16 / TQ01 | `shibuya-f-tq` | One Fukutoshin/Toyoko through platform (also on FT). A smooth white cast shell covers the walls, the plain ceiling and the round columns, which are cast in 1 m lifts with tie marks. Lighting is warm-neutral, 3800 K. The course data happens to draw F16 underground and TQ01 open-air. |
| 渋谷 J20 / JA10 / JS19 | `shibuya-jr` | Rebuilt elevated JR platforms: plain concrete, square steel posts and a clean slatted panel soffit instead of open corrugation. Lighting is 5000 K. |
| 渋谷 IN01 | `shibuya-in` | The Inokashira terminal inside a building: warm terrazzo, steel-clad columns, a coffered panel ceiling and teal-tinted sign backing. Lighting is 4200 K. |

## Operator-group palettes

| Group | Walls | Columns | Ceiling | Light | Sign backing |
|---|---|---|---|---|---|
| Tokyo Metro | Warm-white offset glazed tile with a dark granite plinth (0.86 m) | Square, glazed tile in 1 m courses | Perforated panel, lengthwise slats at 0.6 m | 4200 K, 2.8 m pitch | Blue-grey |
| Toei | Cool small-square mosaic with a grey terrazzo plinth (0.62 m) | Round, brushed steel | Perforated panel, 1.2 m grid | 5000 K, 3.2 m pitch | Navy |
| JR | Fair-faced concrete (larger 1.4 m scale) | Square, concrete in 1.2 m panels | Corrugated sheet on 2.8 m purlins | 5600 K, 3.6 m pitch | Dark green-grey |
| Tokyu | Horizontal ribbed metal with a dark terrazzo skirting (0.5 m) | Round, fluted (16 ribs) | Brushed-metal louvre at 0.3 m | 3600 K, 2.4 m pitch | Warm dark |
| Private | Pale speckled stone with a darker stone plinth (0.9 m) | Square, terrazzo in 1 m courses | Concrete coffers at 1.8 m | 4000 K, 3.0 m pitch | Mixed with route colour |

At group level, each line still carries its own colour on the wall bands and column trim, so different lines of one operator stay distinguishable. The wall tint also takes 35% of the line's existing tile colour. Older hand-tuned exceptions keep their colours, but the material under them now comes from the group finish:

- landmark palettes, such as G19 and E23
- historic red columns
- the luxury-station lamp, slat pitch and porcelain tint

## What changed in `station.ts`

- **Walls.** The generic branch replaces the `tile`/`cement`/`porcelain` photo sets. It sweeps the profile's finish at its metre repeat, with an optional plinth finish. The Kanda G13 and Awajicho M19 reviewed walls are unchanged.
- **End walls** of underground platforms are tiled in finish-sized panels. Before, they were a single stretched cement box.
- **Columns.** Cladding is added around the unchanged structural column, split into courses so a pattern keeps its scale. The reviewed bespoke columns (Kanda Metro glass, Ginza/Kyobashi light posts, Tochomae) are untouched.
- **Ceiling.** The soffit uses the profile finish. Members are drawn as slats, grid, louvre, coffer, lattice, deck or plain, and none are drawn across the stair opening.
- **Light.** It is the same emissive lamp boxes, with the colour from a black-body approximation of the profile's colour temperature, plus the profile's fixture pitch and length. A small `wash` multiplies surface tints toward the lamp colour, so warm-lit stations read warm. This is vertex colour only.
- **Sign backing.** Name boards, map boards, column sign frames and hanging board housings use the profile's backing and frame colours. Sign faces and their canvases (`signs.ts`) are not touched.

**Not changed:**

- collision and placement reservations
- column radii and positions
- platform edge, doors, stairs and gate logic
- the floor and platform-edge (`granite`/`cement` apron) materials
- track bed
- Kanda JR islands
- the `signs()`, `placeStreetMarkers()` and `coveredRoof()` call sites

## Performance and limits

- **No real-time lights, shadows or post effects were added.** The cost is geometry and draw calls. A node smoke build of 17 sample platforms, made with a stubbed `signs()` because there is no DOM here, was compared with the base commit:
  - draw calls changed by −1 to +5 meshes per station
  - instanced boxes went up by up to about 800 (Ginza M16 lattice, tiled column courses)
  - swept vertices changed between about −10.6k and +5.5k (Shibuya Z01 louvre is the largest increase; most stations drop because the old dense 0.38/0.56/0.207 m slat sweeps went away)
- `low` quality does not currently thin these members. `station.ts` receives no quality setting, so a mobile check on a real device is still needed.
- **No screenshots or browser runs were possible here** (no Chromium). Colours were chosen numerically and have not been reviewed by eye. Expect tint tuning after a visual pass: dark G09 aluminium under the station HDR, M16 lattice density, Z01 louvre.
- Platform floors, platform-edge faces and track bed still use the shared photo-derived kit. #6's list (walls, columns, ceiling, lighting, signs) does not include them.
