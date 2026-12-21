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
ride spawns take a few seconds of walking, Busta 4F two 4-second lift rides. After `ready` the game is
ordinary play: walk, look, tap, take the train.

An unknown id does nothing (the map opens as usual; the console lists the known ids).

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
| `shinagawa-konan` | 品川 2F 東西自由通路（港南口側） | commerce landing JK JK20 (shinagawa-east-west-2f) → enter-commerce → stand | East (港南口) end of the free passage, facing west toward the Shinkansen and JR gates. | <http://127.0.0.1:5287/?qa-spawn=shinagawa-konan> |
| `shinjuku-yamanote-noriba-14` | 新宿 山手線 14番線（渋谷・品川方面）階段上 | ride J J17 dir +1 → alight → stair-landing | Paid side at the top of the J platform stair (next stop 代々木), facing down the stair: back face of the transfer board, "14番線　のりば". Walk forward (W) to go down to the platform. | <http://127.0.0.1:5287/?qa-spawn=shinjuku-yamanote-noriba-14> |
| `shinjuku-yamanote-noriba-15` | 新宿 山手線 15番線（池袋・上野方面）階段上 | ride J J17 dir -1 → alight → stair-landing | Paid side at the top of the J platform stair (next stop 新大久保), facing down the stair: "15番線　のりば". | <http://127.0.0.1:5287/?qa-spawn=shinjuku-yamanote-noriba-15> |
| `ikebukuro-exit-14` | 池袋 出口14（西側） | ride J J13 dir +1 → alight → tap-out → exit-walk 14 | Ikebukuro J: off the train, out through the gate (tap), the exit 14 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ikebukuro-exit-14> |
| `ikebukuro-exit-37` | 池袋 出口37（東側） | ride J J13 dir +1 → alight → tap-out → exit-walk 37 | Ikebukuro J: off the train, out through the gate (tap), the exit 37 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ikebukuro-exit-37> |
| `ueno-exit-8` | 上野 出口8 | ride G G16 dir +1 → alight → tap-out → exit-walk 8 | Ueno G: off the train, out through the gate (tap), the exit 8 corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-8> |
| `ueno-exit-5b` | 上野 出口5b | ride G G16 dir +1 → alight → tap-out → exit-walk 5b | Ueno G: off the train, out through the gate (tap), the exit 5b corridor, then the street. | <http://127.0.0.1:5287/?qa-spawn=ueno-exit-5b> |
| `shibuya-exit-a6b` | 渋谷 出口A6b（道玄坂改札・スクランブル交差点側） | ride Z Z01 dir +1 → alight → shibuya-exit A6b | Shibuya second exit: Hanzomon B3 platform, through the 道玄坂 gate (tap), up A6b, then the street. | <http://127.0.0.1:5287/?qa-spawn=shibuya-exit-a6b> |
| `ginza-a9-corridor` | 銀座 A9 方面通路（駅構内道具） | ride G G09 dir +1 → alight → tap-out → exit-walk A9 | Ginza G: out through the gate (tap), stopped part-way along the guided corridor toward A9 (posters, AED, hydrant box, gate display). | <http://127.0.0.1:5287/?qa-spawn=ginza-a9-corridor> |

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
- Not available: spawning inside the gates without boarding, or on a train between stations. Those
  would need a paid state set by hand, which this tool does not do.
