# Playable station pins and public corridor QA

Scope: active **playable** rail network on parent `6aa8d33`, not the separate geographic atlas overlay. No new tracks, boarding service, fares, or transfer tunnels are inferred here.

## Two reported duplicate stations

| Search | Before (station rows) | After | Preserved boardable routes |
| --- | ---: | ---: | --- |
| 和光市 / Wakōshi | 2 | 1 | 豊洲 TY01 (`Y`); 明治通り MJ01 (`F` and `FT` through variant) |
| 多摩川 / Tamagawa | 3 | 1 | `TQ` + `FT`; `MG` + `IM`, `NM`; `TM` |

[Tokyo Metro](https://www.tokyometro.jp/station/wakoshi/index.html) lists Y01/F01 together; its [station-door notice](https://www.tokyometro.jp/news/2012/pdf/metroNews20120327_01.pdf) identifies tracks 2 and 3 as used by both subway lines. [Tobu](https://www.tobu.co.jp/railway/guide/station/info/7304.html) also serves the station; this change does not invent a playable Tojo train. [Tokyu's Tamagawa station plan](https://www.tokyu.co.jp/railway/station_map/pdf/ty09-tamagawa_1.pdf) connects the high Toyoko/Meguro platforms to the lower Tamagawa platforms in the paid complex. A shared map pin does not mean a shared track or a single storey.

Run `node scripts/check-verified-hubs.mjs` against the dev server. With JA, EN, and zh-Hant it searches both names with station suffixes, selects **each** of the five lines and its local train, checks the through options, and re-opens the map pin to verify all choices survived. The same script with `--before` on the parent confirms the two/three original rows. Existing all-departure assertions ensure every legal direction/occurrence still appears exactly once. The source geometry and individual stop coordinates are unchanged.

## Network audit

[All candidate pairs, remaining unconfirmed cases and evidence](boarding-area-audit.csv). `node scripts/stations/audit-paid-markers.mjs` regenerates the CSV; append `--check` to detect drift. The scanner covers every played stop row; the six through overlays point back to their physical host stations. It finds cross-line names (including orthographic variants), candidates sharing a formal [MLIT N02-25](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html) geographical group under the existing route crosswalk, and separately sourced gate/public-walk links. N02 group IDs in this derivative are attributed to MLIT under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its limited crosswalk means it does not establish exhaustive real-world transfers. Matching a name, coordinates, train operator, or N02 group is **never itself a fare-area decision**.

Snapshot: 62 selectable journeys, 1,114 stop occurrences, 56 base lines and 911 base occurrences. 152 repeated station spellings. Of 531 candidate or reviewed pairs (not station counts): 195 share a verified paid area, 80 link via gates, 3 have a public walking connection, and 253 have no reviewed fare-area result. These are the regenerated follow-up counts including Kanda, not numbers of physical stations. Unreviewed pairs are retained separately rather than claimed to be distinct stations.

The new reviewed groups include the eight Y/F common stations north-west of Ikebukuro, the Tokyu Toyoko/Meguro corridor through Hiyoshi, key Tokyu local interchanges, and conventional-JR concourses. At Kamata and Musashi-kosugi the Tokyu platforms are grouped separately from JR, with a gated walking link, not a single shared pin. Ikebukuro Y/F remains marked as a gated transfer. Iriya H and JR JG remain separate despite an identical spelling. `src/station-picker/transfer-evidence.ts` supplies the operator source per group/edge. Cases explicitly marked **unconfirmed** stay separate: there is no assertion that every separate pin requires an exit gate. A connector is a map/selection aid, not a detailed accessible walking route.

## Ginza: the camera was looking at the wall

At normal walking height (~1.55 m above the floor), walk out at Ginza G09, go up, tap out, strafe into the free public branch toward Tokyo Midtown Hibiya. At 1180×800 with no turn, centre/left/right camera rays on the parent all hit the featureless stretched wall about 1–1.2 m away. Turning 90° in that same spot revealed the corridor; the player was not inside its wall. We retained free look and collision/gate logic rather than forcing the camera around. The public passage now has a dark plinth, transverse lighting/floor joints, a legible directional sign seen from the side, smaller return panels and two-sided overhead blades. At the same strafe pose, the centre ray hits the destination plaque at 1.11 m. Wayfinding follows the chosen branch and the travelled path; a dead end is distinct from an onward junction.

![Actual player camera: sideways and along the passage, before and after](ginza-passage-comparison.jpg)

Actual map → ride → off train → gate → public passage → back to platform in Chromium/SwiftShader, production station materials using 256 px inherited wall/floor texture copies and low settings. `PORT=5287 CHROME=/path/to/chromium WALK_TEXTURE_DIR=/path/to/small-material-jpgs CAPTURE_DIR=/path/to/output node scripts/passenger/walk-browser.mjs --public-passage` against `npm run dev`. Desktop viewport 1180×800; controlled simulation time, ordinary controls; the fixture turns the same production look handler to compare identical camera poses. For comparison, copy the harness onto the parent checkout and add `--before-passage`. No flat material override. The corridor represents verified public connectivity, not surveyed architecture/dimensions. The public gallery, paid side, gate tap, retracing and platform return remain distinct. Native hardware GPU performance and exact on-site sign designs were not verified.
