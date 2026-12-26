# Dev-only QA spawn (`?qa-spawn=<id>`)

For screenshot QA (Playwright under SwiftShader) that cannot reliably walk up platform stairs.
On the **Vite dev server only**, `?qa-spawn=<id>` starts the game at a named place. In a production
build (`npm run build`, `npm start`, the deployed Worker) the parameter does nothing: `main.ts` and
`Game.qaSpawn` reach `src/dev/` only inside `if(import.meta.env.DEV){…}`, Vite replaces that with
`false`, and the dev modules are not in the bundle.

## How to use

```
npm run dev
```

The dev server listens on `http://127.0.0.1:5287/` (`scripts/dev.mjs`, `PORT` overrides it). Open
`http://127.0.0.1:5287/?qa-spawn=<id>`. The game loads, starts the trip by itself and runs the
spawn's steps. A magenta line at the bottom left (`#qa-spawn-tag`, also `data-qa-spawn` /
`data-state` attributes) and the browser console (`[qa-spawn] …`) show the id and its state:
`starting`, the step in progress, `ready`, or `STOPPED at <step>: <reason>`. Wait for `ready`
(`document.querySelector('#qa-spawn-tag').dataset.state.startsWith('ready')`) before the screenshot;
ride spawns take a few seconds of walking, Busta 4F two 4-second lift rides (see *Pace, pauses and expected
waits* below for the slow frame rate of SwiftShader). After `ready` the game is
ordinary play: walk, look, tap, take the train.

An unknown id does nothing (the map opens as usual; the console lists the known ids).

### Pace, pauses and expected waits (p52)

- **Walking is paced by wall time, not by frames.** Each step is the same small move a key makes (0.12 m in
  the station area and on the platform, 0.3 m on a guided walk), but within one drawn frame the runner goes on
  step after step until about 24 ms have passed (`drive` in `src/dev/qa-walk.ts`), then lets the game draw.
  Before p52 it made one batch of 10 steps per frame, so under SwiftShader (QA's Chromium, often about one frame
  a second) a long exit walk took minutes: `ikebukuro-exit-14` needed 374 frames headless (125 m in the station
  area), now about 30, most of them waits for data. Waits that need game time (a lift cabin, a step a tap has
  to unblock) still give up the frame every time, so the game clock moves them as in play.
- **A pause the game makes by itself after a frame hitch is resumed.** `Game.frame` pauses when one frame takes
  over 2 s (a big scene being built under SwiftShader, or the tab coming back from the background). Before p52
  the runner waited through that pause for ever, so the spawn sat at its step (`exit-walk …`) with the pause
  layer up: the likely cause of p48 QA's `ikebukuro-exit-14` stuck at 12/270 m for 300 s (not reproduced in a
  browser: 未實測). Now the runner resumes such a pause (`resumeAfterHitch`, dev server only) and logs
  `resumed after a frame hitch` in the console. A pause the player makes (Esc, the pause button) is not resumed:
  the tag adds `game paused: resume to go on` until the game runs again.
- **After `ready` the runner settles for a moment (p53).** Gemini QA (real Chrome) saw the game's own hitch pause
  (一時停止) come up on the frame right after `ready` for `ikebukuro-exit-14`, `shinagawa-takanawa-stair-top`,
  `shinagawa-mid`, `ginza-board-door`, `ginza-fare-g09-g08`, `ginza-c4` and `ginza-free-paid`: the first frames after a
  spawn draw the scene it built, one took over 2 s, and the runner had already stopped, so nothing resumed it and the
  pause layer covered the screenshot. Now, after `ready`, the runner keeps resuming that pause only (the same
  `resumeAfterHitch` hook: `Game.hitchPaused`, set by `Game.frame` and cleared by any other pause) until 90 frames in a
  row have run, each under 2 s, or 10 s have passed (`QA_SETTLE` in `src/dev/qa-runner.ts`). A pause the player makes
  (Esc, the pause button, the map) is never resumed: it ends the settle window at once. The tag then sets
  `data-settled` to `settled`, `paused` (the player paused) or `timeout`; for a clean screenshot wait for
  `document.querySelector('#qa-spawn-tag').dataset.settled==='settled'`. Dev server only (the runner is imported under
  `import.meta.env.DEV`); in a browser 未實測.
- **The tag shows progress.** While a step walks, the tag (and `data-progress`) adds how far it has come:
  `<n> m walked` in the station area, `<distance>/<length> m` on a guided walk, `on the street` once out. A
  number that grows means the spawn is moving, however slowly frames come.
- **Expected waits.** Commerce spawns: ready as soon as the game is up (Busta 3F/4F add one or two 4 s lift
  rides of game time). Platform spawns (のりば, speed board, reader): a few frames. Exit spawns through the station
  area (`ikebukuro-exit-14`, `ikebukuro-exit-37`, `ueno-exit-8`, `ueno-exit-5b`, `otemachi-*`, `ginza-*`) wait
  mostly for data: the station complex (up to 40 s), then the exit's street map data at the top (up to 40 s;
  without it the spawn ends `ready (at the exit top; street data still loading …)`). The two Ikebukuro exits
  have the longest walks (about 120 m in the area) and the densest street data, so give them the longest wait;
  allowing 90 s for them under SwiftShader should be ample, but that figure is an estimate, not measured in a
  browser (未實測).

### To the gate: the 0 key (p54)

Gemini QA (real Chrome) played `ginza-fare-g09-g08` through to the 新橋 (G08) platform with `IC G09 → G08` held, but its
automation did not find the way up the 新橋 platform stair to the reader, so the receipt `IC −¥178 · 残額 ¥822` was never
seen. On the **dev server only**, the **0 key** (the main-row `0`, `KeyboardEvent.code` `Digit0`; not the numpad) now walks
the player there:

- **Where it works:** on foot inside the gates, on a platform (anywhere along it), on the platform stair, or anywhere on the
  paid side of a free-walk station area. Not with the 券売機 / practice-fare panel open (close it first), not outside the
  gates (it stops with `STOPPED at to-gate: outside the gates: tap in first`: it never taps in), not on a train.
- **What it does:** with the same drivers and collision as the spawns (`src/dev/qa-walk.ts`, `src/dev/qa-area.ts`): across
  to a lane 0.6 m from the track edge, along the platform past any bench or stair to 1.2 m short of the platform stair's
  foot, across onto the stair's centre line, up the stair (at a free-walk station the area takes over at the top), then
  along the paid side of the area (through any doorway pair on the way) to **2.3 m before the gate of the line just ridden,
  in a lane, facing it**. It stops there **without tapping**. Where a stop has no free-walk area, it stops 2.3 m short of
  the platform scene's reader, facing up the concourse.
- **Then QA:** W (one or two steps, to the reader: the HUD offers the tap), **X** taps, **W** walks through. At 新橋 after the
  G09 → G08 practice ride the foot panel then reads `IC −¥178 · 残額 ¥822` (cash stays ¥1,000).
- **Tag:** the same magenta `#qa-spawn-tag` as the spawns, with `data-qa-spawn="to-gate"`. `data-state` goes `starting`,
  `to-gate …`, then `ready (G gate 2.3 m ahead (B1), not tapped: W up to the reader, X taps, W through)` or
  `STOPPED at to-gate: <reason>`; `data-progress` shows the metres walked in the area; `data-settled` is cleared when it starts and
  set (`settled` / `paused` / `timeout`) after `ready`, as for a spawn. Wait for
  `document.querySelector('#qa-spawn-tag').dataset.qaSpawn==='to-gate'&&dataset.state.startsWith('ready')`. A second 0 while
  it walks does nothing.
- **What it may not do:** it only walks (W-sized steps through `RailWorld.walkPlatform` / `walkPlatformAxis`) and turns the
  camera. It never taps, tops up, writes a fare, a paid flag or a permit, and never presses J (`tests/qa-spawn.test.mjs`
  checks the dev sources for that). The key and the dev module are inside `if(import.meta.env.DEV){…}` in `Game.key`
  (`src/game.ts`): a production build has neither (`npm run build`, then `grep -rl "qa-spawn\|to-gate\|runQaToGate" dist`
  finds nothing).
- **Headless:** `tests/qa-spawn-run.test.mjs` (`p54 to-gate …`) plays the fare journey in node, gets off at 新橋 at the
  door farthest from the stair (past the stair's top, so the helper has to walk round the stair), presses the helper, and
  checks: in the 新橋 area, 2.3 m before the G gate in a lane, facing it, still inside the gates, not tapped, IC G09 → G08
  held, IC ¥1,000 and cash ¥1,000, no gate crossed; again from the stair-top landing; then W, X, W: IC ¥822, cash ¥1,000; and
  that outside the gates it refuses. In a browser 未實測.
- **新橋 without the key (p56, from the game's own layout, headless):** the plain player route after a 銀座 → 新橋 ride
  (G09 → G08, 渋谷 direction; the platform HUD reads `新橋 · ホーム · 1番線`). The platform and its one stair are the
  game's per-direction model (schematic: `stationStairSpec` puts the stair foot 9.5 m behind the platform's centre; the
  real 新橋 layout is not surveyed).
  1. **Platform → stair foot.** The stair stands about 3.8 m in from the track edge, its foot facing the rear of the
     train (the 銀座 end) and climbing toward the train's front (the 虎ノ門 / 渋谷 end). The HUD hint
     `階段入口：↑x m · →y m （進行方向基準）` points to the foot (↑ = toward the train's front; → here = away from the track). From a
     door behind the foot (toward 銀座) walk forward along the track edge, then step across to the foot; from a door ahead
     of it (between the foot and the 虎ノ門 end) walk back along the track edge past the stair's side first, then step
     across behind the foot and turn round to face up it (walking at the stair from its side or its top end is blocked).
     From the door nearest the stair this is about 2.5 m along and 3.6 m across.
  2. **Stair (W).** HUD `新橋 · ホーム階段 · 1番線`; about 7.6 m of stair (W, no other key). At its top the free-walk area
     takes over: HUD `新橋駅 B1 改札内（青山線）` (the game shows its own fictional line names: 銀座線 is 「青山線」 on screen).
  3. **To the gate.** No doorway, no other floor: the 銀座線 gate is on the same floor (B1), a little to the right of
     straight ahead as you come off the stair (about 25°), about 10 m off. Walk about 10 m to the lane (2.3 m short of the
     gate line), then about 1.8 m more (W) to the reader: the hint reads `入出場とも IC タッチ（X）が必要`.
  4. **X, then W** through the lane. Foot panel: `IC −¥178 · 残額 ¥822` (cash stays ¥1,000); HUD `新橋駅 B1 改札外`.
  `tests/qa-spawn-run.test.mjs` (`the G09 → G08 fare journey in node …`) walks exactly this, keys only (no 0 key): off at
  新橋, along the platform to the stair foot, W up the stair, on to the reader, X, W, IC ¥822. In a browser 未實測.

## What a spawn may and may not do

Every spawn starts from an entry normal play already has, then calls the same functions a key or
click calls. Collision, gate lanes and the fare wallet are untouched.

- **commerce** entries are the *commerce landing* (`Game.open(landing)` → `RailWorld.enterCommerce`):
  the stair top on the unpaid side of a gate end, exactly as when a player walks out of a public
  passage at another station's gate. No ride admission is created (Game.open calls
  `virtualWallet.scenarioRide()` only without a landing). Then `beginCommerce()` (the walk into the
  site), `usePublicLink()` from the link's own threshold for lifts and stairs (the lift still takes
  its 4 s), and a `stand` that places the commerce walker on a point of the same public floor
  (`canStand`). Commerce floors are entirely outside the gates.
- **ride** entries are the map's "ride" start at the station (the on-board scenario admission every
  map ride gets). `alight` is `getOff()` (the G key) at the open door nearest the platform stair. The
  platform walker then moves only through `walkPlatform` (same collision as WASD). `tap-out` taps with
  `Walker.tap()` at the reader and walks through; the crossing is the normal one
  (`RailWorld.crossGate` → wallet) and a refusal stops the spawn on the paid side. Exits are
  `beginComplex({kind:'exit'})` / `beginShibuya({kind:'exit'})` from where a player may start them,
  walked with the same move/tap, then `toStreet()` once the street data has loaded.
- No spawn sets a paid flag, permit, ticket or position past a gate; `tests/qa-spawn.test.mjs`
  checks the source for that and drives the step functions against a real `Walker` and `GuidedWalk`
  with a gate that refuses.
- Camera only: `stand` sets the commerce walker's heading, `stair-landing` / `platform-end` / `reader`
  turn the platform camera, and `exit-walk … prop` / `face:'shops'` set the guided or street view's
  `look` (the same value mouse-look changes). None of these moves a walker past anything.

## Headless run of every spawn (`tests/qa-spawn-run.test.mjs`)

Every id in the table is run to its final state in Node by the real runner (`runQaSpawn`) and drivers,
against a stand-in for `RailWorld` that builds what the game builds for those steps: the platform
`Walker` with the station's own fitting footprints (the clearance-audit capture of `Station`), the real
`ComplexControl` (complex, exit orientation, street model and shops from `public/data`), `ShibuyaTrip`
with the Shibuya street pack, `CommerceWalk` and the public links (lift time included), and
`crossGate` with both fare wallets. Each spawn must reach `ready` and its final state is checked:
commerce floor and point, paid landing at u 3.6, unpaid at the reader, exit walk distance / stair
foot / exit top (and `toStreet()` accepted from it) / on the street, prop in front and faced, shop sign
faced, platform end reached with the speed board ahead and no station part in the sight line.
Not modelled: the train simulation (the train is taken as berthed with its doors open) and drawing.
With the pre-#11 driver (6 cm slack at the end of a walk) this test stops `shibuya-exit-a6b` with the
same `toStreet refused` that p43 QA saw in the browser.

## Spawn ids

