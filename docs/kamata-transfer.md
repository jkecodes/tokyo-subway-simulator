# Kamata: passenger transfers

蒲田 is **not** a single paid station covering all operators. Use the ordinary map/stop search. 京急蒲田 stays a separate station. No new Keikyu Main Line or Shin-Kūkō Line service is created.

| Change | On foot | Gates |
| -- | -- | -- |
| Tokyu Ikegami IK15 ↔ Tokyu Tamagawa TM07 | Around the buffers at the shared 2F terminus; platforms 1/2 ↔ 3/4 | None |
| Tokyu IK15/TM07 ↔ JR Keihin-Tōhoku JK17 | From Tokyu's 2F concourse via the west-side connection to JR's central gate; walk the stair to/from JR platforms on 1F | Tap out of one, tap into the other |
| JK17 ↔ airport line at AP11 (real KK11) | East exit on ground level → Pōpurādo → Asuto arcade → west-side deck → Keikyu gate. Reverse works. Tokyu riders may also use the public concourse toward the east exit. | Tap out and in again, no paid or discounted inter-operator transfer assumed |

**Controls.** Walk out of an open train onto the platform. Follow the distance cue to the transfer approach, choose the destination (and direction for JR), then press F. Walk with W/S, look around with A/D or the mouse, and use E at each physical reader. Unless you tap, walking forward **or backward** through that reader is blocked. For the Keikyu west-plaza route you may take the public escalator route or choose the lift, walk to the call point and press E. F only returns at the starting threshold or joins the destination platform after the full walk. Wait there and walk in through the correct side of an open, stopped train. No forced transfer to a vehicle.

**Source / geometry limits.**
- [Tokyu Kamata](https://www.tokyu.co.jp/area/kamata/station/) and [platform diagram](https://www.tokyu.co.jp/railway/station_map/pdf/ik15-kamata.pdf): same paid area, four platform tracks. [JR East Kamata map](https://www.jreast.co.jp/estation/stations/478.html): Central Gate, JR ground platforms and second-floor concourse. [Keikyu station diagram](https://www.keikyu.co.jp/ride/kakueki/KK11.html): west deck entrance, ticket hall, lower and upper platform groups; tracks 4 and 1 can both serve airport trains. The playable transfer uses the lower group as a representative airport platform, **not** evidence assigning each simulated service a real departure track.
- [Keikyu: about 12 minutes between the two stations](https://keikyufaq.fastcloud.jp/fa/keikyucall/web/knowledge654.html). [Street source, re-creation steps, and license](kamata-street.md). Scale is a geographic estimate. The **787.8 m** street measurement stops at the entrance thresholds, not at either train. Neither straight-line distance nor an unconditional twelve-minute gameplay timer. Raw public map extracts © OpenStreetMap contributors (ODbL); GSI terrain as credited in the street document. Indoor turns, wall finishes, railings, stair count, gate positions and vertical distances are **representative**. Exterior lift access is not a claim that the complete route is step-free.
- Gates, station selection and platform service clocks are simulated; no real ticket, fare or schedule is implied. No live API is required to walk.

## Reproducing the walk

Start the Vite dev server on a known port in one terminal:

```sh
npm run dev -- --host 127.0.0.1 --port 5287
```

With Playwright's Chromium installed (or `CHROME=/path/to/chromium`), run each journey sequentially in a second terminal:

```sh
export PORT=5287
node scripts/surface/kamata-browser.mjs IK TM
node scripts/surface/kamata-browser.mjs TM IK
node scripts/surface/kamata-browser.mjs IK JK
node scripts/surface/kamata-browser.mjs JK IK
node scripts/surface/kamata-browser.mjs JK AP
node scripts/surface/kamata-browser.mjs AP JK
node scripts/surface/kamata-picker.mjs
```

The browser enters through the normal map station search and chooses a real playable service. Its deterministic simulation clock advances the application's own frame handler; it never assigns the player's position, paid state, door state or train. The software renderer samples frames rather than attempting to measure hardware frame rate. The rail feed is offline, giving repeatable fallback services. Optional `CAPTURE_DIR` saves POV frames. For constrained CI only, `STREET_TEST_TEXTURE_DIR` accepts resized copies of the existing material JPEGs without replacing station geometry, street artwork or game state. The fixtures do not verify rush-hour timetables, screen reader access, physical hardware performance or a fully step-free transfer.

**Developer verification (2026-12-19).** All six journeys above passed, including normal terminal disembarkation, the two-gate barriers, the west lift/escalator routes and waiting for/open-door boarding onto the connecting train. The native picker separately passed at Japanese/1040 px, English/1024 px and Traditional Chinese/393 px. [Per-journey results](qa/kamata-transfer-results.json). These are not an independent Muse sign-off nor a pixel-accurate station comparison.

![Player-view captures of the Keikyu fare approach, west deck lift, public street and destination JR platform](images/kamata-transfer-verified.webp)
