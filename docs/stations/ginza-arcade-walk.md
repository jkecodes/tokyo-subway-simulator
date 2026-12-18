# Ginza → Hibiya: a walkable entrance, not a sign on a wall

The 3D fix is confined to the public **Ginza → Midtown Hibiya** branch and its onward/return path. Leave the train, climb, tap out and take the side opening. The old design put an unbroken lateral wall ~1 m in front of the natural post-gate view. The new vestibule opens into a broad longitudinal gallery: from the opening you can see down it and walk **forward** into Midtown. An inlaid floor band turns through the mouth, ceiling ribbons and visible open frames carry the perspective, and a sequence of warm ribs marks the arrival. The paid concourse and the separate exit stair remain alongside it; turning one's head is voluntary. The reverse walk goes back through the same opening and requires tapping in.

## What the references actually support

- [MLIT Tokyo station area, FY2020 indoor shapefile catalogue](https://www.geospatial.jp/ckan/dataset/mlit-indoor-tokyo-r2), [MLIT release and coverage](https://www.mlit.go.jp/report/press/tochi_fudousan_kensetsugyo17_hh_000001_00007.html). Checked the downloadable shapefile, not just the coverage image. The network has 3,798 links. The following are sample nodes contained in B1 floor polygons (JGD2011, longitude then latitude). Node degree counts distinct incident B1 links; a sample node is **not** a specific game gate.
  
  | Data layer | B1 floor ID | Network node | Position | B1 degree |
  |---|---|---|---|---|
  | HibiyaGinza | c82a38281cf14212b016508bdbfd13a8 | fa2123ab109f4491a72b5a39cf37bcee | 139.7639072, 35.6719519 | 3 |
  | HibiyaHibiya | f7062ccc318d48979e9e08d91eb6a573 | 8866f573cc74484994a619c88d4f7dbc | 139.7605923, 35.6740590 | 2 |
  | ChiyodaHibiya | a39ca46ee4b74557b92929f5b713ce34 | fefbeacec1fe45bc9914197047c20e72 | 139.7586569, 35.6739475 | 3 |

- The package includes subway/public passages and named building packages, **not a separately identified Midtown Hibiya arcade building package**. A same-floor graph search does not connect the first and second sample directly through a continuous B1 path. It does connect through other public network space to the Chiyoda-side sample; this does not identify the game's entrance, a legal paid route, or the shortest real Midtown itinerary. No invented archive IDs, gate coordinates, route length, or exact turns.
- [Midtown's official access](https://www.hibiya.tokyo-midtown.com/jp/access/) establishes the underground connection to Ginza and the adjoining Hibiya station. [Operator's account of Hibiya Arcade](https://www.hibiya.tokyo-midtown.com/jp/about/safety/) describes the passage and public plaza. Page 6 of the [operator's actual B1 event guide](https://www.hibiya.tokyo-midtown.com/assets/pdf/event-space/tmh_eventspace_guidebook_20240801.pdf) shows warm arched framing around a bright open underground interior. Used as a visual reference only. No operator photos, graphics or textures are shipped.
- Geometry, widths, clearances, floor finish, bilingual sign positions, gallery length and orientation relative to the procedural gate are deliberately **schematic**. This is a visibility/navigation repair, not a surveyed replica of a 5-minute real walk, a physical recreation of each level change, or a new way to transfer inside paid gates.

## Reproduce

Run the dev server and `CHROME=/path/to/chromium PORT=5287 CAPTURE_DIR=/tmp/ginza INSPECT_CAPTURE_ONLY=1 node scripts/passenger/walk-browser.mjs --public-passage`. The fixture uses the actual game picker, keys, walking controller, production camera and WebGL film. Simulation time is controlled to keep input deterministic. The capture-only option skips expensive intermediate paints; every saved image is a freshly rendered game canvas. No camera teleport, replacement shader, HUD arrow or forced yaw is involved. Use the same harness on parent `a150cdc` for comparison.

## Results

At the same normal first-person eye position, after strafing through the opening without looking around, the parent centre/left/right eye-level rays hit the wall or plaque at **1.12 / 1.28 / 1.31 m**. On this branch the equivalent values are **17.44 / 13.73 / 4.80 m**. Immediately over the threshold (0.9 seconds of rightward walking, not already halfway down the hall), the forward ray reaches **17.44 m**. The left edge here still sees the concourse partition as expected. Pressing W advances into the very space now visible; arriving at Midtown and turning back leads to the same unpaid concourse, a fresh tap and the original platform. These are simulated ray lengths, not on-site measurements.

![Same point and camera heading: side wall before, walkable perspective after](ginza-arcade-sightline.jpg)

![No HUD: threshold, forward walk, arrival, and return view from the actual game](ginza-arcade-walk.jpg)

Chromium/SwiftShader at 1180×800, regular station/game materials, low quality, local 256-pixel copies of inherited wall/floor material images on both checkouts. Compiled production geometry and real textures, no substitute material. Native hardware GPU and a survey-accurate real-world walk were not tested. 365 automated tests and the TypeScript/client/worker build passed.
