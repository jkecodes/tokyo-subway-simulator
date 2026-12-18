# Passenger LCD: reference coverage

The over-door travel quads still carry two side-specific Three.js canvas textures, with normal perspective, depth testing and occlusion. The existing fictional mark renderer and local Noto Sans JP are used; there is no HTML overlay and no runtime connection to the reference project.

| Fixture | What to look for |
| --- | --- |
| M / Mb 2000-series | Up to 16 stations, travel direction left to right (eight places per panel). Japanese and English bodies each hold for seven seconds; a known interchange adds a third slot. Approaching a station splits the consist diagram on the left from the physical door-side cue on the right. |
| J E235, Tokyo loop | At a fixed driving position: near stops, complete loop, upcoming door-side and passenger notice in 11-second slots; alternating body language every 5.5 s. JO E235 uses the non-loop map. |
| Representative E233 / E231 / E131 groups | Family-specific near, whole-line, transfer, formation or door slots instead of always showing the same 19-stop strip. |
| Tokyu and through services using a Tokyu consist | Japanese and English near/full pages, conditional transfers, notices, then a platform-to-door sequence on approach. Driving slots last 10.15 seconds. |

The number of cars, highlighted car, operation phase, service calls and animated door opening come from the simulator. Transfer pages show the simulator's connected, nearby same-name lines; the differently named Awajicho / Shin-ochanomizu / Ogawamachi interchange is verified by [Tokyo Metro](https://www.tokyometro.jp/station/awajicho/index.html) and [Toei](https://www.kotsu.metro.tokyo.jp/subway/stations/ogawamachi.html). The display uses the game's fictional line identities. Estimated minutes are not a published timetable.

**Not a pixel-identical port.** The non-Metro two-panel companion composition, schematic formation, service advisories and some headers are adaptations. Kana, Chinese and Korean name rotations, complete interchanges (especially differently named ones), exit/facility diagrams, detailed stock artwork and every stock's page/transition choreography remain incomplete. Series not explicitly mapped keep their previous display. Do not infer actual platform/exit locations from the schematic. No source artwork or station data from the reference project is distributed.

**Repeatable checks:** run `npm test` and `npm run build`. Start `npm run dev`, then run `node scripts/test-passenger-lcd.mjs`. It loads the actual simulator models and physically mounted WebGL textures, sets a deterministic phase and clock, and compares sampled body pixels and texture revisions in Chromium. Set `CHROME` to an installed Chromium executable, `PORT` to the Vite port, and optionally `LCD_SCREENSHOTS` to a temporary output directory. The check is not a whole-game performance benchmark.
