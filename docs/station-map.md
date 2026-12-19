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

## Hooking it into the game later

`src/station-map/entry.ts` exposes `window.stationMap` (`open(name, opts)`, `setPlayer({x,z,floor})`, `setFloor(n|null)`, `close()`)
and exports `openStationMap`. A caller that knows the player's position passes it as `at: {x, z, floor}` or calls `setPlayer` on each
frame; the map never reads the game state itself. `index.html` is the only existing file changed.

## Surroundings plan (2D) — `?stationmap=渋谷&view=2d`

A north-up plan of the streets within 500 m of the station, paired with the 3D map. One toggle (「站內 3D／周邊 2D」, key `M`) switches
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

Screenshots: `docs/station-map/2d-*.png` (the five stations; `2d-shibuya-en.png` in English with exit A8 chosen) and
`link-1-3d.png` → `link-2-2d-exit-A8.png` → `link-3-3d-route-A8.png` (3D → click exit A8 → 2D → click it → 3D with the route).
