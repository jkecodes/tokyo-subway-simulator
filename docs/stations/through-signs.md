# Through-service nameplates and direction boards (#5)

Platform signs at through-service (直通運転) stations now show that the train continues onto another company's line.

## What changed

- **Nameplates and column signs** at a junction station show every joined line's station number side by side, with the platform's own line first: 渋谷 shows Z01 + DT01 and F16 + TQ01, and 目黒 on the Meguro Line shows MG01 + N01 + I01. Each mark sits over its own operator tile. The marks go through `drawMark` with raw feed codes, so the shipped build still shows the fictional aliases (ST01 + DN01, MJ16 + YM01). Lines joined by through service are no longer listed as のりかえ (transfers) on the nameplate, exit sign or route map.
- **Direction boards** name the cross-line terminus and carry a 直通 tag with the partner line's mark and name (JA / EN / 繁中, repainted when the language changes):
  - on a base line whose end in this direction is a junction: 渋谷 on the Fukutoshin Line reads 横浜 方面 (through to the Toyoko Line); 押上 on the Hanzomon Line reads 渋谷・中央林間 方面.
  - on a through route: the next junction ahead and the far terminus, for example 渋谷・横浜 方面 at 和光市.
  - Because this follows the course's direction, every station on that line in that direction gets the same through destination, not only the junction.
- **Per-operator sign styles** (`src/scene/operator-sign-style.ts`): Metro-family, Toei-family, JR-family, Tokyu-family and private-line signs each have their own palette, stripe weight and type treatment (JR-family Latin uses Barlow Condensed capitals). The Metro family keeps the previous colours. Only the bundled Noto Sans JP, Inter and Barlow Condensed fonts are used. On a through route, each platform takes the style of the line it is on (FT at 代官山 is lettered as Tokyu-family).
- **Layout**: `fitText` shrinks a line, then wraps at ・ onto two lines, rather than squeezing or cutting it. `markRow` fits 2–3 marks in the nameplate's left block.

## Where the data comes from

Junctions are derived from `throughRoutes` (`src/through.ts`) and each through route's stop list in `public/data/rail.json`: the station where the station-number prefix changes is the hand-over. Termini are the through route's end stops. Nothing is hand-listed.

| Station | Lines joined | Status |
| --- | --- | --- |
| 渋谷 | Z01 ↔ DT01 (ZD), F16 ↔ TQ01 (FT) | Done: marks and boards |
| 目黒 | MG01 ↔ N01 (NM), MG01 ↔ I01 (IM) | Done: marks and boards |
| 和光市 | F01, end of FT | Board only: 渋谷・横浜方面. No partner mark; the line beyond 和光市 is not in the data |
| 押上 | Z14, end of ZD | Board only: 渋谷・中央林間方面. No partner mark; the lines beyond 押上 are not in the data |
| 中野, 西船橋 | JB ↔ T (TB) | Done automatically from the data |
| 綾瀬 | C19 ↔ JL19 (CJ) | Done automatically from the data |
| 中目黒 | H01 / TQ03 | Not done: no Hibiya ↔ Toyoko through route in the data |

## Limits

- 元町・中華街 is not in the data. FT ends at 横浜 (TQ21), so boards read 横浜方面.
- Partner lines that the data does not have get no mark: beyond 和光市, beyond 押上 on the Hanzomon Line, and between the Asakusa Line and other operators at 押上.
- A base line's board shows the through destination only when the course's own end in that direction is the junction. Chiyoda Line courses toward 北綾瀬 pass 綾瀬 but end on the branch, so their boards stay as before.
- Not checked in a browser: no screenshots were taken for this change.
- Colours, marks and lettering are original to the simulator. They do not copy any operator's real signs.
