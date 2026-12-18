# Can you see the night windows from the train?

This is a developer reproduction for the integrated `a150cdc0814586188bfae75ad94d02d8716476fb` game. It is **not a sign-off by Muse**. Muse reported daylight samples passed but their night fixture stopped at an assertion before a screenshot. Their original fixture, assertion text/stack, exact position, browser and GPU were not in the supplied report. We could not attribute their failure to a particular assertion. A pass here must not turn that original result into a pass.

### What was compared

* **Before variation:** exact `c8a24a830f1060f4bae84efa14b67b3729f27c93:src/streets/corridor.ts` (blob `de40237`) rendering the *same* measured footprints in the integrated game. This is a corridor-renderer A/B, not a screenshot of the entire old game.
* **Facade-only `33a94e2` vs. integrated `a150cdc`:** the two commits have the identical facade shader (`408b2bc`). The latter changes station/entrance integration. Before changing the fixture we ran the repository's unmodified comparison at both specified route positions on the exact integration. All eight frame deltas matched the previous facade-only [record](../../urban-facades.md). No runtime change is included here.
* **The old QA blind spot:** it built the old street renderer but did not load the old rail-clearance index. That could make **roads** differ in an allegedly facade-only comparison. It also set the lighting preference directly, and its general A/B difference could pass without proving any windows emitted light. Prior output files were saved after assertions. These are concrete problems in the repository fixture, **not a diagnosis of Muse's unspecified assertion**.
* **Stricter fixture:** both renderers load the normal clearance index. The vertex position of every compared road must match exactly. Open the real game/route and board, set Outdoor lighting through the same menu as the player, use the ordinary Window/Exterior views. Only the chainage and simulation clock are staged; the camera, track, buildings, renderer, materials and Settings handler are real. The UI-selected lighting state, rendered sky, and exact camera and projection matrices are checked. The night capture is a real rendered player view, not the negative control.
* **Emission control:** without moving the camera or changing any other lighting or geometry, render the current frame with the street window-emission uniform temporarily zero, then restore it. Count pixels whose summed absolute RGB difference exceeds 21 (out of 765). Day must have zero emission pixels. Night must show at least 35; switching emission back on must restore the frame. The older 150-pixel facade difference gate, three-family and mesh budget checks remain. The new test also requires no additional actual draw calls. Matched roads, complete streaming and shader error checks apply.

### Reproduce

Use a full clone containing the baseline, or fetch the pinned object if using a shallow clone. From the branch root:

```sh
npm ci
npm test
npm run build
CHROME=/path/to/chromium EVIDENCE=/tmp/night-facades node scripts/streets/check-facades.mjs
```

The script starts its own local dev server. Do not set `LOW_TEXTURE_DIR`: downscaled substitute assets do not count. Each run generates full framebuffer PNGs, JSON camera/driver/stream metrics and test-only negative-control PNGs. A failed probe writes diagnostic UI state and a screenshot when possible; diagnostics are not evidence of success. The quality setting is *Low* (small stream radius), not a replacement material pack. The samples cover two chainages and four views, not all routes, every facade, high settings, hardware GPU, or frame rate.

### Results on the integrated game

Node 24.24.0, Chromium 158.0.8127.0, Playwright/ANGLE Vulkan **SwiftShader** (software WebGL). Normal app materials, 540×360 framebuffer, external HTTP(S) feeds disabled. All 364 tests passed and the production client/worker built. The strengthened browser fixture exited successfully on both routes with no page/shader errors or missing street tile responses. All nine cells were loaded in each stream; all six wall families and 24 combinations present (presence in stream does not mean every combination is visible from each seat).

| Actual route position / camera | Baseline vs current: day / night pixels | Emission-only: day / night pixels | Calls before → after |
|---|---:|---:|---:|
| Den-en-toshi, 10,300 m · window | 34,733 / 25,194 | 0 / 5,137 | 63 → 63 |
| Den-en-toshi, 10,300 m · exterior | 19,555 / 14,260 | 0 / 3,081 | 202 → 202 |
| Setagaya, 1,800 m · window | 30,331 / 23,557 | 0 / 4,700 | 44 → 44 |
| Setagaya, 1,800 m · exterior | 38,105 / 30,559 | 0 / 10,640 | 124 → 124 |

The nighttime sky intensity was 0.022 vs. 0.64 during the day in all four pairs. Restoring the window-emission uniform changed **zero** pixels above the threshold back from the original rendered frame. The Setagaya daylight delta is appreciably smaller than in the original fixture once both roads use identical clearance masking (30,331 rather than 44,207 window pixels). This is why a general screenshot difference alone is insufficient. No game runtime change was needed to get visible night windows in these two samples.

Four plates: **left** = old corridor, **right** = integrated corridor; **top** = day, **bottom** = night. Images preserve full camera framing; publication uses WebP. Measurements and PNG checksums were taken from uncompressed framebuffers / original PNGs, not the presentation plates. [Per-frame metrics, camera matrices, renderer and raw PNG checksums](measurements.json).

| Route | Passenger window | Exterior |
|---|---|---|
| Den-en-toshi | [Day/night – window](dt-window.webp) | [Day/night – exterior](dt-exterior.webp) |
| Setagaya | [Day/night – window](sg-window.webp) | [Day/night – exterior](sg-exterior.webp) |

Building/road footprints via [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). See [source data and ODbL attribution](../../../public/data/urban/README.md). Window shapes/occupancy/light colours are game artwork, not surveyed lighting at an individual address.
