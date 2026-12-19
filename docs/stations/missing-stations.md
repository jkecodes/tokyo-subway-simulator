# Stations added to the route data (p18)

`docs/stations/missing-stations.json` is the source: one entry per station and route with the real name, English name, code, OSM node (station coordinates),
ja.wikipedia article, platform form and confidence; `not_added` lists what was found but not placed, with the reason.
`node scripts/lines/physical-stops.mjs` projects each coordinate onto the route's own track (at most 200 m away), inserts the stop in `rail.json`, both courses
in `courses.json` and levels the track through the platform in `infrastructure/routes.json` (a flat 105 m, spreading the ramps if the grade would pass 5 %);
`node scripts/lines/missing-stops-docs.mjs` then carries the renumbering and the new stations into `docs/stations/layouts/jr2.csv` (platform form from the
ja.wikipedia 駅構造 section), `exits/exits.csv`, `exits/transfers.csv`, `docs/pa/station-kana.tsv`. Regenerate with `build-layouts.mjs`, `build-exits.mjs`,
`scripts/pa/build-readings.mjs`. Both scripts are idempotent.

## After changing a route (rail.json): regeneration order (p20–p25)

```
node scripts/lines/physical-stops.mjs          # reroutes / added stops -> rail.json, courses.json, infrastructure/routes.json, track-structures.json
node scripts/lines/missing-stops-docs.mjs
node scripts/stations/build-layouts.mjs
node scripts/stations/build-exits.mjs
node scripts/pa/build-readings.mjs
node scripts/infrastructure/tunnel-cover.mjs
node scripts/infrastructure/tunnel-over-ground.mjs   # buried track above the ground must stay at 0.15 km
node scripts/prepare-feed.mjs                  # server/data/stops.json (the Worker's station order) from rail.json
npm test && npm run build
```

`prepare-feed.mjs` lists only the routes that have an ODPT live feed (Toei A I S E, Tokyo Metro, the Mb branch); JR, Tokyu, private and through-service routes
stay out because `/api/live` walks every route in `stops.json`. `tests/feed-stops.test.mjs` fails with this command in its message when `stops.json` is stale.


- Names, order and numbers: ja.wikipedia line articles (中央・総武緩行線, 常磐緩行線, 常磐線, 京葉線, 武蔵野線, 総武快速線, 総武本線, 成田線, 宇都宮線, 高崎線,
  外房線, 内房線, 八高線), read 2026-12-19. Coordinates: OSM `railway=station` nodes (ODbL; the node link is in each entry). Platform forms: each station's article.
- Station numbers (JR East 駅ナンバリング): official for JB, JL, JJ, JE, JM, JU/JP only 東京–大宮, and JO (総武快速線・総武本線千葉–佐倉・成田線, shown here with the
  route's own prefix JF). The articles state that no numbers exist for 宇都宮線・高崎線 north of 大宮, 総武本線 beyond 佐倉, 外房線, 内房線, 八高線 (and none for 蘇我
  on 京葉線: 京葉線の駅ナンバリングはこの駅のみ割り振られていない). The game still needs a code there: it is the station's position in the line's real station list,
  from 1 at the first stop (JU/JP continue 大宮 = 07). Those codes are the game's, not JR East's.

## Renumbered

JJ 東京 JJ01 → JT01 and 品川 JJ03 → JT03 (the 上野東京ライン platforms carry the 東海道線 numbers, as 新橋 already did; 上野 stays JJ01);
JE 蘇我 JE17 → JE18 (JE17 is 千葉みなと); JU 蓮田 09 → 10, 久喜 12 → 13; JP 上尾 02 → 09, 桶川 04 → 11, 北本 05 → 12, 鴻巣 06 → 13, 熊谷 10 → 17, 籠原 11 → 18, 深谷 12 → 19;
JW 八街 08 → 09, 成東 10 → 11, 横芝 12 → 13, 八日市場 14 → 15, 旭 16 → 17, 飯岡 17 → 18; JX 上総一ノ宮 14 → 13, 大原 20 → 18, 御宿 22 → 20, 勝浦 23 → 21;
JY 小川町 14 → 13, 寄居 17 → 16, 児玉 20 → 19.

## Placement and what the tests assume

- The platform is on the route's track at the projection of the OSM node (0-23 m for 59 of 60, JU 土呂 157 m: the game's path is that far from the real track).
- 千代田線 (CJ) and 東西線 (TB) run through onto JL / JB tracks and carry those platforms (`THROUGH` in `platform-layouts.ts` and `scripts/lines/through.py` are widened).
- JJ and JF pass the 緩行線 platforms (北松戸 … 北柏, 東船橋); `tests/next-stop-signs.test.mjs` lists them as passes.
- A non-underground stop is not left inside a "tunnel" record of `track-structures.json` (北松戸 and 北小金 had a short road underpass there): the surrounding track is marked 地上.

## Not added

Nothing is left in `not_added`. JJ 三河島 (JJ03) and 南千住 (JJ04) were first held back because the game's JJ track was a 3.8 km chord; p20 redrew 日暮里–北千住 from OSM (`osm-jj-nippori-kitasenju.json`, `reroutes` in `scripts/lines/physical-stops.mjs`; p21 redrew 上野–日暮里 as well, `osm-jj-ueno-nippori.json`, and put 日暮里 on the OSM station end) and added both (島式1面2線 高架駅, ja.wikipedia).

Screenshots (platform view, game in Japanese): `docs/stations/missing-stations/*.webp`, from `scripts/lines/name-boards-browser.mjs`.
