# Walk from the train to the exit landing
In **Ride → Interior**, stand up (E if seated), line up with an open door on the **platform side** and walk out using WASD. Your starting position is already beside a door. G or the **Alight** button performs the same doorway check. Once outside, the train can depart without you. To reboard it, walk onto its still-open sill, or press G at that doorway. Moving trains, wrong-side doors and closed doors are solid. The menu at the terminal also offers an option to walk out.

Follow the platform to its “Exit” stair. The HUD gives distance to its foot in **track coordinates** (↑ = train's heading, → = track-right), independent of where you look. Approach the lower flight from its bottom. Upstairs, approach the reader and press **E / Tap IC** before crossing the fare gate. The simulated tap works once, only at the reader and only from your current side. A second tap is required to return to the paid side. No accounts, NFC hardware, balances or payments. Continue up the exit stair to the marked landing; streets beyond it are intentionally not walkable. Leave via Pause → Back to network map if your train has already gone. “Ride” is one train's simulation, not a fleet of replacement services.

## Underground connections
A public basement is not a paid station. After an exit tap, a supported concourse has a **side passage** off the unpaid hallway between the reader and final stair. Step sideways into the signed connection. At a junction choose the next destination with **F / Select passage**, then physically walk the segment. Retrace the same corridor to return. Changing the selection never jumps the player or charges/taps a fare.

The support data contains 14 edges from the station-atlas work; nodes distinguish sides of station complexes. Examples:
- JR Tokyo Marunouchi side → Gyoko underground passage → Nijubashimae exit 7 ([area operator](https://tokyo-marunouchi.jp/ja/facilities/225)).
- Metro Tokyo Marunouchi side → OAZO basement → Tozai Otemachi ([Chiyoda tourism](https://visit-chiyoda.tokyo/app/spot/detail/323)).
- JR Tokyo **Keiyo** side → Tokyo International Forum B1 → **Metro** Yurakucho D5 ([Forum operator FAQ](https://www.t-i-forum.co.jp/contact/faq/)).
- Metro Hibiya/Ginza/Yurakucho via Midtown Hibiya ([operator](https://www.hibiya.tokyo-midtown.com/jp/event-space/)), and Ginza to Higashi-ginza via [GINZA SIX](https://ginza6.tokyo/access/).

The game uses representative station-side entries, not every platform-to-gate itinerary. Each public corridor is **schematic length and geometry**, not a survey, a real-time opening-hours promise, or an accessibility claim. Some edges in the shared source graph have no selectable starting station side. A far endpoint does not load another route's train or merge unrelated concourses. No continuous underground link to Nihombashi or Kyobashi was inferred from [Yaechika walking times](https://www.yaechika.com/access/). Outdoor walking transfers, street grids, station-specific fare-gate positions, multiple exit routes and real fare rules are separate work.

The lower staircase and its ceiling aperture share the station-atlas geometry contract. The upstairs hall, gates and bounded exit stair use original representative geometry. Platform bounds and stair sidewalls are enforced; small station furnishings are visual models rather than a full collision mesh.

## Verification
- `npm test`; `npm run build`.
- `npm run dev` then `node scripts/passenger/walk-browser.mjs` and `node scripts/passenger/walk-browser.mjs --left`. Set `PORT` for the chosen Vite port and `CHROME` if Chromium is installed outside Playwright; `CAPTURE_DIR` saves PNGs.
- The browser starts at the real map, selects a station, boards through the Ride button, sends keyboard inputs, asserts position/paid state and draws real WebGL frames. A deterministic frame clock avoids a slow shader compile using up the short initial dwell. Live feed is disabled. The equivalent baseline command `--baseline` against a separate server on commit `340b394` reproduces the aisle clamp (right offset 0.58 m), and the previous automatic return to the train as doors close.
