# What changes outside the train window

The follow-up at `c8a24a830f1060f4bae84efa14b67b3729f27c93` drew courtyard-aware, ground-anchored footprints, but gave every streamed wall the same subset of the skyline atlas and every roof the same flat gray surface. Existing named landmarks and older skyline buildings are separate renderers and are intentionally unchanged.

The new corridor renderer uses original drawings: lap siding and asymmetrical domestic windows; rendered plaster, shutters and sashes; recessed balcony bays and railings; masonry upper floors and **ground-floor-only** unlettered storefronts; glazed office bays with transoms and spandrels; and ribbed cladding with clerestory windows. Per-building palette and UV phase stay stable across frames, directions, tile reloads and day/night. Windows, not roofs or whole facades, emit light after dusk. Metal, tile and slab roof treatments are separate from the wall. Small rectangular low-rise building components may receive a gabled or hipped roof within their recorded footprint and maximum render height. Irregular plans and all courtyards keep plan-triangulated roofs. Heights are the same cartographic estimates as before, not new survey measurements.

## Evidence versus inference

* **Mapped:** 249,405 existing footprint components (248,302 dense + 1,103 original), including their holes. This change creates no new address, footprint, road or station.
* **Mapped hints:** after checking the exact outline **and holes**, 1,222 components had a matching source wall-colour tag; 2,904 entire footprints fell within one mapped land-use category (1,743 residential; 81 commercial; 493 retail; 587 industrial). Unsupported or conflicting tags are ignored. Geographic sources and regeneration: [ODbL data notes](../public/data/urban/README.md).
* **Representative, not surveyed architecture:** the vector tiles did not supply an individual house/office/shop use tag or facade survey. The six drawing families, four palette/phase variants, floor counts, roof forms and room lighting are approximations. Land use guides style only; absent evidence, the deterministic rule uses footprint area, render height and position. A coloured building does **not** mean its windows or roof have been surveyed.
* **Offline inventory:** before collision, distance and track-clearance culling, the six selected families have 89,915 lap-sided; 99,025 stucco; 14,363 balcony; 40,566 shop bays; 1,074 curtain wall; 4,462 workshop. Of those, 50,697 footprints qualify for gabled roofs, 25,208 for hipped roofs. Counts are components, not people, addresses or simultaneous objects. Run `node scripts/streets/audit-skins.mjs` to reproduce.

## Drawing budget and QA

The atlas is generated once for an active street renderer; it contains 13 array layers of 128×128 RGBA pixels, totalling 832 KiB uncompressed (about 1.08 MiB including mipmaps). This is not a download per building. Geometry carries a one-byte style key, a four-byte wall-colour hint and roof UVs; roofs add a few triangles only when a near-rectangular footprint qualifies. Streets still stream at most one new cell per update, up to 9 active cells in low and 25 otherwise, with at most 3 fetches in flight. Wall/roof draw batches remain independent of the number of styles. The application releases the texture and geometry at scene teardown. No individual-building texture requests.

Run `npm test`, `npm run build`, then `CHROME=/path/to/chromium EVIDENCE=/tmp/facade-qa node scripts/streets/check-facades.mjs` at the project root with the baseline commit present locally. The last command invokes the real boarding UI, ordinary window/exterior cameras and WebGL renderer. It holds chainage/time and reconstructs the previous corridor implementation from Git in a test-only Vite module. Each comparison uses the exact same camera, rail operations, material assets, time, geometry source and framebuffer. Captures are not drawings or a 2D map. No third-party facade photos were used to create the new materials. The comparison covers sample locations, not every route, and draw-call counts do not establish a real-device frame rate.

**Integrated night follow-up:** [paired player views, renderer-only emission control and limits](streets/night/README.md). The historical figures below predate matched road-clearance initialization; use the follow-up measurements for the stricter facade-only comparison.

**Verified locally:** 355 tests passed and the production client/worker build passed. Chromium/SwiftShader, original production material assets, low drawing radius, 540×360. All six families and 24 family/palette combinations were present in each sampled 9-cell stream. Day/night, window and exterior frames were compared against the pinned parent. Changed pixels use summed RGB difference >21 (of 765).

| Forward track position | Day window / exterior pixels changed | Night window / exterior | Draw calls before → after, window / exterior | Street stream mesh/vertex buffers |
|---|---:|---:|---|---|
| Den-en-toshi, Futako-shinchi → Takatsu, 10,300 m | 34,733 / 19,559 | 25,194 / 14,260 | 63→63 / 202→202 | 27→27 meshes; 3.77→4.82 MB |
| Setagaya, 1,800 m | 44,207 / 45,232 | 23,557 / 30,558 | 44→44 / 124→124 | 27→27 meshes; 3.66→4.48 MB |

At those two exterior positions rendered triangles changed 419,190→422,010 and 176,140→176,694 respectively. Physical device frame rates, high graphics radius and complete-route walkthroughs were not measured. These two-route measurements were originally taken on the facade-only change. The combined visual branch also includes [station interiors and entrances](stations/visual-fidelity.md); its own browser checks and their scope are in [STATUS](STATUS.md#visual-fidelity-what-to-inspect).

![Futako-shinchi: same window crop before and after, day and night](streets/facade-window.webp)

![Setagaya: same exterior camera before and after](streets/facade-exterior.webp)
