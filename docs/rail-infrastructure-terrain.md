# Tokyo corridor terrain, waterways and track formations

The 3D view uses local, redistributable ground and water data, not imagery from Mini Tokyo 3D. Geographic placement and vertical accuracy are **different**: the train travels along a simulated, grade-smoothed rail profile, not the surveyed top of rail. Do not use the distances, depths or clearances for engineering, accessibility or operations.

| In game | What the evidence supports | What is illustrative or missing |
|---|---|---|
| Terrain around the 56 course options in this snapshot | GSI terrain around mapped corridors, in the game's metre projection and at true vertical scale. 3,443 1,024 m tiles with a 64 m lattice, from 148 source tiles at zoom 12. The Ōme highlands are terrain, not random mountains. | Not 10 m game resolution, a building surface or an exhaustive Tokyo DEM. No-data cells are not labelled as zero elevation. Immediate track clearance can lower the displayed coarse mesh locally. |
| Rail gradients | 74 of 112 directional profiles blend DEM, inherited railway cover and constrained grade changes. The remaining 38 preserve the original profiles, including every route direction with a published/shared station railhead. | Structure offsets, dry-land pier spacing and flyover clearance are visual approximations; new generic piers are not placed in mapped waterways. Four rail ways in the extraction have an explicit elevation tag; this is not evidence of a network-wide railhead survey. |
| River scenery | 1,192 in-bounds water areas (IDs per polygon, not unique named rivers), in 1,096 populated tiles, including mapped islands. 722 model-path intersections across both directions/through variants, not 722 unique bridges. Arakawa's existing bespoke reach is preserved. | Water level drapes on terrain; no tide, storm or bathymetry model. One incomplete source multipolygon could not be assembled. Path crossing a river does not prove a bridge: underground courses stay underground. |
| Futako-tamagawa / Mizonokuchi | Separate physical source ways for Den-en-toshi and Ōimachi directions (DT/OM), including mapped crossovers. Tokyu confirms the two middle passing tracks and outer platforms at Futako-shinchi and Takatsu. | No dispatchable turnouts, interlocking, exact switch blades, or timetable-based choice of individual tracks. Platform buildings outside this scoped geometry remain schematic. |
| Ochanomizu | Separate Chūō Rapid (JC) and Chūō–Sōbu local (JB) physical ways and showable branches. JR's diagram confirms four platform faces/service directions, not a made-up offset of the same track. | Together the two complexes contain six independently mapped over/under intersections; five have matching **both** ridden paths and verified height order. The other, or exact metre separations, are **not** verified. |
| Jōban Arakawa truss north of Kita-senju (JJ) | Direction-matched truss way IDs 317467639 / 601853570 and 317467644; about 504 m of model mileage in each direction. The area trusses are described by [Adachi City, p. 40](https://www.city.adachi.tokyo.jp/documents/62703/kenzoubutu.pdf). | Lattice members, spacing and cross bracing are illustrative; not extended to the adjacent local or other-company tracks. |
| Okusawa railway bridge, Ōme (JV) | Mapped bridge way 267346431, named 奥澤橋梁; JSCE records 105.50 m, single track, concrete piers and two trestle towers; Ōme City gives a height of approximately 25 m. The bridge is not rendered as a generic concrete twin track. | Steel girder and tower cross-sections, exact bent locations, deck elevations and colours are modelled, not archival drawings. |

The five scoped services include **21.77 km of direction-counted** alignment matches, with 6,885 subdivided directional neighbouring-way segments across DT/OM/JC/JB (not 6,885 tracks). Other identified bridge ways, unverified forks, viaduct types and quadruple-track stretches outside these complexes are **not** presented as completely reconstructed. Unknown cover retains existing fallback; six private lines from the later expansion are not in this snapshot's coverage count.

### Sources and licensing

* [GSI elevation tile format](https://maps.gsi.go.jp/development/demtile.html), [GSI usage terms](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html). Edited, projected and resampled by this simulator. The DEM source URL and SHA-256 per source tile are in `public/data/infrastructure/dem-sources.json`. GSI terrain does not measure rail height above a bridge or depth below earth.
* © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Derived waterways and railway databases: `water.bin`, `rail-evidence.bin` and `routes.json`; OSM way/relation IDs and original selected tags are retained. [Geofabrik Kanto](https://download.geofabrik.de/asia/japan/kanto.html), 2026-12-16 snapshot, SHA-256 `f60c054e175b667128994eea8f0b80d319cd36150d5b5a4610d77062c5a51f8c`. MIT on the software does **not** relicense these data. See also [existing MLIT N02, OSM and Toei attribution](../public/data/README.md).
* [Tokyu's construction account](https://www.tokyu.co.jp/company/news/detail/1180.html), [Tokyu extension design](https://www.tokyu.co.jp/image/news/pdf/090205.pdf), [JR East Ochanomizu platform plan](https://www.jreast.co.jp/press/2023/tokyo/20231017_to02.pdf), [JSCE bridge inventory](https://www.library-jsce.jp/archives/jscelib/committee/2003/bridge/G4-005.htm), [Ōme City, Okusawa bridge](https://www.city.ome.tokyo.jp/site/omekanko/20277.html). The original documents, drawings and photographs are not included.
* [Mini Tokyo 3D](https://github.com/nagix/mini-tokyo-3d) is a **secondary visual/corridor check**, not a terrain, surveyed rail or licence source. Against explicit forward reference line segments, the calculated horizontal 95th-percentile cartographic differences were 0.5 m (JC), 0.4 m (DT), 2.0 m (OM) and 1.9 m (JV). Similar source maps may overlap; this is not independent accuracy to the centimetre. JB uses references into another line's geometry in Mini Tokyo 3D: its raw waypoints cannot independently verify this area. Neither its files nor ODPT contents are bundled.

### Reproducing the corridor datasets

With Python 3.12, NumPy, SciPy, Pillow, Shapely 2 and pyosmium installed, use the same input PBF and DEM source hashes to reproduce:

```sh
python scripts/infrastructure/dem.py --cache /path/outside/repo/gsi-dem
python scripts/infrastructure/osm.py /path/to/jke-kanto-261216.osm.pbf
python scripts/infrastructure/profiles.py
python scripts/infrastructure/companions.py
python scripts/infrastructure/typed_spans.py
npm test
npm run build
# While a dev server is running, or specify its port:
PORT=5287 node scripts/infrastructure/test-browser.mjs
```

Ride DT toward Futako-shinchi (look across the formation towards the two through tracks), compare JC/JB at Ochanomizu, or ride JV approaching Ikusabata to see the girders in the valley. The acceptance script uses the real station picker, starts a train near each example and verifies that real terrain/track batches and pixels are rendered; it does not certify every station, season or route.
