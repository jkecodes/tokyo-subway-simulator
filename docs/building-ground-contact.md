# Ground contact for the legacy skyline

**Scope.** The legacy rectangular neighbourhood and distant building layers and
the 40 named procedural landmark recipes. This does not change the source
rail alignment, roads, GSI DEM, landmark coordinates, new OSM street extrusions,
passenger movement or station layouts.

The previous near and distant box renderers treated the *roof* of the train's
running envelope as a minimum floor. If a generalized rectangle overlapped the
alignment, the remaining floating upper section was still drawn. The old
landmark implementation similarly raised the entire base. The DEM height at a
centre point also need not match the actual visible triangular terrain after
cutting back a hillside beside the rails.

Reproducible examples using the packaged forward course, metres in the
simulator's local projection (not surveyed building or rail elevations):

| Route and nearest station | Legacy footprint centre X, Z | Old visible underside | Highest ground under plot | Minimum air gap |
| --- | --- | ---: | ---: | ---: |
| JR Chuo Rapid, Nakano (JC) | -7542, -2856 | 48.79 | 37.52 | 11.27 |
| JR Yamanote, Shibuya (J) | -4291, 2565 | 25.94 | 19.02 | 6.92 |

Unnamed rectangles are **omitted** if they cannot contact terrain without
entering rail clearance; a generalized rectangle does not prove a real
over-track deck. Otherwise the building remains upright, its floor slab level,
with the base extending to the lowest terrain triangle under the rotated plot.
Both near and far LODs use this rule, not the old precomputed skyline datum.

For named landmarks, the original shape and over-track clearance are retained.
A foundation is placed only under actual ground-contact recipe parts (including
tower feet); for an overbuild it splits around the running envelope. Example:
Shibuya Scramble Square on the J course has a rendered ground range of
19.00–19.25 m, an over-track base at 25.95 m, and 29 ground-bearing subsections
outside the running envelope. These are schematic supports, **not** a surveyed
map of its columns, road underpasses or station interior. If the recipe has no
possible bearing, don't render a floating landmark. Missing terrain is not
treated as a measured zero. The special Arakawa scene and unsurveyed fallback
plane remain approximations.

**Validation.** Run `npm test` (including the two packaged examples, footprint
rotation, negative coordinates, terrain borders and clearance of landmark
footings) and `npm run build`. Run `npm run dev`, then in another terminal
`BASE_URL=http://127.0.0.1:5287 node scripts/check-building-ground.mjs` to enter
the real Nakano ride from the station picker, stage the distance for repeatability,
inspect the actual rendered instance transforms and check both ordinary window
views. Set `CHROME` for an existing Chromium, `EVIDENCE` for local screenshots.
For comparison point `BASE_URL` at the unmodified route-streets branch with
`EXPECT=before`. The optional `LOW_TEXTURE_DIR` substitutes lower-resolution
material images for software GPUs, not different buildings or terrain.

**Recorded browser result.** Same JC train at chainage 14,390 m, ordinary window
camera: old rendered centre at (-7542,-2856) had a 48.790 m underside; after the
fix it is absent, with 233 other building centres within 200 m still reaching
terrain, and no uncaught browser errors in either run. The roof/other station
geometry occluded this particular proxy in the two passenger-window directions;
**the visual proof of its gap is a diagnostic cutaway, not the passenger screenshot**.
It retains the real target instance transforms and a clipped section of the real
64 m DEM/rail-cut mesh. Uniform debug colours make the space beneath legible.
The old rendering had 12,343 target pixels; none remain in the fixed rendering,
and the ground still covers exactly 19,390 pixels in both views. Reproduce
with `scripts/check-building-ground-cutaway.mjs` using the same BASE_URL and
EXPECT knobs. This is not a citywide visual acceptance test.

Before (unsupported old box):

![Isolated old geometry above the real terrain at Nakano](building-ground/before-cutaway.png)

After (unsupported approximation omitted, real terrain unchanged):

![Same clipped terrain with the conflicting proxy removed](building-ground/after-cutaway.png)
