# Road/rail crossings in the playable scene

This branch depends on `codex/tokyo-track-sections` at `cd811844eee8b75e2cdb109167ed2e782437a959`, itself based on `feature/train-vision`. Compare against the track branch to review only the crossing work. See the [underlying survey and its uncertainties](track-structures.md). This is passenger/cab scenery, not railway operating or signalling software.

### What is actually on the screen?

* **973 deduplicated site IDs across 31 selectable route IDs** survive the current geometry checks in at least one direction; a through-service or the opposite direction does not count the site twice. There are visible gameside gates at **437**, warning lights at **331**, and synthesised bells at **327**. The remainder have roads and rail panels without unevidenced hardware. These are not claimed to be all real crossings or field visits.
* **Setagaya (display RM, route ID SG): 15 sites in each direction**, all with observed or tagged barriers, four with checked warning lights. No site-specific bell is asserted on this line from this snapshot. A missing light/bell on screen is not evidence that the real equipment is absent. The base survey had 69 SG nodes, only 28 close enough to at least one direction. Multiple rail nodes for one road are not multiple barriers.
* **Wakabayashi / Kan-nana is not a normal gated crossing.** The [Metropolitan Police](https://www.keishicho.metro.tokyo.lg.jp/about_mpd/shokai/ichiran/kankatsu/setagaya/koban/04.html) and [Tokyu](https://www.tokyu.co.jp/area/wakabayashi/article/arti-01K1YXN3N0SZNJF6RMRBSYBKAZ/) identify traffic lights, no crossing bells or barriers. The four mapped nodes are one complex in the database; they are 30–34 m off the current simulated alignment, so **no mesh or sound is placed there**. To show it, first correct and audit both directional paths and the two carriageways. Never snap arbitrary road/rail line intersections.
* Road angle measured from road ways; widths use tagged widths where available, otherwise illustrative 4 or 6 m. Models are original geometry, not a scale copy of every gate or streetscape. No signals, lights or bells are assumed from a nearby, unrelated street. The roads have no traffic or pedestrian interaction in this change.
* Roads follow grade and have slots for both sets of rails. Parapets and synthetic trackside walls are opened around each footprint. The actual vehicle simulation, wheel path, door and collision systems are unchanged. When either simulated train approaches, tagged gates lower and/or lights alternate; they stay closed for the consist, then rise. Distances and curves are deliberately game-only. The optional original bell fades by listener-car distance and shares master volume and pause. No field recording is redistributed.

### Method, rights and reproducibility

`public/data/crossing-sites.json` is a derived database licensed under **ODbL 1.0**, © OpenStreetMap contributors (Geofabrik Kanto). See [data credits](../public/licenses/data.md). Its keys point back to the physical node/way records of `road-rail-crossings.json`; the PBF SHA must match. The generator clusters adjacent track nodes along the same road topology (bounded 22 m walk, no turns at junctions); signal-only Wakabayashi is the explicitly grouped two-carriageway exception. IDs are the smallest constituent node, not a survey-assigned crossing identifier. Some sites may still be missing or split. Ambiguous, very close sites are not overdrawn.

The source crossing inventory matches individual travel directions within 14 m. Survey-only points are **not** render input. A follow-up screenability check rejects water, contradictory covered/bridge evidence, overlapping station geometry, non-transverse roads and unresolved overlapping road footprints. 1,012 unique IDs have an aligned direction before this check. It does not imply the existing course or the surrounding city is a fully surveyed reconstruction.

Four Setagaya IDs have additional photo evidence ([Natrium's original field survey, 2026-05-25](https://natrium.jp/fumikiri/tokyu/setagaya/sancha/index.html)). These documented facts supplement incomplete OSM equipment tags. No source photographs or sounds are bundled. The pictures show lights, not whether a bell sounded.

| OSM site | Evidence used |
| --- | --- |
| 390307342 三軒茶屋1号 | [Photographed looking toward the terminal](https://natrium.jp/fumikiri/tokyu/setagaya/sancha/sancha_01.jpg), first crossing west of the tram stop, light head visible |
| 1030731701 西太子堂1号 | [Lamps by the road](https://natrium.jp/fumikiri/tokyu/setagaya/sancha/nishi_01.jpg) |
| 427596731 西太子堂2号 | [Lamps and striped barrier](https://natrium.jp/fumikiri/tokyu/setagaya/sancha/nishi_02.jpg), subtype not asserted |
| 1312648522 若林3号 | [Lamps at the labelled crossing](https://natrium.jp/fumikiri/tokyu/setagaya/sancha/wakabayashi_04.jpg) |

Run from the repository root:

```sh
python scripts/track-structures/crossing_sites.py /path/to/kanto.osm.pbf
node scripts/track-structures/crossing-report.mjs
npm test
npm run build
npm run dev  # separate terminal
node scripts/track-structures/test-crossings-browser.mjs
```

Set `PORT`, `CHROME` or `CROSSING_EVIDENCE` for a different test server, Chromium executable or output screenshot folder. The browser check boards SG through the actual station picker and stages a game-only seek to reduce test waiting; it checks projected crossing pixels in both the real cab and a passenger window. Other routes are covered by source checks and the full directional coverage report, not an observed trip at every crossing.
