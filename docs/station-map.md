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
