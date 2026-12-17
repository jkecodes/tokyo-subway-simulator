# Kuramae: a street transfer, not an underground corridor

The Asakusa and Oedo services at **蔵前** share a name and operator but the transfer between them uses the street. By contrast, crossing an unpaid underground arcade does not automatically mean coming up to street level. Do not use operator names, equal station names, or a straight line between station pins to classify other transfers.

## Try it

Search for **Kuramae** on the map. Select **A17, toward Oshiage** (Asakusa northbound) or **E11** (Oedo, either direction) and choose **Ride**. Walk out an open door, climb the prototype stairs, tap IC to leave the paid area, and climb to the exit landing. **Walk the street (F)** at the landing opens the geographic street view. **W/S** advances/backs up along the public sidewalk and marked crossings in metres. Drag or use **A/D** to look around. The other entrance is the end of this walk, not a teleport to the other platform. To re-enter the schematic station, return to the starting entrance and press **F**. You still have to tap the gate again before returning to a platform.

| Coverage | Evidence / limits |
| --- | --- |
| A17 A4 ↔ E11 A6 | Connected mapped surface footways at both actual entrance nodes (1041337251 and 5754017600), 16 vertices, ~260 m, three independently tagged marked pedestrian crossings. Distance excludes both station interiors. The path is a verified public walking option, not a promise that it is the shortest or prerequisite for an official fare privilege. |
| A17 side | A4 is served by the northbound side. The opposite Asakusa platform is not linked to this A4 route. No underground cross-track walk is implied. |
| E11 side | A6 belongs to the Oedo side. The authority lists a concourse–A6 escalator. The street-level lift is at **A5**, not this entrance. Do not sell this as step-free. |
| Physical scene | OSM road centerlines, three marked pedestrian crossings, lowered kerbs and adjacent mapped building footprints. Street widths, undated facade colors and unknown building heights are illustrative. Entrance buildings with no mapped opening are not rendered as solid walls across their own footways. No official imagery or logos are copied. |
| Scope boundary | The inherited alighting, paid concourse, gate and stairs are illustrative, **not** a surveyed indoor route to A4/A6. Players explicitly open a street reconstruction at the unpaid landing. On returning they use the same landing; no diagonal shortcuts, pretend entrance-to-platform links, automatic boarding, fare calculation, synchronized trains or generated city roaming. |
| Facilities / subsequent integration | The two street portal IDs have a floor (street), payment zone (public unpaid) and access kind. A future verified connection must match station code, platform/direction, exit and floor and preserve IC state. The A6 escalator is evidence, **not** a working escalator in this branch; do not substitute a lift at A4 or A6. The official guide also distinguishes the paid Oedo platform lift from the street-side A5 lift. No other interchanges or transfer pairs are inferred. |

## Sources and data license

- [Tokyo Metropolitan Bureau of Transportation: 蔵前 station, exits and operator layout](https://www.kotsu.metro.tokyo.jp/subway/stations/kuramae.html) identifies the two lines and entrances; [Toei 5500-series onboard accessibility guide](https://www.kotsu.metro.tokyo.jp/about/koukai/vehicle_outline/asakusa_5500_inside.pdf) labels the northbound A4 transfer as an overground change.
- [Toei Oedo barrier-free guide: Kuramae](https://www.kotsu.metro.tokyo.jp/subway/kanren/pdf/barrierfree_guide_oedo.pdf) distinguishes the A5 lift from the A6 escalator. Infrastructure status can change; this game is not a navigation aid.
- [OSM A4](https://www.openstreetmap.org/node/1041337251) and [A6](https://www.openstreetmap.org/node/5754017600). Original way/node IDs are retained for every path segment. The adapted geographical database `public/data/surface-transfer/kuramae.json` is **© OpenStreetMap contributors**, available here under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/); [OpenStreetMap attribution](https://www.openstreetmap.org/copyright). Source: [BBBike Tokyo PBF](https://download.bbbike.org/osm/bbbike/Tokyo/), replication timestamp 2026-12-12 00:00 UTC. The original graphics, rendering and mechanics are project code; the database is independently redistributable. No Unity/VRTrain content, imagery or third-party textures were imported.

## Reproduce

Dependency: `codex/tokyo-passenger-station-access` at `f1a617897a3d55c2d42af979550a7cd1aff0c66c`. This does not require the station-atlas branch, and the street database is loaded only for a supported station.

With pyosmium 4.4 and the dated source: `python scripts/surface/import-kuramae.py Tokyo.osm.pbf public/data/surface-transfer/kuramae.json`. Only public, connected ground-level pedestrian ways qualify; a break raises an error instead of adding a chord. If refreshing the extract, recheck crossings and building entrances in a browser. Run `npm test`, `npm run build`, then use `npm run dev` with `node scripts/surface/walk-browser.mjs` and `node scripts/surface/walk-browser.mjs --oedo`. Optional: `PORT`, `CHROME`, `CAPTURE_DIR`. The keyboard test moves from the real map and checks an outbound and return walk for each originating service.

For a memory-limited software GPU, `STREET_TEST_TEXTURE_DIR` may point at 256 px copies of the inherited `public/materials/*.jpg` textures. The test can substitute those texture files only; all street geometry, paints, station meshes, input and fare-state code are unchanged. The normal run uses full textures.
