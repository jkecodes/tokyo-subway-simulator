# Looking out of the train: street scenery

Use the ordinary station picker, board a **daytime** train and select the **window** view. The geometry is part of the train's actual 3D world; it is not a map toggle. The same data works in either travel direction.

- **Setagaya (RM on the route badge; SG in the dataset)**: the packaged buffer follows the whole 4.893 km route.
- **Den-en-toshi (DT), Futako-shinchi / 二子新地**: 8.7–11.3 km forward chainage, including the neighbourhood on the station side of the river.
- **Ōme (JV), Ikusabata / 軍畑**: 23.0–26.5 km forward chainage. This area is a valley, not a high-rise city centre.

## What changed

The offline 2D city map already showed streets, but its tile compiler removed road-level metadata. Turning up the graphics preset could not put those streets on the 3D ground. Legacy nearby and distant scenery both contained **zero generic building entries** in their respective search ranges at the checked Futako-shinchi and Ikusabata positions; the DEM, river and tracks being visible did not imply that buildings were present there. The [new bounded offline dataset](../public/data/streets/README.md) uses source-tagged road types and complete footprints.

Street surfaces follow the same triangular terrain/cutting mesh displayed by the game. Do not treat the 64 m ground samples as a curb or level survey. Roofs retain polygon holes; façades use the existing game atlas. Roads yield to track clearance/independent crossings. Existing buildings and landmarks take precedence over new extrusions. Covered roads, flyovers and unverified deck heights are not inferred. Fully underground views and the separately modelled Tozai/Arakawa stretch do not draw this layer. The assets are scenery, **not** new pedestrian access, street-level routing, traffic control or collision.

To cap memory and draw calls, coordinates use 256 m cells (at most 9 in low quality, 25 otherwise), at most three simultaneous tile fetches and one upload per update. Tile fetch failures don't block boarding. Low quality reduces the draw distance; it does not disable scenery. These are the only new source windows in this change. Other outdoor routes may still show little or no nearby road/building geometry.

## Checks

`npm test` covers the source tile manifest, finite geometry, width, clearance and exact terrain-plane draping.
`npm run build` type-checks and builds the actual game client and worker.
With a local dev server, `node scripts/streets/check-ride.mjs` exercises the real player entry point and checks the pixels from the train window, not a schematic overhead camera. See the QA script for environment options.

**Measured ride:** DT, Futako-shinchi → Takatsu, d=10,300 m, 540×360, original materials, low graphics. In the default window direction the roads alone changed 6,513 pixels and buildings alone changed 266 using same-frame visibility A/B. On the opposite side 3,232 road pixels changed and no new building pixels did. Nine road meshes, three building groups, no missing tile requests or page errors. Original nearby/far building counts at this position: 0/0. The selected three source areas total 9,578 road pieces / 1,103 building footprints in 334 cells. This measurement does not verify every metre of those areas.
