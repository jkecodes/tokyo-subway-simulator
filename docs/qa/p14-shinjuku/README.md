# P14 Shinjuku browser verification

- Chromium: M08 player boarded, alighted, exited through the normal fare reader, walked from the Metro Promenade into the sourced west reroute, and reached the Odakyu gate's public side. [Actual screenshot](M08-odakyu-public-side.png). Chromium renderer crashed after capture, so the remaining Keio/Koshu/Busta legs are not claimed as browser passes.
- Chromium J17 Busta test alighted and reached the public side of the gate. The first floor-run remained blocked in the test harness by a hidden single-choice select (now fixed); a later software renderer crashed loading J17. Busta floor traversal is a collision-aware CommerceWalk test, not a complete browser confirmation.
- Ten public threshold pairs, closed-store boundaries, Busta floor paths, timed lift, upward-only escalator, and live local minimap have explicit Node regressions. No bus service, new Keio/Odakyu rail service, through-shop path, or fare behavior is claimed.

The Odakyu screenshot used the dated 12/19 fixed west-detour map but a 12/18 synthetic simulation clock. The rerun script now uses a 12/19 clock; the image is not evidence of time-based switching. Each Shinjuku rail stop code is unique across commerce sites; new public sites carry no rail endpoints. The runtime suite on this evidence-identical source has 723 passes, 0 failed, 0 skipped, plus a successful production build.
