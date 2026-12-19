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
| 中目黒 | H01 / TQ03 | Transfer only, on purpose: the Hibiya ↔ Toyoko through service ended in 2013 (see below) |

## 中目黒: shared platforms, transfer only (no through service)

The QA list asked for through-service data at 中目黒. It is deliberately not added, because no through train runs there now:

- The Hibiya Line ↔ Tokyu Toyoko Line through service ran from 29 August 1964. 15 March 2013 was the last day. On 16 March 2013 the Toyoko Line started through service with the Fukutoshin Line, and Hibiya through trains stopped. Since then every Hibiya Line train starts and ends at 中目黒. Sources: [中目黒駅](https://ja.wikipedia.org/wiki/中目黒駅) ("2013年3月15日までは両線で相互直通運転が実施されていた"), [東急東横線](https://ja.wikipedia.org/wiki/東急東横線) ("3月16日に副都心線直通開始とともに取りやめになった"), [東京メトロ日比谷線](https://ja.wikipedia.org/wiki/東京メトロ日比谷線) (through trains "当面の間休止"; the station "引き続き東急電鉄の管轄"), [Naka-Meguro Station](https://en.wikipedia.org/wiki/Nakameguro_Station).
- The platforms are still shared: 島式2面4線 on a viaduct. The Toyoko Line uses the outer tracks 1 and 4, and the Hibiya Line uses the inner tracks 2 and 3. Track 2 is for alighting only and track 3 is for boarding only. Track 1 serves 横浜 and track 4 serves 渋谷 ([中目黒駅](https://ja.wikipedia.org/wiki/中目黒駅); [platform guide](https://wadattsu261.com/content/nakameguro-tokyutoyoko-metrohibiyahome-info/)). Each island therefore has one Hibiya track and one Toyoko track, and passengers change lines across the platform. The repo data agree: `docs/stations/layouts/metro.csv` H01 and `private.csv` TQ03 say `shared_with` TQ/H, `pairs` has `H:H01` inner and `TQ:TQ03` outer, and `transfer-evidence.ts` has a shared paid area.
- The real station numbers are TY03 for the Toyoko Line (TQ03 in the feed) and H01 for the Hibiya Line. Each line's station-name board shows **only its own number**: TY03 on the Toyoko boards, and H01 on the Hibiya boards. Tokyu manages the station, so the Hibiya boards use Tokyu's design with the Hibiya line colour and a Metro-style number ([station visit, 2019](https://ameblo.jp/s-limited-express/entry-12587245562.html); [ekikabe H01](https://ekikabe.net/h01)).

What the game now draws at 中目黒 (`sharedTransferStations` in `src/scene/through-signs.ts`; the only entry so far):

- **Nameplate and column:** each line shows its own number only: EB01 on the Hibiya platforms, YM03 on the Toyoko and FT platforms (the fictional aliases of H01 and TQ03). The other line appears as a のりかえ mark on the nameplate, on the exit sign and on the route map. `transferLines` now holds the shared transfer filter used by all three.
- **Direction boards:** these show the line's own direction only. There is no cross-line terminus and no 直通 tag. Hibiya track 3 reads 恵比寿・北千住 方面. Hibiya track 2, where Hibiya trains end, reads 降車専用 / Arrival only · No boarding instead of "中目黒 方面". The Toyoko boards keep their ordinary text. The FT through route (Fukutoshin ↔ Toyoko) is still a real through service and keeps its 渋谷・和光市 board.
- **Track numbers:** 1 (TQ/FT toward 祐天寺), 2 (H arrivals), 3 (H toward 恵比寿), 4 (TQ/FT toward 代官山). They come from the station's real numbering, not from the generic 1/2 rule.
- **Cross-platform tag:** the right end of each direction board's band shows the other line's mark and a のりかえ tag in the player's language. For the Hibiya platforms it reads 横浜本線 向かい側でのりかえ / Cross-platform: Yokohama Main Line / 對面月台轉乘 横浜本線, and the Toyoko platforms show 恵比寿線 in the same way. These are the existing fictional names from `identity.ts`. No new names were made.
- **Sign family:** all platform signs at 中目黒 take the Tokyu-family style, because the station is Tokyu-managed. The stripe keeps the Hibiya line colour on the Hibiya platforms.
- **Fit:** `tests/through-signs.test.mjs` measures the tag in ja, en and zh-Hant with `estimateWidth`. Each label stays on one line at 16 px or more, inside its room, with every character kept. Its leftmost mark clears the route-name area. The 降車専用 heading fits at full size.

## Limits

- 元町・中華街 is not in the data. FT ends at 横浜 (TQ21), so boards read 横浜方面.
- Partner lines that the data does not have get no mark: beyond 和光市, beyond 押上 on the Hanzomon Line, and between the Asakusa Line and other operators at 押上.
- A base line's board shows the through destination only when the course's own end in that direction is the junction. Chiyoda Line courses toward 北綾瀬 pass 綾瀬 but end on the branch, so their boards stay as before.
- Not checked in a browser: no screenshots were taken for this change, nor for the 中目黒 change.
- Other terminals' arrival platforms still show the generic "<station> 方面" board. Only 中目黒 has a sourced 降車専用 entry.
- Colours, marks and lettering are original to the simulator. They do not copy any operator's real signs.
