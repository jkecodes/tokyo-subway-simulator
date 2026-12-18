# Looking out of the train: street scenery

Use the ordinary station picker, board a **daytime** train and select the **window** view. The geometry is part of the train's actual 3D world; it is not a map toggle. The same data works in either travel direction.

- **Setagaya (RM on the route badge; SG in the dataset)**: the packaged buffer follows the whole 4.893 km route.
- **Den-en-toshi (DT), Futako-shinchi / 二子新地**: 8.7–11.3 km forward chainage, including the neighbourhood on the station side of the river.
- **Ōme (JV), Ikusabata / 軍畑**: 23.0–26.5 km forward chainage. This area is a valley, not a high-rise city centre.

## What changed

The offline 2D city map already showed streets, but its tile compiler removed road-level metadata. Turning up the graphics preset could not put those streets on the 3D ground. Legacy nearby and distant scenery both contained **zero generic building entries** in their respective search ranges at the checked Futako-shinchi and Ikusabata positions; the DEM, river and tracks being visible did not imply that buildings were present there. The [new bounded offline dataset](../public/data/streets/README.md) uses source-tagged road types and complete footprints.

Street surfaces follow the same triangular terrain/cutting mesh displayed by the game. Do not treat the 64 m ground samples as a curb or level survey. Roofs retain polygon holes; façades originally used one region of the existing city atlas; see the [varied street skins](urban-facades.md) change. Roads yield to track clearance/independent crossings. Existing buildings and landmarks take precedence over new extrusions. Covered roads, flyovers and unverified deck heights are not inferred. Fully underground views and the separately modelled Tozai/Arakawa stretch do not draw this layer. The assets are scenery, **not** new pedestrian access, street-level routing, traffic control or collision.

To cap memory and draw calls, coordinates use 256 m cells (at most 9 in low quality, 25 otherwise), at most three simultaneous tile fetches and one upload per update. Tile fetch failures don't block boarding. Low quality reduces the draw distance; it does not disable scenery. These are the only new source windows in this change. Other outdoor routes may still show little or no nearby road/building geometry.

## Checks

`npm test` covers the source tile manifest, finite geometry, width, clearance and exact terrain-plane draping.
`npm run build` type-checks and builds the actual game client and worker.
With a local dev server, `node scripts/streets/check-ride.mjs` exercises the real player entry point and checks the pixels from the train window, not a schematic overhead camera. See the QA script for environment options.

**Measured ride:** DT, Futako-shinchi → Takatsu, d=10,300 m, 540×360, original materials, low graphics. In the default window direction the roads alone changed 6,513 pixels and buildings alone changed 266 using same-frame visibility A/B. On the opposite side 3,232 road pixels changed and no new building pixels did. Nine road meshes, three building groups, no missing tile requests or page errors. Original nearby/far building counts at this position: 0/0. The selected three source areas total 9,578 road pieces / 1,103 building footprints in 334 cells. This measurement does not verify every metre of those areas.

### Dense city neighbourhoods

The [additive urban database](../public/data/urban/README.md) recovers individually valid houses previously lost when a tile grouped them into a single invalid multipolygon, and adds nearby source-backed blocks on more corridors. See the [per-itinerary coverage assessment](../public/data/urban/coverage.json), including routes for which nothing is yet available. No changes to routes, boarding or game time are necessary. Use the normal window or exterior camera on an outdoor section. For a fixed-camera comparison against the original streets, run the real-ride check with `DENSE_COMPARE=1`; see `scripts/streets/check-ride.mjs`.

**Measured dense release.** 54 dated source tiles, 248,302 additional distinct intact mapped footprint components, 36,796 additional road pieces; 1,341 populated cells in 72 gzip packs (6,301,631 bytes compressed). In the 62-course audit, the 200 m criterion rose from 17.026 to 219.828 out of 1,597.985 forward outdoor service-km; 32 courses contain some coverage, 25 other outdoor courses have none, and 5 had no outdoor samples. SG, IK, TM, JQ, IN and KA reach the criterion on every sampled outdoor interval; OM 99.1%, DT 49.8%. This is scenery within the sampled corridors, not a reconstruction of every Tokyo building. No parcel-level building-height or facade survey.

The same 540×360 player viewpoint with and without *only the additive* neighborhood data: DT 二子新地→高津 at forward chainage 10,300 m changed 34,289 passenger-window pixels and 19,339 exterior pixels; SG at 1,800 m changed 30,373 window pixels and 38,281 exterior pixels. Daylight, low graphics radius, original materials, SwiftShader WebGL, no online map-tile services. The dense renderer's ground skirts cross every 64 m DEM grid and diagonal break along all walls, including courtyards, instead of testing only polygon corners. A/B probes of 12,935 DT and 12,229 SG wall edges showed each checked skirt at least 0.349 m beneath the rendered terrain. These probes cover those two camera locations, not all legacy city/landmark geometry or interactive FPS on a physical device.
