# Shops around and inside 30 stations (p33)

Real shops from OpenStreetMap, fetched with the Overpass API (last station data timestamp **2026-12-20T10:07:26Z**; one query per station, run 2026-12-20/21). Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit "© OpenStreetMap contributors" wherever the data is shown. No logos or images are included.

Drawn in the game by `src/station-access/shopfronts.ts` (street fronts at exits, concourse fronts in stations). Script: `scripts/streets/station-shops.py` (`fetch --cache DIR`, then `build --cache DIR`; it reuses the exit points and projection of `scripts/streets/station-urban.py`).

Stations outside the 30 have no file, so their exit streets show no shopfronts (the game's `loadShops` gets a 404 and draws none). **銀座 is one of them** (no file here has a shop within 180 m of its exit A10, and only `有楽町.json` has any near A9: 3 shops, which the game does not load for 銀座). To add one, run both steps with `--extra 銀座` (exit points from `passenger-atlas.json` and `docs/stations/exits/exits.csv`, thinned to ~40 m as for the 30); `build` rewrites only the stations whose cache file exists and keeps the other rows of `index.json`.

## Files

`index.json` (per station: file, shops, inStation, named, withFront, bytes, exits; totals; osmBase) and one `<station>.json` for each of the 30 stations of `docs/stations/concourse-audit/stations.json`: `{station, source, osmBase, rangeM, shops:[…]}`.

Each shop: `osm` (`n123` node, `w456` way, `r789` relation), `name` (only when OSM has `name`/`name:ja`), `name:en`, `brand`, `opening_hours` (only when present), `kind` (the raw `shop` or `amenity` value), `category`, `x`, `z`, `level` (number or `null`), `inStation`, and for ways/relations `front`.

* `x`, `z`: metres in the local frame of `public/data/urban` (+X east, +Z south; `x = R·(lon−139.75°)`, `z = R·(Y0 − asinh(tan lat))`, `R = 6378137·cos 35.68°`; the same `to_xy` as `station-urban.py`). Points are used as is; ways and relations get the centre of their outline (centroid of a closed way, otherwise the middle of the bounding box).
* `front`: for outlines only, the point on the edge of the nearest drawn street (within 100 m) closest to the shop centre: the nearest point of the street centreline moved towards the shop by half the street width (the p28 width table). Omitted when no street lies within 100 m.
* `level`: first number found in `level`, `addr:floor`, `level:ref` (`B1` → −1), else `null`.
* `category`: `cafe` = amenity cafe; `food` = amenity restaurant/fast_food and food shops (supermarket, bakery, confectionery, deli, butcher, …); `convenience` = shop convenience; `bank` = amenity bank/atm; `service` = amenity pharmacy and service shops (hairdresser, beauty, laundry, travel agency, copyshop, …); `other` = `shop=yes` with a name; `retail` = every other shop. `kind` keeps the raw value.

## What is included

* Within **250 m** of a real exit (OSM entrance nodes and `docs/stations/exits/exits.csv`, as in p28), **or in the station**: inside a `railway=station` / `building=train_station` area (outline widened by 5 m), or carrying an `indoor` tag, or with `level` below 0 within 150 m of an exit. Query area: the 256 m cells within 400 m of an exit, so a station area that reaches farther than that is cut off.
* Kinds: `shop=*`, and `amenity=cafe|restaurant|fast_food|bank|atm|pharmacy`.
* Not included: vending machines, offices, `shop=vacant|no|disused`, and shops with neither a name nor a real kind (`shop=yes` without name). Closed shops that OSM still lists are not detectable.
* A shop that lies in range of two stations appears in both station files (9,713 entries, 9,349 distinct OSM objects).

## Numbers

| Station | Shops | In station | Named | With front | KB |
|---|---|---|---|---|---|
| 新宿 | 1246 | 81 | 1191 | 31 | 234 |
| 渋谷 | 881 | 69 | 861 | 76 | 164 |
| 池袋 | 652 | 84 | 646 | 7 | 125 |
| 東京 | 461 | 66 | 455 | 4 | 90 |
| 新橋 | 329 | 20 | 321 | 2 | 61 |
| 横浜 | 439 | 53 | 433 | 2 | 84 |
| 北千住 | 317 | 16 | 314 | 5 | 56 |
| 品川 | 86 | 8 | 84 | 2 | 16 |
| 秋葉原 | 611 | 25 | 588 | 16 | 113 |
| 高田馬場 | 222 | 8 | 218 | 4 | 42 |
| 上野 | 992 | 38 | 970 | 24 | 167 |
| 大宮 | 110 | 1 | 110 | 6 | 23 |
| 大手町 | 274 | 16 | 272 | 3 | 55 |
| 有楽町 | 220 | 18 | 214 | 6 | 42 |
| 押上 | 132 | 0 | 126 | 0 | 23 |
| 中野 | 197 | 15 | 194 | 3 | 36 |
| 目黒 | 96 | 2 | 96 | 3 | 19 |
| 川崎 | 136 | 21 | 131 | 8 | 27 |
| 西日暮里 | 58 | 1 | 58 | 0 | 11 |
| 恵比寿 | 187 | 12 | 183 | 1 | 34 |
| 神保町 | 447 | 11 | 441 | 5 | 78 |
| 市ケ谷 | 86 | 4 | 84 | 2 | 17 |
| 飯田橋 | 388 | 22 | 376 | 4 | 67 |
| 立川 | 170 | 6 | 168 | 4 | 34 |
| 錦糸町 | 406 | 7 | 392 | 10 | 71 |
| 四ツ谷 | 75 | 2 | 75 | 1 | 14 |
| 九段下 | 53 | 2 | 53 | 1 | 10 |
| 五反田 | 141 | 12 | 140 | 1 | 27 |
| 日本橋 | 211 | 8 | 210 | 8 | 39 |
| 日暮里 | 90 | 1 | 88 | 2 | 18 |
| **Total** | **9713** | **629** | **9492** | **241** | **1798** |

Coverage is as good as the mapping: OSM lists far fewer small shops than exist, and `opening_hours`, `brand` and `name:en` are present only on some. Shops inside big station buildings are often mapped with a `level` only, and are then `inStation` only if the building outline is mapped as a station.