| id | place | entry → steps | what it shows | URL |
|---|---|---|---|---|
| `shinjuku-west-detour` | 新宿 西口地下広場 仮設通路 | commerce landing M M08 (shinjuku-west) → enter-commerce → stand | 2026-12-19 works detour: the 仮設通路 mark ahead, the 工事中 mark of the closed JR-side passage nearby; try walking into the closed area. | <http://127.0.0.1:5287/?qa-spawn=shinjuku-west-detour> |
| `busta-2f` | バスタ新宿 2F（新南改札側デッキ） | commerce landing J J17 (takashimaya-deck) → enter-commerce → stand | Busta 2F pedestrian plaza on the New South deck, facing lift D. | <http://127.0.0.1:5287/?qa-spawn=busta-2f> |
| `busta-3f` | バスタ新宿 3F 到着階 | commerce landing J J17 (takashimaya-deck) → enter-commerce → stand → link busta-lift-d-2-3:out → stand | Busta 3F arrivals, reached by lift D from 2F, facing the tourist information centre. | <http://127.0.0.1:5287/?qa-spawn=busta-3f> |
| `busta-4f` | バスタ新宿 4F 出発階 | commerce landing J J17 (takashimaya-deck) → enter-commerce → stand → link busta-lift-d-2-3:out → stand → link busta-lift-d-3-4:out → stand | Busta 4F departures, reached by lift D 2F→3F→4F, facing the departure concourse. | <http://127.0.0.1:5287/?qa-spawn=busta-4f> |
| `keio-mall-exit3` | 京王モール 3番出入口（甲州街道方面） | commerce landing J J17 (shinjuku-west) → enter-commerce → link shinjuku-west-mall-stair:out → stand | Foot of the Keio Mall exit 3 stair, facing up toward Koshu-kaido; walk up for the sidewalk and the Busta deck link. | <http://127.0.0.1:5287/?qa-spawn=keio-mall-exit3> |
| `isetan-b3` | 伊勢丹 本館B1・B3連絡口 | commerce landing M M09 (subnade) → enter-commerce → link subnade-isetan-b3:out → stand | Isetan B3 connection from the Metro Promenade (Subnade site), facing into the B3 passage. | <http://127.0.0.1:5287/?qa-spawn=isetan-b3> |
| `commerce-minimap` | 新宿サブナード B1（商業施設ミニマップ） | commerce landing M M09 (subnade) → enter-commerce → stand | Subnade shopping floor; the commerce mini-map is the corner inset (Settings → POV map must be on, the default). | <http://127.0.0.1:5287/?qa-spawn=commerce-minimap> |
| `tokyo-north-marunouchi` | 東京 1F 北自由通路（丸の内北口側） | commerce landing J J01 (tokyo-north-free-1f) → enter-commerce → stand | Outside the 丸の内北口 gate, facing east along the free passage. | <http://127.0.0.1:5287/?qa-spawn=tokyo-north-marunouchi> |
| `tokyo-north-yaesu` | 東京 1F 北自由通路（八重洲北口側） | commerce landing JK JK26 (tokyo-north-free-1f) → enter-commerce → stand | Outside the 八重洲北口 gate, facing west along the free passage. | <http://127.0.0.1:5287/?qa-spawn=tokyo-north-yaesu> |
| `shinagawa-takanawa` | 品川 2F 東西自由通路（高輪口側） | commerce landing J J25 (shinagawa-east-west-2f) → enter-commerce → stand | West (高輪口) end of the free passage, facing east toward the JR gates. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-takanawa> |
| `shinagawa-konan` | 品川 2F 東西自由通路（港南口側） | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → stand | East (港南口) end of the free passage, on the 港南口 deck at the main stair head (p48), facing west toward the Shinkansen and JR gates. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan> |
| `shinjuku-yamanote-noriba-14` | 新宿 山手線 14番線（渋谷・品川方面）階段上 | ride J J17 dir +1 → alight → stair-landing | Paid side at the top of the J platform stair (next stop 代々木), facing down the stair: back face of the transfer board, "14番線　のりば". Walk forward (W) to go down to the platform. | <http://127.0.0.1:5287/?qa-spawn=shinjuku-yamanote-noriba-14> |
| `shinjuku-yamanote-noriba-15` | 新宿 山手線 15番線（池袋・上野方面）階段上 | ride J J17 dir -1 → alight → stair-landing | Paid side at the top of the J platform stair (next stop 新大久保), facing down the stair: "15番線　のりば". | <http://127.0.0.1:5287/?qa-spawn=shinjuku-yamanote-noriba-15> |
| `ikebukuro-exit-14` | 池袋 出口14（西側） | ride J J13 dir +1 → alight → tap-out → exit-walk 14 | Ikebukuro J: off the train, out through the gate (tap), the exit 14 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ikebukuro-exit-14> |
| `ikebukuro-exit-37` | 池袋 出口37（東側） | ride J J13 dir +1 → alight → tap-out → exit-walk 37 | Ikebukuro J: off the train, out through the gate (tap), the exit 37 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ikebukuro-exit-37> |
| `ueno-exit-8` | 上野 出口8 | ride G G16 dir +1 → alight → tap-out → exit-walk 8 | Ueno G: off the train, out through the gate (tap), the exit 8 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-8> |
| `ueno-exit-5b` | 上野 出口5b | ride G G16 dir +1 → alight → tap-out → exit-walk 5b | Ueno G: off the train, out through the gate (tap), the exit 5b corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-5b> |
| `shibuya-exit-a6b` | 渋谷 出口A6b（道玄坂改札・スクランブル交差点側） | ride Z Z01 dir +1 → alight → shibuya-exit A6b | Shibuya second exit: Hanzomon B3 platform, through the 道玄坂 gate (tap), up A6b, then the street. | <http://127.0.0.1:5287/?qa-spawn=shibuya-exit-a6b> |
| `ginza-a9-corridor` | 銀座 A9 方面通路（駅構内道具） | ride G G09 dir +1 → alight → tap-out → exit-walk A9 | Ginza G: out through the gate (tap), stopped part-way along the guided corridor toward A9 (posters, AED, hydrant box, gate display). | <http://127.0.0.1:5287/?qa-spawn=ginza-a9-corridor> |
| `ginza-a10-street` | 銀座 出口A10 地上（店舗の正面） | ride G G09 dir +1 → alight → tap-out → exit-walk A10 (street, face shops) | Ginza G: out through the gate (tap), up exit A10 to the street, then along the street walk (as W does) to where it passes nearest a shopfront sign, facing it. | <http://127.0.0.1:5287/?qa-spawn=ginza-a10-street> |
| `shinjuku-west-temporary-sign` | 新宿 西口 仮設通路の標示の手前 | commerce landing M M08 (shinjuku-west) → enter-commerce → stand | 3 m short of the 仮設通路 place mark on the temporary passage, facing it (the HUD place name reads the mark). | <http://127.0.0.1:5287/?qa-spawn=shinjuku-west-temporary-sign> |
| `shinjuku-west-works-sign` | 新宿 西口 工事中（JR側通路閉鎖）の標示の手前 | commerce landing M M08 (shinjuku-west) → enter-commerce → stand | 3 m north of the 工事中 place mark at the plaza edge, facing it and the closed JR-side passage beyond (the HUD place name reads the mark). | <http://127.0.0.1:5287/?qa-spawn=shinjuku-west-works-sign> |
| `shinjuku-west-closed-edge` | 新宿 西口 閉鎖区域の縁（仮設通路から） | commerce landing M M08 (shinjuku-west) → enter-commerce → stand | On the temporary passage, 3 m from the west edge of the closed works area, facing into it: walk forward (W) to check it cannot be entered. | <http://127.0.0.1:5287/?qa-spawn=shinjuku-west-closed-edge> |
| `tokyo-north-mid` | 東京 1F 北自由通路（中間） | commerce landing J J01 (tokyo-north-free-1f) → enter-commerce → stand | Halfway along the free passage, outside the gates, facing east toward 八重洲北口. | <http://127.0.0.1:5287/?qa-spawn=tokyo-north-mid> |
| `shinagawa-mid` | 品川 2F 東西自由通路（中間） | commerce landing J J25 (shinagawa-east-west-2f) → enter-commerce → stand | Halfway along the free passage, outside the gates, facing east toward 港南口. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-mid> |
| `ginza-c4` | 銀座 出口C4 階段下 | ride G G09 dir +1 → alight → tap-out → exit-walk C4 (stair-foot) | Ginza G: out through the gate (tap), along the corridor to 1.2 m short of the exit C4 stair, facing up it. | <http://127.0.0.1:5287/?qa-spawn=ginza-c4> |
| `ginza-c4-top` | 銀座 出口C4 階段上（地上に出る前） | ride G G09 dir +1 → alight → tap-out → exit-walk C4 (top) | Ginza G: out through the gate (tap), up the exit C4 stair to its top; press F for the street. | <http://127.0.0.1:5287/?qa-spawn=ginza-c4-top> |
| `otemachi-d3` | 大手町 出口D3 階段下（三田線） | ride I I09 dir +1 → alight → tap-out → exit-walk D3 (stair-foot) | Otemachi I: out through the gate (tap), along the corridor to 1.2 m short of the exit D3 stair, facing up it. | <http://127.0.0.1:5287/?qa-spawn=otemachi-d3> |
| `otemachi-d3-top` | 大手町 出口D3 階段上（三田線） | ride I I09 dir +1 → alight → tap-out → exit-walk D3 (top) | Otemachi I: out through the gate (tap), up the exit D3 stair to its top; press F for the street. | <http://127.0.0.1:5287/?qa-spawn=otemachi-d3-top> |
| `ginza-gate-props` | 銀座 改札外 AED（A9 方面通路の始め） | ride G G09 dir +1 → alight → tap-out → exit-walk A9 (prop concourse-aed) | Ginza G: up into the station area, out through the 銀座線 中央改札 gate (tap), on toward A9, stopped about 2.5 m from the AED cabinet just past the gate, facing it. The gate's departure displays hang on the walls before and past the gate line (within 12 m). | <http://127.0.0.1:5287/?qa-spawn=ginza-gate-props> |
| `speed-board` | 秋葉原 山手線ホーム端（速度制限標識） | ride J J03 dir +1 → alight → platform-end (front, 0.8 m in) | Akihabara J platform (next stop 御徒町): walked to the front end of the platform, 0.8 m in from the edge, facing along the track; the 55 km/h trackside speed board stands about 18 m ahead, left of the track. Wait for the train to leave. | <http://127.0.0.1:5287/?qa-spawn=speed-board> |
| `ginza-free-paid` | 銀座 改札内（自由歩行の駅構内） | ride G G09 dir +1 → alight → area-enter concourse | p50 free-walk station area: up the platform stair into the area, on the stair-top landing inside the gates, facing along the way into the paid concourse (p53: down the landing toward its doorway to the 中央改札 paid concourse; before, it faced a slanted wall 1.3 m off). p57: that doorway (about 9.6 m ahead) was a dark closed door panel under a 「青山線 のりかえ」 sign, read as a black hole; it now opens onto a lit vestibule that turns left, with a wall sign 「← 青山線 改札方面」, and the sign over it reads 「青山線 改札方面」 (the doorway pair is schematic: walking in arrives by the 中央改札 paid concourse, 128 m off). Walk anywhere with WASD. | <http://127.0.0.1:5287/?qa-spawn=ginza-free-paid> |
| `ginza-free-m` | 銀座 丸ノ内線 改札内 改札の手前（自由歩行） | ride M M16 dir +1 → alight → area-enter gate | p53: off a 丸ノ内線 train, up its platform stair into the area, along the 丸ノ内線 paid side (through its doorway pair) to 2.3 m before the 丸ノ内線's own gate, in a lane, facing it, not tapped. X taps, W walks through to the 丸ノ内線 unpaid concourse. | <http://127.0.0.1:5287/?qa-spawn=ginza-free-m> |
| `ginza-free-h` | 銀座 日比谷線 改札内 改札の手前（B2 中二階経由） | ride H H09 dir +1 → alight → area-enter gate | p53: off a 日比谷線 train, up its platform stair to the 日比谷線 paid mezzanine on B2 (schematic), along it and through its doorway up to the 中央改札 paid concourse (B1), then to 2.3 m before the 日比谷線's own gate, in a lane, facing it, not tapped. | <http://127.0.0.1:5287/?qa-spawn=ginza-free-h> |
| `ginza-free-h-mezzanine` | 銀座 日比谷線 B2 中二階（模式） | ride H H09 dir +1 → alight → area-enter mezzanine | p53: up the 日比谷線 platform stair onto its B2 paid mezzanine (schematic), along it to 2.5 m short of its doorway up to the 中央改札 paid concourse, facing it. W into the doorway arrives on B1. | <http://127.0.0.1:5287/?qa-spawn=ginza-free-h-mezzanine> |
| `ginza-h-platform` | 銀座 日比谷線 北千住方面ホーム 階段下（B2 中二階へ） | ride H H09 dir +1 → alight → stair-foot | p56: off a 北千住-bound 日比谷線 train, on the platform inside the gates, 1.2 m short of the platform stair's foot, in line with it, facing up it. W climbs to the B2 mezzanine (schematic), then the route in *日比谷線 at 銀座: platform to gate (p56)* below. | <http://127.0.0.1:5287/?qa-spawn=ginza-h-platform> |
| `ginza-h-platform-nakameguro` | 銀座 日比谷線 中目黒方面ホーム 階段下（B2 中二階へ） | ride H H09 dir −1 → alight → stair-foot | p56: the same from the 中目黒-bound platform. | <http://127.0.0.1:5287/?qa-spawn=ginza-h-platform-nakameguro> |
| `ginza-free-concourse` | 銀座 改札外（自由歩行の駅構内） | ride G G09 dir +1 → alight → area-enter exits | Up into the area, through the 銀座線 gate (tap), on its unpaid concourse facing the exit corridors and their boards. Every exit can be walked to; up an exit stair goes out onto its street. | <http://127.0.0.1:5287/?qa-spawn=ginza-free-concourse> |
| `ginza-exit-b10` | 銀座 日比谷線 改札外 → 出口B10 地上（通路を全部歩く） | ride H H09 dir +1 → alight → tap-out → exit-walk B10 street | p61: out through the 日比谷線 gate, the whole exit B10 corridor with the real collision and doorways, up its stair, then the street. | <http://127.0.0.1:5287/?qa-spawn=ginza-exit-b10> |
| `ueno-free-concourse` | 上野 改札外（自由歩行の駅構内・銀座線） | ride G G16 dir +1 → alight → area-enter exits | p60: up into the area, through the 銀座線 gate (tap), on its unpaid concourse facing the exit corridors. No pavement, road or building of the street may show below the ceiling. | <http://127.0.0.1:5287/?qa-spawn=ueno-free-concourse> |
| `ueno-exit-6` | 上野 出口6 階段下（自由歩行の駅構内） | ride G G16 dir +1 → alight → tap-out → exit-walk 6 stair-foot | p62: up into the area, out through the 銀座線 gate (tap), along the unpaid corridors to 1.2 m short of the exit 6 stair's foot, facing up it (camera yaw 23°). W climbs 7.2 m to the street. Nothing may hang across the stair's open mouth. Walk: *上野 exits 6 / 7 and 銀座 B8 / C1 / C2 / C6 / B10 (p62)*. | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-6> |
| `ueno-exit-7` | 上野 出口7 階段下（自由歩行の駅構内） | ride G G16 dir +1 → alight → tap-out → exit-walk 7 stair-foot | p62: the same for exit 7 (facing up its stair, camera yaw 153°). | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-7> |
| `otemachi-free-concourse` | 大手町 改札外（自由歩行の駅構内・三田線） | ride I I09 dir +1 → alight → area-enter exits | Up into the area, through the 三田線 gate (tap), on its unpaid concourse; the other lines' gates are along the unpaid corridors. | <http://127.0.0.1:5287/?qa-spawn=otemachi-free-concourse> |
| `ginza-fare-g09-g08` | 銀座 新橋方面 改札外（IC 運賃確認用） | ride G G09 dir -1 → alight → tap-out → reader | Ginza G (direction 新橋): off the train, out through the gate (tap), back at the reader on the unpaid side. Practice wallet as the game starts it: cash ¥2,000, IC ¥0. Top up ¥1,000 at the ticket machine, tap in, take the next train to 新橋 (G08), tap out there: IC −¥178, balance ¥822. | <http://127.0.0.1:5287/?qa-spawn=ginza-fare-g09-g08> |
| `ginza-board-door` | 銀座 新橋方面ホーム 乗車口の前（乗車確認用） | ride G G09 dir -1 → alight → board-door 0.4 m | On the G09 platform inside the gates (the map ride's admission, no fare), at the door nearest the stair 0.4 m from the edge, facing the track. The platform hint says what boarding needs; 「ここで乗車できます（G）」 means G boards now. Otherwise J brings the next train, G once its doors open. | <http://127.0.0.1:5287/?qa-spawn=ginza-board-door> |
| `shinagawa-takanawa-street` | 品川 高輪口 1F（国道15号 歩道・駅前） | commerce landing J J25 (shinagawa-east-west-2f) → enter-commerce → link shinagawa-takanawa-stair-west-top:out → link shinagawa-takanawa-stair-west-foot:out → stand | Takanawa Exit street level: from the 2F passage down the Route 15 side stairs to the forecourt, facing the station (2F hall overhead, stairs and lift to the right). | <http://127.0.0.1:5287/?qa-spawn=shinagawa-takanawa-street> |
| `shinagawa-konan-deck` | 品川 港南口 2F デッキ | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → stand | On the open Konan Exit deck past the East Building, facing north along the deck spine toward the NTT DATA Shinagawa Building annex (main stair down on the right). | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan-deck> |
| `shinagawa-konan-street` | 品川 港南口 1F（駅前広場・バスのりば） | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → link shinagawa-konan-stair-top:out → link shinagawa-konan-stair-foot:out → stand | Konan Exit street level: down the main stair from the 2F deck to the bus island, facing back west to the station, the deck and the stair. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan-street> |
| `shinagawa-takanawa-stair-top` | 品川 高輪口 階段上（2F → 1F 国道15号側） | commerce landing J J25 (shinagawa-east-west-2f) → enter-commerce → stand (offers `shinagawa-takanawa-stair-west-top:out`) | p52: 2F Takanawa hall, 0.8 m before the head of the Route 15 side stairs, facing down them; the HUD button reads 「階段 ↓ 1F 高輪口　国道15号（第一京浜）歩道 (F)」. F → onto the stair; W ≈ 20 m down; F at the foot → street. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-takanawa-stair-top> |
| `shinagawa-takanawa-lift` | 品川 高輪口 エレベーター前（2F → 1F） | commerce landing J J25 (shinagawa-east-west-2f) → enter-commerce → stand (offers `shinagawa-takanawa-lift-west:out`) | p52: 2F Takanawa hall, 0.8 m before the Route 15 side lift door, facing it; 「エレベーター ↓ 1F 高輪口　国道15号（第一京浜）歩道 (F)」. F → 6 s ride → street, at the lift's ground door. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-takanawa-lift> |
| `shinagawa-konan-stair-top` | 品川 港南口 大階段上（2F デッキ → 1F 駅前広場） | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → stand (offers `shinagawa-konan-stair-top:out`) | p52: 2F Konan deck, 0.8 m before the head of the 8 m main stair, facing down it; 「階段 ↓ 1F 港南口　駅前広場・バスのりば (F)」, offered across the whole stair width. F → onto the stair; W ≈ 17 m down; F at the foot → plaza / bus island. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan-stair-top> |
| `shinagawa-konan-escalator` | 品川 港南口 エスカレーター乗り口（1F → 2F、上り専用） | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → link shinagawa-konan-stair-top:out → link shinagawa-konan-stair-foot:out → stand (offers `shinagawa-konan-escalator-foot:out`) | p52: Konan plaza, 0.8 m before the escalator foot, facing up it; 「エスカレーター ↑ 2F 自由通路・JR線（上り専用） (F)」. F → onto the escalator; W ≈ 19 m up; F at the top → 2F passage beside the JR gates. Up only: there is no F down. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan-escalator> |
| `busta-2f-lift-d` | バスタ新宿 2F エレベーターD 正面（近く） | commerce landing J J17 (takashimaya-deck) → enter-commerce → stand (offers `busta-lift-d-2-3:out`) | p57: Busta 2F deck, 2 m straight in front of the lift D door, facing it square on (level): the two hairline stainless leaves with the dark seam, the dark green-grey frame, the transom sign 「D エレベーター」, the floor indicator and the call plate. Walking route from `busta-2f`: *Busta lift D 2F door front (p57)*. | <http://127.0.0.1:5287/?qa-spawn=busta-2f-lift-d> |
| `keisei-ueno-machine` | 京成上野 印旛本線 改札外 券売機の前 | ride KS KS01 dir +1 → alight → tap-out → face-machine 1.0 m | p65 (issue #17): out through the 印旛本線 gate (tap; the map ride's admission, no fare is charged), then 1.0 m straight in front of the first ticket machine on the unpaid side of that gate, facing its screen. The HUD offers 「券売機・ICチャージ (Y)」 and the hint shows the fare ledger's IC balance; Y opens the machine. See *Ticket machines outside the gates (p65)*. | <http://127.0.0.1:5287/?qa-spawn=keisei-ueno-machine> |


## 品川 2F 自由通路の上下移動（p52）

p49 QA walked the 高輪口 street, the 港南口 deck and plaza but never triggered a vertical move: the F
button appeared only inside a 1.65 m disc around each threshold point, with nothing on the floor and no
earlier hint. At the 8 m wide 港南口 stair that disc sat on the axis, so in either side lane (more than
about 1.5 m off the axis, i.e. over half the stair's width) neither the head nor the foot offered F at all. What p52 changes (HUD and
trigger zone only; stair, lift and escalator geometry, collision and the 2F/street floors are unchanged):

- **All four moves use F** (the public-link key). O / I are the station facility lift / escalator keys
  inside a station and do nothing here.
- **Stair heads and feet are spanned**: the F zone is 1.65 m around a line across the flight (stair width
  minus 0.3 m each side), not around the centre point, and the arrival keeps the walker's lane across the
  flight. Lift doors and the escalator (1 m band) keep the point zone.
- **Early hint**: up to 6 m before a zone the F button shows, disabled, the link's label, the way to it
  from the current heading (↑ 前方 / → 右 / ← 左 / ↓ 後方) and the metres to go, e.g.
  「階段 ↓ 1F 港南口　駅前広場・バスのりば · ↑ 前方 3 m（近づいて F）」. Inside the zone it becomes the usual
  「… (F)」 button. This applies to every public link (Busta lift D, Isetan B3, the Koshu stair too).
- **Floor marking**: a yellow warning tactile strip (点状ブロック, 0.3 m deep, JIS T 9251 manner; placement
  generic, not surveyed) lies across every stair head and foot, before each 高輪口 lift door (2F and
  street) and at both escalator landings. Standing on or just before the strip is inside the F zone.

| move | spawn | stand | key → where it leads | then |
|---|---|---|---|---|
| 高輪口 階段（国道15号側）2F → 1F | `shinagawa-takanawa-stair-top` | 2F hall, stair head | F → the stair (2F end) | W ≈ 20 m down, F at the foot → 高輪口 street (国道15号 sidewalk, about 6.5 m below) |
| 高輪口 エレベーター（国道15号側）2F → 1F | `shinagawa-takanawa-lift` | 2F hall, lift door | F → lift 6 s → 高輪口 street at the lift's ground door | F there rides back up |
| 港南口 大階段 2F → 1F | `shinagawa-konan-stair-top` | deck, stair head (any lane) | F → the stair (deck end) | W ≈ 17 m down, F at the foot → 港南口 plaza / bus island (about 6.9 m below) |
| 港南口 エスカレーター 1F → 2F（上り専用） | `shinagawa-konan-escalator` | plaza, escalator foot | F → the escalator (foot) | W ≈ 19 m up, F at the top → 2F passage by the JR gates |

The reverse moves are the same thresholds walked the other way: 高輪口 street → stair foot F → W up → F at
the head; the lift's ground door F; 港南口 plaza → stair foot F → W up → F at the deck. The second 高輪口
stair and lift (京急側) work the same way from `shinagawa-takanawa` (walk east along the hall). There is
no way down by the escalator.

`tests/qa-spawn-run.test.mjs` runs each of the four spawns to `ready` (the runner stops one whose HUD does
not offer the named link), then presses F, walks the flight (W) where there is one, presses F again and
checks the landing site and level (one storey down, or up on the 2F floor at y 0). `tests/shinagawa-ends.test.mjs`
checks F across every lane of every stair end, that the hint names each link before its zone and lies
ahead when walking at it, and that every link end has a strip on its floor. 未實測 in a browser: the HUD
text, the strips' look and the arrival lane were checked headlessly only.

Known limits, unchanged from p48: heights and widths of the stairs, lifts and escalator are estimates
(`docs/stations/shinagawa/README.md` "p48 推定値"); the escalator is modelled up only because its
direction is not in the data; the other two 港南口 stairs, the A-building bridges and the 港南口 lift are
not built.

## Free-walk station area (p50)

At every generic complex (every station but 渋谷, 神田, the commerce entrances, 蔵前 E11, 虎ノ門ヒルズ and
麻布台 ends, and the hand-built stations) walking up a platform stair no longer opens a guided walk: at the
stair top the walker is handed to the station's free-walk area (`src/station-access/area/`), the whole
complex as one walkable floor drawn as one scene. The spawns that start from a platform therefore run
through it:

- `area-enter` (new step): `RailWorld.walkPlatform` up the stair until the area takes over (u ≥ 0), as W
  does. `toward:'concourse'` stops on the stair-top landing inside the gates; `toward:'exits'` walks the
  area path to the line's gate, taps at the reader (`AreaWalker.tap`, then the world's `crossGate` with the
  wallet, exactly as the HUD's tap button) and stops on the unpaid concourse.
- `tap-out`, `exit-walk` and `reader` at a generic complex walk the area with the same moves: the gate is
  tapped once, the exit corridor / stair foot / top / prop / street are reached by walking the area path
  (`src/dev/qa-area.ts`, Dijkstra over the area runs and doorways, then straight moves; nothing is placed),
  and the street is the exit's street walk once its model has loaded (as walking up the stair does).
  `ginza-a9-corridor` stops 45 % along the A9 corridor of the area.
- p53: `toward:'gate'` walks the area path inside the gates from the stair-top landing to the line's own gate (through
  any doorway pair on the way) and stops 2.3 m before the gate line in a lane, facing it, not tapped: press X, then W
  through it (the wallet decides at the line, as in play). `toward:'mezzanine'` stops on the line's own paid mezzanine
  (a floor below the gate's), 2.5 m short of its doorway up, facing it; it stops the spawn if the line has none.
- p53: every area spawn ends facing at least 1.5 m of floor (`openYaw` in `src/dev/qa-area.ts`: the wanted facing, or
  the nearest yaw that has that much floor ahead). Only the `prop` spawns face their wall prop on purpose (2.5 m off).
  The headless run (`tests/qa-spawn-run.test.mjs`) checks it for every spawn that ends in an area. The check is floor
  in plan, not the drawn walls: what the screen shows is 未實測.
- Fast travel (the station menu while in the area) only moves within the walker's fare zone: exits from
  outside the gates, platform stair tops of the walker's line (or a line joined to it inside the gates) from
  inside. It never crosses a gate.
- `tests/station-area.test.mjs` checks the area headlessly: reach from a platform stair to every exit top
  and stair at 銀座 / 大手町 / 日本橋 / 新橋, no gate crossing without a tap at any offset or angle, the
  hand-offs, and that no sight line leaves those four areas except through a street opening.
- p58: what every doorway of every area shows (vestibule / recess / closed leaves, per station, with spot-check picks): `docs/qa/doorway-audit.md`.

The commerce mini-map is the corner inset (`src/pov/location.ts`) in every commerce spawn when the
POV map setting is on (the default); `commerce-minimap` is just a shop floor for it.

Notes:

- 山手線 at 新宿: in this game J numbers rise 東京→上野→池袋→新宿→渋谷, so `dir 1` at 新宿 is the
  代々木 / 渋谷・品川 platform, 14番線 (`tracks.generated.ts`), and `dir -1` the 新大久保 / 池袋・上野
  one, 15番線. The のりば board is the back face of the transfer board hung on the paid concourse
  between the stair top and the gate (`src/station-access/scene.ts`), so those spawns stop there
  facing down the stair, not at the stair foot.
- `ginza-a9-corridor` stops 45 % of the way along the guided corridor to A9; walk on for the rest.
- If the street data for an exit has not loaded after 40 s the spawn stays at the exit top and says
  so; press F there as in normal play.
- `shinjuku-west-temporary-sign` / `shinjuku-west-works-sign`: the 仮設通路 and 工事中 notices are
  *place marks* of the West Underground Plaza site (`src/shinjuku-commerce/west.ts`, kind `junction`).
  The commerce view draws 3D plaques only for `shop`, `stairs` and `hall` marks, so these two show as
  the HUD place name (the nearest mark), not as boards on a wall. The spawns stand 3 m from each mark
  facing its point so the HUD reads that mark. `shinjuku-west-closed-edge` faces the closed block
  (`westPlaza.closed`, not part of the floor): walking forward stops at its edge (the headless test
  walks 18 m into it and checks the walker stays outside).
- `ginza-a10-street`: after `toStreet()` the spawn walks the street walk (the same move as W) to where
  it passes nearest a drawn shopfront sign and turns to it. At A10 that sign is about 27 m away (the
  tag says the distance); no drawn shopfront stands nearer the walk. Walk on or turn for the others.
- `tokyo-north-mid` / `shinagawa-mid` stand halfway along the passage guide line; the two ends are
  `tokyo-north-marunouchi` / `tokyo-north-yaesu` and `shinagawa-takanawa` / `shinagawa-konan`. All are
  outside the gates; the passages have no gate of their own to slip through. Since p48 the Shinagawa
  guide ends on the open 港南口 deck at x 182 (it ran to x 202 inside a closed end before), so
  `shinagawa-konan` stands on the deck at the head of the main stair, facing back west into the passage.
- p48 `shinagawa-takanawa-street` / `shinagawa-konan-street` reach the street the way a player does:
  the stair's public link at its head (2F), then the link at its foot. The 高輪口 lifts
  (`shinagawa-takanawa-lift-west` / `-east`, 6 s) and the 港南口 escalator (up only: link
  `shinagawa-konan-escalator-foot:out` from the street) have their own spawns since p52 (next section).
  Every new site and link: `src/shinagawa-ends/`, estimates in `docs/stations/shinagawa/README.md`.
- `ginza-c4`, `ginza-c4-top`, `otemachi-d3`, `otemachi-d3-top` find the exit by its label and the stair
  foot by the walk's `F:<exit>` node, so they follow the exit wherever `complex.ts` puts its stair.
  大手町 D3 is a 三田線 (I) exit, so those spawns ride I I09.
- `ginza-gate-props` (p52): 銀座 is a free-walk station area, so the spawn climbs into it, taps out at the 銀座線 gate
  and walks toward A9 until the first point within 3.3 m of the AED cabinet the area hangs by that gate
  (`concourse-props.ts` gate areas: an AED and a departure display each side of every gate line, within 12 m). It ends
  `ready` about 2.5 m from the cabinet, facing it; the node test checks that distance (≤ 3.4 m), that the cabinet's front
  faces the walker, that it stands at its height over the floor, and that the 銀座線 gate has a display before and past
  its gate line. Headless only: the look (faces painted, flush on the wall in the render) is 未實測 in a browser.
- 銀座 gates (p52): each line now has its own surveyed 中央改札 gate point from the MLIT data (銀座線 :9 opening south,
  丸ノ内線 :3 opening north-east, 日比谷線 :12 opening west; `scripts/stations/build-concourse-surveys.mjs`), round one
  paid area whose three concourses are joined by corridors (no transfer doorways). Which line uses which of the three
  中央改札 points is not in any source: schematic. `tests/qa-spawn-run.test.mjs` walks up every platform stair of G, M
  and H, is held at that line's gate line without a tap, taps, and walks out through it.
- 銀座 日比谷線 mezzanine (p52): the 日比谷線 platform stairs now come up to a paid mezzanine of their own one floor below the
  中央改札 concourse (B2 in the free-walk area; its platforms are on B3), whose two stair landings are joined by a short
  corridor; one doorway pair joins the mezzanine to the 中央改札 paid concourse (the stair between the two floors is not
  drawn). Before, the 日比谷線 stair tops stood on the concourse floor under the surveyed walkways toward the A/B exits,
  and the H− landing's doorway could be reached only back over its own stair. The mezzanine, its depth and its layout
  are schematic (the real 日比谷線 銀座 levels are not in the survey). QA: from the 日比谷線 platform, walk up a stair, along
  the mezzanine to its doorway, and through to the 中央改札 concourse; 未實測 in a browser.
- Spawns into a free-walk area wait for the station complex to settle (every line's course in, every exit turned to
  its street data: `ComplexControl.settled`) before climbing into it; before p52 a spawn could climb into a provisional
  layout that was rebuilt a moment later, and the 銀座 spawns passed alone but stopped at the gate after other spawns.
- `speed-board`: speed boards (`src/scene/trackside.ts`) stand on the left of the ridden track, at least
  12 m past a platform end (`STATION_KEEP`), and face an approaching train, so they are read from the
  platform's front end. 秋葉原 J dir +1 has a 55 km/h board 17.7 m past the walkable end, about the
  nearest any board comes to a platform end on the ridden track (the nearest is 16.6 m); no spawn
  can stand closer without leaving the platform. The departing train may hide it for a moment.
- `ginza-fare-g09-g08` writes no wallet value. The ¥1,000→¥822 check is the p8 practice wallet
  (`src/station-access/fares.ts`), which every game starts with cash ¥2,000 and IC ¥0, so QA tops up
  ¥1,000 first with the 券売機 → IC チャージ buttons (offered at the reader where the spawn stops), then taps in, takes
  the next train toward 新橋, taps out at G08: IC −¥178, 残額 ¥822. (The fare ledger behind the
  ticket-machine dialog starts at IC ¥1,000; the practice wallet's foot panel is what shows ¥822.)
  The headless test plays exactly that sequence after the spawn, and (p52) a second test walks it in full in node:
  top-up, tap in, down the stair, to a door at the boarding lane, G (the real boarding test, `src/station-access/boarding.ts`,
  on a berthed train), off at 新橋, tap out: IC ¥822, cash ¥1,000.
- **Boarding after tapping in (p52; p48 QA could not board).** The step-by-step QA walk from `ginza-fare-g09-g08`:
  1. At the reader: 券売機 → IC チャージ (cash ¥2,000 → ¥1,000, IC ¥0 → ¥1,000; the foot panel shows `→ 新橋 IC ¥178`).
  2. X at the reader, then W through the gate (paid side). Walk back along the paid concourse to the **新橋方面** platform
     stair (the one you came up) and down it. The other direction's stair starts a new trip on the 浅草 platform
     (`Game.areaChange` → restart): a new trip builds a new practice wallet (cash ¥2,000, IC ¥0, no tap-in), so the
     fare check has to start again from the spawn.
  3. On the platform the hint line now starts with the boarding state and the nearest door, e.g.
     `列車はまだ来ていません・待つ（J） · 乗車口まで ↑1.8 m · ホーム端へ 1.2 m`. Walk until neither distance is shown
     (the door: within ±0.47 m of its centre along the track, the yellow platform-door opening; the edge: within 0.65 m
     of the platform edge, i.e. right up against the platform doors).
  4. Press J (`次の接近まで待つ`) to skip to the next train's approach; it runs in for about 40 s and opens its doors
     for about 23 s (Ginza pattern: 30 s at the platform, doors fully open from 2 s after arrival until 4.5 s before departure).
  5. When the hint reads `ここで乗車できます（G） · ドア閉まで N 秒`, press G (or keep walking into the open doorway with
     W). If it says `ドアが開いています · 乗車口まで …` or `ホーム端へ …`, step that far first. A refused G now shows the
     same reason as a notice. If the doors close first, press J again and wait for the next one.
  6. Ride one stop to 新橋 (G08). At the stop, walk out through the open doorway (or G), up the stair, X at the reader and
     through: the foot panel shows `IC −¥178 · 残額 ¥822`. (p54) The 新橋 stair is in the middle of the platform and climbs
     toward the train's front; on the dev server **0** walks there and up to 2.3 m before the 銀座線 gate, not tapped
     (*To the gate: the 0 key* above): then W, X, W.
  `ginza-board-door` starts at step 3's end on the same platform (no fare) to check boarding itself.
- **The ticket machine in the free-walk area (p53).** Gemini QA at `ginza-fare-g09-g08`: Q and the 券売機 button at the
  reader outside the gates never showed the 普通券 / IC チャージ buttons or the wallet balance. The HUD worked out whether
  the machine was at hand from the platform walker only (who, in the area, stands at the stair top inside the gates),
  so it closed the machine again every frame; and the area's strip had no button texts, no balance and no tap-out
  receipt. Now both strips share `src/station-access/fare-strip.ts`: at the 銀座線 reader outside the gates the strip
  shows `練習用現金 ¥2000 · IC ¥0 · → 新橋 無料プレイ可`, Q / 券売機 opens the machine (button `閉じる`, then
  `普通券 ¥180` and `IC チャージ ¥1000`; the tap button is hidden while it is open), after a top-up
  `✓ IC チャージ +¥1000 · 練習用現金 ¥1000 · IC ¥1000 · → 新橋 IC ¥178`; inside the gates at 新橋 `IC −¥178`, and after
  tapping out there `IC −¥178 · 残額 ¥822`. Another line's gate in the area (丸ノ内線, 日比谷線) offers no practice
  machine: its tap goes to the fare ledger, as before. Fares unchanged. `tests/area-fare-panel.test.mjs` drives the real
  HUD (`showAccess`) over the real panel markup; the look in a browser is 未實測.
- **丸ノ内線 / 日比谷線 at 銀座 (p53).** QA steps from `ginza-free-m`: X at the 丸ノ内線 reader, W through the gate, on to the
  丸ノ内線 unpaid concourse (the fare ledger's IC, not the practice wallet). From `ginza-free-h`: the same at the
  日比谷線 gate. From `ginza-free-h-mezzanine`: W into the doorway ahead arrives on the 中央改札 paid concourse (B1);
  walking back into that doorway returns to B2. The B2 mezzanine (its depth, the two stair landings and the doorway up) is
  schematic: the real 日比谷線 銀座 levels are not in the survey.
- **日比谷線 at 銀座: platform to gate (p56).** p53 QA only checked `ginza-free-h-mezzanine` (spawned on the mezzanine). The
  whole way up is connected for both 日比谷線 platforms; checked headless with the game's own layout and collision, keys
  only, in `tests/ginza-h-route.test.mjs` (both directions; in a browser 未實測). Start at `ginza-h-platform` (北千住方面,
  next stop 東銀座) or `ginza-h-platform-nakameguro` (中目黒方面, next stop 日比谷), or ride in and step off. Each platform has
  one stair (the game's per-direction model): its foot is 9.5 m behind the platform's centre, about 3.6 m in from the track
  edge, and it climbs toward the train's front; the hint `階段入口：↑x m · →y m` points to its foot. (Built from a 日比谷線
  train, the area mirrors with the direction: the turns below are the same for both.)
  1. **Platform → stair (W).** HUD `銀座 · ホーム`, then `銀座 · ホーム階段`; about 9 m of stair (W only; from the spawn about
     10 m of W). At the top the free-walk area takes over on the **B2 日比谷線 paid mezzanine** (schematic): HUD
     `銀座駅 B2 改札内（恵比寿線）` (on screen the game names 日比谷線 「恵比寿線」, its own fictional name).
  2. **Along the mezzanine.** You arrive facing on, away from the stair. Walk about 2.5 m to the end of the stair-top landing,
     then bear right (about 60°) along the short corridor; it passes the other 日比谷線 platform's stair top (walking down
     that one goes to the other platform: the HUD there reads `…方面 ホームへ`), and ends at the doorway up, about 50° right
     of where you faced at the stair top, about 11 m off in a straight line (about 14 m walked). The spawn
     `ginza-free-h-mezzanine` stands 2.5 m short of this doorway.
  3. **Doorway (W).** Keep walking into it with W (no F, no other key): you arrive on **B1**, the 中央改札 paid concourse,
     facing out of the doorway; HUD `銀座駅 B1 改札内（恵比寿線）`. The stair between B2 and B1 is not walked: the doorway
     pair joins the two floors (schematic). Walking back into it returns to B2.
  4. **To the gate.** The 日比谷線 gate is about 25° to the left, about 8 m off: about 7 m to its lane (2.3 m short of the gate
     line), then about 1.8 m more (W) to the reader (`入出場とも IC タッチ（X）が必要`).
  5. **X, then W** through: HUD `銀座駅 B1 改札外`, the 日比谷線 unpaid concourse. (A map ride's admission: the fare ledger
     decides at the gate; the practice-wallet ¥178 strip is for the 銀座線 only.)
- **The stair floating at the right-rear of the 丸ノ内線 gate (p54).** Gemini QA at `ginza-free-m` saw, behind and to the right,
  a stair section sticking out through a wall over a doorway. A ray scan from the spawn point (headless, the area's own
  triangles) finds one stair seen from there: exit **B5**'s, about 23 m off along the 銀座線 gate's unpaid corridors. In the
  area the game builds from a 丸ノ内線 train, B5's stair is turned about its exit top (complex.ts puts it by the 日比谷線
  unpaid concourse node; area/plan.ts turns such stairs) and the turn put it on the surveyed walkway of exit **A8**: its
  landing inside the A8 corridor, the corner of its mouth on that corridor's edge and its flight leaving through the
  corridor's wall. Now, among the directions a stair may be turned to, one whose flight clips another exit's surveyed
  walkway without standing across it is avoided (a flight across a walkway already had that walkway laid round it): B5
  turns the other way, its landing and flight off the A8 corridor (B5's exit top, the real exit position, is unchanged; no
  other turned stair at 銀座, 大手町, 日本橋 or 新橋 moved). `tests/area-stair-clear.test.mjs` checks, for
  銀座 built from a 丸ノ内線 and from a 銀座線 train, that no exit stair stands on another exit's corridor. Still there: built
  from a 日比谷線 train (`ginza-free-h`), B5 (not turned there) has the corner of its mouth on the walkway of the unnumbered
  exit beside it (about 3 m²; pinned by the same test). Whether QA's view showed exactly this is 未實測 (no browser here).
- `ginza-board-door` never skips time (the J key is the player's); its ready note says whether the doors are open
  (`doors open: G boards now, doors close in N s`) or when the next train is due.
- Not available: spawning inside the gates without boarding, or on a train between stations. Those
  would need a paid state set by hand, which this tool does not do.

## Settle after `ready` in real time (p56)

Real-time browser QA on `busta-2f` (SwiftShader, 57.5 fps once running) ended with `data-settled="timeout"` and the game
paused. Cause, as far as it can be traced without a browser here (未實測): every frame that takes over 2 s both
restarts the runner's count of calm frames and makes `Game.frame` pause the game (its hitch pause). Under SwiftShader
such frames come when a scene's shaders are compiled the first time it is seen, and when a harness takes a screenshot.
With a 10 s window a few of them were enough for `timeout`, and a stall after the window closed left the hitch pause
up, because nothing resumed it any more. The fixture-tick mode never stalls on the wall clock, so it settled.

The rule now (`QA_SETTLE` in `src/dev/qa-runner.ts`, dev server only):

- **Settled** = 90 frames in a row, each under 2 s, while the game runs. A hitch pause in that time is resumed and the
  count starts again. At steady 17 ms frames that is about 1.5 s.
- **Window** = at most 30 s after `ready` (was 10 s); then `data-settled="timeout"`.
- **Hitch guard** = for 180 s after `ready`, the hitch pause is resumed the moment `Game.frame` makes it (the game
  calls the runner: `QaHost.onHitch`), during the window and after it, so a stall while QA looks or takes a
  screenshot leaves no pause layer up. `data-hitches` on the tag counts the pauses resumed after `ready`. A new run
  (another spawn, the 0 key) takes the guard over. After 180 s a hitch pause stays, as in the game.
- **Never resumed**: a pause the player makes (Esc, the pause button, the map, the route panel), which clears the hitch
  flag, and the pause `main.ts` makes when the tab is hidden (`visibilitychange`). If one of these comes during the
  window, it ends at once with `data-settled="paused"` and `data-pause="tab-hidden"` (the tab was hidden) or
  `data-pause="not-hitch"` (anything else: the player, or a lost WebGL context). Keep the QA tab in front: a hidden
  tab also stops its frames.
- For a screenshot, wait for `document.querySelector('#qa-spawn-tag').dataset.settled==='settled'` and avoid taking
  screenshots while waiting (each one can be a stall that restarts the count). Tests:
  `tests/qa-settle-realtime.test.mjs` (a real-time-like clock: steady 17 ms frames, 2.5 s stalls) and
  `tests/qa-settle.test.mjs`.

## 銀座 gate-area props up close (p56)

QA had never confirmed the posters of the 銀座線 gate area at reading distance, and `ginza-gate-props` stops about 2.5 m
from the AED. Three more spawns stand 1.3–1.4 m straight in front of one prop each, facing its centre:

| id | place | entry → steps | what it shows | URL |
|---|---|---|---|---|
| `ginza-gate-poster` | 銀座 改札外 ポスター（A9 方面通路の最初の1枚） | ride G G09 dir +1 → alight → tap-out → face-prop poster 1.4 m (way to A9) | The first poster the way from the 銀座線 unpaid concourse toward A9 passes (about 9 m past the gate), 1.4 m in front of it. | <http://127.0.0.1:5287/?qa-spawn=ginza-gate-poster> |
| `ginza-gate-aed-close` | 銀座 改札外 AED（近く） | ride G G09 dir +1 → alight → tap-out → face-prop AED 1.3 m | The AED cabinet nearest the 銀座線 gate on the unpaid side, 1.3 m in front of it, its green AED sign above it. | <http://127.0.0.1:5287/?qa-spawn=ginza-gate-aed-close> |
| `ginza-gate-display` | 銀座 改札外 発車案内表示（改札横） | ride G G09 dir +1 → alight → tap-out → face-prop display 1.4 m | The departure display nearest the 銀座線 gate on the unpaid side (it hangs at 2 m, on the same wall as the AED, about 1.5 m beside it), 1.4 m in front of it, looking up at its centre. | <http://127.0.0.1:5287/?qa-spawn=ginza-gate-display> |

- **Gate crossing.** All three go out through the 銀座線 gate exactly as `ginza-gate-props` does (`tap-out`: the reader is
  tapped with the map ride's admission, which charges nothing); the new `face-prop` step itself never taps. The node test
  checks that the IC balance and cash are still the game's starting ones (IC ¥0, cash ¥2,000).
- **Which prop.** `face-prop` takes the props the area placed (`AreaView.propPlaces`, the same placement drawProps draws)
  on the walker's floor and fare zone. With an exit (`ginza-gate-poster`: A9) it takes the first of them the area plan's
  way from the line's unpaid concourse to that exit passes within 4 m of; without one, the one nearest the line's gate on
  the walker's side of the gate line. It stands at the given distance straight out from the prop's face (or within 0.2 m
  of it, on floor the walker may stand on), walked over the plan's runs with the area walker's own steps (real collision,
  fences and gate lines), and turns the camera to the prop's centre (yaw and pitch).
- **Ready note.** It names what is faced and how far: `ready (facing the poster 「…」, 1.4 m ahead)` with the poster's
  title (its two largest bold lines, from the same design drawProps paints: `posterDesigns` over the placed posters,
  seeded by station and place), `ready (facing the departure display 「<line>　発車案内」 (<directions> 行), 1.4 m ahead)`,
  or `ready (facing the AED cabinet, green 「AED」 sign above it, 1.3 m ahead)`. Headless (node, p56) the poster is design
  107, 「週末は、 ゆけむり高原へ。」, and the display header uses the line's in-game name: 「青山線　発車案内」 (浅草・渋谷 行),
  then 3 departures and 「銀座駅　HH:MM 現在」. If the prop models are still loading at the end, the note says
  `(its model is still loading)`; if a model did not load, `the … model did not load (left out with its face)`.
  Compare the poster in the screenshot with the title in the note.
- **Node test** (`tests/qa-spawn-run.test.mjs`, `face-prop`): ready; outside the gates after one tap-out; 1.15–1.65 m from
  the prop and within 0.25 m of the asked distance; straight in front of its face (cos > 0.97); camera yaw toward it
  (< 0.02 rad) and pitch at its centre; its model instance drawn there; for the poster and the display, exactly one face
  plane on it whose texture is that design's / that gate's board, and that art painted again on a recording 2D context
  is not blank (text and at least two fill colours; the poster's title lines and the station's name are painted); for
  the AED, its sign above it. Geometry and art only: the look in a browser is 未實測.
- **QA (real-time).** Open each URL in an ordinary tab (the harness must not step frames itself), wait for
  `dataset.settled==='settled'`, then screenshot without moving the mouse. The spawn waits up to 240 s for the 銀座
  complex to settle and up to 120 s for the prop models (`QA_AREA`), so allow at least that under SwiftShader. Read the
  timing attributes below with the screenshot.

## Busta lift D 2F door front (p57)

p56 QA saw lift D's 3F and 4F fronts (`busta-3f`, `busta-4f`) but not the 2F one up close: from `busta-2f` it walked past
the door. `busta-2f-lift-d` stands there directly:

- **Where.** On the 2F deck (`takashimaya-deck`), on the normal of the door face (`liftDFace` in
  `src/shinjuku-busta/lift-d.ts`: the side of the glass shaft toward the lift's walk anchor), 2.0 m out from its middle,
  facing it square on, pitch 0. The HUD offers `エレベーター … 3F (F)` there (the lift's threshold is 0.9 m away, within
  the 1.65 m reach).
- **Why 2 m.** The walk's own hanging plaque 「D エレベーター → 3F 高速バス到着・タクシー方面」 hangs at the lift anchor,
  about 1.4 m out from the door. From 2 m the rays from the eye (1.6 m) to the leaves, the indicator and the transom sign
  meet the lift front first; from 2.5 m out the plaque already covers the transom sign (headless raycast,
  `tests/busta-lift-d-spawn.test.mjs`). What the screen shows is 未實測 (no browser was used).
- **Walking route from `busta-2f`** (for QA that starts there instead). `busta-2f` stands at the plaza anchor facing the
  lift anchor, 23.4 m ahead. The door does not face the plaza: it is on the south side of the glass shaft, so walking
  straight on passes alongside it (this is how QA walked past it). Walk straight on (W, no turning) about 24 m: the plaque
  「D エレベーター → 3F …」 comes overhead and the HUD offers the lift (F) from about 21.7 m on; go on about 0.7 m past
  the plaque. Then turn **left** about 90° with the mouse (A/D step sideways on this floor): the door is straight ahead,
  about 1.45 m away, under the plaque. Step back (S) about 0.5 m for the spawn's 2 m view. Do not press F: that rides the
  lift to 3F. (Straight line checked standable every 0.1 m against the deck floor, distances and the 90.8° turn computed
  from `levels.ts` and `liftDFace`; not walked in a browser.)

## Fare receipt after the tap-out (p57)

p56 QA did not catch `IC −¥178 · 残額 ¥822` on screen at 新橋: after the exit only the place-name toast remained. Cause
(read in the code, not seen in a browser): the receipt was never a toast. It was the strip text (`#foot-directions`)
that `showFareStrip` (`src/station-access/fare-strip.ts`) sets only while the walker stands at the practice line's reader
on the unpaid side, which is the lane itself: one or two steps on (about a second at walking speed) the strip went back to
the walking hint. At the same moment the station area named the new place (`新橋駅 B1 改札外`) with a 2.2 s toast
(`Game.areaChange`), so the place name was the only text left. Now (no fare amount or calculation changed; the wallet's
own receipt and balance are shown):

- **Toast.** When the practice wallet makes a receipt (`FareWallet.cross` on the way out at the ride's end), the game
  toasts it once, for 6 s (`RECEIPT_TOAST_MS`), held: the place-name toast that comes meanwhile waits and shows after it
  (`toast(…,'hold')` / `toast(…,'yield')` in `src/ui.ts`). Other toasts (an error, a setting) still replace it at once.
- **Strip.** Away from the reader, the strip keeps `直近：IC −¥178 · 残額 ¥822` ahead of the walking hint for 60 s
  (`RECEIPT_RECENT_MS`) at the station of the tap-out, or until the next crossing clears the receipt. At the reader it
  shows the receipt alone, as before.
- **QA.** After X and W at the 新橋 reader, the toast at the bottom centre (`#toast`) reads `IC −¥178 · 残額 ¥822` for
  6 s, then `新橋駅 B1 改札外`; the strip line reads `直近：IC −¥178 · 残額 ¥822 · …` for a minute. Headless test:
  `tests/area-fare-panel.test.mjs` (the receipt still in the toast after the place toast and after 4 s, then the place
  name; still in the strip after 4 s and 36 s, gone after a minute). In a browser 未實測.

## Timing attributes: exact definitions (p57)

All five are set on `#qa-spawn-tag` by `runQaSpawn` (`src/dev/qa-runner.ts`) and are whole milliseconds of
`performance.now()`: the page's high-resolution monotonic clock, 0 at the page's navigation start (`timeOrigin`), the
browser's own wall time (not the game's clock, not frames). A run of the 0 key's `to-gate` clears and sets them again
from its own start. They describe the spawn runner, not a player:

| attribute | starts | ends | includes | excludes |
|---|---|---|---|---|
| `data-t-load` | navigation start of the page (0) | `runQaSpawn` begins (its `t0`) | everything before the spawn's first step: fetching and, **on the dev server, transforming every module on request** (`vite` turns each `.ts` into JS when the browser asks for it, the dev-only `src/dev/qa-spawn.ts` with its imports and `src/dev/qa-runner.ts` included, each loaded by a dynamic `import()`); the network data (`rail.json`, tracks, dispatch, station models); `Game.open`: the world build for the start (map ride's station or commerce landing) | nothing: it is an absolute time stamp |
| `data-t-ready` | `t0` | the last step returned (`ready`) | every step: the waits by wall time for the station complex to settle and the free-walk area to be built (`QA_AREA.settle`), the exit's street data (up to 40 s), the prop models; the walk itself; lift rides (4 s each); frames drawn meanwhile | the settle window after `ready` |
| `data-t-walk` (new in p57) | sum over the steps' drivers | | only the wall time inside the step drivers (`drive` in `src/dev/qa-walk.ts`, wrapped in `qa-runner.ts`): walking, climbing, the gate's tap and the frames those drivers wait for (with whatever the browser draws in them) | the waits for data, for the complex to settle, for the area build, for a lift's arrival; `stand` and `link` steps (0 for a commerce stand) |
| `data-t-paused` | | | of `data-t-ready`, the ms of frames during which the game stayed paused by the player (Esc, the pause button, the map); 0 in an unattended run | a pause the runner resumed by itself after a frame hitch |
| `data-frames` | `t0` | `ready` (or STOPPED) | animation frames the runner waited for (`requestAnimationFrame`), in its steps | the settle window's frames |
| `data-t-settled` | `ready` | `data-settled` set | the settle window (see the settle section) | |

`data-t-load` therefore cannot be converted into a player's load time: a production build serves one bundle (no
per-module transform, no dev modules) and starts from the map, not from a spawn. Compare `data-t-load` only between runs
on the same dev server, machine and browser. `data-t-ready − data-t-walk` is the time the runner spent waiting for data
and builds; `data-frames ÷ (data-t-walk / 1000)` is about the frame rate while it walked.

Headless (Node, files from disk, nothing drawn; measured on this branch, 2 runs each): `ikebukuro-exit-14` t-ready
8.6 / 9.0 s, of which t-walk 1.4 / 1.5 s, 45 / 47 frames; `busta-2f-lift-d` t-ready 0.4 s, t-walk 0, 0 frames. Browser
figures: none here (未實測).

## ikebukuro-exit-14: a player's time for the route (p57)

This supersedes the distances and player times of *ikebukuro-exit-14: expected times and how to measure them (p56)*
below, which summed the area plan's route (414 m on the unpaid side: it runs out to a concourse node and back about
60 m, a corner the walker, like a player, cuts).

- **The route (measured headless on this branch, from the game data; not in a browser).** On the 池袋 J platform from the
  alighting door to the stair foot about 5 m (4.1 m to 1.2 m short of it, then 1.2 m); the platform stair, 8.8 m run,
  4.7 m rise; in the free-walk area 255 m walked (`AreaWalker.travel` at `ready`: 3.5 m on the paid side to the gate,
  the gate, the unpaid corridors through one doorway pair to exit 14, up to its top); then the street, where the spawn
  ends at the start of the 84 m street walk. About **269 m** in all to the street.
- **A player's real time for it (computed, not measured).** On foot 2.35 m/s, running with Shift ×2 = 4.7 m/s
  (`footSpeed` in `src/controls/foot-step.ts`): about **115 s walking** or **about 57 s running**, plus the tap at the
  gate (a few seconds to step into a lane, press X and walk through) and F at the exit top. That does not depend on the
  hardware once the station is in. The station menu's fast travel to an exit skips the walk.
- **How QA should measure a player's time.** Not from the spawn's attributes: the runner walks as fast as 24 ms of work a
  frame allows, so `data-t-walk` is the runner's walking time (and, under a slow renderer, mostly its frames), not a
  player's. For a player's time, play the route by hand: open the dev server without `qa-spawn`, start a ride at 池袋
  (J13, toward 目白: the spawn's own entry) from the map, press G to get off, and time with a stopwatch from the first W
  to the street view after F at the exit 14 top. Report it with the renderer (hardware GPU or SwiftShader) and whether
  Shift was held; SwiftShader's frame rate limits a player there too.

## Timing attributes on the tag (p56)

So that a spawn's time can be split into page/data loading and the spawn's own walk, `#qa-spawn-tag` carries, besides
`data-qa-spawn`, `data-state`, `data-progress` and `data-settled`:

| attribute | what it measures (wall-clock ms, whole numbers) |
|---|---|
| `data-t-load` | `performance.now()` when the runner starts: ms from the page's navigation start until the game has loaded its data, started the trip and handed over to the spawn (page load, network, map, world build). |
| `data-t-ready` | from the runner's start to `ready` (all steps: waits for the station complex and street data, area build, the walk itself). Not set when the spawn STOPPED. |
| `data-t-settled` | from `ready` to the end of the settle window (`data-settled` set). |
| `data-t-paused` | of `data-t-ready`, the ms spent in a pause the game did not resume by itself (the player's Esc or pause button, the map). 0 in an unattended run. |
| `data-frames` | animation frames the runner waited for from its start to `ready` (also set on STOPPED; 0 for a spawn whose steps need no frame, such as a commerce stand). For a spawn that walks, `data-frames` ÷ (`data-t-ready` / 1000) is about the average frame rate during the spawn. |

The 0 key's `to-gate` run sets them again from its own start. Read them, for example:
`({...document.querySelector('#qa-spawn-tag').dataset})` once `data-settled` is set.

## ikebukuro-exit-14: expected times and how to measure them (p56)

The claim "ready in about 70 s" could not be checked: QA's harness reported readyMs 176,411 (p53) and 175.9 s (p52), which
include page and data loading and the harness's own fixture ticks. There is no measured browser figure here (未實測);
what is measured headless and what a player would take are:

- **What the spawn walks (headless, measured p56 on this branch).** About 25 m on the platform to the stair, then in the
  free-walk area 426 m walked (by the area plan: 3.5 m on the paid side to the gate, 414 m on the unpaid corridors to exit 14,
  through one doorway pair), then onto the street at the top of exit 14 (its street walk is 84 m long; the spawn ends at
  its start). The older figure "about 120 m in the area" in *Pace, pauses and expected waits* is out of date.
- **Player's real time for the same route (computed, not measured).** The player walks at 2.35 m/s, 4.7 m/s with Shift
  (`footSpeed` in `src/controls/foot-step.ts`): 451 m is about **190 s walking** or **about 95 s running**, plus the tap
  at the gate. That is independent of hardware once the scene is in. (The station menu's fast travel to an exit skips the
  walk.)
- **The spawn's own time is not a player's time.** The runner steps the walker as fast as 24 ms of work per drawn frame
  allows (`drive` in `src/dev/qa-walk.ts`), and waits by wall time for data. Headless (Node, files from disk, nothing
  drawn) `data-t-ready` was 7.5–9.2 s over 5 runs, 43–48 frames, of which about 6 s is the `tap-out` step (waiting for the
  complex to settle, building the area, up the stair and through the gate) and about 2.3 s the exit walk with the street
  data. In a browser every frame is also drawn, and data comes over the network, so `data-t-ready` will be longer:
  estimate (not measured) tens of seconds on a hardware GPU, longer under SwiftShader at about 1 frame a second.
- **How QA should measure.** Real-time mode only (rAF on the browser's own clock, no fixture ticks or virtual time), a
  fresh tab, nothing else running in it. Record: `data-t-load`, `data-t-ready`, `data-t-settled`, `data-t-paused`,
  `data-frames`, `data-settled`, and the renderer (`chrome://gpu`, or WebGL `UNMASKED_RENDERER_WEBGL`: a hardware GPU or
  SwiftShader), browser and machine. Report hardware and SwiftShader runs separately. Compare `data-t-ready` across runs
  and machines, not with the player times above; harness totals (readyMs) are about `data-t-load` + `data-t-ready`
  (+ `data-t-settled` if the harness waits for it).

## Settle rule and `data-settled-reason` (p57, issue #14)

This replaces the rule in *Settle after `ready` in real time (p56)* (and the older 10 s wording near the top); the hitch
guard and the pauses that are never resumed are unchanged. Dev server only (`src/dev/qa-settle.ts`, imported only by
`src/dev/qa-runner.ts`); it never touches collision, the gates, fares or anything the player sees. Browser runs: 未實測.

**What the p56 rule waited for (root cause of the real-time `timeout`).** "Settled" was 90 runner frames in a row, each
frame gap at most 2 s, the game running; a hitch (a gap over 2 s, or a hitch pause the runner resumed) set the count back
to 0; the window was 30 s after `ready`, checked before each frame. That is a frame count inside a wall-time window, so it
needed a sustained 3 fps or better for 30 s: at 2 fps 90 frames take 45 s, at 1 fps 90 s, and under 0.5 fps every frame is
itself a hitch, so the count never grows. The QA figures fit this: `ikebukuro-exit-14` drew 35 frames in 87 s of walking
(about 2.5 s a frame, SwiftShader), and `ginza-gate-props` had a single hitch in the window yet still no 90 frames. Because
the window was checked before a frame, one long last frame carried `data-t-settled` past 30 s (42,997 ms and 50,516 ms: the
last frame or stall took about 13 s and 20 s). Nothing in the scene was being waited for; the rule could not be met by a
slow renderer.

**The rule now (`QA_SETTLE` = frames 90, calm 3 s, minFrames 3, seconds 60, hitch 2000 ms, guard 180 s).** After `ready`,
each runner frame is one of:

- a **hitch**: its gap from the previous runner frame is over 2 s, or the game had made its hitch pause (resumed by the
  runner or the guard). The calm run starts again from this frame.
- **pending**: the game runs, but a load that changes what the screen shows is still in flight. The calm run starts again.
  Loads checked: `complex` (in the free-walk area, the station complex is not final yet: `ComplexControl.settled`),
  `props` (the area's prop models — posters, AED, displays — not drawn yet: `AreaView.propsDrawn`), `street` (an exit's
  street is being fetched: the area's "Loading the street…" notice, or the Kuramae street data). Shader compiles are not
  a flag the game has; they show as hitches.
- **calm**: neither. The calm run grows by one frame; its span is wall time since the frame that started it.

**Settled** when the calm run has 90 frames (about 1.5 s at 60 fps, as before), or spans at least 3 s with at least 3
frames (2 fps: 3 s; 1 fps: 3 s, 3 frames). **Timeout** when 60 s of wall time have passed since `ready` without that
(checked after each frame, so a long last frame can still carry `data-t-settled` past 60 s). A frame of exactly 2 s is
calm; the game too pauses only over 2 s. Below 0.5 fps nothing can settle: every frame is a hitch by the game's own limit.

**Tag attributes** (on `#qa-spawn-tag`; the counters are refreshed every frame of the window, the reason is set once, at
the end, with `data-settled`):

| attribute | meaning |
|---|---|
| `data-settled` | `settled`, `timeout` or `paused` (unchanged values). Unset while the window is open. |
| `data-settled-reason` | why it ended (values below). |
| `data-settle-frames` | runner frames in the window. |
| `data-settle-slow-frames` | of these, frames whose gap was over 2 s. |
| `data-settle-hitches` | hitches in the window (slow frames and resumed hitch pauses; `data-hitches` also counts the guard's after the window). |
| `data-settle-calm-frames` / `data-settle-calm-ms` | the current (at the end: the last) calm run: frames, and ms since it began. |
| `data-settle-hitch-age-ms` | ms since the last hitch, or `none`. |
| `data-settle-median-ms` | median frame gap of the window (ms). |
| `data-settle-pending` / `data-settle-pending-ms` | loads in flight on the last frame (`complex`, `props`, `street`, comma-separated, or `none`), and how long they have been in flight without a break (ms). |

**`data-settled-reason` values and what QA should conclude.**

- `calm: <n> frames over <s> s, no hitch, nothing loading` — settled. Screenshot now.
- `timeout: every frame over 2 s (<n> frames in <s> s, median <m> s)` — **slow environment**: the renderer never drew a
  frame under the hitch limit (SwiftShader on a big scene). Not a game logic wait. Re-run on a hardware GPU, or judge the
  screenshot by eye and say the settle could not be met.
- `timeout: last hitch <a> s ago, <h> hitches in <s> s; only <c> calm frames over <d> s (needs 90, or 3 over 3 s)` —
  **hitches keep coming**: frames are mostly under 2 s but a stall over 2 s keeps recurring before 3 s of calm. Usually the
  environment too (shader compiles, a harness taking screenshots or polling during the window: avoid that); if it
  repeats on a hardware GPU with nothing polling, report it with `data-settle-hitches` and the median.
- `timeout: waiting for <loads> (<w> s of <s> s)` — **the game is still loading** (`props`, `complex`, `street`). If `<w>`
  is close to the whole window (`data-settle-pending-ms` about 60,000) the load never finished: a **logic or data
  problem**, report it as such (the console shows fetch errors if a street or model failed). If it is short, the load came
  late in a slow environment; re-run.
- `paused: player` — a pause the runner may not resume (Esc, the pause button, the map, the route panel, a lost WebGL
  context); `data-pause="not-hitch"`. Not a settle failure: resume and re-run.
- `paused: tab-hidden` — the tab was hidden (`main.ts` pauses on `visibilitychange`); `data-pause="tab-hidden"`. Keep the
  QA tab in front.
- `closed: the game closed during the window` — the page or game went away (`data-settled` stays unset).

For a screenshot, wait until `data-settled` is set, then read `data-settled-reason` with it, for example
`({...document.querySelector('#qa-spawn-tag').dataset})`. Tests: `tests/qa-settle-wall.test.mjs` (real-time-like clocks:
60 fps, 2 fps, 1 fps with 2.5 s hitches early, hitches that never stop, every frame over 2 s, loads that never finish or
finish late, player pause and hidden tab), with `tests/qa-settle-realtime.test.mjs` and `tests/qa-settle.test.mjs`.

## Settle timeout causes (p58, issue #14)

Adds to *Settle rule and `data-settled-reason` (p57, issue #14)*: the settle rule itself (calm 90 frames, or 3 s with at
least 3 frames, no gap over 2 s, nothing loading; window 60 s) is **unchanged**. What changed: one more load is waited
for, and a timeout says which frame distribution held it. Dev server only (`src/dev/qa-settle.ts`,
`src/dev/qa-runner.ts`); no effect on collision, the gates, fares or anything the player sees. Browser runs: 未實測
(the two p57 cases are replayed in `tests/qa-settle-cause.test.mjs` with their exact counters, not in a browser).

**How frames are sampled (checked for the p57 ikebukuro-exit-14 counters).** The settle loop awaits only
`requestAnimationFrame` each turn; `pending()` and the tag write are synchronous reads, and no fetch, timer or other
promise sits between two samples. So `data-settle-frames` is the number of frames the page drew in the window, and
every gap between them is counted (none is left unmeasured). 7 frames in 60.4 s means the page drew 7 frames: three
stalls of about 18–21 s took 59.4 s (98 %) of the window, with four ordinary frames (median 0.28 s) between them. Those
are not "occasional long frames resetting the hitch count": at a 0.28 s median a page would have drawn about 214 frames.

**A load p57 did not count: `exit-streets`.** In the free-walk area the two nearest exits within 45 m have their street
fetched ahead (`StationArea.tick`), and when one comes in it is built into the area (`AreaView.upgrade`: headhouse,
buildings, shops). That work ran during the settle window with `data-settle-pending=none`. It is now a pending load,
`exit-streets` (`StationArea.streetsLoading`, the streets in flight; back to 0 when each comes in or fails). It may be
part of the p57 stalls (both spawns stand near exits); that is not verified in a browser.

**`data-settle-cause`** (set when the window ends) and the timeout reasons, decided in this order:

| cause | when | `data-settled-reason` starts | what QA should conclude |
|---|---|---|---|
| `calm` | settled | `calm: …` | screenshot now |
| `pending` | a load still in flight on the last frame | `timeout: waiting for <loads> (…)` | as p57: near 60 s of waiting = logic or data problem, report it; short = late load, re-run |
| `slow` | median frame gap ≥ 2 s (`QA_SETTLE.hitch`): most frames are themselves hitches | `timeout: environment too slow to be representative: median frame gap <m> ≥ 2 s (<s> of <n> frames over 2 s, <n> frames in <w>)` | **the environment**, not the scene: the result is not representative. p57 ginza-gate-props (median 9.1 s, 5 of 7 slow) is this. Re-run on a hardware GPU, or judge the picture by eye and write that settle could not be met |
| `frozen` | median < 2 s, but the gaps over 2 s cover ≥ 80 % (`QA_SETTLE.frozen`) of the window's wall time | `timeout: page frozen most of the window: <k> stalls over 2 s took <x> of <w> (<p> %, longest <l>); only <n> frames drawn, median gap <m> (at that median the page would have drawn about <N>)` | **the page drew almost no frames**: a few normal frames between long freezes. p57 ikebukuro-exit-14 (98 %) is this. Under this distribution a timeout is the expected result of the rule, not an unfixed bug: 3 s of calm cannot fit between freezes that long. Read the `busy` part (below) to tell main-thread work from a throttled browser |
| `hitches` | median < 2 s and stalls < 80 % | `timeout: hitches keep coming back between normal frames: last hitch <a> ago, <h> hitches in <w> (stalls <p> % of the window, median gap <m>); only <c> calm frames over <d> (needs 90, or 3 over 3 s)` | **hitches keep recurring** sooner than 3 s apart between otherwise normal frames. A timeout here always has stalls ≥ about 40 % (every under-3 s calm run ends in a stall over 2 s). If it repeats on a hardware GPU with nothing polling the page, report it with the counters |

The p57 values `timeout: every frame over 2 s …` and `timeout: last hitch … ago, …` are replaced by `slow` and
`hitches` above.

**Reading `slow` against `frozen` under software rendering (p62).** Both mean the renderer, not the scene, starved the
window; they differ only in how the missing frames are spread. Decide by two numbers in `data-settled-reason`, in
this order: the **median frame gap** first (≥ 2 s → `slow`, every frame is itself a hitch), and only if it is under 2 s,
the **stall share** (gaps over 2 s ≥ 80 % of the window → `frozen`: a few normal frames between long freezes). The
same spawn can land in either class on two runs of the same SwiftShader browser, because the class follows the run's
frame distribution, not the spot: p58 QA had ginza-gate-props and ikebukuro-exit-14 as `slow` (medians over 2 s); p60
QA had them as `frozen` (ginza-gate-props: t = 64 279 ms, median 325 ms, stalls 99 %; ikebukuro-exit-14: t = 60 349 ms,
median 824 ms, stalls 97 %). Both p60 values meet the `frozen` row exactly (median < 2 s, stalls ≥ 80 %); neither is a
regression, and the rule was not loosened. For QA: report the cause as read, with median and stall %, and treat
`slow` and `frozen` alike as "not representative in this environment". Only `pending` (a named load still in flight)
and `hitches` repeated on a hardware GPU are product findings. Per the p60 QA report, #14 was closed by JKE after a
hardware GPU run settled 4 of 4; this thread has not seen that run.

**Main-thread timing, appended to `slow`, `frozen` and `hitches`** (Chromium's long-animation-frame timing, else
`longtask` without script names; read with `takeRecords()` each frame, so the frame that just ended is in):

- `; main thread busy <b> of <w> (longest <l>: <script · file> <t>)` — the page itself was working (the longest frame and
  the script that took most of it, for example `FrameRequestCallback · game.ts`: the game's frame, rendering).
  `style, layout, paint or a GPU wait (no script took most of it)` when no script took half of that frame.
- `; main thread busy only <b> of <w> (…): the browser drew few frames while the page was idle (tab or window throttled or
  covered, or a GPU process wait)` — long frames covered under 50 % (`QA_SETTLE.idle`) of the stall time: the browser,
  not the page's own work, held the frames back. Keep the QA window in front and uncovered, and do not poll the page
  during the window.
- `; no long-frame timing in this browser` — neither timing exists (also the headless tests).

**New counters** (refreshed every frame of the window): `data-settle-stall-ms` (sum of gaps over 2 s),
`data-settle-stall-pct` (its share of the window, %), `data-settle-max-gap-ms`, `data-settle-busy-ms` (long frames in the
window, ms, or `n/a`), `data-settle-cause` (at the end). `data-settle-pending` can now also read `exit-streets`.

Hardware GPU: whether these spawns settle there is still not confirmed by QA. Tests: `tests/qa-settle-cause.test.mjs`
(both p57 distributions replayed through the real runner; one sample per page frame; the thresholds; long-frame timing
busy and idle; `exit-streets` holding calm), with `tests/qa-settle-wall.test.mjs` updated for the new reasons.

## Hanging sign boards in crowded station areas (p58)

p57 left `boardsCrowded` (boards that still clash with or stand across another on the view) at 東京, 上野, 赤坂見附,
大手町 from a 三田線 train and 新宿. p58 clears them with the **same sight check** (`boardsClash`, `boardsHide` in
`src/station-access/area/view.ts`, unchanged): once every board is hung, each board still meeting another is, in turn,

1. **moved**, smallest move first (`REPAIR_MOVES`): along its face up to ±1 m (exit boards ±0.7 m); out toward its
   readers or back from them (exit boards up to 6 m along their way; gate signs from 0.8 m before the gate line to
   2.5 m beyond it; doorway and stair-mouth signs up to 3 m out over the floor in front of them; a vestibule wall sign
   only along its wall); 0.15 m up or 0.2 / 0.35 m down; drawn 2.0 / 1.85 / 1.7 m wide (text not below `SIGN_FIT`).
   A moved board stays over its own floor, does not reach through a wall, hangs with its lower edge at least 1.95 m
   over the floor and its top at most 2.94 m (under the ceiling lights);
2. **shared** with a board it meets that faces the same way (within 30°): signs of ways that end the same are named
   together (`mergedSign`, e.g. 赤坂見附 「青山線・赤坂線　改札」, the two lines' gates one behind the other in the
   schematic); two exit boards, or a doorway's way and an exit board, become **one board of two rows** (each row its
   own accent bar, top 2.94 m over the floor, lower edge 2.02 m);
3. the two **moved together** where they meet only each other, or moved where it meets at most two, those then moved;
4. an exit board **stacked** over another exit board of its way that it does not meet;

and where a round clears none, a round only lessens the crossings, then clearing again. Where boards are still
crowded, the whole pass runs again from the boards as first hung in two other orders and the best run is kept.
A way whose exits would need more than one row of boards names its **unnumbered** exits by side only on its boards
(`exitBoardLabel`: 「南東側 約430m（番号なし）」 → 「南東側（番号なし）」, once for all of that side; numbered exits and
「A5付近（番号なし）」-style names keep their labels). Nothing here moves a gate, a doorway, a fence or a walk.

**Result (headless, `node` builds of each area, English and Japanese text): no crowded board left** at 東京
(丸ノ内線 M17 and every JR arrival J01 JK26 JC01 JT01 JE01 JO19 JU01 JF19), 上野 (G16 H18 J05 JK30 JJ01 JU02),
赤坂見附 (G05 M13), 大手町 (I09 M18 C11 T09 Z08) and 新宿 (M08 S01 E27 J17 JC05 JB10 JA11 JS20); 新橋 (G08 A10) and
銀座 (G09 M16 H09) stay clear. `view.boardsCrowded` is `[]` for all of them, and `view.boardsLeftOut` too.
`tests/area-sign-boards.test.mjs` holds 新橋 G08/A10, 銀座 G09/M16/H09, 大手町 M18/C11/I09, 東京 M17/JK26, 上野
G16/J05, 赤坂見附 G05/M13 and 新宿 M08/S01/E27 strictly (no clash, none across another, none crowded), I09 M17 G16
G05 M08 also in Japanese.

**What QA can look at (未實測: no browser here; text widths are an estimate, no fonts measured).**

- 赤坂見附 (off a 青山線 train, area entered): the 青山線 and 赤坂線 gates stand one behind the other in the schematic;
  their gate signs on the approach side are one board 「青山線・赤坂線　改札」, and the two transfer doorways' signs one
  board 「青山線・赤坂線　のりかえ・赤坂線　のりば」.
- 大手町 from a 三田線 train (`?qa-spawn=otemachi-free-concourse`): the 「地下連絡通路」 doorway sign and the
  「出口 D2 →」 board (the same way) are one board of two rows.
- 東京 / 上野 JR concourses: gate signs moved over or just before their gate line, or a little higher; doorway signs
  moved out from their door; at the short unpaid stub beyond the JC line's gate (東京 builds JT01, JE01, JO19: about
  4 m from the gate to the unpaid node, the floor ending 3 m beyond it) the exit boards narrower (1.7–1.85 m) and
  beside the gate sign, the unnumbered exits by side.
- 新宿 (the 新宿線 and 大江戸線 unpaid concourses, the JR 南口 side): exit boards stacked in two rows, unnumbered exits by
  side.

**Known limits.** The plan a station area is built from can differ between two loads of the same station: at a big
interchange `ComplexControl.prepare` turns exits to their street data while the other lines' courses still load,
so the tracks a headhouse keeps clear of depend on timing (seen at 新宿 M08: 204 or 208 boards). Both variants seen
were checked; another variant could leave a board crowded, which `view.boardsCrowded` would name. Build time of the
area view (`view.buildMs`, headless node, one run each, p57 → p58): 赤坂見附 G05 536 → 492 ms, 大手町 I09 1281 → 1203,
東京 M17 1199 → 1600, 上野 G16 968 → 1193, 新宿 M08 2765 → 3223, S01 2886 → 3804, E27 2944 → 3025, 東京 JO19 1402 →
3904 (the boards cleared only on a second run of the pass); areas already clear about +3–8 % (銀座 G09 839 → 868,
新橋 G08 870 → 930, 銀座 H09 762 → 827, 大手町 M18 1126 → 1137). The machine was shared, so treat these as rough.

## 銀座 「出口 B10 →」 board (p58)

**p59 changes this section.** Doorways no longer stand across the middle of a corridor: the exit B2 / 地下連絡通路 doorway
moved to (1251.2, 884.5), and the B10 corridor can be walked straight down its middle from `U:H` (tests/area-door-corridors).
The board now hangs at (1253.50, −1.45, 880.95), 7.8 m out from `U:H`, in the build from a 日比谷線 or 銀座線 train, and still
at (1251.70, −1.45, 877.83) from a 丸ノ内線 train. It is seen from `ginza-free-h` (headless Chrome screenshot, 2026-12-25), and
straight on for 7 s from `ginza-b10-board` the walker stays outside the gates of 銀座 B1. What follows is the p58 finding.

**p62 changes this section (QA p60: `ginza-b10-board-01-front.png`, face whole, 「→」 not hidden, right end against the
wall corner).** Measured headless in the scene as drawn (level rays from the board at its height; rays from 3 m straight
in front to points 0.03 m in from its ends), before → after:

| build (train) | centre (x, y, z) | out from `U:H` | nearest solid to the board | right end from 3 m straight on |
|---|---|---|---|---|
| G09 / H09 (銀座線, 日比谷線) | (1253.50, −1.45, 880.95) → (1253.13, −1.45, 880.81) | 7.8 → 8.1 m | 0.15 → 0.37 m (right end, corridor's right wall by the corner) | last 0.035 m hidden → clear |
| M16 (丸ノ内線) | (1251.70, −1.45, 877.83) → (1251.38, −1.45, 877.67) | 11.3 → 11.7 m | 0.20 → 0.50 m | last 0.245 m hidden (wall box at the corner, 0.26 m in front) → clear |

Still 2.6 × 0.52 m, yaw 30°, 2.55 m over the floor, text unchanged; no board crowded or left out. How: area/view.ts now
gives every exit board, once all boards are hung, a clear gap of `EXIT_BOARD_WALL_GAP` (0.3 m) to anything drawn as a solid
box at its height (walls, door walls and posts, vestibules, bulkheads) and both ends seen from straight in front
(`boardNearSolid`); a board short of that is slid along its face (up to 0.7 m) or moved along its way (up to 1.2 m), only
to a place clear of every other board, never narrowed. Here: G09/H09 0.3 m back along the way and 0.25 m left; M16 0.3 m
back and 0.2 m left (a slide alone met 「赤坂線 改札方面」). Exit boards that no such move clears stay where they were and
are named in `view.boardsAtWall` (at 銀座 G09/H09: 「出口 A1・A2・A3・A5・A7 →」, 「出口 C1・C2・C6・C8・C9 →」). The same pass
moves exit boards at other stations too (headless survey of the 17 area-sign-boards builds: 65 exit-board placements moved, each ≤ 0.93 m; no other sign, width or text changed). The
spawn `ginza-b10-board` (H09 build) now stands at (1254.64, −4.00, 883.41), camera yaw 30.0°, pitch 16.8°, 3.0 m in front
of the board, and the rays to all four corners of the board are clear (tests/qa-spawn-run asserts it now). The stand
positions and walking directions further down are p58's. Not looked at in a browser (未實測).

p57 moved the exit board 「出口 B10 →」 (in the area built from a 日比谷線 train) out along its way so that it no longer
stands across the 日比谷線 gate sign 「恵比寿線　改札」 (恵比寿線 is the game's name for the 日比谷線). p57 QA did not see the
board in any of five views from `ginza-free-h`, so whether it is still there could not be confirmed. Headless findings
(node, `tests/ginza-b10-board.test.mjs` and the scripts behind this section; no browser was used, so what the screen
shows is 未實測):

- **It exists, once, at the same place in every build.** The area built from a 銀座線 (G09), 丸ノ内線 (M16) or 日比谷線
  (H09) train has exactly one exit board naming B10: 「出口 B10 →」 / 「Exit B10 →」, 2.6 × 0.52 m, centre at
  (1251.70, −1.45, 877.83), yaw 30°, hung 2.55 m over the B1 unpaid floor (y −4.00). It hangs in the exit B10 corridor
  that leaves the 日比谷線 unpaid concourse (node `U:H`), 11.3 m out along it and 1.1 m right of its axis (seen walking out),
  its face toward `U:H`. The board over the foot of the exit B10 stair, 「出口 B10」, is there too (centre
  (1229.31, −1.40, 841.38), about 54 m from `U:H`).
- **Why `ginza-free-h` does not show it.** From that spawn's end pose (paid side, 2.3 m before the 日比谷線 gate, yaw 48°)
  the board is 15.5 m ahead, beyond the gate, its face toward the camera and wholly inside a 16:9 view near the middle.
  But of 27 points spread over it only 9 can be seen: most of it is behind the door face of the doorway to exit B2 and
  the 地下連絡通路 (one doorway, two ways, area/vestibule.ts), about 11.5 m from the eye on the left of the way out, and
  its right end behind the B10 corridor's right wall (14.5 m). From 2.3 m past the gate in the same lane: 3 of 27; from
  `U:H`: 9 of 27. So it cannot be read from there; stand in front of it (below).
- **Its right (arrow) end is in the wall.** Its right end reaches 2.41 m from the corridor's axis (half width 2.2 m), into
  the corridor's right side wall at the corner with the 丸ノ内線 corridors (C4 / C5 / C7). Read straight on from 3 m, the
  rays to its right corners meet that wall at 2.85–2.96 m: the last ~0.2 m of the board, where 「→」 is drawn, may be
  hidden. Reported for the sign placement (area/view.ts); not changed here.
- **Walking straight to it goes through a doorway.** Walking from `U:H` straight down the middle of the exit B10
  corridor, the walker goes through the exit B2 / 地下連絡通路 doorway 6.2 m out (headless, the area walker's own steps;
  it arrives at that doorway's other end). The reach of a doorway (walker.ts: within about 1 m of its door line, within
  2.0 m of its centre line, heading less than 60° off its own direction) covers most of the B10 corridor 5.8–6.3 m out:
  walking parallel to its axis, every line from 2.0 m left to 0.5 m right of it goes into the B2 / 地下連絡通路 doorway,
  and 1.75–2.0 m right of it into the exit B4 doorway; only a strip about 0.75–1.5 m right of the axis gets through.
  Not changed here (doorway placement, area/plan.ts); a player heading for B10 is likely to be taken through one of the
  two doorways.

**Spawn `ginza-b10-board`** (`?qa-spawn=ginza-b10-board`): ride H H09 dir +1 → alight → tap-out → face-exit-board B10 3 m.
Off a 日比谷線 train, up to the 日比谷線 gate on B1, out through it (tap, with the map ride's admission: no fare is charged,
the IC balance and cash stay the game's starting ones), then on the unpaid side 3.0 m straight in front of the board,
facing it (camera yaw 30.0°, pitch 16.8° up, at its centre). It stands at (1253.21, −4.00, 880.43). The new step
`face-exit-board` takes the area's exit board naming that exit and walks there by a way that never walks into a doorway
(qa-area.ts `doorSafePath`: a 0.2 m grid over the walker's own floor and fare zone, body kept on the floor, off the gate
lines, straightened where a straight leg keeps to the same rules); it stops (`STOPPED …`) rather than go through one.
Ready note: `ready (facing 「出口 B10 →」 / 「Exit B10 →」, 3.0 m ahead, hung 2.55 m over the floor (B1, unpaid))`.

- **Node test** (`tests/qa-spawn-run.test.mjs`, `face-exit-board`): ready; outside the gates after one tap-out, never
  through a doorway; 3 ± 0.25 m from the board, straight in front of its face (cos > 0.97), camera yaw toward it
  (< 0.02 rad) and pitch at its centre; the whole board inside a 16:9 view at 66° vertical; no opaque part of the scene on
  the rays to its centre and to 0.6 of its half width either side; no other hanging board across it on the view (nearer,
  or up to 6 m beyond). The four corner rays are reported as a diagnostic (the right two meet the wall, as above).
- **Walking there yourself.** From `ginza-free-h`: X taps, W walks through the gate onto the 日比谷線 unpaid concourse.
  From the middle of that concourse (`U:H`, where the spawn's tap-out stops), the spawn's way is 7.0 m at camera yaw 26°
  (about 21° right of the gate's through direction, yaw 47°; it ends 1.05 m right of the corridor's axis), then 1.4 m at yaw 45°, then it turns to yaw 30° and looks up
  17°. In words: after the gate bear right into the exit B10 corridor and keep about 1 m right of its middle (not the middle,
  which goes through the B2 / 地下連絡通路 doorway on the left, and not hard against the right wall, which goes through the
  B4 doorway); the board hangs ahead over the corridor, about 11 m from the concourse; stop about 3 m short of it and look
  up. (Computed from the plan and the walker's rules; not walked in a
  browser.)

## 上野 exits 6 / 7 and 銀座 B8 / C1 / C2 / C6 / B10 (p62)

p60 QA did not get to 上野 exits 6 and 7, walked 銀座 B8 / C1 / C2 / C6 only to near their landings, and walked B10 only
from the 日比谷線 gate outward. `tests/area-walk-reach-p62.test.mjs` walks all of these headless with the game's own
StationArea (the walker, collision, gate lines, doorway hand-offs and exit tops of play; the camera turned toward each
waypoint of the plan's own runs, W in 0.12 m moves; each exit's street model loaded as the game loads it):

| walk | build | moves | largest move | y (m) | result |
|---|---|---|---|---|---|
| 上野 U:G → exit 6 → street | G16 | 403 | 0.137 m | −4.00 → −0.46 (hand-off; the top is 0) | on the street 「… 6 出口 · 地上」, no doorway taken |
| 上野 exit 6 street → U:G → 銀座線 gate, tap in | G16 | 434 | 0.137 m | −0.82 → −4.00 | inside the gates after 1 tap |
| 上野 U:G → exit 7 → street | G16 | 591 | 0.137 m | −4.00 → −0.44 | on the street, no doorway taken |
| 上野 exit 7 street → U:G → 銀座線 gate, tap in | G16 | 621 | 0.137 m | −0.82 → −4.00 | inside the gates after 1 tap |
| 銀座 U:H → B8 → street | H09 / G09 / M16 | 2153 / 2153 / 2162 | 0.137 m | −4.00 → −0.44 | on the street |
| 銀座 U:M → C1 → street | H09 / G09 / M16 | 1869 / 1869 / 1903 | 0.137 m | −4.00 → −0.47 (M16 −0.42) | on the street |
| 銀座 → C2 → street (U:M; in the M16 build C2's way leaves U:H) | H09 / G09 / M16 | 1989 / 1989 / 847 | 0.137 m | −4.00 → −0.42 (M16 −0.46) | on the street |
| 銀座 U:M → C6 → street | H09 / G09 / M16 | 682 | 0.137 m | −4.00 → −0.45 | on the street |
| 銀座 U:H → B10 → street | H09 / G09 / M16 | 892 | 0.137 m | −4.00 → −0.41 | on the street |
| 銀座 B10 street → B10 corridor → U:H → 日比谷線 gate, tap in | H09 / G09 / M16 | 913 | 0.137 m | −0.82 → −4.00 | inside the gates after 1 tap; past the mouth of the B2 / 地下連絡通路 doorway beside U:H without being taken through it |

(W moves 0.12 m; 0.137 m is that move on a stair, with its rise. The walker hands over to the street walk within 0.6 m
+ body radius of the exit top and 0.5 m of its height, so the last height inside is about −0.45, the street's level is 0.)
The same file checks the head room over every street exit's open stair mouth (where no street slab covers it, and
1.5 m on past its top) at 上野 (20 exits, 5340 rays) and 銀座 (28 exits): nothing of any exit's drawn street within 2.3 m
over the step. Before p62 there were 752 and 336 hits there: see *Stair mouths inside a building (p62)* below.
All of this is headless; in a browser it is 未實測.

**Yaw** is the game's camera yaw (forward is (−sin yaw, −cos yaw)): 0° looks north, 90° west, 180° south, 270° east.

**上野 exit 6 / 7.** Spawn `ueno-exit-6` / `ueno-exit-7` stands 1.2 m short of the stair foot facing up it; W climbs
(7.2 m of stair, 4 m up) and goes out onto the street. Walking from `ueno-free-concourse` (it stands at U:G, (2383.4,
−4.00, −3539.2), outside the 銀座線 gate): to exit 6, 49.3 m: yaw 44° 36.3 m → yaw 113° 4.5 m (onto the landing before
the stair) → yaw 23° 8.5 m (up the stair: foot (2353.7, −4, −3564.8), top (2350.8, 0, −3571.4)). To exit 7, 71.8 m:
yaw 48° 4.8 m → yaw 72° 22.6 m → yaw 60° 34.7 m → yaw 153° 9.8 m (up the stair: foot (2327.3, −4, −3564.4), top (2324.1,
0, −3558.0)). The station menu's fast travel to exit 6 or 7 puts the walker on the landing before the stair instead. Back
down: S on the street walk returns just below the top, facing down the stair; the same legs reversed lead back to U:G and
the gate (X at its reader, W through).

**銀座 B8 / B10 (日比谷線 side).** From `ginza-free-h`: X taps, W through the 日比谷線 gate to U:H (1.6 m past the gate
line). To B8, 259.5 m: yaw 137° 5.0 m → 46° 119.4 m → 30° 5.9 m → 12° 8.6 m → 282° 14.1 m → 270° 18.7 m → 220° 68.4 m →
186° 5.4 m → 226° 4.3 m → 319° 9.8 m (the stair). To B10, 108.3 m: yaw 36° 19.9 m → 49° 48.0 m → 310° 10.9 m → 328° 2.6 m →
221° 10.2 m → 232° 4.6 m → 63° 2.3 m → 229° 9.8 m (the stair). (The first leg to B10 keeps to the corridor's middle; since
p59 the middle no longer goes through the B2 / 地下連絡通路 doorway.)
**B10 the other way round:** on the B10 street walk press S until it hands back to the station: the walker stands just
below the B10 top, facing down the stair (yaw 49°). Then: yaw 49° 9.8 m (down the stair to its landing) → 243° 2.3 m →
52° 4.6 m → 41° 10.2 m → 148° 2.6 m → 130° 10.9 m → 229° 48.0 m → 216° 19.9 m to U:H; the 日比谷線 gate is 1.6 m on at yaw
227°: X at the reader, W through.
**銀座 C1 / C2 / C6 (丸ノ内線 side).** From `ginza-free-m`: X taps, W through the 丸ノ内線 gate to U:M. To C6, 82.7 m: yaw
312° 0.5 m → 338° 10.7 m → 9° 61.7 m → 36° 9.8 m (the stair). To C1, 229.3 m: yaw 312° 0.5 m → 41° 42.0 m → 6° 5.5 m →
37° 74.4 m → 86° 97.1 m → 49° 9.8 m (the stair). C2 in this build (M16) is reached from the 日比谷線 side: from U:H,
102.6 m: yaw 137° 5.0 m → 68° 27.5 m → 87° 60.3 m → 139° 9.8 m (the stair); from U:M first yaw 237° 7.0 m through the
doorway to the 日比谷線 unpaid side, then 227° 13.0 m to U:H. (Legs computed from the area plan; each was walked by the
headless test above, not in a browser.)

### Stair mouths inside a building (p62)

An exit that is a doorway in a mapped building (its headhouse is 'none': 「the entrance is a doorway in a mapped
building; its stair is inside that building」) has its stair turned into that building. The station air over a stair to
the street ends 0.3 m under the street (so the pavement stays over its deep part), so the building was drawn from there
up: its underside, a facade-finished face looking down, lay across the stair's open mouth from about 0.5 m below the top
to where the street slab begins (0.26 m over the step 1 m down, 2.3 m over it 4.7 m down). 上野 2, 6, 7, 8 and the
unnumbered NE exit; 銀座 A7, A11, A12, B3, B8, C6, C8, C9. Now (area/station-air.ts `mouths`, exit-scene.ts) such a
building is drawn with the open mouth cut out of it, from 0.3 m under the street to 3.3 m over it (a ceiling stays above
that), and the street's ground and ways are not drawn over the open mouth (`mouth`: a terrain cell is opened by its centre
only, so a diagonal stair kept corners of cells over it, 1 m over the step at 上野 7).
Also: an exit's street in the area no longer draws the headhouse of its street walk's far exit. That exit has a top of
its own drawn at its own ground; drawn again at this exit's ground it stood higher or lower (上野: exit 7's doorway
canopy 2.0 m over its stair top, from the street of the unnumbered exit 50 m west of it, 1.5 m under its own).
Not changed: 銀座 B1's mapped headhouse (an OSM shelter) has parts 0.4 m over the step across the sides of its stair top and
a face 0.3 m under the street over its stair's side; left out of the check (`tests/area-walk-reach-p62.test.mjs`).

## Ticket machines outside the gates (p65, issue #17)

p61 QA (Muse) at 京成上野 (KS01): outside the gates Y, Q and `\` showed no ticket machine and no IC top-up, so a fare journey
on the new private main lines could not be started there (the 「IC ¥0」 it read was the p8 practice wallet's text; since
p65 the HUD at a reader shows the fare ledger's IC balance, the card the gate checks). The free-walk station area now has
ticket machines (券売機・ICチャージ, the existing ticket machine model and screen, kind `local`: ordinary tickets to the
line's stops at the game's fares and IC top-up ¥500 / ¥1,000 / ¥2,000 / ¥5,000 from cash, all on the fare ledger) outside
every line's gate (`src/station-access/area/machines.ts`): one bank of two machines (one where the wall has room for
only one) against a side wall of the line's unpaid gate run, or of the first corridor walked from its unpaid concourse,
within 12 m of walk from the gate line, never in a lane, at a junction, a doorway, a stair or exit top or on a wall prop.
They are solid to the walker. Standing in front of one (within 1.25 m of the middle of its front, on its floor, outside
the gates) the HUD offers 「券売機・ICチャージ (Y)」 and the hint 「券売機：Y で乗車券・IC チャージ · IC 残額 ¥n」.
Not changed: fares (gameFare / icCost), the gates, the p8 practice route (銀座線 G09 ↔ G08: its own machine on Q, the
practice wallet), and the platform walker's concourse (machines still only at 銀座 G/M/H and 東京 JR there).

**Spawn `keisei-ueno-machine`** (`?qa-spawn=keisei-ueno-machine`): ride KS KS01 dir +1 → alight → tap-out → face-machine
1.0 m. Headless run (tests/qa-world.mjs, no browser): the KS gate line at (2119.95, −4.00, −3501.50); the two machines'
origins at (2121.50, −3503.50) and (2121.36, −3504.29), 1.70 m and 2.50 m past the gate line, 1.88 m left of its axis
(their backs against the corridor's east wall), facing yaw −79.9°; the spawn ends at (2120.10, −4.00, −3503.25) on B1
outside the gates, camera yaw −79.9°, pitch −28.0° (toward the screen). The ready note: 「facing the ticket machine
(券売機・ICチャージ, Y), 1.0 m ahead, 2 by the KS gate: 41 destinations, IC ¥1000, cash ¥5000」 (the ledger as the game starts
it: cash ¥5,000, IC ¥1,000).

What to check in a browser (not checked here: no browser was used, nothing about the look is claimed): the two machines
stand against the wall beside the gate, not through it; Y (or the button) opens the machine; a top-up moves cash to IC;
a ticket to 日暮里 lets the gate in at KS01 and is taken at 日暮里's gate; the gate's lanes and the corridor stay walkable.
Headless (`tests/area-ticket-machines.test.mjs`): the machines' places and the lanes' clearance at KS01, the offers and
prices (gameFare from KS01), the top-up, the ticket taken in at the KS gate by the area walker and used up at 日暮里
(RailWorld.crossGate there), and a machine by every gate of every OH, KO and KS station area.
