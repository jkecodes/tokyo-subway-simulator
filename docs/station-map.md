# Station map (`?stationmap=<station>`)

An isometric, floor-by-floor picture of one station complex: platforms, concourses, fare gates, stairs and
escalators, exit numbers, the transfer list and a "you are here" marker. Rotate it, pick a floor, switch Japanese /
English / Traditional Chinese. Labels use the game's fictional line names (`src/identity.ts`).

Open it with a URL; the game itself is not started:

```
/?stationmap=渋谷
/?stationmap=表参道&lang=en&floor=-2&rot=30&at=G-
```

| Parameter | Meaning |
| --- | --- |
| `stationmap` | Station name as the game spells it (`渋谷`, `新宿`, `大手町`, `表参道`, `赤坂見附`). An unknown name lists the names it knows. |
| `floor` | `all` (default) or a floor index: `0` street, `-1` B1, `-3` B3, `1` 2F. |
| `rot` | Start angle in degrees about the vertical axis. |
| `at` | Where the marker stands: a platform id (`G+`, `H:B3E`), a node id or an exit key. Default: the first platform. |
| `zoom`, `lang` | Zoom factor; `ja` / `en` / `zh-Hant`. |

Controls: drag to rotate, wheel to zoom, Shift-drag to pan, ←/→ rotate, ↑/↓ change floor, `0` all floors.

## Where the data comes from

Nothing is drawn by hand. `src/station-map/build.ts` builds the same objects the walk uses and `model.ts` reads them:

- `complexPlan()` → `Complex` (`src/station-access/complex*.ts`): platform faces and floors from the game's track geometry,
  the walk network (stairs, escalators, concourses, gates, passages), the transfer links and their paid/unpaid state.
- Exits: the survey (`docs/stations/exits/exits.csv` → `exits.generated.ts`), else the OSM atlas. Their positions are real;
  an exit the plan cannot walk to is drawn dashed and marked unlinked.
- Shibuya: the hand-built `shibuyaNet` / `shibuyaFaces` (`src/shibuya/plan.ts`: B3/B5 platforms, the B4 passage, the Hachiko and
  Dogenzaka gates, the underground mall, exits A8 / A6b). Lines it does not model and the other surveyed exits come from the
  generic plan and are drawn unlinked.

**What is schematic:** floor spacing in the picture (4 m real, one layer per floor drawn apart), corridor routes, gate and stair
positions, and platform length where the course's own platform is not at hand. Exit positions are not schematic.

## In the game

While walking in a station the map opens over the game (verified on a Shibuya platform and in a Shibuya guided trip; generic complex trips, Kanda, Kamata and the Toranomon / Azabudai walks use the same code but were not opened in a browser):

- key **'** (the apostrophe / quote key; `Quote`) or the visible 「駅マップ」 button (also in the F2 control list). **M is not used** — it is the game's HUD toggle. The
  binding is `station-map` in `src/controls/bindings.ts`, walking context only; `docs/controls.md` is regenerated from it.
- the game is paused behind it (stage `station-map`, the same pause/resume path as the line chart); **Esc**, the ✕ button or the
  game's own pause key closes it and the walk resumes where it was.
- "you are here" is the walk's real position (`src/station-map/from-game.ts`): the point shown by the game's own inset map
  (`currentMap(world).center`). On a platform the marker stands on the map's platform for the course's line (where the walk really is when
  the map's platform is there, else the middle of that platform). Shibuya's hand-built platforms used to be drawn from OSM and sat up to ~110 m from
  the course's platforms (TQ 111 m, F 75 m, DT 60 m, Z 12 m); since p16 each takes the position, direction and length of the course platform of its
  first line (`mergeShibuya`), and the underground net nodes follow the nearest platform, so the walk's marker is on the platform the player stands on.
  The B3/B5 passage between the platforms is therefore schematic in length; the hand-built face with no course platform keeps its own place. In a guided trip the floor is the walk's own height / 4 m; in the street phase it is the street; elsewhere the eye height above
  the terrain.
- inside the overlay: **V** switches 3D / 2D (M stays the game's), Esc closes; the other keys are the ones listed above.

`window.stationMap` stays for scripts (`open(name,opts)`, `setPlayer`, `setFloor`, `setView`, `selectExit`, `close`). `index.html` still routes `?stationmap=…`.
`scripts/station-map-game.mjs` drives it in a real game (software WebGL): walk, open with the key, check the pause, Esc and ✕.
Screenshots: `game-3d-shibuya-platform.webp`, `game-3d-shibuya-trip.webp`, `game-2d-shibuya-trip.webp`.

## Surroundings plan (2D) — `?stationmap=渋谷&view=2d`

A north-up plan of the streets within 500 m of the station, paired with the 3D map. One toggle (「站內 3D／周邊 2D」, key `V`) switches
between them; both show the player's marker (`window.stationMap.setPlayer`, on the street for a player below ground, with the floor named).

| Parameter | Meaning |
| --- | --- |
| `view` | `3d` (default) or `2d`. |
| `exit` | Exit number (`A8`) or key to light in both maps; in 3D the walk to it from its fare gate is drawn and listed. |

Linking: clicking an exit in the 3D map opens the plan on it (highlighted); clicking one in the plan returns to the 3D map with the
route drawn from its fare gate (gate name, stairs / escalators with their floors, metres) and listed in the side panel. The exit chips
in the side panel do the same as a click on the picture in 3D, and just highlight and centre in 2D.
`window.stationMap.setView('2d'|'3d')` and `selectExit(key)` do the same from code.

Drawn, and from where (nothing is hand-drawn):

| Layer | Source |
| --- | --- |
| Streets, buildings | `public/data/urban/` neighbourhood packs (OSM line work and footprints) where one covers the area; else the street lines of `public/data/city13.bin` (no buildings — the note at the bottom left says which). Same loading order as the exit streets (`ComplexControl.streetData`). |
| Exits and their numbers | `exits.generated.ts` through the map model; red = the plan has a walk to it, grey = surveyed position only. Exits without a number are marked but not labelled. |
| Other stations | The network stops (`rail.json`) within range, with their line marks (fictional names and colours). |
| Different-name street transfers | `streetTransferRows` (the nine rows). The line between the two stations is **straight and schematic**: the data gives the walk's length for 京急蒲田→蒲田 (800 m) and whether it is inside the gates, not its route. Without a recorded length the label says "straight line, schematic". |
| Landmarks | `src/scene/landmarks/catalog.ts` (position, footprint, orientation). Names exist in English only. |
| Underground platforms | The station plan's platforms, projected onto the street as dotted rectangles. **Schematic.** |
| Sidewalk band | A pale strip along streets 6 m or wider. **Schematic**: no sidewalk data exists in the game. |

Where nothing is known the plan says so: no street data → "no street or building data in this area"; no landmark / station / transfer
in range → "none in range". Controls: drag to pan, wheel to zoom about the pointer, `+`/`-`, `0` or ◎ back to the 500 m picture.

Screenshots: `docs/station-map/2d-*.webp` (the five stations; `2d-shibuya-en.webp` in English with exit A8 chosen) and
`link-1-3d.webp` → `link-2-2d-exit-A8.webp` → `link-3-3d-route-A8.webp` (3D → click exit A8 → 2D → click it → 3D with the route).
