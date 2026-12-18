# Where does each train run above and below ground?

Open the station-by-station report with `node scripts/track-structures/report.mjs SG 0` (use `1` for reverse); replace `SG` with any of the 62 route IDs. Distances are metres along the **simulator's chosen directional geometry**, not operator chainages. Through services are matched on their own shifted/smoothed tracks, not by pasting the original line's distances. For example, the Setagaya Line is internal `SG` but displays as fictional `RM`; `J` is Yamanote, while `JY` in this project is Hachiko.

The baseline GSI survey below covered 56 routes. Six new private corridors have a separate attributed [OSM cover overlay](private-rail-playable.md) included in the report for both travel directions. These share one physical centreline; do not interpret their mirrored intervals as two surveys. The full 62-route inventory classifies 92.33% of 2,097.19 forward simulator kilometres; 160.75 km have unknown cover. Reproduce the private-route crosswalk, station rows and directional intervals with `node scripts/private-rail/sync-inventories.mjs` after rebuilding source data. For the actual working gates/lights, see [crossing scenes](level-crossings.md).

## Reading the output

| Value | Evidence in GSI RailCL `vt_railstate` | What it does **not** establish |
| --- | --- | --- |
| `tunnel` | トンネル | Portal survey point, precise cross-section or depth |
| `underground` | 地下 | Construction method or track depth |
| `elevated` | 橋・高架 | Bridge vs viaduct, construction or clearance |
| `surface` | 通常部, ordinary formation | Whether flush with ground, raised on an embankment or in an open cutting |
| `viaduct`, `cutting`, `embankment` | Affirmative structure tag on the matched, named OSM passenger way | Exact dimensions or profile |
| `unknown` | No close compatible centreline; ambiguous parallel tracks; unsupported source state | Not evidence of a surface track |

`public/data/track-structures.json` is the compact complete inventory. Each route has two arrays of [start metre, kind] in direction-of-travel order, each ending implicitly at that track's last stop. Independent 12 m sample cells follow the simulator geometry. Require a compatible operator family, within 20 m perpendicular distance and 20° line heading (either sense); reject conflicting states within an additional 12 m of the closest qualifying match. This is a reproducible **cartographic match**, not survey verification of every metre. Short features may fall between samples. At junctions or stations even a close match can be on another track. A second pass checks named OSM passenger ways within 45 m and 20° of the simulation heading. Affirmative bridge/viaduct, tunnel, cutting or embankment tags refine the result; otherwise the GSI map is sampled at the matched named way. For an added route, a dark GSI sample without nearby route-name evidence is rejected. No OSM structure tag does **not** mean at grade. Parallel/conflicting matches stay unknown. In particular, the elevated Yamanote line at Okachimachi must not inherit the underlying Shinkansen's tunnel. The older paths sometimes use a chord across a missing source alignment or represent a shared railway; we leave uncertain intervals visible.

The original 14 Metro/Toei directional OSM portal sets are retained. New routes' mapped tunnel/underground vs open states feed the existing `Course`, including scenery, portals and audio. Original speed restrictions and unmatched stretches retain the legacy defaults. For **rendering only**, an unknown gap ≤120 m between two known runs with equal covered/open status can inherit that status. The JSON and report still say unknown. This does not relocate rails vertically or rebuild all open-track, bridge, cutting or station meshes; illustrative heights/grades remain the simulator's own.

## Crossings: topology, not line intersections

