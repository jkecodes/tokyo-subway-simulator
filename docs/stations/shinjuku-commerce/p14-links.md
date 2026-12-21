# Shinjuku public connections alongside P14

The integration retains the histories of latest P14 (`2f5b36f`) and the
earlier Subnade merge (`2c244dc`). It does not change fares, paid-zone
boundaries, main, or train/bus service availability.

| Public section | What is modeled | Boundary |
|---|---|---|
| Subnade B1 and Metro Promenade | The Shinjuku underground arcade, branch to the Seibu entrance, and separately modeled rail-side gates. | Seibu is only a public landmark. |
| Isetan B3 | Mapped public aisle to the B1 storefront via the exit marked B3. | Stop at the doorway; no passage through Isetan and no F13 gate. |
| West plaza and Keio Mall | B1 Metro Promenade and JR East–West Public Passage have distinct approaches; public sides of Odakyu, Keio and west retail. | No new purchase/admission at Keio/Odakyu. The closed pre-2026-12-19 corridor is not reconnected. |
| JR New South and Takashimaya | 2F deck and named JR side; separate B1 Takashimaya approach. | No invented through-store or elevator between these two sites. |
| Busta Shinjuku | Municipal footprint-derived 2F public plaza, lift D to 3F arrivals/taxi and 4F departures/waiting; separate upward public escalator. | The 4-second lift segment and width/rise are representative, not surveyed. No boarding a bus or buying a bus ticket. |

A threshold is selectable only within 1.65 m, on the public side. Both ends
must lie inside their own walkable floor. Scene coordinates may be rebased;
the Koshu sidewalk joins the same mapped public deck seam, not a distant jump.
The commerce inset uses the real walker position/heading in each scene.

- [West construction route and map provenance](west-sources.md)
- [Isetan floor guide, p.4](https://www.mistore.jp/content/dam/isetan_mitsukoshi/shinjuku_degi/others/pdf/shopping_guide.pdf#page=4)
- [Busta official access and floor roles](https://www.shinjuku-busterminal.co.jp/access/)
- Geometry import and transformation are in `scripts/shinjuku-busta/prepare.py`,
  `scripts/shinjuku-west/prepare.py`, and existing `scripts/shinjuku-commerce/import-geometry.py`.
- Around the open 2F deck and the direct escalator (p44): `scripts/shinjuku-busta/context.py` writes
  `src/shinjuku-busta/context.ts` from repository data only — the TMG floors above, the TMG Koshu-kaido
  sidewalk line (the road's direction), OSM building footprints and heights from `public/data/urban` (ODbL;
  among them Takashimaya Times Square, picked by the OSM Takashimaya node in `public/data/shops/新宿.json`, and
  the 168 m JR Shinjuku Miraina Tower). The station building between the deck arms, Takashimaya's 2F entrance
  block at the schematic terrace's end, the track bed ≈6.5 m below the deck and the road deck are massing
  estimates, not surveys. The deck's six TMG obstacle rings (lift D, the escalator well, cores) are
  filled, the strip between the schematic terrace and the TMG plaza edge (x 6–28) is planted: the walk there
  is unchanged and still cannot cross it.
