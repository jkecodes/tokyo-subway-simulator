# Urban data around the exits of the 30 audited stations (p28)

Before p28 the ground above many exits was bare: the game found no `public/data/urban` cell within 260 m and fell back to the simplified zoom-13 basemap (streets only, no buildings) or to nothing. `scripts/streets/station-urban.py` fetched OpenStreetMap buildings and streets (Overpass API, ODbL 1.0, © OpenStreetMap contributors) for every 256 m cell within 400 m of an exit of the p27 stations and added them to `public/data/urban` in the existing pack format; see `public/data/urban/README.md` for the rules (heights, exclusions, widths) and the rebuild commands. Existing cells were not touched.

## Result (p27 audit script re-run, same 2,626 trips)

* `empty-lot` rows: **431 → 0**. Every street exit of the 29 stations with a generic complex now loads `urban` data (before: 21 stations had the basemap only, 3 had nothing: 横浜, 大宮, 立川).
* Size of `public/data/urban`: 6,373,247 bytes → 8,846,825 bytes on disk (+2.5 MB, +39 %); 552 new cells, 74,847 buildings, 34,438 street segments, 42 packs touched (10 existing packs gained cells, 32 packs are new). Elevated outlines (`layer`≠0, 168 buildings) and exact duplicate road rows (same OSM way fetched for two neighbouring stations) are left out.
* **Side effect, needs a decision:** `no-headhouse` rows 18 → 112. 40 are the game's own design (the entrance node lies in the wall of a larger mapped building, so the stair is inside it); 72 are exits where every orientation of the procedural headhouse meets a train envelope or a now-mapped building. See "Open points".
* `steep` rows 36 → 32: the street data changes where the exit headhouses can stand and so which way a few stairs run; no walk was edited.
* 渋谷 has a hand-built walk (no generic complex), so it is not in the audit; its street cells already existed.

