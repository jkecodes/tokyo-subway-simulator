# JR East (Tokyo area) and Tokyu lines: status and design

Status:
- **Playable (23 lines on top of Yamanote):** JR Keihin-Tohoku, Chuo Rapid, Chuo-Sobu Local, Saikyo, Joban Local,
  Joban Rapid, Keiyo, Musashino, Nambu, Yokohama, Yokosuka, Shonan-Shinjuku, Tokaido, Utsunomiya; Tokyu Toyoko
  (internal code `TQ`, because `TY` is the displayed code of another line), Den-en-toshi, Oimachi, Ikegami,
  Tamagawa, Setagaya, Kodomonokuni, Meguro, Shin-yokohama. Yamanote is code `J`.
- **Done (first pass):** six through routes (`src/through.ts`, built by `scripts/lines/through.py`): FT 副都心線+東横線, ZD 田園都市線+半蔵門線 (reverse), NM/IM 目黒線+南北線/三田線, TB 中央・総武線+東西線+中央・総武線, CJ 千代田線+常磐線各駅停車. Rolling stock, operator and feed are those of the first line; the junction stop is shared, stop codes change at the junction. Not covered: Odakyu, Tobu, Seibu, Sotetsu, JR lines beyond N02 range; no live feed.

How the lines are built:
- `scripts/lines/traindisplay.py` reads station order, codes, names, kana readings and coordinates from the
  Train-Display data files (text only, nothing executed).
- `scripts/lines/build_lines.py` follows the MLIT N02 legal lines hop by hop, falls back to a chord, removes
  backtracking, smooths, relaxes the track around each platform, simplifies, then writes keys into
  `public/data/rail.json` and `courses.json`. `yamanote.py` / `add_yamanote.py` do the same for the loop.
- Client tables: `src/lines.ts` (`meta`), `src/identity.ts` (names, operators, marks), `src/train/fleet.ts`.
  Lines without a hand-tuned entry fall back to the line colour (station theme) and the Yamanote audio set.
- Three operators were invented to match the existing fictional names: Kanto Passenger Railway (hexagon mark,
  JR lines), Josei Express Railway (diamond mark, Tokyu lines), plus the two existing ones.

Limits shared by all new lines (code-checked, not checked against the real railway):
- Platform side is `left` for every station and every platform is a side platform. The real door side and island
  platforms are not modelled.
- Rail height is nearest known ground + 6 m. Scenery data covers few of the new routes, so windows are mostly empty.
- Hops without usable N02 track are straight chords before smoothing: the Joban Rapid, Shonan-Shinjuku,
  Tokaido and Utsunomiya lists in Train-Display only contain express stops, so some hops are 5-10 km chords.
- Long lines are cut at 70-80 km from the first station. Fleet dimensions are approximations of each series.
- There is no live feed or timetable for JR or Tokyu lines; they are absent from the Worker stop data.
- Fictional names, line codes and operators for the new lines are invented placeholders.

Yamanote limits (verified against the code, not against the real railway):
- Four hops are straight chords because N02 has no usable track there (Ueno-Uguisudani, Nippori-Nishi-Nippori,
  Shinagawa-Takanawa Gateway, Hamamatsucho-Shimbashi); the path is smoothed so platforms are not kinked.
- Platform side is `left` for every station and all stations are modelled as one side platform; island
  platforms and the real door side are **not** checked.
- Rail height is estimated as nearest known ground + 6 m. Scenery data does not cover most of the route.
- The fictional operator is Kanto Passenger Railway, the line is the Grand Loop Line (GL) with a hexagon mark.
- There is no live feed or timetable for JR lines, so they are absent from the Worker stop data and the
  service-status dialog.

## What the engine needs for one new line

| Piece | Where | Notes |
| --- | --- | --- |
| Route code and display data | `src/lines.ts` `meta`, `lines`, `branches`; `src/identity.ts` `routes` | Codes are one letter today. The game shows fictional line and operator names, so every new line needs one. |
| Map stops and path | `public/data/rail.json` | `stops[{name,en,code,d,x,y}]`, `path[[x,y,d]]`, local Mercator metres, x east, y south. |
| Directional track | `public/data/courses.json` | Per direction: `path[x,z,d]`, `stops`, `zones[d,tunnel,kmh]`, `profile[d,altitude,half]`. |
| Rolling stock | `src/train/fleet.ts` | One `car(...)` row per series (E235 for Yamanote, Tokyu 5000 for Den-en-toshi, and so on). |
| Sound and signs | `public/audio/rail.js`, `src/scene/signs.ts` | Per-line parameters and transfer discs. |
| Tests | `tests/*.test.mjs` | Several assert 14 lines (`identity`, `smoke`). |

## Data source

`scripts/lines/n02.py` reads the MLIT railway data N02-25 (CC BY 4.0). It has geometry and station names
for Yamanote, Chuo, Sobu, Keihin-Tohoku (as Tokaido/Tohoku), Saikyo, Joban and all Tokyu lines. It has
**no station order, no station numbers and no distances.** Those must be supplied by the route
definition (for example JY01 Tokyo ... JY30 Yurakucho) and checked against a published source.

Findings from the Yamanote trial:
- The loop is split across four legal lines (Yamanote, Tokaido, Tohoku, Chuo). Stitching needs a 30 m weld
  tolerance.
- The naive shortest path hops between parallel tracks: 37.4 km against the real 34.5 km, and stations
  sit up to 148 m from the centre line. Restrict the route to one track and project stops onto it before
  using the distances.
- The engine is linear. A loop is modelled like the Oedo line: the first station repeats at the end.

## Through service (直通運転)

The game has none. A train whose destination is outside the playable track only runs to the boundary
station (`src/main.ts`, "Playable as far as ..."). Plan: build **through routes** as extra selectable
routes, the way the Marunouchi branch (`Mb`) already is, by joining two directional tracks at the boundary
station (offset `d`, concatenate `path`, `stops`, `zones`, `profile`). The engine then sees one long line.

Pairs to build (check each against the operators before shipping):
- Fukutoshin + Tokyu Toyoko (Shibuya), then Minatomirai.
- Hanzomon + Tokyu Den-en-toshi (Shibuya).
- Namboku and Mita + Tokyu Meguro (Meguro).
- Tozai + JR Chuo-Sobu local (Nakano, Nishi-funabashi).
- Chiyoda + JR Joban local (Ayase) and Odakyu (Yoyogi-uehara).

Open questions: a through train mixes rolling stock from both companies; the fleet table is one series per
route. Scenery data (`buildings.bin`, `riverside.bin`) only covers the existing corridors, so new surface
routes will look empty until that is extended.

## Order of work

1. Yamanote as a single-track pilot: fix the route, add fleet/identity/meta, make it boot and ride.
2. The other JR lines, one at a time.
3. Tokyu lines.
4. Through routes.
5. Update tests that count lines.
