# Source-backed 3D corridor scenery (initial coverage)

Attribution: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), data from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The adapted geographic database in this directory is provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The repository's software license does not replace these data terms.

The reproducible compiler is `scripts/streets/compile.py`. Its source is nineteen bounded zoom-14 OpenFreeMap tiles from snapshot `20261214_190122_pt`. `index.json` records their immutable paths and SHA-256 checksums. Reproduce with:

    python -m pip install requests mapbox-vector-tile 'shapely>=2'
    python scripts/streets/compile.py --cache /tmp/scenery-openfreemap

The source window is a 640 m buffer around the simulator's existing railway centerline, for the following forward route-distance ranges:

- SG (Setagaya): the entire 4.893 km route
- DT (Den-en-toshi): 8.7–11.3 km surrounding Futako-shinchi
- JV (Ome): 23.0–26.5 km surrounding Ikusabata

This is **not complete citywide coverage**. The same data can be used for both travel directions. City map vectors do not provide the same road/building metadata: the original zoom-14 transportation layer includes bridge/tunnel, layer, level and indoor attributes. Roads with any nonzero/nonempty value in those fields are deliberately excluded; roads without these tags cannot be certified as ground-level. Road widths are class-based estimates, not measured lane/curb geometry. Building footprints preserve intact exterior and interior rings, but any footprint not wholly contained in a source tile interior is omitted instead of fabricating its missing edge. Elevated/underground building parts and source-hidden 3D parts are omitted. Heights preserve plausible positive source-derived OpenMapTiles render_height values as cartographic estimates, or use a runtime estimate (`0` sentinel) when unavailable. None are certified surveyed values. No photos, imaginary footprint polygons or fabricated road alignments.

Each runtime tile is a `{r,b}` JSON object in the existing game x/z metre projection. Its origin is `i*256,j*256`, and filename `i_j.json`. Roads are `[estimatedWidthMeters,[localX,localZ,...]]`; buildings are `[heightMetersOr0,[exteriorLocalX,exteriorLocalZ,...],...[holeLocalX,holeLocalZ,...]]`. Roads are clipped to cells, so counts refer to individual pieces, not unique named roads. A building occupies the cell containing its centroid and may extend past its borders. Coverage counts in the index count pieces in cells intersecting each corridor; these are not citywide totals or survey accuracy claims.