| # | Station | Street data before | Street data after | empty-lot | New cells | New data (gzip KB, cells counted for the first station that needs them) | Buildings ≤80 m of an exit (median) | no-headhouse | Ground at an exit |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 新宿 | basemap 80 | urban 80 | 80 → 0 | 52 | 199 | 36 | 0 → 12 | [webp](urban-extension/新宿.webp) |
| 2 | 渋谷 | — | — | 0 → 0 | 16 | 78 | — | 0 → 0 | — |
| 3 | 池袋 | basemap 46 | urban 46 | 46 → 0 | 32 | 186 | 30 | 0 → 8 | [webp](urban-extension/池袋.webp) |
| 4 | 東京 | basemap 32 | urban 32 | 32 → 0 | 39 | 83 | 5 | 2 → 6 | [webp](urban-extension/東京.webp) |
| 5 | 新橋 | basemap 26 | urban 26 | 26 → 0 | 26 | 95 | 17 | 1 → 14 | [webp](urban-extension/新橋.webp) |
| 6 | 横浜 | none 40 | urban 40 | 40 → 0 | 29 | 81 | 12 | 0 → 10 | [webp](urban-extension/横浜.webp) |
| 7 | 北千住 | basemap 9 | urban 9 | 9 → 0 | 21 | 190 | 33 | 0 → 0 | [webp](urban-extension/北千住.webp) |
| 8 | 品川 | urban 2 | urban 2 | 0 → 0 | 6 | 13 | 14 | 2 → 2 | [webp](urban-extension/品川.webp) |
| 9 | 秋葉原 | basemap 12 | urban 12 | 12 → 0 | 22 | 124 | 30 | 0 → 2 | [webp](urban-extension/秋葉原.webp) |
| 10 | 高田馬場 | basemap 10 | urban 10 | 10 → 0 | 21 | 134 | 34 | 0 → 1 | [webp](urban-extension/高田馬場.webp) |
| 11 | 上野 | basemap 20 | urban 20 | 20 → 0 | 27 | 147 | 28 | 0 → 6 | [webp](urban-extension/上野.webp) |
| 12 | 大宮 | none 1 | urban 1 | 1 → 0 | 16 | 49 | 3 | 0 → 0 | [webp](urban-extension/大宮.webp) |
| 13 | 大手町 | basemap 41 | urban 41 | 41 → 0 | 15 | 51 | 4 | 0 → 11 | [webp](urban-extension/大手町.webp) |
| 14 | 有楽町 | basemap 13 | urban 13 | 13 → 0 | 6 | 20 | 4 | 0 → 2 | [webp](urban-extension/有楽町.webp) |
| 15 | 押上 | urban 7 | urban 7 | 0 → 0 | 19 | 124 | 60 | 0 → 1 | [webp](urban-extension/押上.webp) |
| 16 | 中野 | basemap 2 | urban 2 | 2 → 0 | 15 | 118 | 50 | 0 → 1 | [webp](urban-extension/中野.webp) |
| 17 | 目黒 | urban 3 | urban 3 | 0 → 0 | 3 | 10 | 20 | 3 → 3 | [webp](urban-extension/目黒.webp) |
| 18 | 川崎 | basemap 2 | urban 2 | 2 → 0 | 19 | 74 | 5 | 0 → 0 | [webp](urban-extension/川崎.webp) |
| 19 | 西日暮里 | basemap 6 | urban 6 | 6 → 0 | 18 | 95 | 56 | 0 → 1 | [webp](urban-extension/西日暮里.webp) |
| 20 | 恵比寿 | basemap 11 | urban 11 | 11 → 0 | 17 | 84 | 30 | 0 → 0 | [webp](urban-extension/恵比寿.webp) |
| 21 | 神保町 | basemap 9 | urban 9 | 9 → 0 | 19 | 69 | 59 | 0 → 4 | [webp](urban-extension/神保町.webp) |
| 22 | 市ケ谷 | basemap 14 | urban 14 | 14 → 0 | 23 | 59 | 21 | 1 → 6 | [webp](urban-extension/市ケ谷.webp) |
| 23 | 飯田橋 | basemap 19 | urban 19 | 19 → 0 | 25 | 96 | 30 | 2 → 8 | [webp](urban-extension/飯田橋.webp) |
| 24 | 立川 | none 2 | urban 2 | 2 → 0 | 18 | 69 | 19 | 0 → 1 | [webp](urban-extension/立川.webp) |
| 25 | 錦糸町 | urban 5 | urban 5 | 0 → 0 | 8 | 47 | 27 | 5 → 5 | [webp](urban-extension/錦糸町.webp) |
| 26 | 四ツ谷 | basemap 5 | urban 5 | 5 → 0 | 14 | 55 | 9 | 0 → 0 | [webp](urban-extension/四ツ谷.webp) |
| 27 | 九段下 | basemap 8 | urban 8 | 8 → 0 | 4 | 7 | 18 | 0 → 1 | [webp](urban-extension/九段下.webp) |
| 28 | 五反田 | urban 12 | urban 12 | 0 → 0 | 4 | 18 | 28 | 2 → 2 | [webp](urban-extension/五反田.webp) |
| 29 | 日本橋 | basemap 18 | urban 18 | 18 → 0 | 6 | 22 | 20 | 0 → 4 | [webp](urban-extension/日本橋.webp) |
| 30 | 日暮里 | basemap 5 | urban 5 | 5 → 0 | 12 | 79 | 24 | 0 → 1 | [webp](urban-extension/日暮里.webp) |
Per-station numbers: `docs/stations/urban-extension.csv`; audit files before / after: `docs/stations/concourse-audit/raw/` and `…/p28/`; table above: `docs/stations/concourse-audit/p28/summary.json`. Each picture is the view at the top of the exit with the most buildings within 80 m that has a headhouse (`SHOTS=<audit dir> node scripts/stations/concourse-audit-browser.mjs`).

## Open points

1. **Headhouse placement against real buildings.** With real footprints, `npm test` fails 3 tests in `tests/exit-headhouse.test.mjs` (they pass on the p27 data): (a) 120 of 2,011 exits (6.0 %, limit 5 %; p27 data 84 = 4.2 %) have the surveyed point inside an *estimated* carriageway (OSM residential streets are 4.5 m wide in the width table, as in `compile.py`, and the game treats everything wider than 4 m as carriageway); (b) 九段下 3b, where the exit lies 0.8 m from the wall of the 26-storey 北の丸スクエア (the game's doorway rule only catches entrances within 0.6 m of an outline), and (c) 銀座 A2, where a small mapped outline sits on the exit and the stair cannot be fitted into it, block the view from the stair. These are placement rules in `src/station-access/exit-street.ts`, not data errors, and were not changed. A trial fix for (c) that stops the replaced shelter from being drawn made A2 pass, after which 銀座 A11 (a facade about 1 m outside the door) failed; it was not kept. Dropping elevated outlines (`layer`≠0) from the data did remove 63 of the 175 "no headhouse" rows (they were decks and station hulls extruded to the ground) but did not change these three failures.
2. Heights are the OSM `height` tag, else storeys × 3.1 m, else the renderer fallback; many Tokyo buildings carry neither.
3. OSM outlines inside 大手町 / 東京 / 有楽町 are large merged blocks, so those stations show few (median 4–5) but large buildings within 80 m.


*p32: street widths in these cells were re-estimated from OSM `width`, `lanes` and `sidewalk` tags (see `public/data/urban/README.md`); the road-width remarks in "Open points" above describe the p28 state.*
