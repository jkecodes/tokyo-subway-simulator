# Kuramae (Oedo E11) — operable vertical connections

**Scope: one station side; not a Tokyo-wide accessibility map.** This playable sample distinguishes the paid B3 platform lift, the unpaid A5 street lift and the A6 ascending escalators. A paid trip and an unpaid trip are not one continuous lift. A5 is not A6 and this feature does not make an accessible A4 interchange. All cabin/step/landing geometry, distances, trip times and control panels are original schematic game models; no photographs or operator art were copied. No real machinery or payment system is controlled.

## Play

Select **Kuramae, Oedo → Ride**. Walk through the open door on the platform side. Follow the passenger HUD:
- Beside the foot of the platform stairs, **U** enters the B3 lift lobby; the other entrance is just before the fare gate on paid B1. In the lift view, **U** calls the car; wait for open doors, **W** to enter, **U** selects the other of the two served floors. Walk back (**S**) after the doors reopen; **U** at the end of the lobby returns to the same side of the gate. A rider cannot cross a closed door or exit mid-trip. Press **E** at the reader, then walk through. Entry and exit require separate simulated taps.
- Before the final exit stairs on unpaid B1, **U** selects the A5 lift, or **I** the A6 stairs/escalators. The A5 lift works both ways; its surface landing is intentionally a bounded A5 lobby. It never dumps the player at the A6 street-transfer endpoint. On A5/1F walk back to the lift to descend.
- At A6, step onto the left ascending lane and stand still to be carried; **walk across the middle landing to the right lane** for the second flight. Fixed stairs beside the belts can be walked in either direction, including down from 1F. Up/down travel on the original station stairs is unchanged. At either end **U** leaves this schematic wing. The mirrored lane arrangement is representative rather than surveyed.
- Corresponding touch buttons live in the passenger panel. The passenger facing direction resets on entering/leaving each cutaway so the forward instruction is reproducible. Pausing also pauses both the lift and the escalators. A5 is not a street-exploration link.

## Evidence and limits

- [Toei Kuramae station](https://www.kotsu.metro.tokyo.jp/subway/stations/kuramae.html), station plan and facilities: Asakusa A17 and Oedo E11 are separate; the Oedo station lists two lifts and eight escalators in total. We do **not** model all eight units.
- [Toei Oedo lift inspection table, April 2026](https://www.kotsu.metro.tokyo.jp/subway/kanren/inspection/pdf/inspection202604_04.pdf), E11 rows: distinct A5 1F ↔ B1 gate-area and B1 gate-area ↔ B3 platform lifts. The table verifies floor pairs, not current operational status or exact coordinates.
- [Original photographed walkthrough: Oedo to Asakusa, A6](https://wadattsu261.com/content/kuramae-toeioedo-toeiasakusaline-transfer-information/), section 改札口から『Ａ６』出口へ: two upward segments with a manual change at the landing. Only evidenced ascending direction is simulated, not a live schedule. [Reverse-route account](https://tren.hatenablog.com/entry/a17-e11) shows the descending stairs at A6. No author images are included.
- The gate, car/stair traversal, verified station layout and stair aperture come from prerequisite commits f1a6178 and c339ad4. No other station inherits E11 facilities by proximity, route or station name alone. Extending coverage requires confirming entrances, floors, paid areas and directions, not cloning these fixtures to every station.

## Repeatable verification

Run `npm test` and `npm run build`. With `npm run dev` running, use `node scripts/facilities/kuramae-browser.mjs` (optional `PORT`, `CHROME`, `CAPTURE_DIR`). It boards via the real map, sends game keyboard inputs and samples real WebGL frames. It does not set the walker, gate, floor or cab position directly. For the unrelated open-train-door and ordinary-stair path, run `node scripts/passenger/walk-browser.mjs`. A deterministic simulation clock keeps shader compilation on software Chromium from consuming the dwell before input.

In low-memory software WebGL CI, `--facility-render-only` omits the inherited railway-world draw and shader compilation, **not** the new cabin/steps renderer, simulation, controls or gate checks. Alternatively `--flat-station` draws the inherited station meshes with one neutral material. `FACILITY_TEST_TEXTURE_DIR` can supply lower-resolution copies of the existing railway JPGs. Report which mode was actually run; reduced graphics are not evidence of full-quality station rendering.
