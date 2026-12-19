# Azabudai Hills: public concourse, not a rail interchange
Kamiyacho H05 exit 5 and Roppongi-itchome N05 exit 4 are independently gated stations. [Access](https://www.azabudai-hills.com/access/) lists both as directly connected. [Opening notice and route diagram](https://www.azabudai-hills.com/assets/files/topics/20251022_notice.pdf) and [Mori Building completion notice](https://www.mori.co.jp/press/release/20251029_1/) date completion of the Residence B / Central Walk link to 29 October 2025. [Mori's fact book](https://www.mori.co.jp/_mori_assets/files/assets/3f2dbd9a710d4daaaa8451a27e512959/9c3a2fc03b694c7799ec64f51dc6bd1f/230808_2.pdf#page=61) quotes approximately 700 m for the east–west pedestrian connection, **not** a measurement of Central Walk by itself.

The game route is a schematic interpretation of the station square, Garden Plaza, market area and Central Walk. Corners and district sequence follow the opening diagram; lengths of individual segments, widths, heights, lighting, doors and finishes are not independently surveyed. Rendering materials are original, not operator photos or extracted floor plans. Only the public path is traversable; no invented shop interiors, free railway transfer, all-night access or exact lift itinerary is implied. Facility and railway floor names are not interchangeable. Real-world operating hours are unverified; the simulator is not a journey planner.

## How to walk and reproduce

Start a regular Hibiya ride at H05 or a Namboku ride at N05. Walk through the open train door, climb the platform stairs, tap **E** and walk through the exit gate. At the signed public passage beyond the gate, step through the side opening or use **F**. Walk the full public gallery with WASD; F cannot jump across it. You can reverse direction and retrace it. At the far signed lobby, **F** enters the other station **outside** its paid area, carrying over simulation time. Tap that station's gate, descend, and wait at an actual door bay. The incoming train cannot be boarded until it is stopped with its doors fully open.

The station picker keeps two independent markers joined by a dotted *public passage*; its destination entry browses the other station's routes, it does **not** move your player or give you a fare transfer. The walk uses the named arrivals via the [H05 diagram](https://www.tokyometro.jp/station/kamiyacho/yardmap/index_print.html) and [N05 diagram](https://www.tokyometro.jp/station/roppongi-itchome/yardmap/index_print.html). The [Residence B B1 facility sheet](https://www.azabudai-hills.com/floor_map/residence-b_b1.html) is distinct from the Metro levels. The gallery is navigable, but its profile is schematic and this build does not reproduce or validate all actual individual lifts/escalators.

| Actual game test | Result |
|---|---|
| H05 exit 5 → N05 exit 4 | Public gallery walked to 700 m; new gate blocked before tap. Approaching/partially opening train also blocked. Walked aboard Namboku P098, departed. |
| N05 exit 4 → H05 exit 5 | Same assertions in reverse. Walked aboard Hibiya P157, departed. |
| Map and sign | From each origin the real picker opened the distinct destination via the dotted public passage and returned; 3D gate and signed destination lobby rendered in each direction. |

![Both public walks, signed lobbies and waiting trains](azabudai-player.webp)

Verification: 367/367 Node tests; production build passed. The browser fixture uses original production materials, real player keyboard/controls, the normal world renderer for captures and a deterministic weekday simulation clock. Software Chromium, offline service data; not a hardware performance benchmark, operator fare transfer recognition or independent Muse sign-off.

With the development server running, execute `node scripts/commerce/azabudai-player.mjs H05` and again with `N05`. Set PORT to match your dev server (fixture default 5667), CHROME to a local Chromium binary if necessary, and optionally CAPTURE_DIR for all eight PNGs.
