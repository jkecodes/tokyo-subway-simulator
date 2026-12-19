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

### 2026-12-19 follow-up: JS 横浜–戸塚 on the 横須賀線 tracks; JC 信濃町/代々木 removed

Both were open items here. Same script (`realignments`, `additions`, `removals` in
`scripts/lines/physical-stops.mjs`, still idempotent).

- **JS 横浜–戸塚 realigned onto JO**. Per 湘南新宿ライン, "鶴見駅 - 戸塚駅間は東海道本線の旧貨物線(現在は
  横須賀線専用線)を走行する", but the route was drawn on the 東海道線 passenger tracks (up to 1.4 km away).
  The new `realignments` step replaces JS between 横浜 and the point 750 m past 戸塚 where the two
  centrelines meet again (and stay within 0.5 m for 1 km) with the JO (横須賀線) data: path, both
  courses' profile and water, the DEM profile and water in `infrastructure/routes.json`, and the
  structure types in `track-structures.json`. Both ends are matched by projection, so distances carry
  over without a jump. JS 戸塚 (JS10) moves to JO's 戸塚 platform (82 m west); the route grows by
  1,308.6 m (JO's 横浜–戸塚 is 12.03 km, the old JS 10.70 km), and every distance after it moves along.
- **JS 保土ケ谷 (JS12) and 東戸塚 (JS11)** added, copied from JO (0.0 m from the new track). Numbers as
  the station pages give them: 保土ケ谷駅 "横浜駅 (JS 13) - 保土ケ谷駅 (JS 12) - 東戸塚駅 (JS 11)";
  東戸塚駅 "湘南新宿ライン (JS 11)". The existing JS numbering (JS24 大宮 … JS09 大船) already left
  JS12/JS11 free, so nothing was renumbered.
- **Patterns** (`src/services.ts`): the 快速 and 特別快速 pass 保土ケ谷 and 東戸塚. 保土ケ谷駅: "当駅には横須賀線
  専用線路上にのみ旅客ホームがあり、同線路を走行する横須賀線電車および湘南新宿ラインの宇都宮線 - 横須賀線直通
  列車のみが停車し", "湘南新宿ラインの東海道線 - 高崎線系統は全列車が快速運転のため通過する"; 東戸塚駅 says the
  same. 湘南新宿ライン (quoted above) gives the 快速 passing "西大井駅・新川崎駅・保土ケ谷駅・東戸塚駅".
  The local (宇都宮線–横須賀線 普通) calls at both.
- **JC 信濃町 and 代々木 removed** (`removals`). 代々木駅: "急行線を走行する中央線快速や山手貨物線を走行する
  埼京線・湘南新宿ラインおよび特急列車は停車しない"; 中央線快速: "信濃町駅を通過する"; the layout survey
  (`docs/stations/layouts/jr1.csv`) said the same. The 0-platform JC11/JC13 survey rows are dropped
  from jr1.csv. The remaining JC numbers are JC01 東京 … JC04 四ツ谷, JC05 新宿 … JC24 高尾 with no gaps, so
  吉祥寺 JC11 and 武蔵境 JC13 are no longer duplicated and nothing was renumbered (the real numbering
  also has no JC number at 信濃町/代々木, which are JB13/JB11 only).
- **Exits and transfers** (`docs/stations/exits/`, regenerated with `build-exits.mjs`): 代々木's
  in-gate row is now J18 ↔ JB11 (中央線快速 passes on the 急行線) and its 大江戸線 row points to J18 JB11;
  信濃町's JC13 ↔ JB13 row is dropped (one line, nothing to change between); the exits of 代々木 and
  信濃町 no longer list JC11/JC13. The JS platforms that share JO's (西大井 JS16, 新川崎 JS14, 保土ケ谷 JS12,
  東戸塚 JS11) are added to those stations' exit rows. jr2.csv gets JS12/JS11 rows (island 1面2線,
  shared with JO, as JO12/JO11).
- **Audit**: the JC pass list gains 信濃町 and 代々木 (the 急行線 runs past their 緩行線 platforms).
  A new test checks the 横浜 board names 保土ケ谷 southbound, the local's next call is 保土ケ谷 and the
  快速/特別快速's is 戸塚; northbound from 戸塚 the board names 東戸塚 and the 快速 calls next at 横浜;
  the JC 四ツ谷 board names 新宿.
- **Counts in other tests**: `tests/operations.test.mjs` network length 2,096,755.81 → 2,098,064.41 m
  (+1,308.60, the longer JS); `tests/infrastructure.test.mjs` DEM profile knots 16,179 → 16,186 (+7, JO's
  profile points on the new stretch). Stop count unchanged (1,121: +2 JS, −2 JC).
  `src/infrastructure/tunnel-cover.json` regenerated: only the JS northbound 大宮 window moved (+1,308.6 m).
- Not done: `public/data/urban/coverage.json` (an outdoor-street assessment, per route totals) still
  counts the old JS length; no visual check in a browser.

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

## Open items (p18 update)

Done in `claude/p18-missing-stations` (details and sources: [stations/missing-stations.md](stations/missing-stations.md)): 60 stations that no route had
(JB 東船橋; JL 北松戸 馬橋 北小金 南柏 北柏 天王台 (also on CJ); JJ 天王台; JE 二俣新町 新習志野 幕張豊砂 検見川浜 稲毛海岸 千葉みなと; JM 南流山 東所沢;
JF 東千葉 酒々井; JU 土呂 東大宮 白岡 新白岡 東鷲宮 栗橋; JP 宮原 北上尾 北鴻巣 吹上 行田; JW 東千葉 南酒々井 榎戸 日向 松尾 飯倉 干潟;
JX 本千葉 永田 本納 新茂原 八積 東浪見 太東 長者町 三門 浪花; JZ 本千葉 長浦 巌根 青堀 大貫 佐貫町 上総湊 竹岡; JY 毛呂 明覚 竹沢 折原 用土 松久; TB 東船橋),
and the wrong numbers (JJ 東京 → JT01, 品川 → JT03; JE 蘇我 → JE18; JP/JU/JW/JX/JY renumbered so no two stops of a route share a number).

Still open:

- (p20) JJ 三河島 (JJ03) and 南千住 (JJ04) were added after the JJ path between 日暮里 and 北千住 was redrawn from OSM (3.8 km chord → 5.1 km; p21 also redrew 上野–日暮里 and moved 日暮里 onto the real track, +1604 m in all; `docs/stations/osm-jj-nippori-kitasenju.json`; elevations are the old profile stretched, not re-sampled from the DEM).
- JU 土呂 is 157 m from the drawn JU track (the OSM station is on the real track; the game's path is that far off there).
- Routes in the game that are shorter than the real line (JU past 古河, JP past 深谷, JW past 飯岡, JX past 勝浦, JZ past 保田, JY past 児玉) are not extended.
- Not seen in a browser: only seven of the new platforms (see the p18 section of STATUS.md).

- p22: JU／JP 現在通過鶯谷（J06，JK／J 的月台；東北本線列車線沒有鶯谷月台）。
