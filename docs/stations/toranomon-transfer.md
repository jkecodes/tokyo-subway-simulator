# 虎ノ門 ↔ 虎ノ門ヒルズ | Walking transfer

**Use the two separate stations on the route map.** AY07 and EB06 are the game's display codes. Source and routing IDs remain G07 and H06. Selecting the dotted gate link in the map inspects the other station: it does not move the player. Open the transfer diagram for levels, the two gates and the optional entrances.

| Place | What the player can do | Evidence / limits |
| --- | --- | --- |
| Toranomon, B1 | Step out of an open car, move to the marked westward transfer entrance on the platform. Enter the transfer scene (F). Walk to the Nishi-shimbashi gate, tap (E) and physically cross it. | [Toranomon station diagram](https://www.tokyometro.jp/station/toranomon/yardmap/index_print.html); [Metro accessibility handbook](https://www.tokyometro.jp/safety/barrierfree/pdf/barrierfree.pdf). The two sides of the Ginza line have platform-level gates. Entry position on the existing game platform is approximate. |
| Public underground gallery | W/S walks along the guided path. Mouse/A/D looks around. At a labelled optional turn use F, walk to the public landing, return to its junction with S and rejoin with F. Ignore either turn to continue on the main path. | [Metro interchange leaflet, 2020](https://www.tokyometro.jp/info/files/200514_toranomon_norikaeeki.pdf) identifies the public underground walk as about 450 m, separate from the ~400 m and ~600 m street options. The independently drawn model uses the published approximate scale, not a surveyed length to the post-2023 gate. |
| Public detours | Exit **B3** at the **Business Tower** is an *exit identifier*, not basement level 3. The B2 Station Atrium is a separate optional public-space visit beside the H06 ticket-gate concourse. | [Current H06 exit list](https://www.tokyometro.jp/station/toranomon-hills/yardmap/index_print.html), [facility access](https://www.toranomonhills.com/access/train.html), [Metro/UR 2023 reconstruction](https://www.tokyometro.jp/news/images_h/metroNews230621_g15.pdf). No retail floors are traversed. |
| Toranomon Hills, B2 gate → B1 platform | Tap the other gate and cross it. Use the platform approach, choose a direction, then F to leave the transfer view on the platform. Wait (or J to skip to the next approaching train), then walk into the correctly aligned open door. Same flow in reverse. | [Current H06 floor plan](https://www.tokyometro.jp/station/toranomon-hills/yardmap/index_print.html). Both platform sides use the B2 concourse beneath the B1 platforms, not the temporary 2020 fare gates. |

**What is not claimed:** surveyed gate/access-centre coordinates, retail interiors or opening-hours simulation, a wheelchair-accessible itinerary, actual fares, fare/time-limit rules, or an architectural replica. Side branches, widths, floor heights, exact bends, material finishes, and platform entry trigger positions are original schematic approximations. Cross-station travel requires **two explicit gate taps while walking**; no automatic boarding. The local minimap is a *schematic*, not an OSM geometry or surveyed north-up trace.

**QA reproduction from this branch:**

1. `npm test` and `npm run build`.
2. Start `npm run dev`, then `node scripts/passenger/toranomon-browser.mjs` and `node scripts/passenger/toranomon-browser.mjs --reverse`. If using a system Chromium set `CHROME` to its binary; optionally set `CAPTURE_DIR` to capture both platforms, gates and public detours.
3. The browser fixture uses the real station map, real keyboard/touch controls and original station materials (low quality software WebGL). The timetable clock is frozen at test start and frame cadence is deterministic; speed, positions, doors, fare state, collision and boarding are not set by the test. Hardware frame rates and all service hours are not tested.

## Verified candidate

- **368/368** unit tests and production client/worker build passed.
- **G07 → H06**: actual runtime alighting → B1 gate tap out → optional public detours and back → B2 gate tap in → H06 platform. Let P195 leave with player still on platform. Waited for the next simulated service **P197** to approach and open its doors, then physically walked aboard.
- **H06 → G07**: opposite transfer, both side branches and distinct taps. Reached the G07 platform towards Shibuya, waited for **P185**, walked aboard. Both directions reject boarding from the passage or the wrong/closed side. Browser player checks took place at a fixed daytime service epoch, not a live service guarantee.
- **Map**: the actual picker in each direction retained two station markers; the exit-gates entry navigated to the other station's own service list. Source references and schematic limits above.

| Nishi-shimbashi B1 sign | Station Atrium landing | Next train at H06 |
| --- | --- | --- |
| ![Gate sign](toranomon-evidence/G07-origin-gate.jpg) | ![Public atrium](toranomon-evidence/G07-atrium.jpg) | ![Back aboard H06](toranomon-evidence/G07-reboarded.jpg) |

| Current H06 B2 sign | Business Tower B3 exit | Next train at G07 |
| --- | --- | --- |
| ![Gate sign](toranomon-evidence/H06-origin-gate.jpg) | ![Optional public landing](toranomon-evidence/H06-business.jpg) | ![Back aboard G07](toranomon-evidence/H06-reboarded.jpg) |