`public/data/road-rail-crossings.json` is a separate ODbL database, for future road/rail rendering (this change doesn't animate gates). Each physical OSM node lists latitude/longitude, source railway and road way IDs, and only known equipment. `routes[code]` contains [directionIndex, modelMetres, OSM node ID, offsetMetres]. A **node is not a unique road crossing**: each track and each carriageway may have its own node. Empty lists do not prove a route has no crossings.

Include tagged `railway=level_crossing` nodes that a named active passenger rail way and a road motor vehicles can use actually share. Both ways must be on layer 0 with no tunnel or bridge. Exclude sidings, yards, footpaths and pedestrian-only crossings. Require the rail way's name to fit the route, alignment within 14 m and 20°, and no contradictory bridge/underground evidence. `surveyOnly[code]` records points confirmed in real geography but laterally displaced 14–85 m on an otherwise aligned model route; do not place them automatically. In particular the four nodes of Wakabayashi's two tracks/two carriageways are one physical complex and need an alignment correction, not four sets of gates. This deliberately misses unnamed ways, heavily smoothed simulated tracks, strictly pedestrian crossings and gaps in either dataset. Do not fill them from 2D path intersections. For Setagaya's **Wakabayashi crossing** of Kan-nana, a shared node on the specifically named road and railway also qualifies. It uses traffic signals and has **neither gates nor bells**, verified by the [Tokyo Metropolitan Police](https://www.keishicho.metro.tokyo.lg.jp/about_mpd/shokai/ichiran/kankatsu/setagaya/koban/04.html) and [Tokyu](https://www.tokyu.co.jp/area/wakabayashi/article/arti-01K1YXN3N0SZNJF6RMRBSYBKAZ/); don't instantiate a generic automatic gate.

## Sources and reproduction

- **国土地理院最適化ベクトルタイル** ([GSI source, specification and updates](https://github.com/gsi-cyberjapan/optimal_bvmap), [content terms](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html)). Software transforms attributes of the z14 `RailCL` layer onto existing simulated distances; does not redistribute raw tiles. PMTiles HTTP ranges and ETag checked on every request. No live map request is needed in the game.
- The existing geometries use [MLIT N02](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html) (CC BY 4.0), and the original direction-specific tracks use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The converted databases are distributed in machine-readable form under ODbL 1.0; retain GSI and all original provider attributions. See the [bundled credits](../public/licenses/data.md).
- Station-level cross-checks, **not** projected portal coordinates: [Tokyu Shibuya](https://www.tokyu.co.jp/shibuya-redevelopment/redevelopment/around-shibuya-station/) distinguishes underground Toyoko/Den-en-toshi from the high-level Ginza platforms. [Tokyu's new-line guide](https://www.tokyu.co.jp/special/chokutsusen/) describes the below-ground Shin-tsunashima/Shin-yokohama platforms.
- Crossings use the separate [Geofabrik Kanto](https://download.geofabrik.de/asia/japan/kanto.html) extract from © OpenStreetMap contributors under ODbL 1.0. Export retains original OSM object references and the exact input SHA-256. See the [OSM crossing tag](https://wiki.openstreetmap.org/wiki/Tag:railway%3Dlevel_crossing).
- Install parser dependencies into a separate venv, not the JS runtime:
  ```sh
  python -m pip install -r scripts/track-structures/requirements.txt
  python scripts/track-structures/import_gsi.py --cache /path/outside/repo/gsi
  python scripts/track-structures/refine_named_ways.py /path/to/kanto.osm.pbf --cache /path/outside/repo/gsi
  python scripts/track-structures/import_crossings.py /path/to/kanto.osm.pbf
  node scripts/track-structures/report.mjs DT 1
  npm test
  npm run build
  ```

## This snapshot

Across the 56 **forward** playable paths (2,053.2 simulated km, including duplicate shared/through mileage), 93.6% has a resolved class and 130.8 km remains unknown. Both directions are present. For example: on JR Keiyo, Etchujima is in tunnel and Shiomi is on a viaduct; on Den-en-toshi, Ikejiri-ohashi and Yoga are underground and Futako-tamagawa is elevated. The result describes cover, not a replacement as-built 3D track profile.

The crossing database currently has **1,757 individual OSM nodes**, not 1,757 unique road-crossing sites. Of those, **1,578** match at least one in-game route within 14 m (31 route codes). Setagaya has **69** route-associated physical nodes; 28 fit within 14 m of at least one direction and the other 41 are survey-only. The four Wakabayashi nodes have roughly **30–34 m lateral offset** from the present model path. They establish the real crossing but must not generate misplaced barriers. These counts are conservative; neither a missing tag nor a zero-match route proves there are no at-grade crossings.
