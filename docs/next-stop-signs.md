# Next-station signs: 駅名標 vs the train's next stop

Owner report (2026-12-19): at 大崎 the next station is really 西大井, but the 湘南新宿ライン board
said 武蔵小杉, as if it were the rapid's next stop. Follow-up: do other lines have the same problem?

## The 大崎 case

It was a data bug, not a display bug. The route `JS` (湘南新宿ライン, shown as 縦断快速線) was built
from the stop list of the 高崎線–東海道線 快速:

大宮 浦和 赤羽 池袋 新宿 渋谷 恵比寿 大崎 **武蔵小杉** 横浜 戸塚 大船

西大井 (JS16) and 新川崎 (JS14) were missing. So:

- the 駅名標 at 大崎 named 武蔵小杉 as the next station (it reads the route's stop list);
- every train on `JS` was an all-stop "各駅停車" that, because those platforms did not exist, ran
  through 西大井 and 新川崎. Its own displays (LCD, PA, HUD) said 武蔵小杉 and the train did stop
  there, so the per-train side was consistent; the stop list itself was wrong.

What the sources say (ja.wikipedia, read 2026-12-19):

- 西大井駅: route line "大崎駅(JS 17) - (旧蛇窪信号場) - 西大井駅 (JS 16) - 武蔵小杉駅 (JS 15)". Stopping:
  "■普通(宇都宮線・横須賀線直通系統)"; passing: "■特別快速・■快速(いずれも東海道・高崎線直通系統)".
- 湘南新宿ライン: the 宇都宮線–横須賀線 trains stop "ホームのある駅に全区間各駅停車"; the 高崎線–東海道線
  trains are called 快速 because "大崎駅 - 戸塚駅間は横須賀線電車と同じ線路上を走り、横須賀線の西大井駅・
  新川崎駅・保土ケ谷駅・東戸塚駅を通過するため"; the 特別快速 "は武蔵小杉駅と横浜駅にのみ停車する" (between
  大崎 and 横浜) and "恵比寿駅を通過する"; "浦和駅に…快速・特別快速(高崎 - 東海道系統)の全列車が停車";
  さいたま新都心 "は貨物線にホームがないため通過する".

So the real 大崎 board names 西大井 (real 駅名標 show the adjacent station on those tracks whatever the
train), and only the 快速/特別快速 go on to 武蔵小杉.

## The rules

- **駅名標 (station name board)**: the physically adjacent platforms of the route on the same tracks,
  in the direction of travel. A platform on other tracks that this route runs past (e.g. 目黒 on the
  山手貨物線) is not adjacent. Code: `nameBoardNeighbours` in `src/next-stop.ts`, used by
  `src/scene/signs.ts`.
- **Per train** (departure board type/destination, in-car LCD, PA, HUD "次は", boarding dialogs):
  the train's next call. All read `Simulation.calls`/`target`, built from the service's stop list,
  and that is the same list the simulated train berths at.
- A route's stop list is its physical platforms. Services that pass platforms are stopping patterns
  in `src/services.ts` (free runs) or the bundled timetables, never a shorter stop list.

## Fixes

Data (`scripts/lines/physical-stops.mjs`, idempotent; rewrites `public/data/rail.json`,
`courses.json`, `infrastructure/routes.json` and renumbers `docs/stations/coverage.csv`). Each new
stop is copied from a route that already stops there on the same tracks and projected onto this
route (all within 1.1 m); the track is levelled through the new platform like every other station.

| Route | Added | Evidence |
|---|---|---|
| JS 湘南新宿ライン | 西大井 (JS16) between 大崎 and 武蔵小杉; 新川崎 (JS14) between 武蔵小杉 and 横浜 | 西大井駅, 湘南新宿ライン (quotes above); JO already stops at both on the same tracks |
| JJ 常磐線快速 | 新橋 (shown as JT02) between 品川 and 東京 | 上野東京ライン: "上野駅 - 品川駅間は東京駅・新橋駅に停車する(特急列車は新橋駅を通過)" |
| JF 総武快速・成田線 | 稲毛 (JF27) between 津田沼 and 千葉 | 総武快速線: "1981年10月1日のダイヤ改正より稲毛駅に快速が停車することとなった" |
| JF | 都賀 (JF30), 四街道 (JF31), 物井 (JF32) between 千葉 and 佐倉 | 総武本線 has one pair of tracks there; JW already stops at all three; 総武快速線 notes that only the 通勤快速 passes 東千葉・物井 |

Services: `JS` gets the 高崎線–東海道線 快速 (passes 西大井, 新川崎) and 特別快速 (also passes 恵比寿),
both directions. The default local is the 宇都宮線–横須賀線 普通. Added "特別快速 / Special Rapid"
to the service names (i18n, zh-Hant, board).

At 大崎 now: board 恵比寿 ← 大崎 → 西大井; local next 西大井; 快速 and 特別快速 next 武蔵小杉. Southbound
from 武蔵小杉 the board names 西大井 and the 快速's next call is 大崎.

## Audit (`tests/next-stop-signs.test.mjs`)

1. **Physical adjacency**: for every route, any other route's station within 15 m of its track and
   between two of its stops (and not part of the same interchange, i.e. over 300 m from both) must be
   listed as a platform these tracks run past without a platform (the `passes` table, each checked:
   山手貨物線, 東北貨物線, 中央急行線, 総武快速線, 常磐快速線, 上野東京ライン, Tokaido/Yokosuka tracks
   through Keihin-Tohoku-only stations, 三田線 beside 二重橋前).
   Before: **7 missing platforms** (JS 西大井, JS 新川崎, JJ 新橋, JF 稲毛, JF 都賀, JF 四街道,
   JF 物井). After: **0**. The test also fails if a pass entry goes stale.
2. **Board sides**: on all 62 routes × 2 directions every course lists every route stop in travel
   order, and each board's sides are the route neighbours (2,242 boards).
3. **Per-train displays**: every free pattern at every stop and every bundled timetable/pattern trip
   from each of its calls (6,820 boardable patterns, 323 of them skipping stops): Simulation calls,
   HUD target, destination, boarding-dialog "次は", LCD next stop and skipped flags, departure PA
   next station and skipped count. Before: 6,764 patterns, **0 mismatches**. After: **0 mismatches**.
   Per-train displays were already consistent with the simulated stops; the faults were in the data.
4. **Berthing**: each distinct stop-skipping pattern (free and timetable) is run to the end in ride
   mode; the train berths at exactly its calls and passes every other platform.

## Open items (not fixed)

- **JS 横浜–戸塚 alignment**: the route is drawn on the Tokaido passenger tracks (about 180 m from
  the 横須賀線 保土ケ谷 platform). Per 湘南新宿ライン, "鶴見駅 - 戸塚駅間は東海道本線の旧貨物線(現在は横須賀線
  専用線)を走行する", and Tokaido trains change tracks only south of 戸塚. So the real 横浜 board names
  保土ケ谷 (JS12), then 東戸塚 (JS11). Fixing it means redrawing about 9 km of JS geometry and every
  distance-keyed record after it; then add 保土ケ谷 and 東戸塚 as stops, passed by the 快速/特別快速.
- **JC 信濃町 (shown JC13) and 代々木 (shown JC11)** are stops of 中央線快速 in the data, but the rapid
  (急行線) tracks have no platforms there (中央線快速: "信濃町駅を通過する", "代々木駅を通過する"; the repo's
  own `docs/stations/layouts/jr1.csv` rows say so too). The removal is ready in
  `scripts/lines/physical-stops.mjs` (`removals`), but `docs/stations/exits/transfers.csv` rows 188
  and 220 name JC11 代々木 and JC13 信濃町, and that folder was out of scope here. Needs those rows
  changed first. Their codes also collide with 吉祥寺 JC11 and 武蔵境 JC13.
- **Stations absent from all game data** (no coordinates to copy; the route's own station numbers
  skip them, names unverified unless stated): JB 東船橋 (JB32, also TB); JL 6 stations between 松戸
  and 取手 (also CJ); JJ 三河島, 南千住, 天王台 (rapid platforms, to confirm); JF 東千葉 (JF29),
  酒々井 (JF34); JE 5 between 市川塩浜 and 蘇我; JM 2; JU 6 north of 大宮; JP 5 north of 大宮 (its numbers are unreliable, see below); JW 6; JX 12; JZ 8;
  JY 7. These need surveyed coordinates (N02 or OSM) and a rebuild with `scripts/lines/build_lines.py`.
- **Wrong station numbers on boards**: JJ 品川 JJ03, 東京 and 上野 both JJ01; JP 上野–さいたま新都心
  numbered JP02–JP06, colliding with 上尾–鴻巣. Real numbers not confirmed here.
- Not seen in a browser: the new platforms and boards are verified by tests only.
