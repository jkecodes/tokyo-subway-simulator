# Tokyo simulator: integration and independent player QA

## Codex P34 · 29 站番線資料

分支 `codex/p34-tracks`，由 `claude/p31-urban-exits@aa034bfb27ee4951485da49326a3f0b15e727a31` 開出；番線資料提交 `1a8024228f8792c672a1650947d0d6e6b0215a49`（本段 STATUS 為後續文件提交）。[資料、逐站來源、授權與缺口](stations/tracks/README.md)。29 站、361 筆番號及 17 筆通過／引上等配線紀錄；34 筆地理順序可核對，327 筆為「查無」。已核對站名、JSON 欄位、逐筆來源和遊戲路線代號，未修改程式、測試、閘門或票價。無瀏覽器遊玩或截圖驗證。
## Codex · 車站光影（codex/station-lighting）

- 基底 `claude/p17-integrated@42885821f502ace8a2e439bde222aafe512e8dbf`。Blender 5.3 為 44 個 GLB 烘焙頂點 AO，另有地下側式、島式月台光照和出口牆腳遮蔽。共 9,855 bytes，失敗時保留原色。
- 花崗岩地板及車身使用現有環境貼圖，沿用 PCF。Low 關閉增強且不下載光照檔，Auto 日光／頭燈 1024／512，High 2048／1024。固定鏡位各檔無新增繪製呼叫。
- npm test 739 通過、0 失敗，npm run build 成功。Chrome 離線上車、加速、切換鏡位、駕駛、離開均通過。[四組改前改後截圖與各檔數據](qa/station-lighting/README.md)。
- RTX 5070 模擬 844×390 觸控視窗，銀座停車 Low／Auto／High 均 60.0 FPS，P95 16.8 ms。未測實機手機及長途熱降頻。地下月台採共用斷面，出口及車外用固定測試場景。

## Codex · 車站模型包（codex/station-models）

從 claude/p15-shinjuku 的 01775dfbf5d45aaf0f1c5380897754c370ebf390 開出。Blender MCP 自製 22 款、一般及低細節合計 44 個 GLB，合計 864,536 bytes。含 8 件設施、5 類出口各 2 款、4 件路旁設備。[尺寸、預算、重建及檢查方法](stations/model-pack.md) · [自製授權](../public/models/LICENSE.md)。保留原碰撞、閘門、車票及動態標牌，個別載入失敗時使用原建構方式。

- npm test 731 通過、0 失敗，npm run build 成功。station-clearance-audit 和 platform-collision 在方塊、一般 GLB、低細節 GLB 各 10 項通過。正式版 Worker 讀取 44 檔成功。
- Chrome 檢查淡路町、銀座、神田、新宿西口等月台／設施，五種出口標準測試輪廓、東西線路旁、滑門、低細節與損壞回退。正式版 smoke 已跑銀座上車、切換語言、行駛與退出。乘客地圖測試改用現行分號鍵，G 仍為車門操作。
- 未測實體手機幀率及每個實際出口。轉轍器箱只沿用原有路旁設備箱位置。保留既有特殊柱、屋頂與玻璃。尚未獨立驗收、未合併。

## P10 整合：快捷鍵、售票機與點選面板

在已合併 P8 與 P10 廣播的版本另開 `codex/tokyo-integrated-p10-controls`。605／605 測試通過，正式建置通過；JR 東京三台機組各 78 種操作／停用狀態已用桌面、觸控模擬驗過，澀谷出口／轉乘面板、地圖、售票機也實測游標釋放與回到 POV。未新增可搭乘的新幹線班次，未測實體手機。[日／英／繁中完整快捷鍵](controls.md) · [瀏覽器證據與邊界](qa/p10-controls/README.md) · [本輪完整差異路徑](qa/p10-controls/changed-files.txt)。

## 商業票務 × p8 整合：請看本輪驗收

分支 `codex/tokyo-integrated-p8`，雙親合併 `cdf3e76e7b11a2745a83ad54bec2ff14c45ff08d`。兩邊原測試均保留；新增 4 項跨功能回歸後，**576/576 通過**，正式建置通過。[本輪逐項玩家實跑、截圖與限制](qa/p8/README.md)。下方各段為來源版本的歷史紀錄，不能當作本輪截圖或獨立簽核。

## 商業連通道、蒲田與售票整合：開發端驗收完成，待 Muse 獨立驗收

Test only `codex/tokyo-commerce-ticket-integrated`. Combines the two complete Hills walks, the Tokyo commercial-access **inventory** (not 121 playable walks), Kamata geography / gameplay and local ticket machines, based on the independent Muse retest candidate `eedb6fc`. Cross-scene real gate transactions are integrated; walking between the two Tokyu platforms keeps the same admission. **403/403 tests, production build and six combined browser journeys passed**. [繁中測試表、玩家畫面與給 Muse 的驗收步驟](qa/commerce-ticket-integration.md)。Not released to main or independently signed off. High-speed train/seat/gate expansion, OAZO/COREDO and later 3D batches are separate.

**Earlier independent QA:** Muse completed regressions #1–4, which were closed. [#2 final retest](https://github.com/jkecodes/tokyo-subway-simulator/issues/2#issuecomment-7839218937) · [#4 final retest](https://github.com/jkecodes/tokyo-subway-simulator/issues/4#issuecomment-7839225386). Historical first-round results below do not reopen them and do not sign off this branch.

### Source-branch evidence: Azabudai Hills public walk
Originally on `codex/tokyo-azabudai-hills-link`: [sources, player directions, validation and screenshots](station-commerce/azabudai.md). H05 exit 5 ↔ N05 exit 4 via the public district route; distinct rail stations, no fare-transfer implication. Developer tested 367/367, production build and both actual walks/reboardings. **Muse:** independently try both directions with separate gate taps and waiting, view the destination concourse with HUD hidden, and distinguish the illustrative gallery/grade from surveyed building interiors. Not released to main; not an independent acceptance.

**This is the simulator, not a release or an instruction to merge.** Historical basis for the prior independent Muse retest: `codex/tokyo-muse-retest-integrated`. The previous visual candidate was `codex/tokyo-visual-fidelity@a150cdc0814586188bfae75ad94d02d8716476fb`. Its preserved base is `codex/tokyo-followup-integrated@c8a24a830f1060f4bae84efa14b67b3729f27c93`. Preserved baseline: `codex/tokyo-nightly-integrated@6aa8d33632082c3c8df70dc8929658d9461c1a84`, originally from `feature/train-vision@340b39458d930a064b3f78cde7c6e2efbfcbdfa2`. For every result record the exact checked-out commit (`git rev-parse HEAD`). Do not verify a moving branch name or infer a pass from the existence of code. “Integrated” means a change is present; it does not mean Muse has independently verified it.
## Claude 第三輪 · 直通站名牌／出口／站體／導引（2026-12-18，待 Muse QA）

分支 `claude/station-signs-exits-p3`，從 `fix/dot-tickets-p2@8e806fd` 開出。程式提交 `d79914410da35db4b932096b9c43510aad3eca4c`（本段 STATUS 是下一個提交；QA 請以 `git rev-parse HEAD` 核對推送後的完整 SHA）。npm test 391/391（撤回出口後；基準 370 加 21 項新測試），npm run build 成功，仍有大檔警告。未改 main、未關 issue。

- **#5 直通站站名牌：** 站名牌在直通站並列兩線站號（遊戲照既有規則顯示虛構線名，渋谷 Z01+DT01 顯示為 ST01+DN01、F16+TQ01 顯示為 MJ16+YM01），方向牌寫跨線終點加「直通」標，日英繁中三語。完成渋谷、目黒（MG/N/I）、中野、西船橋、綾瀬；和光市與押上只有方向牌（對方線不在資料內）；中目黒改為只轉乘、不直通（日比谷↔東橫直通 2013-03-15 已停，見 p8 段）；東橫方向牌寫「横浜方面」，因資料終點是横浜不是元町・中華街。[說明](stations/through-signs.md)
- **#6 出口：已撤回。** JKE 實玩：出口仍是同一條模板樓梯，柵欄外加的假樓梯與懸空出口建築底下沒有地形，看起來像走進異世界，且疑似造成車站與軌道穿模。整段出口改動（樓梯井封蓋、出口通道、假樓梯、出口建築）已 revert；改為照真實結構重做渋谷（見下一段）。
- **#6 站體：** 牆、柱、天花、照明、標示底依站／事業者區分；銀座、新橋、渋谷 18 個月台細做，其餘 890 個依 Metro／都營／JR／東急／私鐵分組，無通用材質。全部沿用既有 12 種原創程序材質。[說明](stations/station-finishes.md)
- **導引與標示：** 新增共用標示系統 `src/wayfinding/`，出口編號、のりかえ、方向牌、站名牌同一套版面、依事業者配色；站名牌與方向牌顏色也改由此系統提供。三語排版檢查 27,793 列、311 列換行、0 列溢出（以估算字寬測，非實際瀏覽器）。[說明](wayfinding-signs.md)
- **未變更：** 碰撞、閘門、月台邊緣、車門、樓梯步行邏輯與票價金額（walker、fares、topology、passages、geometry、furniture 皆未改）。

**未完成，誠實列出：**
- 沒有任何截圖：這個環境沒有可用的 Chromium，桌面／手機遊玩、渋谷站名牌、三站出口與站體前後對照、售票機 G08↔G09 回歸（`node scripts/passenger/walk-browser.mjs --tickets --reboard-after-walk`，加 `--left`、`--paper-trip`）都**沒有跑**，需要 Muse 用瀏覽器實測。
- 顏色、版面、出口建築位置都沒人用眼睛看過，需要調整。出口建築放在遊戲樓梯上方，不是實際出口位置，有路網地形處可能落在車道或與建物重疊。
- 月台下半部 platformExit 看板還沒改用新標示系統（`src/scene/signs.ts` 內舊版）；月台內出口編號只有 蔵前 A4/A6 有實測資料。
- 低畫質設定不會減少新增的天花構件；手機效能未量測。
- 材質與配色是原創詮釋，不是實地測量。

## Dot 第二輪 · 跨站票務（2026-12-18）

提交 2881348f7acf927076570b9f6d37d3dae02903d5。新橋 G08 ↔ 銀座 G09 兩方向各測 IC、普通券，Windows Chrome 600×410 英文，低畫質、硬體加速。4/4 通過。從原站下車、步行出閘、加值購票、再進站、返回月台、J 快轉等待下一班、步行登車、搭至對站、下車步行出閘。IC 案例先以普通券同站進出再刷 IC 進站。出站後顯示[扣款 ¥178、餘額 ¥822](qa-tickets/ic-exit.png)或[回收普通券](qa-tickets/paper-exit.png)，紙票案例 IC 維持 ¥1,000。控制模擬步進，使用模擬班次。npm test 370/370，npm run build 成功，仍有大檔警告。

沿用第一輪環境，執行 node scripts/passenger/walk-browser.mjs --tickets --reboard-after-walk。加 --left 從新橋出發，預設銀座。加 --paper-trip 使用普通券搭車。未擴充其他區間、指定席或實體機台，日文繁中仍待實測。

## Dot 接手第一輪 · 2026-12-18

從 codex/tokyo-kamata-surface-geography（aa655b4e2219237eed10d834d7ae7b685d4d06d7）另開 codex/tokyo-dot-tickets。測試提交 bdb727a0cd41075991f234eebe2a98521c8fc53a。未合併其他本機分支。

- 銀座線 G08 新橋往 G09 銀座及反向，乘客下車後沿樓梯刷出閘，在閘外讀卡區選「售票機」。可買成人普通券或加值，關閉面板後 E 使用 IC，已購票則優先插票。通過閘線才使用車票。依[東京 Metro 公布區間](https://www.tokyometro.jp/info/files/20260414_jp.pdf)及[普通券表](https://www.tokyometro.jp/ticket/types/regular/index.html)，普通券 ¥180，IC 到對站出閘扣 ¥178。
- 每場練習金 ¥2,000、每次加值 ¥1,000 為遊戲設定。保留免費遊玩，其他站出閘結束練習、不推算票價。售票機為三語 HUD，未建模實際機台位置。無真實交易、跨場存檔、補票或退票。此版本未提供新幹線或特急劃位，沒有發售未實作班次的票。[指定席使用規則](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/07_setsu/)留待有可核對的車次與座位資料時套用。
- npm test 370/370，npm run build 成功（既有大檔警告）。npm run dev 後設定 PORT、CHROME、HARDWARE=1，可選 CAPTURE_DIR。執行 node scripts/passenger/walk-browser.mjs --tickets --left（[新橋](qa-tickets/shimbashi.png)）與不加 --left（[銀座](qa-tickets/ginza.png)）。Windows Chrome 600×410，英文，原材質低畫質，控制模擬步進。兩端皆驗證出閘、加值、購票、插票進站、原站出閘及 IC 再進站。跨站扣款及不重複扣款只做單元測試，尚未連續乘車跨站實測，日文及繁中畫面未驗。

**This is the simulator, not a release or an instruction to merge.** Current candidate for the next independent Muse retest: `codex/tokyo-muse-retest-integrated`. The previous visual candidate was `codex/tokyo-visual-fidelity@a150cdc0814586188bfae75ad94d02d8716476fb`. Its preserved base is `codex/tokyo-followup-integrated@c8a24a830f1060f4bae84efa14b67b3729f27c93`. Preserved baseline: `codex/tokyo-nightly-integrated@6aa8d33632082c3c8df70dc8929658d9461c1a84`, originally from `feature/train-vision@340b39458d930a064b3f78cde7c6e2efbfcbdfa2`. For every result record the exact checked-out commit (`git rev-parse HEAD`). Do not verify a moving branch name or infer a pass from the existence of code. “Integrated” means a change is present; it does not mean Muse has independently verified it.

## Independent Muse findings vs. the new candidate

Muse reviewed **`a150cdc0814586188bfae75ad94d02d8716476fb`**, not this new commit. Results from that run:

| Report | Muse's independent result on the previous commit |
|---|---|
| [#1: Traditional Chinese wait button and current JST](https://github.com/jkecodes/tokyo-subway-simulator/issues/1#issuecomment-7832884285) | Passed, including pause/resume and skipping to the next service. |
| [#3: Wakoshi / Tamagawa entries](https://github.com/jkecodes/tokyo-subway-simulator/issues/3#issuecomment-7832894636) | Passed: single search row, through-service choices retained. |
| [#2: Ginza unpaid public passage](https://github.com/jkecodes/tokyo-subway-simulator/issues/2#issuecomment-7832897763) | Partially repaired: the Midtown Hibiya panel was visible, but the view was dominated by a wall. JKE should judge legibility from the player pictures, ideally also on hardware GPU. |
| [#4: Shimbashi left-side stair walk](https://github.com/jkecodes/tokyo-subway-simulator/issues/4) | Failed twice at the same waypoint; the Ginza right-side pass is not a substitute. [Developers traced this to an obsolete test route](qa/shimbashi-walk.md): it walked into the back of the staircase. The new fixture checks each waypoint and the stair state without changing the game collision or fare gate. |
| Nighttime facade visibility | Did not pass the previous independent visual review. Daytime changes and pixel counts do not prove that the street is readable at night. |

None of the results above closes an issue or certifies the new candidate. For a fresh review, require its **full 40-character SHA** in the handoff, compare it with `git rev-parse HEAD` before running anything, and attach new player-view evidence to that exact version.

### What changed since Muse's run

- **Shimbashi (#4):** [New keyboard fixture and reproduction](qa/shimbashi-walk.md), source `4675371`. No runtime change to doors, stairs, fare gates or movement. Retest with `node scripts/passenger/walk-browser.mjs --left --reboard-after-walk`; stop at each collision and physically board the following open train.
- **Ginza (#2):** [Matched natural-heading views, player walk and reference limits](stations/ginza-arcade-walk.md), source `a226e2f`. The unpaid side opening now leads into a forward-facing walkable gallery. No HUD arrows, forced camera turn, or paid-area shortcut. The international storefronts, turns and dimensions are not replicated from a survey. The player view, not an overlay or minimap, is the acceptance surface.
- **Night buildings:** [Day/night controls and full-frame comparisons](streets/night/README.md), source `9c4aead`. This patch changes developer validation, not city artwork or in-game lighting. Turning *only* window emission off separates real lit windows from blue sky or exterior exposure. Muse's failing original stderr was not available. No claim that this resolves a hardware-specific rendering issue; independent nighttime retest requested.

### Developer checks on the combined retest candidate (not Muse sign-off)

**365/365 tests passed, zero skipped; the production client and worker built.** WebGL ran with the shipped shaders and full original textures, low draw radius, in software Chromium/SwiftShader. No flat-material or downscaled-texture override was used for these combined checks.

- **Ginza G09, 1180×800:** from the train we walked through the gate, entered the unpaid side opening, reached the Midtown/Hibiya node by moving forward, returned on foot and tapped back to the platform. The natural forward ray after strafing from the mouth hit the gallery at **17.44 m**; before the geometry fix the corresponding ray had hit a wall at 1.12 m. No automatic camera turn. [Combined full-material screenshot at this exact heading](stations/ginza-arcade-player-integrated.webp) · [before/after and fuller walkthrough](stations/ginza-arcade-walk.md). Please judge this frame independently; 17.44 m is a sightline in the game, not a measured real hallway length.
- **Shimbashi G08, left-hand platform:** the combined original-material test passed leaving and re-entering the correct side, approaching the open stair foot, ascending, being refused at untapped gates, paying/tapping each way, returning to the original door bay, waiting on the platform and boarding the next open train (offline service P188). Wrong-side, track-edge and not-yet-open door checks still hold. No intercity or live timetable claim.
- **Night facades, 540×360:** disabling just the illuminated windows altered 5,137 passenger-window and 3,081 exterior pixels on DT (10,300 m), and 4,700 / 10,640 on SG (1,800 m). The same toggle altered zero in each corresponding daytime view. Restoring it reproduced the starting frame in all eight cases. All nine requested cells loaded in each comparison. This verifies visible emission at the sampled poses only.

## Visual fidelity: what to inspect

**Night facade follow-up (independent branch, no game-code change):** [two-route player screenshots, shader isolation and reproducible measurements](streets/night/README.md). This is developer-side evidence; it does not override Muse's original unverified night result.

This is a *new branch*, not a replacement for the previous integration and not a rendering of every individual Tokyo building. Start with Setagaya (SG / RM) or Futako-shinchi on Den-en-toshi. Use the train **window** and exterior views, not the 2D atlas. Look for differences between small houses, recessed balconies, shopfronts, glazed offices and sheds; compare day and night. [Original facade atlas, geometry, A/B plates and limits](urban-facades.md).

The appearance rules were applied to 249,405 existing mapped footprint components; they add **zero** to geographic coverage. 1,222 have matched source wall-colour hints and 2,904 have a mapped land-use hint. The six families / 24 palette or phase variants, floors, windows and roof forms are representative, not 249,405 individually surveyed designs. Legacy skyline and named landmark renderers are separate. Keep original data licence and source details intact.

At **Kanda, Awajicho and Ginza**, eight route/station IDs and two individual entrances have reviewed visual features. Compare the M19 tiled platform, JR Kanda canopy, G/M/H gate ceiling patterns and Ginza A3 entrance. [Sources, before/after plates and walk-through](stations/visual-fidelity.md) · [12 original procedural station materials](stations/custom-finishes.md). The exterior option is an inspection viewpoint, not a new walkable shortcut. Ginza A3 and the JR Kanda north entrance replace the base street meshes for their affected cells; their separately surveyed footprints do not borrow colour or land-use tags from unrelated corridor tile rows. No claim of exact dimensions, every finish, other entrances or whole city coverage.

**Previous visual branch acceptance:** 364/364 automated tests and a production client/worker build passed. Normal-material Chromium/WebGL, 540×360: at Setagaya 1,800 m the same passenger-window frame changed 44,207 pixels by day and 23,557 by night vs. the previous branch. Exterior frames changed 45,232 and 30,558, respectively. Window draw calls stayed at 44; exterior stayed at 124. This does not measure every route or device FPS.

In-game checks entered through the map, alighted, walked around the stairwell, traversed the ticket gate, inspected the mapped exterior and returned to the platform at **Ginza G09/A3** and **JR Kanda J02/North**. Both player views showed the correct nameplate, pavement and building layer, with the camera 1.68 m above rendered terrain. [Ginza walkthrough pictures](stations/finishes/player.webp) · [JR north player's exterior view](stations/finishes/kanda-north-player.webp). Fixed-camera WebGL checks at G13, M19, J02, G09, M16 and H09 additionally covered platforms, gates and entrances. A view from the exit landing is **not** a walkable path through all surrounding streets.

## Prior follow-up integration: what a player can check

The original nightly is preserved. These corrections belong to the new candidate; individual patch results and combined observations are different evidence.

| Player report | Present in this branch | Boundary |
|---|---|---|
| Announcement subtitles obstruct the scene | Audio stays, no PA captions (`da233bf3`). In the combined browser, boarding and approach produced speech requests and two PCM pulses, with no overlay before/after mute or HUD toggles. | The cloud had zero installed speech voices; hear and record the actual words on your device. |
| Outdoor view and urban roads are sparse | Street base `da7373c6` and dense corridors `efc24729`: 248,302 source footprints, 36,796 road fragments, 54 dense tiles. Look out on Setagaya and near Futako-shinchi, not in a tunnel. [Coverage and artwork limits](ride-streets.md). | 32 of 62 playable options have some improved dense 200 m coverage, not 32 complete routes. Window angle, terrain and platform walls matter. |
| Floating building and identical nighttime reflections | Legacy ground contact `111add00` and cabin environment `506985e2`. Integrated Nakano cutaway: zero floating silhouette pixels, 19,390 terrain pixels. Keiyo 4,550 m in tunnel vs 5,700 m viaduct: the night-station texture is removed outside; reflectivity differs between day and night. [Legacy grounding](building-ground-contact.md), [reflection reproduction](cabin-reflections.md). | Cutaway is a diagnostic, not an ordinary train-window view. Other roofs are not individually surveyed, and environment lighting does not ray-trace actual neighboring buildings. |
| Kanda transfer, wrong storeys, obscured maps | `6733fd1c` and `5162efdb`: JR three islands/six faces at 2F and gates at 1F; Ginza platform at B2F. Separate JR-internal and cross-gate journeys. [Transfer, station plan and sources](stations/kanda-transfer.md) · [furniture and level audit](stations/platform-realism.md). | Seven course/station keys have explicitly reviewed floor directories. The geometry audit covers 2,228 **directional platform records**, not 2,228 individually verified real stations. Metro stairs do not provide an end-to-end accessible transfer. |

### Follow-up reports against the preserved baseline

- Smooth stopping/doorway correction `ac31f8d8`: releasing automatic braking near the berth no longer drops the remaining speed in a single frame, and the camera starts a doorway transition from its actual prior pose. This is not a new teleport control: both sides, wrong-side blocking, closed doors and waiting still need independent verification.
- Integrated SG/Setagaya forward 1,800 m, passenger window, original materials: same camera and time, dense versus old offline streets changed 30,310 of 194,400 pixels; 12,229 rendered wall segments intersected the rendered terrain by ≥0.349 m at the highest foundation sample. This tests one camera, not all 248,302 footprints and not surveyed building elevations.
- [Muse #1: Japanese wait label in Traditional Chinese](https://github.com/jkecodes/tokyo-subway-simulator/issues/1): candidate includes `5277cd5b`. The waiting button is localized, and the platform LED board labels the **current simulation time in JST** separately from the next two departures. Check at Ginza, pause/resume, then skip forward to the next train; a snapshot made at one instant is insufficient. Source-browser test uses `scripts/passenger/walk-browser.mjs --waiting --clock-tw --flat-station`.
- [Muse #2: Ginza public underground passage](https://github.com/jkecodes/tokyo-subway-simulator/issues/2) and [#3: two Wakoshi search entries](https://github.com/jkecodes/tokyo-subway-simulator/issues/3): merged `7f6ead8a`; directional panels, floor markings and smaller return signs in the unpaid underground passage; one verified stop row for Wakōshi (2 hosts) and Tamagawa (3 hosts), preserving through services. Kanda’s JR/Metro gate separation remains intact. [Evidence, before/after, sources and exhaustive candidate inventory](stations/muse-qa-2-3.md). The regenerated CSV has 531 candidate pairs: **195 shared paid area, 80 gate-separated, 3 public walk, 253 unconfirmed**. Unconfirmed is not evidence of separation. Issues remain for independent review; no automated issue closure.
- Combined-source check: In the actual Kanda Metro → JR Chuo ride, the train opened onto Metro platform 2. The player walked the mapped path, tapped both required gates, took the JR lift, waited on JR platform 5 and boarded the next train through an open door. The cloud test reduced inherited materials and used flat station shading; the dedicated walking scene, player/ticket handling and station areas were not mocked. WebGL station samples at M19/G13/J02 all had zero furniture/name-board clearance violations. Neither observation establishes all Tokyo transfers are playable.

**Combined verification:** 351/351 automated tests passed; TypeScript, production client and worker build passed (bundle-size warning remains). Kept all source heads, including both Kanda floor/transfer logic and the new public passage renderer. In the fixed combined WebGL run, the right-hand doorway moved the camera 0.56 cm leaving and 0.55 cm boarding in the handoff frame. The JST board/wait test verified pause, skip to next approach, physical boarding and the subsequent departure. On the final combined runtime, the JA/EN/繁中 selector yielded one Wakoshi/Tamagawa search row per station, with every tested route still selectable. Kanda area mapping passed at 1160×780 and 390×844, and the Ginza passenger passed both fare-gate directions and entered, read and returned from the public Hibiya-bound passage (software GPU, reduced inherited station materials). Older or reduced-material checks are explicitly labeled; no check certifies every line or full-resolution GPU performance.

**Muse / Codex 驗收：** 請先切到本頁最上方的新 Muse 複驗分支、記下完整 SHA，區分「本機實測」和「來源分支測過」。在淡路町走近周邊圖讀字，椅子不可在板下或擋住正面，販賣機也不能擋站名。神田從銀座線到 JR 中央線要出閘再入閘，JR 京濱東北轉山手線不應出閘；兩處按實際樓層走、等車再上車。把繁中站點、方向、車次、實際裝置、畫質及截圖或短片列在每項旁。不同公司不代表一定要走地面，檢查路徑和閘門，而非僅看站名。

## What was in the original nightly candidate?

| Work area | Source branch and pinned commit | Measurable coverage, evidence and remaining gaps |
|---|---|---|
| Landmark models | `codex/tokyo-landmarks-3d` · `d5b88557334c20ae7ac672d513264aa33c95fb00` | 40 authored low-poly models with mapped positions; 376 central-area candidates still unreviewed. Outdoor line of sight and actual camera clipping matter. [Catalogue, model checks and source register](landmarks/README.md). |
| JR / Tokyu rolling stock | `codex/tokyo-jr-tokyu-stock` · `eeb334278beebb096b3c7449e740ef9c797bdddf` | 14 procedural profiles serve 27 JR and 9 Tokyu options. Inspect exterior, saloon, doors and both over-door screens. Setagaya is articulated; Tokyu 1000 and Y000 are three-door stock. Not every batch/livery, historical fleet allocation or Q Seat; see separate Green Car coverage below. [Stock, sources, fixture](commuter-stock.md). |
| Over-door passenger LCD | `codex/tokyo-lcd-parity` · `05abf8573b81e3cd96eb79b9c940ec6439a03755` | Real two-sided canvas textures on coach meshes. Four representative service fixtures exercise 20 screen observations; not proof of screen-for-screen, language or timing parity. Try Awajicho/M19, Yamanote E235, Keihin-Tohoku, Tokyu. [Implemented rotations, omissions and timing](passenger-lcd-parity.md). |
| Physical railway atlas (map layer) | `codex/tokyo-real-rail-network` · `3f9acb89229cc29e240c20e578ee5111f56cec22` | 20 operators / 76 formal lines intersect Tokyo in N02-25. 892 in-Tokyo station records form 657 official groups; full selected lines have 1,600 records and 3,542 separate path parts. **These are not 76 playable services.** 44 formal records now have a related playable service (p61: +小田原線, 京王線, 京成本線) and 32 remain map-only; the 65 selectable simulator itineraries are a separate count. [Selection, mapping, known ride-geometry shortcuts](tokyo-rail-atlas.md). |
| Surface, bridge, tunnel and crossing inventory | `codex/tokyo-track-sections` · `cd811844eee8b75e2cdb109167ed2e782437a959` | Both directions of the baseline 56 options. 93.6% classified across 2,053.2 forward simulated km, 130.8 km unknown; shared/through mileage duplicated. 1,757 crossing **nodes**, not sites; 1,578 fit at least one path. [Evidence, cutoffs, source licences](track-structures.md). |
| Platforms, exits, underground topology | `codex/tokyo-station-layouts` · `c339ad43310e87b60734827fd405b1fb6f726a2a` | 2,004 entrance points / 901 platform footprints; at least one mapped feature on 975/1,068 route-stop rows, 93 without; exits found on 839. These are not 2,004 traversable station-specific exits. 14 sourced public-passage links, not necessarily paid connections. [Coverage by stop](stations/coverage.csv) · [limitations](stations/README.md) · [operator links](stations/public-passages.md). |
| Operator / route visual identity | `codex/tokyo-brand-identity` · `54d780643c14339723228bc36ac61b50dfbe1eb3` | Four original operator emblems (tunnel, terrace, junction, current) share HTML/SVG and Canvas paint rules; tests include AK19 / GL05. Distinguish route from operator and do not confuse design aliases with real-world codes. [Mark spec](wayfinding-marks.md). |
| Walk out of the car, tap fare gates and reach exit landing | `codex/tokyo-passenger-station-access` · `f1a617897a3d55c2d42af979550a7cd1aff0c66c` | Real door-side, stopped/open-door checks; paid and unpaid domains; reversible IC taps; physical walk to top. Passenger-branch Chromium tested Ginza right side and Shimbashi left side. Underground corridors schematic: no blanket claim of real coordinates, opening hours or wheelchair accessibility. [Player controls and two browser checks](passenger/station-walking.md). |
| Crossings in the world | `codex/tokyo-level-crossings` · `dca9093ad6f017742ccebfdf8f71e6d8c1cf7f4a` | 973 deduplicated sites / 31 selectable routes; 437 with barriers, 331 with lights, 327 with synthesized bell evidence. SG/RM has 15 shown each way. Wakabayashi is traffic-signal-only and sits 30–34 m off the game geometry: no gate/bell/mesh there. [Sources, browser procedure](level-crossings.md). |
| Station/service picker and formation | `codex/tokyo-service-picker` · `e286ced96653e64064bff53b3f829c9d4093ea0c` | One station/line before choices; local/through, direction, service type/stops, selected stock and fare-zone distinctions. Three sourced formal lines for the TB service; fixture includes MJ10 in the badge and Z 18000 vs DT 2020, same course. No prediction of a real fleet assignment. [Picker and qualified transfer rules](station-picker.md). |
| Street-level transfer | `codex/tokyo-surface-transfers` · `650d847d921350dc34bfcfd7bbfe5a50ef9170f4` | Kuramae only: A4↔A6 259.7 m, 16 waypoints, three marked pedestrian crossings, 69 building outlines, both directions. No direct A5–A6 shortcut; A4 is not step-free. [Walk and test limits](passenger/kuramae-surface-transfer.md). |
| Lifts, escalators and stair landings | `codex/tokyo-station-facilities` · `c3f98b10d2638404ea5829094e9f38d2e5a06c07` | E11 Kuramae: B3⇄paid B1 and unpaid B1⇄A5/1F lifts; two A6 escalator stages **up**, stairs both ways. Source-checked connectivity; lengths/placement illustrative. Source-branch full walk used reduced textures/simplified existing station materials due to software-GPU crashes. [Checks and sources](passenger/kuramae-facilities.md). |
| Taiwan UI, mouse lock, yaw and key mapping | `codex/tokyo-zh-hant-hud` · `e4fad53482586caf2c6325ccd78c593f0e2d5a72` | 繁中 player UI; original proper names retained. M/H toggles HUD, U mutes; deliberate click locks POV, Esc/menu/focus loss releases it. Repeated full yaw rotations and bounded pitch. Pointer/locale fixture omits heavy scene drawing; it is not a full-fidelity ride claim. |
| More private rail and artwork | `codex/tokyo-private-rail-expansion` · `0034dd4157de4cd6911a071ad787d889511c3ce3` | IN/SW/KA/OT/KM/AP: 46 stop occurrences, 679 source vertices, 43.98 km of MLIT geometry and seven original model cards. APV is alternative 1500×6 stock, **not** an extra map line. Two rides tested on the source branch with reduced textures and decorative map tiles omitted. [Patterns, data and per-line omissions](private-rail-playable.md). |
| JR/Tokyu artwork | `codex/tokyo-jr-tokyu-cards` · `a27bbd563e9d3d5895251c4ae64b31a1f1e4f680` | 36 original 900×500 images for 27 JR + 9 Tokyu, keyed by selected model/formation rather than through-service host. JY E231-3000 represents Hachioji–Komagawa only; JD E233-7000 Omiya–Kawagoe only. [Stock constraints](commuter-stock.md). |
| Transparent gangway | `codex/tokyo-gangway-glazing` · `6667e021dfff5614bd004655b280ed566a599779` | Closed pane and hollow bellows show adjacent car, not a flat painted picture. [Front/rear tests](commuter-gangways.md). |
| Green Cars | `codex/tokyo-green-car` · `6463e656d5bfc2dd23f9cf0a3bc7a2ae5bbe952a` | Eight qualified representative consists (JC, JJ, JO, JF, JS, JT, JU, JP), game-direction-aware car numbers 4/5, double deck, two vestibule doors, upper/lower stairs and 2+2 seating. No Green Car added to Ome local or stock not on the allowlist. Green fixtures quantify geometry, not real-life measurements or accessible travel advice. [Formation basis, geometry and limits](jr-green-cars.md). |
| Mapped terrain, bridge and track formation | `codex/tokyo-rail-infrastructure-terrain` · `65d279e4392767d98fc93ea895f445ea5b3ec1a7` | 3,443 GSI terrain tiles and 1,192 water polygons; 74 DEM-estimated + 38 preserved directional profiles on the original 56 choices. Six private additions are **outside** these 112 directional profiles. Detailed neighboring-track and flyover work is sampled, not a Tokyo-wide structural survey. [Quantities, model limits, GSI/OSM sources and tested bridges](rail-infrastructure-terrain.md). |
| Platform waiting / departures | `codex/tokyo-platform-waiting` · `13b611b75a85d18404d6175f968120065471e8b4` | Correct-side walking, remaining on platform through departure and physically boarding the following service; 2-row JST LED board labels timetable, modelled pattern and free run separately. At Kuramae A6→A4 the source-branch browser walked, tapped out/in and boarded; A4→A6 reached the paid platform but no independent other-line boarding was observed in that direction. No claim that every train runs a real timetable. [Directions and service proof](passenger/station-walking.md). |
| POV minimap and motion | `codex/tokyo-pov-effects` · `ad047ece6932b8f4e13aff6600e018ce70746d4a` | Heading, route position and next stop; station/facility navigation is schematic. At-rest/disabled/reduced-motion and nearby signs stay crisp; far motion tested on desktop and mobile-sized Chromium. [Settings and limits](pov-effects.md). |
| Passenger announcements | `codex/tokyo-announcements` · `c5f258d48a6a9387a6fb0c567fcf2d4e33a7b043` | Original two-tone cue, localized speech requests with no PA subtitles. Based on actual calls, verified interchanges and stop direction, not proximity; unknown door information omitted. Currently ten stations/twenty directional door cases are corroborated, not the entire network. [Sources and audio limits](passenger-announcements.md). |

The legal-line atlas and six later private playable corridors include MLIT source geometry; this does not make every playable centreline a survey. A game route can still have approximate/chord segments; a station operating under several services is not several physical buildings. A reviewed underground public walkway, a paid interchange and a street-level transfer are three different things. The course loader awaits the station atlas, directional cover table and infrastructure/DEM together. The six later private routes retain their original vertical profiles; the terrain survey must not silently reuse unrelated profiles. Floor/gate geometry is not proof of an accessible itinerary.

## Original nightly baseline results (historical)

Initial combined snapshot `cf4a9b9`: **252/252** automated tests passed; TypeScript and client/worker production build succeeded. Actual Chromium checks on the same runtime tree: atlas at 1180×800 and 390×844 with Tokyo-only/full-extent Hashimoto selection, Ginza G09 ride → right-hand doorway → gate → underground passage → exit landing and back, the mounted passenger-screen fixture (M/J/JK/Tokyu), and the Ginza/Shibuya station-board fixtures (29/34 entrances respectively; Shibuya seven platform rings). These are scoped observations, not whole-network certification. A fixture which constructs a specific station or coach does not prove all stations on its service are walkable. The browser checks do not replace a real hardware-GPU performance and accessibility pass.

The combined private-line index now uses **62 selectable itineraries / 1,114 stop occurrences**, not 62 formal lines or 1,114 different stations. The six added routes have 46 rows; four find at least one previously mapped station feature at the actual stop coordinates. Combined: 979/1,114 have some feature; 135 still have none. No imported exit point or overlap proves an independent traversable platform, fare-gate link or step-free route. Across 2,097.19 forward simulation km (shared sections counted more than once), 160.75 km are explicitly unknown in the cover inventory: 92.33% classified. The new six routes' OSM matches cover only 31.97% of 43.98 km; their reverse runs reflect the same MLIT centreline, not another survey.

Runtime checks below and exact per-branch claims are intentionally separate from independent Muse results. No result is attributed to Muse until a report against a pinned candidate exists.

**Final 21-branch integration:** all 21 named source commits are reachable. Verified runtime tree `f75aae00289eba4419b58429e3225676b1a9758e` (runtime commit `db334217ae470048e308e9e8851ea2ef593fa542`); final handoff adds documentation only. `npm test`: **319/319**; `npm run build`: production client and worker built (bundle-size warning remains). The stock/host/service LCD regressions explicitly switch between 18000 and 2020 on the same ZD itinerary, check physical line context on both sides and real F-Liner versus ordinary service labels on board and on the LCD. Final in-car WebGL checks on the mounted material produced all 20 distinct sampled states (M 4/4, J 5/5, JK 2/2, TQ 9/9); these discrete samples are not proof of pixel-perfect parity.

| What actually ran in Chromium | What that result does not establish |
|---|---|
| Final runtime route atlas selected Hashimoto, 35.595210°N/139.343540°E: 124/126 highlight pixels at 1180×800/390×844. Earlier grouped picker and 36 JR/Tokyu images were also exercised after the new routes were linked. | Not an official routing guide or completed per-route schedules; mobile **viewport** is not an iOS/Android device test. |
| Final Shimbashi left-side walk off, remain while train departs, let following train physically arrive, walk aboard and see the LED advance. Ginza right side also passed after the wait/PA/POV merge, including a test without platform screen doors. | Low texture resolution and simplified inherited station materials in these runs; do not infer full PBR performance or individual stations' surveyed layout. |
| JV near Ikusabata: production geometry, original station shaders at full texture resolution, 18 terrain tiles / 7 water chunks and 160,866 terrain pixels; modeled deck 237.84 m and DEM valley ground 214.90 m. | One integration run near one bridge. DT, JC, JV and JJ were exercised on the source terrain branch. DEM is not surveyed track height. |
| E11 Kuramae after combining Green Cars/facilities: lift from B3, two-way gate tap, A5 round trip, two-stage A6 escalator upward and stair return. Focused JT Green Car 4: upper 3.76, vestibule 2.63, lower 1.87 m eye height and sit/stand. | E11 used reduced materials/flat existing station; JT full station→ride timed out at 150 s on the software GPU. The focused JT model used no station scenery. Verify full gameplay on a hardware GPU. |
| PC/mobile-sized controlled POV: 16,241 changed distant pixels in motion, zero center/near LCD change and no idle/reduced-motion blur. Actual Game/Simulation audio fixture: native JA/EN utterances submitted, correct transfer speech incl. 繁中, no PA subtitles even when muted, pause/visibility, dedup and two audible-band PCM pulses (peaks ~0.054). | POV suite tests depth and camera behavior, not fidelity of every onboard panel. PA fixture omitted scenery, cloud environment had **0 installed speech voices**: hearing actual JA/EN quality on speakers/headphones remains untested. |

## Independent acceptance: Muse

Use a separate checkout. **Do not fix code, change branch contents, merge, or mark other people's work complete.** A passing unit test, a screenshot of the route picker, or seeing a line on the atlas does not demonstrate a playable journey. Report verified, failed, untested, or blocked per row and for each sampled route; give the tested denominator. Do not assign a whole-network pass based only on the listed examples.

| # | Open / operate | Acceptance evidence to preserve |
|---|---|---|
| 1 | Map layers → Tokyo rail atlas. Filter by operator / line, compare Tokyo-only vs full path; use desktop and narrow phone viewport. | Keio Sagamihara / Hashimoto in full view; curves, gaps between genuine disjoint source pieces, legible controls and counts. Select a map-only formal line: no claim it can be boarded. Compare against [MLIT source and date](tokyo-rail-atlas.md). |
| 2 | In ride selection choose a station served by a local-only and through variant, then ride. Inspect interchange markers at overview and station zoom. | One route entry before choosing the service; show alternatives by actual terminal and stopping pattern. Follow the real sequence of lines on multi-segment through services; no fictional through-service name (a real marketed name such as Fライナー may remain). One useful marker per grouped stop; shared/solid symbol or explicit label for paid transfer vs dashed/walk or label for out-of-gate. A public underground corridor is not automatically paid. Station badge itself must include route identity **and** station number (e.g. MJ with 10 inside), not merely a nearby label. No invented interchange when lines cross. |
| 3 | Run a surface approach (Yoyogi or Yurakucho), JR Keiyo tunnel–viaduct boundary, and Tokyu Setagaya (`SG`, displayed `RM`), in both directions. | Window view, real track structure transition, independently recognizable landmark; compare against cited geography, not just catalogue presence. For terrain-enabled sections compare a river crossing and mountain profile against georeferenced river and elevation sources: an approximate gradient, generic valley or blue texture is not a verified river/terrain model. Observe crossing in advance, during passage and after clearance; no gate/bell at Wakabayashi, no fake sites on bridges, in tunnels, or at offset survey-only nodes. Note modelled vs merely catalogued. |
| 4 | Select contrasting JR/Tokyu stock, e.g. E235, E233, 3020 and Setagaya 300. Also inspect each newly playable route's selection card. | Front, side, saloon, formation, door count, local train colour vs fictional logo. Cards should show the correct simulator-rendered train, series and formation like the Meiji-dori card; a generic or wrong-stock placeholder is a gap. For services with more than one stock, selecting each vehicle must change the proper 3D body, saloon, formation, selection card and LCD; do not claim every consist is real without dated operator evidence. For Green Car services check the correct position(s), double-deck form/interior and transition to ordinary cars, without inventing a Green Car on services that lack one. |
| 5 | Board Awajicho M19 and representative JR/Tokyu trains. Hold driving state, then approach, dwell, open/close, reverse or change side. | Short timed video plus stills at named seconds: station/language rotation, calling pattern, transfers when supported, direction/consist and **actual door side**. Both physical screens must animate when state is unchanged, retain legible glyphs (AK19, GL05), perspective and occlusion. Compare the same phase, car and locale to the reference; list missing pages/animation separately. |
| 6 | In a Ginza or Shibuya station inspect the station plan, exit numbers and platform footprint. Use one station with missing data as a negative case. | Compare dated operator/GIS evidence, note wrong side, level or label. Do not turn an exit point into a measured walkable passage. Shibuya vs Harajuku tests distinguish island vs two side platforms. For each lift/escalator claimed, ride it between levels, verify return/allowed direction, landing, accessibility text, and that a missing lift is not advertised as usable. |
| 7 | On Ginza G09 and Shimbashi, stand at the physical doorway on the platform side. Walk off and back on; then let the train leave. Walk from platform to exit stair top and back. | Open/correct side passes, wrong side/closed/moving car blocks. No teleport back inside on departure. Without a tap the gate blocks; correct tap lets you through once; a separate tap is required to re-enter. Verify both directions. Exit boundary stays at stair top except specifically documented walking connections. |
| 8 | Walk a supported unpaid underground connection (e.g. Ginza/Midtown or Ginza Six). For any implemented outdoor transfer, walk from the first platform, through its gates and entrance, via the real mapped pedestrian path to the second station, then re-enter. | Record stations, entrance labels, stair/accessible paths and exactly where tapping occurs. No teleport, invented shortcut, arbitrary company-boundary charge or phantom underground access to Nihombashi/Kyobashi. A street crossing is not licence to roam the entire neighbourhood. Mark future/unsupported paths untested rather than passing them. |
| 9 | Test clean install, menu and ride/drive on desktop and phone widths. Switch to Traditional Chinese (Taiwan), reload, and use immersive mode and quit/re-enter. | Correct persistent locale, working navigation, HUD, settings and station-access prompts, readable Japanese names/codes retained. M toggles the surrounding HUD for immersion, not audio; test original mute via documented replacement. POV pointer capture must require a deliberate gesture; Escape and menu open must release it without trapping the user. If POV motion blur is enabled, it must be low-intensity during motion, absent at rest, honour reduced motion / off, and not blur HUD or text. Check keyboard focus, controls on mobile, red console errors, test/build and saved evidence. |

### 可直接貼給 Muse 的驗收指令

> 請獨立驗證 `jkecodes/tokyo-subway-simulator` 的 `codex/tokyo-muse-retest-integrated`。先核對交接訊息提供的固定 commit，並記下 `git rev-parse HEAD` 的完整 SHA，用下方指令在自己的環境重新測試，再照上面第 1～9 項以玩家角度走一遍。不要改程式、不要合併，也不要只看實作文件就判定通過。請分別記錄「通過／失敗／未測／受阻」；每個結果附路線、站號、車型、行進方向、語言、時間、裝置或視窗尺寸，以及可重現步驟和短片時間碼或截圖。特別查：同線一般與多段直通、急行越站與 LCD／播報是否一致、各站編號徽章、地下與地面轉乘的閘門和刷卡、開關門時自然上下車、月台安全界線、列車離站後等到下一班並重新上車、站牌的時間／目的地／車種、綠色車廂的兩層樓與實際車門、車窗地形和有根據的平交道、360° POV、小地圖、M 隱藏、輕微動態模糊及減少動態效果。對照引用的日期與官方來源，分清真實連通、來源定位、近似建模與未知。原尺寸及降材質驗收分開記，所有未測範圍要列出；不需要替我們把不完整項目修成通過。

### Reproduce and report

    git fetch origin codex/tokyo-muse-retest-integrated
    # Paste the exact 40 characters supplied in the handoff (replace the example text).
    EXPECTED_SHA=PASTE_FULL_40_CHARACTER_SHA_HERE
    git switch --detach "$EXPECTED_SHA" && test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"
    git rev-parse HEAD
    npm ci
    npm test
    npm run build
    npm run dev

Use the local URL Vite prints. From another shell, with Chromium installed for Playwright, run the atlas check and the scripts linked above. For system Chromium set `CHROMIUM_PATH` for atlas and `CHROME` for the other fixtures; set `PORT` if not using 5287. Use screenshots from **this game** to evidence observations; do not commit proprietary reference artwork or reference videos.

Report format (one row per reproducible result):

    Check # | verified / failed / untested / blocked | branch + full SHA | device, viewport, locale
    Route ID + displayed code / service + direction / station, car, phase, in-game time
    Minimal steps or command | expected + source | actual | screenshot or short video/timecode
    Test/build: exact commands, pass/fail counts | P0 blocker / P1 gameplay error / P2 visual discrepancy
    Not tested: route/state/asset and why. Retest against a new SHA; keep old findings tied to the old SHA.

## 6.3 Astra 接手／下一步

以下給 **JKE 自己的 Codex**。從本分支另開一次一項的 `codex/...` 改善分支，勿覆蓋 `main`、`feature/train-vision` 或本次交付分支；不要自行合併。先 `git fetch origin codex/tokyo-muse-retest-integrated`、`git switch --detach 交接指定的完整SHA`、`git rev-parse HEAD HEAD^{tree}`。以本頁最上方的 Muse 複驗候選為起點，不要切回只含 **351 項測試**的舊 follow-up 分支；原 nightly 的 319 項測試只作歷史比較，而不是拿私人的 Train-Display 主程式整份貼過來。建議從 P0 依序處理：

1. **P0 完整遊戲與效能。** 在有硬體加速的 Windows 瀏覽器從首頁選 JT 普通列車→第 4/5 車→上下層→出站→等下一班→再上車。用原始材質和實際 GPU 記錄時間、顯存、截圖（再獨立測低畫質）。雲端 JT 完整進站載入 150 秒逾時，不能算已驗證。看 `src/scene/world.ts`、`src/game.ts`、`src/train/green-layout.ts`、`src/station-access/`、`src/platform-service/`。
2. **P1 逐車型 LCD 與廣播。** 在同一站、班種、開門側、語言和相同模擬秒數錄兩支片；比較字型、行距、圖示、翻頁、轉場和門側，再修一種車型。從 ZD 的 18000/2020、M/Mb、J、JK 開始，沿 TB 穿兩個直通接點，確認 LCD、月台看板與語音的「車種／真實命名／通過站／物理路線」一致；針對同名異站比對 `src/lcd/connections.ts` 與 `src/pa/journey.ts`，不要用距離猜轉乘。看 `src/lcd/{dualPanel,passengerPages,updateTrainVisionLcd}.ts`、`src/platform-service/board.ts`、`src/station-picker/`。用有日、英語音的實機檢查音量、停頓、切換語言和靜音；3D 放大、斜視時站號字不可擠扁。原始 reference 僅私下比對，不公開私有素材或未授權字型、錄音、影格。
3. **P1 補有證據的地理，不要填猜測。** 從 IN/SW/KA/OT/KM/AP 的 12 個方向開始：查軌高／河谷／橋型／隧道分界、線路實勘或來源日期、車站出口與付費區域。每次選一條路線→量化未知里程下降→兩方向走完；保留無證據為 unknown。目前 35 筆正式路線仍僅地圖、135 筆可玩停站無已匹配站體資料、地下通道不能當免刷卡轉乘。檢查 `docs/stations/coverage.csv`、`docs/rail-infrastructure-terrain.md`、`scripts/infrastructure/`、`src/course.ts` 和 `src/station-facilities/`。按比例建模≠實測尺寸；新增地標／路線卡要寫逐項素材出處與授權。
4. **P2 其他平台與街道。** 在 iOS/Android 實機、桌機雙螢幕、繁中/JA/EN 下測 M/H、小地圖、Esc/pointer lock、360°、減少動態與 LCD 可讀性。Kuramae 兩方向實際刷卡後再上下一班；其他出口只加有文件支持的地面／地下路，拒絕把不同公司等同「必須上地面」。每次修改跑 `npm test`、`npm run build` 和實際 `npm run dev` 玩家流程，附影像、設備和可重現步驟給 Muse 做獨立驗證，不以測試數字代替全網還原度。

### Data and asset boundary

- MLIT N02/N03 derivatives are **CC BY 4.0**; the [atlas document](tokyo-rail-atlas.md) records licence, dates, original hashes and transforms. Basemap, OSM-derived cartography and crossing/station data have separate source and **ODbL** terms; retain contributor notices, source pointers and the distributed machine-readable data. GSI attribution is separate. See [data credits](../public/licenses/data.md) and the station [coverage/geometry sources](stations/README.md).
- The landmark candidate inventory uses **Wikidata CC0**; original procedural meshes/marks are not scraped official models. See [landmark credits](../public/licenses/landmarks.md), [rolling-stock references](commuter-stock.md), and [art/font licences](../ASSETS.md). Public operator diagrams are reference evidence, not automatically redistributable assets. Public walking/fare-state representations are not real-time access, payment or accessibility advice.

### Kanda transfer follow-up (also present in this candidate)
`codex/tokyo-kanda-transfer` builds on `6aa8d336`. JR's three services now share the Kanda paid-area marker; Metro G13 remains across two fare gates. The route follows mapped passenger circulation in both directions, with eight selectable platform faces and a real waiting/boarding handoff. Open the Kanda station-area sheet from the station picker. See [Kanda source notes and limits](stations/kanda-transfer.md). This is **one** station, not completion of Tokyo; JR-only equipment selection is not proof of an end-to-end accessible Metro transfer.

### Station commerce evidence handoff (standalone branch)
`codex/tokyo-mall-link-inventory` adds a [source audit and staged modeling queue](stations/station-commerce.md) against eedb6fc, not a world integration or gate change. 652 station names / 657 Tokyo geography groups reviewed in discovery; 121 evidence cases, 139 linked endpoints, 90 geographic groups represented. Remaining candidate URLs and unresolved geography are not verified links. Independent QA should distinguish real destinations from rail transfers, test both directions on each later implementation, and never mark this data-only branch as 121 playable paths.

### 蒲田：三種步行轉乘（開發端驗收，2026-12-19）

分支 `codex/tokyo-kamata-transfer`；[受測遊戲版本 bb557ce8](https://github.com/jkecodes/tokyo-subway-simulator/commit/bb557ce84c4bfa9f2c7e3e3b62dd1dd525dba28e)。沒有合併 main。
- 池上線 ↔ 東急多摩川線：沿終端月台前方走，不出閘；另驗從前一站坐到終點後可直接走下車。
- JR 京濱東北線 ↔ 東急池上線：1F JR 月台、2F 中央閘及東急月台之間換乘；不刷出站、進站兩道閘就不能通過。
- JR 蒲田 ↔ 京急蒲田：是兩座車站；東口到京急西口的公共街道約 **787.8 m**，另加站內步行。在去程走西口手扶梯路徑、回程實搭西口電梯。
- Chromium 實走上述六個方向：從原生地圖選車、下車、走到另一條線的月台、等車，最後從開啟的車門再上車；六向通過。日／英桌面與繁中手機寬度的站點選單均通過。**371/371** 測試、正式建置通過。
- 這是開發端驗收，不是 Muse 簽核。室內位置、材質、階數及京急使用的下層月台為示意，沒有宣稱完整無障礙；沒有新增未實作的京急本線列車。[手動驗收與來源](kamata-transfer.md) · [各方向數據](qa/kamata-transfer-results.json) · [遊戲畫面](images/kamata-transfer-verified.webp)。
### Shibuya first milestone (branch `claude/p4-shibuya`)
- **B3 ↔ B5 transfer.** A walk links the B3 Hanzomon/Den-en-toshi island with the B5 Fukutoshin/Toyoko platforms through the B4 passage. It stays in the paid area, with no gate.
- **Exits.** Exits A8 (Hachiko gate) and A6b (Dogenzaka gate) each cross one IC reader. A mapped street walk A8 → A6b runs on DEM terrain, with real-footprint headhouses.
- **Clipping fix.** Fixed at Z01, F16 and FT: the tube-end liner and opposing cars no longer cut through. A geometric envelope test fails if it comes back. DT, TQ and ZD now share the rail height of Z and F at the station.
- **Finishes.** Only G01's white is sourced. B3/B5 finishes are neutral placeholders marked unverified.
- **Not done.** G01 transfer, other exits, the TQ/FT course platform alignment (about 20–50 m off OSM), and browser screenshots.
- Sources and unknowns: [stations/shibuya-real.md](stations/shibuya-real.md).
- 程式 SHA `e73e0f2c286488cf027b092d6ec65dd2d2df39f2`（基於 `449bc3e`）；npm test 408/408、build 成功；本環境沒有瀏覽器，未實玩截圖。**待 Muse QA**：渋谷 B3↔B5 步行轉乘、A8／A6b 出口與地面街道、Z/F/FT/DT/TQ 經過渋谷不再穿模、G08↔G09 售票機回歸。

### 隧道口地面穿模修正（branch `claude/p5-portals`，基於 `claude/p4-shibuya`）
- 原因：地形是 64 m 網格，只在明挖段每 20 m 壓低地面，跨隧道口的三角形把地面拉回軌道上方，列車進出地下時穿過地面。**原本就有**（8e806fd 已有 521 個隧道口地面高過軌面，43 個高過車頂）；渋谷調高程只多了代官山 TQ02 下行一處。
- 修正：隧道口附近地形細分成 4 m，軌道帶上不准有地面；明挖段加擋土牆、隧道口洞門、薄覆土段加頂板。新測試逐 1 m 檢查開放側 150 m。
- 程式 SHA `a6648e05a4d62d10e1131a3802f93ae7ea810846`；npm test 412/412、build 成功；未實玩截圖。**待 Muse QA**：日比谷線中目黒→恵比寿、北千住附近、東橫代官山、田園都市 DT18 一帶的隧道口。
- 未做：placeholder 平坦路線（IN、SW、KA、OT、KM、AP）與 ZD 田園都市段沒有洞門；圓形隧道口對向列車仍會穿過最前幾圈襯砌（M、Y、DT、ZD、JJ、JZ、JD，原本就有）。

### 月台型式照 Wikipedia（branch `claude/p6-platform-layouts`，基於 `claude/p5-portals`）
- 資料：docs/stations/layouts/*.csv，逐站引用 ja.wikipedia（2025-04 存檔版），898 站已查（第二輪補完；只有世田谷 SG05 查不到）。重產：`node scripts/stations/build-layouts.mjs`。
- 套用：島式／相對式依資料改正（820 個方向別停車點）；順便修好 JR／私鐵反方向一律畫成島式、直通路線反方向島／相對對調的舊錯。赤坂見附、桜新町改為上下層。
- 程式 SHA `0b06cafda5f37e995d0104eaced1a041d999336d`；npm test 446/446、build 成功；未實玩截圖。**待 Muse QA**：赤坂見附 G/M、霞ケ関 M15、小竹向原 Y/F、神谷町 H05、恵比寿／目黒 JK、二子玉川 DT。
- 仍簡化：多島式站只畫一座島、頭端式沒有車擋、單線站仍有兩條軌、通過線沒畫；二子玉川／溝の口等軌距不均站端仍有舊穿模。完整清單見 docs/stations/platform-layouts.md。

### 出口・街道・轉乘（branch `claude/p7-exits`，基於 `claude/p6-platform-layouts`）
- 所有站（渋谷、神田除外，保留原手作）：出站後在非付費區選真實出口，走到出口實際座標，上樓到街道（GSI DEM 地形、面向外），沿 OSM／底圖人行道走到同站另一出口再下樓。出口連到建物／地下街／他站時，誠實標示「內部未實作」並停止。
- 資料：docs/stations/exits/（exits.csv 2,656 列、transfers.csv 292 列、research.json、build.py；說明見其 README）已提交 → `node scripts/stations/build-exits.mjs` 產生 src/station-access/exits.generated.ts。
- 出口（實際資料）：**417 站有出口步行**、**2,014 個有座標的出口**（1,290 有編號、724 為無 ref 的 OSM 節點；740 個低可信度標「要確認」）；只有 54 個有研究補的名稱／去向。另有 225 站的 592 列沒有座標，不能走、不猜位置。
- 轉乘（實際資料）：148 個多線站、2,952 個方向別月台間轉乘；**有出處的版面路線 18**（表参道、赤坂見附、九段下），**轉乘表 2,934**，**示意 0**；付費區內 1,860、經兩道閘門 1,092；392 個（規則預設 low 或註明 verify）標「要確認」。轉乘表的 paid 覆寫示意預設；轉乘只用兩條線自己的閘門與連絡，不借第三條線。到不同名車站的 9 列（有楽町→日比谷 等）只保留參考、未做站外步行；遊戲沒有的路線 14 列（東京モノレール 等）捨棄並註記。
- 程式 SHA `c9656a1f80114956c554d37b824abb8917fb5f02`；npm test 458/458、build 成功；**沒有瀏覽器，未實玩、未截圖**。**待 Muse QA**：表参道出口與 G↔Z／G↔C 轉乘、赤坂見附 G↔M、九段下 Z↔S／T、新橋 G↔A（經兩閘門）與地下街出口 7、任意站出口上街；渋谷／神田／蔵前／銀座回歸。
- 仍簡化／缺口：592 個出口沒有座標；多數出口 connects_to 未知（當作上街）；站內通道為示意（只有兩端位置真實）；街道建物只有 urban pack 範圍有，其他只有街道線；Metro↔Toei 不在東京 Metro 改札外清單者預設 paid（low）。完整說明見 docs/stations/exits-system.md。

### Muse P2 收尾（branch `claude/p8-qa-polish`，基於 `claude/p7-exits`）
- 依 Muse 對 646de8e 的 QA（P0/P1 無）的 P2 與未確認項目做。沒有從 646de8e 開分支，因為那版含已撤回的出口，也缺 p4–p7。
- **P2-1 出口頂端街道感：** 出口樓梯頂端與街道共用同一份街道、地形和出口建築資料；有天空和日光（夜間是街燈）照下樓梯。出口建築分五種型式，依站、事業者和街寬決定：玻璃雨棚 556、混凝土箱 358、開放樓梯 485、車站大門 603、建築物入口 9；每種另有 4 個變體，事業者各用自己的材質。站內步行的出口頂端牆後也看得到往地面的樓梯和天空（只是外觀，不能走）。
- **P2-2 目黒月台地板：** 找到兩個原因。(1) 地板 UV 沿整條路線累加，到 21–26 km 處超過半精度上限，低精度 GPU 會變成一整片反光的單色，最可能就是 QA 看到的「水面」；已改成每段只留小數部分。(2) 引導步行畫面的月台原本沒有貼圖，現在加上石材地板、點字磚和邊線。手機與桌面都有測試覆蓋。
- **中目黒：** 查證日比谷↔東橫直通已在 2013-03-15 停止，所以不加直通資料和跨線方向牌。改照實際：站名牌各線只標自己的站號（EB01／YM03），對面月台標「對面月台轉乘」，軌道編號 1–4，2 號線為降車專用，整站用東急風格。
- **小地圖（#7 殘留）：** 標籤、方向箭頭、N 和 20 m 比例尺先算位置再畫，不再重疊；放不下時改用短稱，再放不下就不畫。測試涵蓋全部車站、三語、桌面和手機尺寸。
- **渋谷 F 往橫濱月台：** 方向牌原本只寫「横浜 方面」，改成「代官山・横浜 方面」並加直通標。同一規則也改到目黒、中野、西船橋、綾瀬、渋谷 DT 的直通方向牌。
- 程式 SHA `ac48a3cfab4eddbfc0ca79d08a4b1533a9841f51`；npm test 537/537、build 成功；**截圖 0 張**（本環境沒有瀏覽器），實玩交給 Muse。
- **待 Muse QA：** 銀座 A9／A3 與渋谷 A8／A6b 出口頂端（白天和夜間）；目黒月台在 390×844 與桌面，含從 N/I 方向進站；中目黒站名牌和方向牌；小地圖三語；渋谷 F 往橫濱方向牌。另需回歸：售票機 G08↔G09、#5 站名牌、#6 五站站體。
- **未解決：** 四ツ谷 1、赤坂見附 C/D、目黒兩個 OSM 出口附近，隧道頂高出地面（軌道高程問題）；83 個出口的道路寬度是估計值；建築物入口型只有 9 個；手機效能沒量過。

### 整合 p11（branch `claude/p11-integrated`，基於 `codex/tokyo-integrated-p8@548f7013a22efc7995a4c49914d6ff4701adc1ca`）
- 把 `claude/p10-announcements@f85fe7cfcca531bae8456d8f165436587fb8a97a` 合進 ChatGPT 的售票／商場通道整合版（p8 已在裡面）。沒有衝突，保留兩邊歷史，沒有 rebase 或 squash。
- p10 帶進三項：**全站穿模檢查**（docs/stations/clearance-audit.md；擋樓梯的柱子、四線站列車穿月台、步行通道穿牆都已修）、**隧道頂與地下站高出地面**（docs/infrastructure/tunnel-cover.md；18 站，含四ツ谷、赤坂見附、目黒）、**車內廣播**（docs/pa/announcement-voice.md；644 站與路線名用假名唸，不論介面語言一律先日文再英文）。
- 審查 548f701：兩邊只改一邊的檔案都完整保留；4 個檔案為了接上而調整（閘門讀卡改成須經錢包核准才放行，變嚴格；G08↔G09 IC 用既有的 icFare ¥178，沒有新金額）。
- npm test 595/595、build 成功；**本環境沒有瀏覽器，未實玩、未聽過廣播**。
- **待 Muse QA：** ChatGPT 的 11 條實走在這版重跑；穿模修正後的京橋、六本木、二子玉川、御茶ノ水月台；四ツ谷、赤坂見附、目黒出口附近地面；廣播唸法（三田、大門、蓮根）與切換介面語言時廣播不變。
- **仍未修：** 全線約 34 km 隧道頂仍高出地面（山區線、丸ノ內線其他段、東西線）；A8 出地面後小地圖可能仍寫 Platform（ChatGPT 回報）。

### 整合 p14（branch `claude/p14-integrated`，基於 `codex/tokyo-musashi-kosugi-access@7feb9302e07b300b472b86f6dcb5d47fd1fd0088`）
- 包含：ChatGPT 的快捷鍵與面板操作（`codex/tokyo-integrated-p10-controls@4a91ca4`）、武藏小杉出口與轉乘、`claude/p12-trackside@f045701`（路景：架線只在架空線、圍欄、高架隔音牆、示意號誌與速限牌、電線桿與行道樹；docs/scenery/trackside.md）、`claude/p13-platform-fixes@ac0026e`（月台列車不再在視線內突然出現或消失、月台物件碰撞；docs/platform-fixes.md）、`claude/p13-next-stop@d6fbece`（大崎下一站：JS 補西大井、新川崎，加快速／特別快速；JJ 新橋、JF 稲毛／都賀／四街道／物井；docs/next-stop-signs.md）、小地圖各種步行模式都有圖（docs/pov-map.md）。
- 程式 SHA `f1b1e4690b27b4e4bfaab53276142e2bffefe471`；npm test 691/691、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 Muse QA：** 路景外觀與效能；月台站久一點看列車進出（有些班次最多晚約 50 秒，屬預期）；碰撞（柱子、長椅、販賣機）且樓梯、車門、閘門仍可通過；大崎站名牌（恵比寿 ← 大崎 → 西大井）與快速通過西大井；小地圖在出口、轉乘、地面、澀谷都有圖；G06 下車後等下一班 P190。
- **仍未修：** JS 横浜–戸塚走錯軌道；JC 信濃町／代々木應移除；部分 JR 站缺；約 34 km 隧道頂高出地面；新宿地下街與百貨連通未可走（Subnade 分支待合併）。

### 整合 p15（branch `claude/p15-shinjuku`，基於 `claude/p14-integrated`）
- 合進 `claude/p14-integrated@2f5b36f`（Claude Code：站內 3D／周邊 2D 地圖接進遊戲，按 `'` 或「駅マップ」開啟）與 ChatGPT 的 `codex/tokyo-shinjuku-subnade@9c1b26d`（新宿東口→Metro Promenade→Subnade、高島屋入口；ChatGPT 額度用完，由 Claude 合併，6 檔衝突兩邊功能都保留）。
- **新宿西口地下廣場（新增，非付費區，形狀為示意）：** 大江戸線新宿西口 E01 ↔ 廣場 ↔ 京王モール ↔ 京王新線口（S01）↔ 大江戸線 B 改札；小田急西口地下改札、京王廣場口只標地點（遊戲沒有小田急、京王列車）。位置取自 repo 的 OSM 資料，哪個閘口接哪條通道依 ja.wikipedia。docs/stations/shinjuku-commerce/connections.md。
- **Gemini QA 修正：** F2·數字只在 F2 清單開著時顯示、觸控螢幕不顯示按鍵標籤；搜尋框 Esc 直接關閉；首頁地圖轉乘站名只畫一次；手機英文卡片營運商名稱換行不截斷；smoke.mjs 改用資料算路線數。
- npm test 728/728、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 Muse／Gemini QA：** 新宿西口地下廣場與 Subnade 實走；首頁地圖站名；F2 清單開關時的按鍵標籤；手機英文卡片。
- **仍未接：** JR 西改札／中央西改札 ↔ 廣場、小田急エース、ルミネ／NEWoMan／バスタ新宿入口（repo 沒有位置資料；都整備局室內資料的網站被這個環境擋住）。

### 新宿入口與澀谷地圖月台（branch `claude/p16-shinjuku-entrances`，基於 `claude/p15-shinjuku@01775dfbf5d45aaf0f1c5380897754c370ebf390`）
- 程式 SHA `d7c99d189189e4b5452d068bb81c63a095e2c4f4`。來源：都整備局「新宿駅周辺」室內 GeoJSON（這邊下載得到，SHA-256 同 sources.md）＋ OSM（19 個元素，`osm-entrances.json`）；結果與理由全在 `docs/stations/shinjuku-commerce/entrances.json`。
- **新接上：** JR 西改札（JC05 登錄碼）、JR 中央西改札・京王口（J17 登錄碼）＝西口地下廣場的「只能到達」端；小田急エース南／北店＝地點（TMG 的店舖位置，不是入口門）。走法與閘門規則同 M08：`entrance('JC05'/'J17')` 仍回 Subnade，沒有改動既有路線。JC05／J17 只是登錄碼的挑選，不代表 JR 這樣編號。
- **沒放（查不到可靠的公開連通座標，不猜）：** ルミネ口與 EATo LUMINE（OSM 有門但無公開連通說明）、ルミネエスト、NEWoMan、バスタ新宿（只有面或站牌，不是入口）、JR 中央西口出口專用門。TMG「小田急西口地下改札口」離現有錨點 37 m，只記錄不移動；TMG「JR/小田急 中央地下連絡口」與現有小田急錨點只差 3 m（兩個獨立來源互相印證）。
- **澀谷地圖：** 手造月台改用遊戲課程月台的位置、方向、長度（TQ 原差 111 m、F 75 m、DT 60 m、Z 12 m），地下節點跟著最近的月台；B3↔B5 通道長度因此是示意。TQ 月台上的「你在這裡」不再被吸到月台中央。
- npm test 731/731、build 成功、`tests/shinjuku-west-clearance` 6/6。瀏覽器：`scripts/shinjuku-commerce/entrances-walk.mjs`（真的碰撞步行 E01→JR 西改札、→中央西改札、→エース南／北，皆到達、0 個頁面錯誤）、`scripts/station-map-game.mjs` LINE=TQ／Z 於澀谷月台。截圖在 `docs/stations/shinjuku-commerce/screens/`、`docs/station-map/shibuya-*-platform-*.webp`。
- **未實測：** 上述入口從 JR／小田急站內的另一端往回走（只測了從 E01 出發）；エース的店面外觀（只有位置，沒有建模）；澀谷 F／DT 月台上的標記。

### 整合 p17（branch `claude/p17-integrated`，基於 `claude/p16-rail-data@e10d37e`）
- 合進 `claude/p16-shinjuku-entrances@dfd1302`（Claude Code：新宿 JR 西改札、中央西改札、小田急エース位置，澀谷地圖月台改用遊戲座標）和 `codex/station-models@5fd4fa8`（Codex：Blender 原創模型 22 款、含低細節共 44 個 GLB，844 KiB；月台設施、出口五型各 2 款、路線邊設備；載入失敗退回方塊）。兩次合併都沒有衝突。
- p16-rail-data：湘南新宿線橫濱–戶塚改走橫須賀線軌道（＋保土ケ谷、東戶塚，快速通過）；中央快速移除信濃町、代々木（docs/next-stop-signs.md）。
- 售票機只換外殼模型，票價與售票邏輯沒動。
- npm test 735/735、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 Muse QA：** 模型外觀（月台、出口、路線邊）與碰撞仍可通過；新宿西口廣場到 JR 西改札／中央西改札／小田急エース；橫濱→保土ケ谷→東戶塚→戶塚（普通停、快速過）；中央快速四ツ谷→新宿不停信濃町、代々木；銀座出閘到一般出口與小地圖；號誌、速限牌。

### 補上遊戲沒有的站與站號（branch `claude/p18-missing-stations`，基於 `claude/p17-integrated@42885821f502ace8a2e439bde222aafe512e8dbf`）
- 資料 SHA `0eb1676acf6f8d15c2427efb71ec5e57240f19e2`。來源：OSM `railway=station` 座標＋ja.wikipedia 的路線頁（站序、駅ナンバリング）與各站頁（駅構造）；清單、來源連結與「沒加的原因」在 `docs/stations/missing-stations.json`、`docs/stations/missing-stations.md`。
- **新增 60 站**（CJ 6、TB 1 為直通路線同步）：JB 東船橋；JL 北松戸 馬橋 北小金 南柏 北柏 天王台；JJ 天王台；JE 二俣新町 新習志野 幕張豊砂 検見川浜 稲毛海岸 千葉みなと；JM 南流山 東所沢；JF 東千葉 酒々井；JU 6、JP 5、JW 7、JX 10、JZ 8、JY 6。月台放在該路線自己的軌道上（離 OSM 站點 0–23 m；JU 土呂 157 m 是遊戲軌道本身偏離），整平 105 m。讀音進 `docs/pa/station-kana.tsv`、月台型式進 `layouts/jr2.csv`。
- **站號：** JR 東日本只在 JB／JL／JJ／JE／JM／JO（總武快速、成田線）與東京–大宮間的 JU 有官方站號；宇都宮線・高崎線大宮以北、總武本線佐倉以東、外房線、內房線、八高線，以及京葉線蘇我都沒有編號（Wikipedia 明載）。這些站在遊戲裡的號碼是「在該線實際站序中的位置」，是遊戲自己的編號，不是 JR 的。已改：JJ 東京 JT01、品川 JT03（上野 JJ01）；JE 蘇我 JE18；JP／JU／JW／JX／JY 重新編號，同一路線不再重號（JP 上野–さいたま新都心與上尾–鴻巣不再相撞）。
- **沒加：** JJ 三河島、南千住——遊戲的 JJ 軌道在日暮里–北千住之間是一條 3.8 km 直線，真實線路（經三河島、南千住）約 5.2 km；兩站離遊戲軌道 156 m／1,083 m，硬放等於放在沒有軌道的地方。需要先用 OSM 重建 JJ 路徑（另案）。
- npm test 735/735、build 成功；測試常數更新（站數 1121→1188、clearance 2242→2376、DEM 節點 16186→15905）。瀏覽器：`scripts/lines/name-boards-browser.mjs` 在 北松戸、東船橋、土呂、本千葉、新習志野、毛呂、天王台 的月台上截圖（`docs/stations/missing-stations/*.webp`），站名牌與方向（馬橋・取手方面、蘇我・勝浦方面）正確。
- **未實測：** 其餘 53 個新站的月台與站名牌；新站的出口／轉乘（沒有出口資料，走 OSM 圖資後備，coverage 標 unresolved）；列車實際在新站停車的乘車流程（只測了站在月台上）。
- **待 QA：** 常磐緩行線／千代田線直通、東西線直通、京葉線、武蔵野線各站的停車與下一站顯示；新站月台高度與前後路段坡度（為了不超過 5%，部分站前後的高度節點被併掉）。

### 整合 p19（branch `claude/p19-integrated`，基於 `claude/p18-tunnel-cover@9f57def`）
- 合進 `claude/p18-missing-stations@5697e85`（Claude Code：新增 60 站、站號修正，見上一節），沒有衝突。新站讓外房線（JX）的里程窗口移位，已重跑 `node scripts/infrastructure/tunnel-cover.mjs`；露出地面的隧道仍是 0.15 km（只剩京急空港線大鳥居附近，沒有高程資料）。
- p18-tunnel-cover：全網露出地面的隧道頂 35.04 km → 0.15 km。真隧道壓低、短覆蓋與站上蓋板打開、坑口移位、青梅線與內房線剖面重畫（奧多摩原本高出地面 126 m）；丸ノ內線茗荷谷→後楽園→本郷三丁目為地上段，中間只留 58 m 的安藤坂隧道；日吉共用島式月台高度 15.10 → 13.07，新綱島 −18.60。[docs/infrastructure/tunnel-cover.md](infrastructure/tunnel-cover.md)。
- **出口標示雙面箭頭（JKE 回報）：** 站內材質全是雙面，單片招牌從背面看會顯示同一張圖的鏡像，出口箭頭在背面也指向前方，把人帶錯方向。新增 `src/scene/sign-back.ts`：單片招牌的背面改成素面鋼板色（#3b4046），正面不變、招牌從背面也不會消失。套用在 `Kit.sign`（月台、閘門、樓梯、設施招牌）、引導步行、神田、蒲田、出口站房招牌。原本就做成兩片背對背的雙面招牌（吊牌、LED、閘門正反面）各自保留正面。測試 `tests/sign-back.test.mjs`。
- npm test 741/741、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 Muse QA：** 走到出口標示、月台樓梯上方「出口」牌、閘門牌、蒲田／神田通道牌的背面，確認是素面、正面照舊；新站停車與下一站顯示（常磐緩行／千代田線直通、東西線直通、京葉線、武蔵野線）；丸ノ內線茗荷谷–本郷三丁目地上段、日吉／新綱島、青梅線與內房線地形；上一輪 p17 的待驗項目。

### 無站號路線不顯示號碼＋JJ 日暮里–北千住重建（branch `claude/p20-codes-jj`，基於 `claude/p19-integrated@1f060505cf27e27f1ac4b340e850b48c5df346d6`）
- 不顯示號碼的 commit `d2611f0bf3ca1ba08823429497903c0af3fb61c1`；JJ 重建與新站資料 commit `a2facff231fe2727ee2189a63238cb7b23faf81f`。**不顯示號碼：** 宇都宮線・高崎線大宮以北（JU08+、JP08+）、總武本線佐倉以東（JW07+）、外房線 JX、內房線 JZ、八高線 JY、京葉線蘇我（JE18）。站 id／內部 code 不動；`src/identity.ts` 的 `hasStationNumber()` 判斷，`displayCode`、站名牌／下一站牌／LCD 的 `drawMark`／`markSvg`／`badge` 都只畫路線符號、不畫數字；搜尋不再用站號當關鍵字（站名照常）；車內 LCD 資料的 `code` 給空字串。有官方站號的路線沒動。測試：`tests/unnumbered-stations.test.mjs`。
- **JJ：** 日暮里–北千住從 OSM 常磐線重畫（3.84 km 直線 → 5.14 km，+1302.2 m，`docs/stations/osm-jj-nippori-kitasenju.json`），兩端各 900 m 用 Hermite 曲線接回原本的月台位置（月台要站在直線上，否則 clearance 測試的縫隙會超過 0.45 m）。其間的剖面／水域／結構型態按新長度拉伸，之後的站與資料整體後移。新增 三河島 JJ03、南千住 JJ04（島式1面2線・高架，ja.wikipedia；讀音みかわしま／みなみせんじゅ），`not_added` 清空。南千住 JR 與日比谷線的轉乘加進 `transfer-evidence.ts`（public-street：Wikipedia 說三家車站是不同建物、要出站過馬路）。つくばエクスプレス不在遊戲路網，沒有可連的站。
- 重跑 `node scripts/infrastructure/tunnel-cover.mjs`；`tunnel-over-ground.mjs` 仍是 0.15 km、同樣 2 段（京急空港線大鳥居），JJ 沒有露出地面的隧道。坡度測試通過（<5%）。npm test 全數通過、build 成功。測試常數：站數 1188→1190、clearance 2376→2380、DEM 節點 15905→15899、全網長度 +1302.2 m。
- 瀏覽器：三河島、南千住、勝浦月台截圖 `docs/stations/p20/*.webp`（`scripts/lines/name-boards-browser.mjs`，`ONLY=` 可指定站；無號碼的站改用站名搜尋）。
- **沒做到／沒測到：** 新路徑的高程沿用舊 DEM 剖面按長度拉伸，沒有用新路徑重取 DEM；列車實際從日暮里開到北千住的乘車流程、出口／站體周邊（兩新站 coverage 為 unresolved，沒有出口資料）未實測；截圖只看到下一站牌，站名牌本體未入鏡。

### 無號碼站拿掉符號框＋JJ 上野–日暮里重畫（branch `claude/p21-marks-ueno`，基於 `claude/p20-codes-jj@d613c8edd379abdb759725075861f2719ea6698c`）
- **符號框：** `hasStationNumber()` 為 false 的站，站名牌本體、站名牌柱、月台方向吊牌（`src/scene/signs.ts`）不再畫路線符號框；站名牌上左右相鄰站的小符號，鄰站也無號碼時同樣不畫。LED 發車牌本來就沒有符號。地圖、選單、首頁卡片、搜尋結果、車內 LCD 的路線符號沒動；有號碼的站沒動。測試：`tests/unnumbered-signs.test.mjs`（用假的 canvas 記錄實際畫出的符號框）。
- **JJ 上野–日暮里：** 從 OSM（JR東北本線／常磐線／常磐快速線的軌道，平行軌合併）重畫，與 p20 的日暮里–北千住合成一個 `reroutes` 項目（上野→北千住，經日暮里），日暮里站移到 OSM 上的真實位置（原本離真實位置 176 m），上野端 500 m、北千住端 900 m 用平滑曲線接回月台。上野–日暮里 1.76 km → 約 1.94 km；整段（含 p20）+1604.2 m。clearance 測試沒放寬、全數通過。
- **鶯谷：** 不是 JJ 的停靠站；遊戲裡只有 JK 有鶯谷，月台座標離 JJ 軌道 140 m（JK 自己的路徑在這一帶離真實軌道約 100 m），所以下一站牌的「通過」清單沒有變。
- 重跑 `tunnel-cover.mjs` 與 `tunnel-over-ground.mjs`：露出地面 0.15 km、同樣 2 段（京急空港線），JJ 沒有；坡度 <5%（`tests/jj-nippori-kitasenju.test.mjs`）。測試常數：全網長度 +1604.2 m（相對 p19）。
- 瀏覽器截圖：`docs/stations/p21/katsuura.webp`（勝浦站名牌本體，無符號框）、`nippori.webp`（日暮里月台）；`name-boards-browser.mjs` 加了 `TURN`／`TILT` 轉視角。
- **沒做到／沒測到：** 高程沿用舊剖面按長度拉伸，沒有重取 DEM；日暮里站移動後的出口／周邊、列車實際進出站流程未實測。

### 山手線／京浜東北線 上野–田端重畫＋無號碼站站名牌補營運商標誌（branch `claude/p22-jk-signs`，基於 `claude/p21-marks-ueno@d247a4f8dba1cfe62bf930abd4ea9774d0a375d0`）
- 指令寫「JK、JY」；遊戲裡 `JY` 是八高線，山手線是路線碼 `J`，所以這裡重畫的是 `JK`（京浜東北線）與 `J`（山手線）。JK 田端→上野 +184.3 m、J 上野→田端 +159.4 m，軌道來自 OSM（`docs/stations/osm-j-ueno-tabata.json`、`osm-jk-tabata-ueno.json`），兩端 500 m Hermite 曲線接回原路；鶯谷、日暮里、西日暮里三站移到 OSM 站點位置（`physical-stops.mjs` 的 `reroutes` 支援 via 站座標）。壓縮段的坡度用 `easeGrades` 限制在 4%，沒有放寬任何碰撞／閘門測試。
- 步行（Complex 圖距離）：日暮里 J↔JK 50–55 m、J↔JJ 97–103 m、JK↔JJ 96–107 m（p21：JK↔J 125–131、JK↔JJ 174–185）；西日暮里 C↔J 108–113 m、C↔JK 121–127 m（p21：139–145）。瀏覽器實走 JJ 月台→JK 往橫濱：閘內 2F、全長 90.7 m。
- 鶯谷 J06 現在被宇都宮線／高崎線（JU／JP）通過（`tests/next-stop-signs.test.mjs` 的 passes 更新）。網路長度釘 2100012.27。`tunnel-over-ground.mjs` 仍是 0.15 km、2 段（京急空港線）。
- **無號碼站：** 站名牌本體左側空位放營運商標誌（站名置中不動）；站名牌柱與方向吊牌的圓盤改成營運商標誌。有號碼站不變。`tests/unnumbered-signs.test.mjs` 擴充；新增 `tests/jk-j-ueno-tabata.test.mjs`。
- 截圖：`docs/stations/p22/*.webp`（鶯谷月台、勝浦站名牌、保田站名牌、保田站名牌柱＋方向吊牌、日暮里 JJ→JK 轉乘途中）。npm test 758/758、build 成功。
- **沒做到／沒測到：** 高程沿用舊剖面拉伸，沒有重取 DEM；西日暮里 C↔J 轉乘沒有在瀏覽器實走（只量圖距離）；勝浦站名牌柱沒有特寫（用保田代替）；JU／JP（上野–尾久）仍是舊路徑。

### JU／JP 上野–尾久從 OSM 重畫＋千代田線西日暮里對位（branch `claude/p23-ju-chiyoda`，基於 `claude/p22-jk-signs@f81b125284905d8f6e80b6ef454056d4a56a8ea0`）
- 實作 commit `a606516767bccdc7a2d7f4a14117c23fa79855ff`。
- **JU／JP 上野–尾久：** 用 OSM「JR東北本線」軌道（東北本線列車線，`docs/stations/osm-ju-ueno-oku.json`，4618 m，平行軌合併）重畫，同 p20–p22 的 `reroutes`（上野端 500 m、尾久端 300 m Hermite 曲線接回月台）。JU +22.1 m、JP +34.0 m。尾久月台本來就離 OSM 站點 5 m，沒有移動；上野月台沒有移動。新路徑通過日暮里（JJ02），`tests/next-stop-signs.test.mjs` 的 JU／JP passes 加上日暮里（鶯谷是 p22 加的）。
- **千代田線西日暮里：** 查資料發現 `courses.json` 的 C 方向軌道（逐方向獨立的軌道，474／445 點）在西日暮里的月台本來就在 OSM 站點上（1557,-5855，離 OSM 站點 <1 m），軌道也是 OSM 路線；錯的只是 `rail.json` 的 C 路線中心線與名義站位（離 OSM 40 m）。所以只重畫 C 的路線中心線（千駄木–町屋，`docs/stations/osm-c-sendagi-machiya.json`，−41.7 m，西日暮里 C16 移到 OSM 站點，`reroutes` 新增 `lineOnly` 選項），**沒有動 C 的 courses／剖面／結構**，月台深度與隧道不變。第一次照 JR 的做法連軌道一起覆寫，會把 C 逐方向的軌道換成單一中心線，clearance 測試在新御茶ノ水等站爆掉，所以改成 `lineOnly`（clearance 沒放寬）。
- 同步 `server/data/stops.json` 的 C（`scripts/prepare-feed.mjs` 已過時，只認 14 條線，所以手動從 rail.json 更新 C 一條）。
- 隧道：`tunnel-cover.mjs` 重跑，千代田線沒有露出地面；`tunnel-over-ground.mjs` 仍是 0.15 km、2 段（京急空港線大鳥居）。
- 西日暮里 C16→JK（瀏覽器實走）：閘內 B1↔1F，全長 121 m（p22 圖距離 121–127 m）。截圖 `docs/stations/p23/`：`oku-platform.webp`、`nishinippori-C-to-JK-midway.webp`。
- 測試：新增 `tests/ju-c-oku-nishinippori.test.mjs`；網路長度釘 2100026.66。npm test 761/761。
- **沒做到／沒測到：** 上野 JU/JP↔J/JK/JJ／銀座線／日比谷線轉乘沒有重走（月台沒移動，只靠這點推論）；JU／JP 的高程剖面沿用舊的按長度拉伸，沒重取 DEM；田端–尾久沒有另外檢查通過站（只有日暮里被新路徑掃到）。

### p24：新宿 JR 改札 HUD 標題（issue #8）（branch `claude/p24-gate-title`，基於 `claude/p23-ju-chiyoda@cf982148211f069157cb02e6c503817bcc3441a1`）
- p23 審查：npm test 761/761、build 成功，`tunnel-cover.mjs --check`、`build-readings.mjs --check` 無差異，露出地面隧道仍 0.15 km。
- Muse 在 p17 回報（issue #8，P2）：西口地下廣場走到 JR 西改札／JR 中央西改札時，HUD 標題顯示鄰近的京王広場口／小田急西口地下改札。原因：`CommerceWalk.place` 只取最近的標記點，JR 兩個改札沒有自己的標記，京王、小田急的標記反而比較近。
- 修正：`src/commerce/walk.ts` 站在改札端點（`near`，1.9 m 內）時，標題改用該改札名稱；離開改札仍取最近標記點。只影響 HUD 文字，閘門、碰撞、票價都沒動。測試加在 `tests/shinjuku-west.test.mjs`（沒修正前會失敗）。issue #8 未關，留給 Muse 驗收。
- npm test 762/762、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 Muse QA：** E01 → 西口廣場 → JR 西改札、JR 中央西改札，看 HUD 標題；離開改札後標題回到廣場地點；其餘同 p19–p23 待驗項目。

### prepare-feed.mjs 改成讀 rail.json 自動產生 stops.json（branch `claude/p25-feed`，基於 `claude/p24-gate-title@ba41980b4390195f5359aa850dbb684bcb464067`）
- **確認 stops.json 的用途：** `server/rail.mjs` 匯入它，`server/live.mjs` 對 `Object.keys(stops)` 的每一條線逐一算狀態與預測（用 Metro／都營的運行資訊與時刻表）。所以 stops.json **不能**放 rail.json 的全部 62 條線：JR、東急、私鐵、直通路線沒有即時資料，放進去會讓 `/api/live` 多出一堆無資料的線；全部放進去也會讓 stops.json 從 27,500 bytes 變 126,359 bytes。因此「讀所有路線」解成：讀 rail.json 全部路線，再排除 JR／東急／私鐵／直通（和 `tests/live-worker.test.mjs` 原本的篩選相同），之後 rail.json 新增符合條件的路線會自動進來。
- 實作 commit `6667ff0c5cf6ed3f02c32f19c88d914e8a110260`。
- 14 條線的總數檢查拿掉；改成針對 A I S E、E 環狀（第 0 與第 28 站相同）、Mb 終點 M06、都營時刻表與站序相容，錯誤訊息指名路線。
- 產出和 p23 手改的 stops.json byte 相同（27,500 bytes）；toei.json 不變。Worker 前後都是 1,694,769 bytes。
- 新增 `tests/feed-stops.test.mjs`（stops.json 與 rail.json 站序一致，過期時訊息寫 `node scripts/prepare-feed.mjs`；只有 14 條有 feed 的線；各項檢查會點名路線）。重跑流程寫在 `docs/stations/missing-stations.md`。
- npm test 765/765、build 成功；dev server 打 `/api/live` 200，14 條線（G M H T C Y Z N F A I S E Mb）都在；測試時段是 JST 凌晨「運轉終了」，所以 trains／estimates 為 0（沒看到實際列車）。

### p26：新宿連通道瞬移（branch `claude/p26-shinjuku-return`，基於 `claude/p25-feed@6402fdab29fab327b147f98b783516330a75141d`）
- JKE 實玩回報：新宿連通道會把人瞬移到別的地方。原因：JC05、J17、M08 同時列在 Subnade（東側）和西口地下廣場；從西口廣場走 JR 西改札／中央西改札／丸ノ內線西改札進站後，再從那個月台上樓按 F，`entrance()` 永遠回第一個列出的 Subnade，人就被搬到約 300 m 外的東側。
- 修正：commerce landing 帶上出發的 site（`CommerceLanding.site`），`World` 記住「在這一站是從哪個 site 進來的」，同一站上樓時優先回那個 site；別的站或沒有記錄時照舊。`src/commerce/registry.ts`、`src/scene/world.ts`、`src/game.ts`；測試在 `tests/shinjuku-west.test.mjs`。閘門、碰撞、票價都沒動。
- npm test 766/766、build 成功；**本環境沒有瀏覽器，未實玩**。
- **已知限制：** 記錄只在同一次遊玩內有效；同一次遊玩中若改搭列車回到同一站，上樓仍會回到上次進來的 site。
- **待 QA：** 西口廣場 → JR 西改札 → 進站 → 回到月台上樓按 F，應回到 JR 西改札（不是 Subnade）；J17、M08 同樣。從 JR 月台直接上樓（沒走過西口）仍進 Subnade。

### p26 補：車內 LCD 在終點前一站上車只剩一站
- JKE 回報：在終點站前一站上車，LCD 只顯示終點站一站。原因：`simulationToLcd` 的路線從玩家上車站開始。修正：`Simulation.earlier` 記下這班車在上車前已停的站，LCD 路線從該班車起點開始，已過的站照常變灰；8 格視窗邏輯沒改。測試加在 `tests/train-vision-lcd-simulation.test.mjs`。
- npm test 767/767、build 成功；未實玩。

### 車站大廳巡檢＋平面資料（branch `claude/p27-concourse-data`，基於 `claude/p26-shinjuku-return@5dcd9b8fc6352fc155a29c372ba14f64c2a3747a`）
- 實作 commit `aed8e879afff8396d585341bf728596ff2e74c85`。
- 本輪只做巡檢與資料，沒有改 `src/`、碰撞／閘門、票價。
- **選站：** ja.wikipedia 沒有乘降人員排行條目，所以從遊戲裡有的 70 個大站，用各站條目「利用状況」（2024–2025 年度）算 2×JR東日本乘車＋Metro乘降＋都營乘降，取前 30（`docs/stations/concourse-audit/stations.json`，附各站條目 URL；私鐵不計；70 站以外沒比較）。
- **巡檢：** `scripts/stations/concourse-audit-browser.mjs`（實機 Vite＋headless Chrome）每站乘車一次讓遊戲建立大廳，再對每條線×每個出口跑遊戲自己的 `ComplexTrip`（0.5 m 一步），載入街道模型、出到地面走街道路徑；共 2,626 趟（渋谷是手作步行，不在通用大廳內，標一筆 no-complex）。結果 `docs/stations/concourse-audit.md`／`.csv`、`concourse-audit/raw/*.json`、webp 截圖 98 張（每站保留 ≤4）。重跑：見 md 開頭與腳本檔頭。
- **結果：** 走不出去／被瞬移／卡住／浮空埋地（無地形）= 0；地面是空地 431（除五反田、品川、押上、目黒、錦糸町外，所有站的街道只有底圖或完全沒資料：横浜、大宮、立川連道路都沒有，是 `public/data/urban` 覆蓋缺口）；出口無建物 18；過陡樓梯 36；出口離大廳 >400 m（疑似位置不符）748。
- **平面資料：** `scripts/stations/concourse-sources.py`（OSM Overpass＋國土交通省歩行空間ネットワークデータ＋TMG 新宿；快取不入庫）。30 站裡 29 站有可存的資料（OSM 室內／站體輪廓或 MLIT 步行網路衍生多邊形），目黒只有 OSM 少量室內路，沒有多邊形；存成 `docs/stations/concourse/<站名>.json`（`west-footprint.ts` 格式＋`floorMeta`／`origin`／`attribution`），**沒接進遊戲**。總表與授權見 `docs/stations/concourse-data.md`。營運商站內圖有著作權，沒存。
- **沒做到／沒測到：** 逐鍵爬月台樓梯、刷閘門（直接建立大廳旅程）；穿牆（通用大廳資料裡沒有牆，偵測不到）；出口編號與真實站的逐一對照；渋谷的手作步行；MLIT 多邊形是中心線依寬度級距加寬的估計，不是真實輪廓；OSM `indoor=room` 多半是店鋪，不是大廳。

### p28：每條線只列附近的出口（branch `claude/p28-line-exits`，基於 `claude/p27-concourse-data@fb395258696fe0eeb986f9b90b8307ecfda38fb7`）
- p27 巡檢的 748 筆「出口過遠」：每條線都列整個車站群的全部出口（新宿 86 個），大江戸線大廳可以選到 666 m 外的 JR 東口，遊戲就拉一條很長的示意通道。
- 修正：`Complex.exitsFor(line)` 只列離該線閘外大廳 350 m 內的出口（近的先），一個都沒有時列最近 3 個；`complex-control` 的出口清單改用它。出口位置、步行網路、閘門、票價都沒動。
- 8 個大站（新宿、東京、池袋、大手町、上野、秋葉原、新橋、飯田橋）合計：各線可選的出口 1,913 → 1,305，最遠 349 m，沒有線落到只剩 3 個的後備。測試加在 `tests/station-complex.test.mjs`。
- npm test 768/768、build 成功；**本環境沒有瀏覽器，未實玩**。
- 遠的出口仍在資料裡，只是要從離它近的那條線的大廳出去；跨線走到遠出口要等真實大廳（下一步，從秋葉原開始）。

### p29：秋葉原真實閘門與地下步行路線、山手線方向、轉乘說明語言（branch `claude/p29-akihabara`，基於 `claude/p28-line-exits@0f35963875bfb234d1b4abcaaded126f32a72860`）
- **秋葉原（第一個用真實資料的大廳）：** `scripts/stations/build-concourse-surveys.mjs` 把 p27 的 `docs/stations/concourse/秋葉原.json`（OSM ODbL、國土交通省歩行空間ネットワークデータ）轉成 `src/station-access/concourse-surveys.generated.ts`。`Complex` 有調查資料時：各線閘門放在真實位置（JR 三線＝中央改札，日比谷線＝日比谷線秋葉原改札），日比谷線往出口的通道沿 MLIT 地下步行路線走（最短路徑，直線段合併），不再是一條直的示意通道。7 個日比谷線出口中 6 個走真實路線；另一個離路網超過 30 m，仍用示意通道。JR 是地面大廳，MLIT 這裡只有地下路網，所以 JR 出口仍是示意。
- **山手線方向：** 兩個方向的終點都是東京，轉乘清單出現兩個「東京方向」。環狀線改標「內回り／外回り」（站號遞增＝東京→神田→秋葉原＝內回り）。
- **轉乘說明語言：** transfers.csv 的路線說明是英文，之前在日文、繁中介面也照樣顯示；現在只在英文介面顯示。
- 根據 JKE 實玩截圖（Skydive 測試）：大廳與轉乘通道是光禿的長廊、樓梯天花板交錯、上野閘門附近牆面穿插、秋葉原月台走進轉乘通道時面對牆，這些是示意大廳本身的問題，這輪未修，會隨真實大廳替換。
- npm test 770/770、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 QA：** 秋葉原日比谷線下車 → 出口，通道應沿真實路線轉彎、閘門在日比谷線秋葉原改札；JR 下車 → 中央改札；山手線轉乘選項顯示內回り／外回り；繁中介面轉乘說明不再有英文。

### p30：把 ChatGPT dot 的新宿公共步道整合進 p29（branch `claude/p30-shinjuku-dot`，基於 `claude/p29-akihabara@e8af798afc5db5d6445603c2f09e0c52ab735987`）
- 來源：dot 的 `codex/tokyo-p14-shinjuku-current@0cf29b4`（從舊 p14 `2f5b36f` 開出）。直接合併會在 6 個檔案衝突，而且它另做了一套西口地下廣場（`src/shinjuku-west/` 的 `shinjuku-west`），和 p15–p29 的西口廣場（`src/shinjuku-commerce/west.ts`，有 JR 西／中央西、丸ノ內西、大江戶、京王新線閘門端點，#8 與 p26 修正）同 id、同空間。所以不整支合併，只搬它獨有的部分：
  - **Busta 新宿：** 2F 平台（接高島屋 2F JR 口那片，`extendTerrace`）、D 電梯 2F↔3F↔4F（每段 4 秒，搭乘中不能走）、3F 到達層、4F 出發層、2F→4F 上行直達手扶梯（單向）。不能搭巴士、不能買票。
  - **伊勢丹 B3：** 從 Subnade（Metro Promenade）走到伊勢丹本館 B1 門口，雙向，不穿過店內。
  - **京王 Mall 3 號出口 → 甲州街道人行道 → Busta 2F：** 樓梯與人行道照 dot 的 OSM 路線；樓梯下端接在我這邊西口廣場的京王 Mall 走廊上（新增地標「京王モール・3番出入口」）。dot 的座標是東京都 TMG 原點，西口廣場是 atlas 原點，`src/shinjuku-west/frame.ts` 用新宿 140 個出口同時有經緯度與 atlas 座標的點擬合換算（誤差約 3 cm），接點不是瞬移。
  - **公共通道選擇：** 走到接點 1.65 m 內，面板出現「目的地（U）」下拉選單，F 前往；只限閘外（`walker.paid===false`）。
  - **小地圖：** 在公共步道裡，小地圖改畫目前這一層的地板輪廓（含店鋪空洞）、地標、閘門，跟著玩家位置與朝向，換層（例如搭 D 電梯）就換圖；不畫指北。
  - 面板文字改成日／英／繁三語（dot 的版本）；閘門附近仍顯示該閘門名稱（#8）。
- **沒搬：** dot 自己的西口地下廣場（含 12/19 起的臨時改道通路、地下「北側捷徑封閉」）、Subnade↔西口的 Metro Promenade 和 JR 東西自由通路兩個接點（它們接在 dot 的廣場上；接到我的廣場會穿過 JR 西改札、丸ノ內西改札的閘門框，等之後重畫）。f73f423（`codex/tokyo-verified-station-access`）沒有合入。
- npm test 786/786、build 成功。測試：搬入 dot 的 `commerce-pov-map`、`shinjuku-east-isetan`、`shinjuku-public-network`（接點數 10 → 8），`shinjuku-west` 新增 3 號出口鏈與座標換算測試；原有測試改成以 id 比對（高島屋 2F 現在是加了 Busta 平台的版本）。
- **本環境沒有瀏覽器，未實玩。**
- **待 QA：** JR 中央西改札（J17）或京王新線（S01）進西口廣場 → 京王 Mall → 3 號出口（U 選）→ 甲州街道人行道 → Busta 2F → D 電梯到 3F、4F → 回程；2F 直達手扶梯只能往上；丸ノ內線新宿（M08）進 Subnade → 伊勢丹 B3 → 回 Subnade；小地圖換層。
- **12/19 施工改道（JKE 同意照做）：** 官方公告（東京都・小田急 SNP12，[鐵道チャンネル整理](https://tetsudo-ch.com/13047295.html)）：12/19 首班車起，從丸ノ內線、大江戶線往西口地下廣場中央的 JR 側通路「當面」封閉，改走緊鄰其西側、平行的新臨時通路，接合處最高有 70 cm 落差（有樓梯和斜坡）。p30 照做：西口廣場東南（JR 側）那塊從廣場中央以南切掉；丸ノ內西改札、大江戶 E01 往廣場要先沿 B1 Metro Promenade 往西，再走臨時通路往北（中心線取自 dot 的 OSM／改道圖示意線，經 frame.ts 換算）。新增地標「仮設通路（12月19日から）」「工事中・JR側の通路は閉鎖」。廣場西側、出口 8／9／15／20、小田急 Ace 南北館、JR 西改札、JR 中央西改札、京王、小田急閘口都照舊。70 cm 落差沒做（地面一樣平）。寬度和位置是示意，不是實測；公告沒寫結束日期，解除後要改回。
### 出口地面補建築與街道（branch `claude/p28-urban`，基於 `claude/p27-concourse-data@fb395258696fe0eeb986f9b90b8307ecfda38fb7`）
- 實作 commit `46458e13dbd6e7b91486d35abfefb739b45aa0cf`。
- **做了什麼：** `scripts/streets/station-urban.py`（Overpass API，ODbL）抓 p27 三十站「每個真實出口 400 m 內」的 OSM 建築輪廓（高度 = `height`，否則 `building:levels`×3.1 m，否則 0＝渲染備援）與街道／步道，用 `dense.py` 同一格式（256 m 格、8×8 一包、gzip JSON、公寸、封閉環）補進 `public/data/urban`；已存在的格不動。新增 552 格（74,847 棟、34,438 段路），改 10 個舊包、新增 32 個包。不收：高架（`layer`≠0）輪廓、地下、`building=roof|no`、懸空部分；重複的路段（兩站都抓到同一條 OSM 路）只留一份。出處與規則寫在 `public/data/urban/README.md`，`index.json` 加 `stationExtension`（含 Overpass 基準時間）。
- **大小：** `public/data/urban` 6,373,247 → 8,846,825 bytes（+2.5 MB）；各站：`docs/stations/urban-extension.csv`／`.md`。Worker 大小不變（1,694,769）。
- **巡檢重跑（p27 腳本，同樣 2,626 趟，用最終資料）：** 地面是空地 431 → 0；所有有大廳的站出口街道都載到 `urban` 資料（原本 21 站只有底圖、横浜／大宮／立川完全沒有）。每站一張出口地面 webp：`docs/stations/urban-extension/<站名>.webp`（29 張，渋谷是手作步行沒拍）。前後比較：`docs/stations/concourse-audit/p28/`（`summary.json`）。
- **副作用（需要決定）：** `no-headhouse` 18 → 112（40 是遊戲本來的設計：入口在大型建築牆上，樓梯在建築內；72 是真實建築讓程序式出口小屋每個方向都放不下）；`steep` 36 → 32。**`npm test` 764/767，3 個失敗**（`tests/exit-headhouse.test.mjs`；p27 資料時全過）：估計車道衝突 120／2,011 = 6.0%（上限 5%，p27 為 84）、九段下 3b（出口離 26 層樓高樓牆 0.8 m，樓梯視線被擋）、銀座 A2（出口上有小建築輪廓，樓梯放不進去）。這是 `src/station-access/exit-street.ts` 的放置規則，不是資料錯誤，**本輪沒改 `src/`、沒放寬測試**。依這個分支再開的分支會繼承這 3 個紅燈。
- **沒做到／沒測到：** 沒有改小屋放置規則；建築高度多數是 OSM 標籤或層數估計；OSM 在大手町／東京／有楽町是大塊合併輪廓（出口 80 m 內中位數僅 4–5 棟）；沒有逐一用人眼檢查每個出口；渋谷沒拍；只補 30 站出口 400 m，沒補沿線其他地方；巡檢腳本不檢查建築是否蓋在樓梯口之外的地方。

### p31：合入 Claude Code 的出口街區資料（p28-urban）並修出口小屋放置（branch `claude/p31-urban-exits`，基於 `claude/p30-shinjuku-dot@fea8946f16b3ed0a2ee1e5ba2ce941233dcda817`，合入 `claude/p28-urban@a67a3d440f226c8ff98f8c1f9cbc402bb8131e4b`）
- 合入後 `exit-headhouse` 3 個測試失敗（同 Claude Code 回報）。查出的原因與修法（`src/station-access/exit-street.ts`，都是照實測資料判斷，沒有放寬碰撞、閘門、票價）：
  - **出口點在小建物裡：** 銀座 A2 的出口點在 12 m² 輪廓內、上野 OSM 5002532910 在 9 m² 輪廓內 1.4 m。這種小輪廓就是出口自己的棚子，太小放不下樓梯時改放程序式出口小屋取代它（`replaces`），街景不再另外畫那塊建物擋住視線。原規則只認「點在輪廓邊 0.6 m 內」。
  - **出口點在大樓牆內／牆邊：** 九段下 3b 在 26 層大樓輪廓內 0.76 m、銀座 A7 在 4,998 m² 輪廓內 1.16 m、銀座 A11 在 935 m² 大樓牆外 0.97 m 且夾在牆和車道中間。改成「點在牆邊 1 m 內，或在輪廓內 2 m 內」就算大樓門口（樓梯在大樓裡）。並修正點在輪廓內時朝向會算反（往外）的問題。
  - **新資料沒有 OSM 編號：** p28-urban 補的建築輪廓不帶 OSM id，原本「大樓門口」靠 id 判斷，所以新補 29 站的大樓門口出口都被當成露天樓梯或玻璃棚。改用 `doorway` 旗標，不靠 id。
  - **門口正對牆：** 程序式小屋優先選門前 2 m 沒有建物的方向。
  - 測試配合：大樓門口的門框站在測繪的牆上，和 `osm` 小屋一樣不受「估計車道」檢查（測試原本的原則：測繪的結構不因估計路寬而移動）；被取代的小輪廓不算「蓋進別的建物」。
- **還剩 1 個紅燈：** 「出口點落在估計車道」121/2,011（6.0%，測試上限 5%）。其中 68 個是出口點本身落在用道路等級估的車道寬內（例如幹線估 14 m，實際出口在人行道上），53 個是出口在人行道上但建物和車道之間放不下 7.4×3.3 m 的小屋。這要 JKE 決定（見下）。
- npm test 785/786（剩上面那 1 個）、build 成功；**本環境沒有瀏覽器，未實玩。**
- 目前出口種類（2,011 個）：程序式小屋 1,737（其中 121 個壓到估計車道）、大樓門口 115、測繪小屋 78、沒有小屋 81。
- **需要決定：** (1) 請 Claude Code 用 OSM 的 width／lanes／sidewalk 標籤重估路寬再產生資料（我建議這個，修資料本身）；(2) 把測試上限從 5% 改 7%；(3) 先維持紅燈。

### p32：車站通道與出口街景加材質（branch `claude/p32-textures`，基於 `claude/p31-urban-exits@aa034bfb27ee4951485da49326a3f0b15e727a31`）
- JKE：「你這些出口步道都要有texture」。新增 `src/scene/passage-finishes.ts`：8 種自製程序材質（不是照片、不下載圖），都以實際公尺計算大小，不會隨方塊長短拉伸：
  - 車站內（通用大廳／轉乘通道／出口樓梯，`guided-view.ts`）：600 mm 灰色瓷磚地板、1.2 × 0.6 m 琺瑯牆板（錯縫）、600 mm 鋁天花板（細孔）、樓梯混凝土。地磚和牆板沿通道自己的方向排，被步行淨空切開的同一段通道接縫對齊。導盲黃線、扶手、閘機、電扶梯維持原樣。
  - 出口街景（`exit-scene.ts`，出口外與樓梯口看出去的街）：柏油車道、200 × 100 mm 人行道磚、1 m 混凝土地面鋪面、建物牆面每層 3.2 m 的窗帶（四種外牆色照舊）。
  - 新宿等公共步道（`commerce/view.ts`）：牆板與天花板；原本的石材地板不動。
- 清查工具 `scripts/stations/clearance-lib.mjs` 改為也讀合併後的通道方塊（`userData.boxes`），步行淨空檢查照舊涵蓋牆、樓梯、天花板。
- 新測試 `tests/passage-finishes.test.mjs`：每種材質無縫、有紋理；通道方塊的貼圖沿通道方向、切段接續；世界座標貼圖比例。
- npm test 788/789（剩 p31 那 1 個車道衝突紅燈，等 Claude Code p32 路寬）、build 成功；**本環境沒有瀏覽器，未實際看過畫面**：材質顏色、亮度、比例要實玩確認。
- **待 QA：** 秋葉原、上野、新橋任一通用大廳走到出口：地板有磚縫、牆有板縫、天花板有分格；出口樓梯口看出去路面是柏油、人行道是磚、建物有窗；新宿 Subnade／西口牆面有板縫。夜間也看一次（街景自發光會不會把紋理洗掉）。

### p33：真實店家的店面畫法（branch `claude/p33-shopfronts`，基於 `claude/p32-textures@5d31c8f5d66e8e2344d7c5cb31d673bcb8e49109`）
- JKE：「店家呢」。之前只有新宿 Subnade、OAZO、COREDO 走廊有通用玻璃店面；通用大廳、出口街景都沒有店。
- 資料由 Claude Code 抓（`claude/p33-shops`，OSM ODbL，`public/data/shops/<站名>.json`），**本分支還沒有資料檔**，所以遊戲裡暫時看不到店；資料合入後就會出現，沒有檔案的站照常不畫。
- 新增 `src/station-access/shopfronts.ts`：
  - **出口街景：** 店家點所在（或 6 m 內）的測繪建物，取最靠近它面街點的那面牆，在一樓畫：點亮的店內、玻璃、門框、分類顏色的雨遮（便利商店、餐飲、咖啡、零售、服務、銀行、其他），雨遮上方掛寫著店名的招牌。只畫一樓（level 0 或未標）的店；樓上、站內的店不畫在街上。
  - **站內通道：** 標為站內（inStation）的店，若通道的平直段經過 12 m 內，就在較近那側牆面畫點亮的店面和店名招牌；會擋到步行的部分不畫（`walk-clearance.ts`）。
  - 只寫店名，不放商標或圖片；顏色依種類，不用品牌色。
- 載入：`complex-control.ts` 走向出口時一起讀該站的店家檔（`loadShops`），交給出口街景和站內步行畫面。轉乘步行（不是走向出口）這輪還沒接店家。
- 新測試 `tests/shopfronts.test.mjs`（用測試用建物和店家：店面在牆外 1.1 m 內、一樓、招牌面向街；站內店面在通道牆上；出口街景會畫出店面與招牌）。
- npm test 792/793（剩 p31 那 1 個車道衝突紅燈）、build 成功；**本環境沒有瀏覽器，未實際看過畫面**。
- **待 QA（資料合入後）：** 走出新宿、渋谷、池袋任一出口，一樓有店面與店名、雨遮不擋路；站內通道牆上的店不擋路、招牌面向通道。

### p35：番線資料（dot p34）接進遊戲（branch `claude/p35-tracks`，基於 `claude/p33-shopfronts@995fb347f8b2d177703932407e29b55ec92c611a`，合入 `codex/p34-tracks@06097116389c4606f1f1c489e1abc5063f0ed317`）
- 審查 dot p34（29 站 361 筆旅客番線，配線略図.net CC BY 4.0 + 各公司構內圖）：抽查新宿 JR 1–16 番線（埼京／湘南新宿 1–4、成田特急 5・6、中央快速上り 7・8、特急 9・10、下り 11・12、總武各停 13、山手內回り 14、外回り 15、總武各停三鷹 16）與 JKE 給的運行略圖截圖一致；東京 3／6 京濱東北、池袋 5・6 新宿方面、上野、品川、北千住、渋谷也照官方配置。
- `scripts/stations/build-tracks.mjs` → `src/station-access/tracks.generated.ts`（只收標了遊戲路線代號的旅客番線，270 筆）。
- `src/station-access/tracks.ts`：`tracksFor(路線, 站, 方向)`。用番線的「○○方面」站名判斷方向；直通路線（FT、ZD、TB…）用該站自己的站碼（Z09 → Z）查；目的地在遊戲路線範圍外（例：上野 京濱東北「大宮方面」）時，用同路線另一側已判斷的方向反推。特急專用、降車專用不列。29 站 274 個「路線×方向」中 264 個有番線，查不到的是上野 JJ／JU／JP（來源方向寫「查無」或線名）、品川 JT、東京 JO／JF 單向。
- 遊戲裡顯示：月台、月台樓梯、車內 HUD 的位置欄加上「14番線」（英文 Track 14、繁中 14 號月台）；月台樓梯轉乘牌背面的「のりば」改成「14番線　のりば」。
- **還沒做：** 月台本身仍是每條路線自己的兩線模型，沒有把新宿 16 線畫成真的 8 座島式月台，也沒有共用股道或轉轍器；列車時刻也沒變。這是下一步（JKE 排第二的月台門對齊、走進車廂，以及運行略圖畫面）。
- 新測試 `tests/tracks.test.mjs`。npm test 796/797（剩 p31 那 1 個車道衝突紅燈）、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 QA：** 新宿下車：山手線往渋谷方向 HUD 顯示 14番線、往池袋 15番線；中央快速往東京 7・8番線；月台樓梯牌「○番線 のりば」。
### 30 站周邊與站內的真實店家（branch `claude/p33-shops`，基於 `claude/p31-urban-exits@aa034bfb27ee4951485da49326a3f0b15e727a31`）
- 實作 commit `43be76ca08583bab1d96fbae3424926a4d0f8c83`。
- **做了什麼：** `scripts/streets/station-shops.py` 用 Overpass（ODbL）抓 p27 三十站「每個真實出口 250 m 內，或在站內（railway=station／building=train_station 區域、indoor 標籤、出口 150 m 內 level<0）」的 shop=* 與 amenity=cafe／restaurant／fast_food／bank／atm／pharmacy，不收自動販賣機、辦公室、vacant、沒名字又沒種類的。輸出 `public/data/shops/<站名>.json`＋`index.json`＋`README.md`（欄位與規則、ODbL 出處、Overpass 時間）。座標與 `public/data/urban` 同一套（`station-urban.py` 的 `to_xy`）；輪廓給中心點＋最近街道邊緣點 `front`。
- **數字：** 9,713 筆（9,349 個不重複 OSM 物件；兩站範圍重疊的店會在兩個檔都出現），站內 629，有名字 9492，檔案 1,846,261 bytes（約 1.8 MB）。各站明細在 `public/data/shops/README.md`。
- **沒做到／沒測到：** 沒接進遊戲、沒改 `src/`／測試；沒有 logo／圖片；站區輪廓若超出出口 400 m 的查詢範圍會被截掉；`front` 只給輪廓（way／relation），點狀店家沒有；`level` 缺的店無法判斷是不是在站內；已歇業但 OSM 還留著的店無法排除；沒有人工抽查店名正確性。

### p37：店家資料、東京／品川自由通道接進 p35（branch `claude/p37-shops`，基於 `claude/p35-tracks@82ae9d7bc522615eb6c7380d75f5bc9a5a773370`，合入 `claude/p33-shops@2609812a0df15e4202b9bec328b1a23ac10e62dc`、`codex/tokyo-shinagawa-unpaid-corridors@6c0a20ca6e561cd39bba96b15eeaf11877cc47be`）
- **店家（Claude Code p33-shops）：** 30 站 9,713 筆（OSM ODbL，`public/data/shops/`），座標和出口、街區資料同一座標系（已用新宿全部店家的位置確認）。p33-shopfronts 的畫法照這份資料畫，另外加了幾條規則：
  - 同一面牆上的店面不重疊，排不下的往旁邊挪，挪不下就不畫。
  - 店點離牆超過 12 m 又沒有面街點的（大型商場內部走道的店）不畫在外牆上。
  - 每個出口畫離出口最近的 48 家（每家一張店名貼圖），範圍 180 m 內。
  - 沒有店名的 182 家不畫。
  - Claude Code 問「level < 0 且離出口 150 m 內算站內」要不要改：先照它的設定，實玩看站內店面位置合不合理再調。
- **東京／品川自由通道（dot）：** 東京站 1F 北自由通道（丸の内北口 ↔ 八重洲北口）、品川站 2F 東西自由通道（高輪 ↔ 港南），只能從閘外進入，沒有新增進閘捷徑。dot 的瀏覽器在選站時崩潰，沒實走到。
- npm test 804/805（剩 p31 那 1 個車道衝突紅燈，等 Claude Code p32 路寬）、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 QA：** 新宿、渋谷、池袋走出任一出口，一樓有店面與店名、雨遮不擋路、同一面牆不重疊；站內通道牆上的店不擋路；東京站北自由通道、品川東西自由通道兩頭來回走。

### p38：Codex 站內通道道具放進導覽走道（branch `claude/p38-props`，基於 `claude/p37-shops@599a456171f9e8da1988d11df79e72cb3e2654c2`，合入 `codex/p36-concourse-props@fb2920beca69d872522552638b4c7331ccac8919`）
- Codex 的 14 件道具（28 個 GLB，`public/models/concourse/`、清單 `public/models/concourse-props.json`）合入；格式和現有站體模型相同（頂點色、`body` 部件），用同一個 loader（新增 `loadStationAsset`）。
- 新檔 `src/station-access/concourse-props.ts`，在每段 6 m 以上的平地走道（月台除外）擺：
  - 廣告海報：每 6.2 m 一張，左右牆交錯，中心高 1.5 m。
  - AED：8 m 以上的走道一台，中心高 1.25 m。
  - 消防栓箱：約每 45 m 一個，貼地。
  - 資訊螢幕：每個閘門前 3 m 牆上一台，中心高 2.0 m。
  - 道具貼牆、面向走道中心；會擋到走路範圍、或那段牆被開口切掉的地方就不放。
- 依 Codex 的擺放規則（`docs/stations/concourse-props.md`），柱子、長椅、自動販賣機、垃圾桶、販賣亭不放進 4.4 m 寬的導覽走道（會擋路，碰撞也沒放寬）；要等真的大廳空間（多於一條走道寬）才放。
- 未合入：`codex/station-lighting@8f8081d52bba0fcddfd233491682a1e17a26a212` 還沒審。
- 測試新增 `tests/concourse-props.test.mjs`（直走道兩側都有海報、貼牆面向中心、閘門前有螢幕、被擋就不放、尺寸和 Codex 清單一致）。npm test 806/807（剩 p31 那 1 個車道衝突紅燈，等 Claude Code p32 路寬）、build 成功；**本環境沒有瀏覽器，未實玩**。
- **待 QA：** 走任一站導覽通道，牆上有海報、AED、消防栓，閘門前上方有螢幕；道具不擋路、不浮空、不穿牆、面向走道。

### p25 實玩 QA 結果（2026-12-20 回報，測 `claude/p25-feed@6402fdab29fab327b147f98b783516330a75141d`）
- 環境：Chromium SwiftShader、桌面 1180×800、手機 390×844 抽查；npm test 765/765、build 成功；518 張截圖。P0/P1/P2 皆無。
- 通過：招牌背面素面、無號碼站（勝浦、保田）、JJ 三河島／南千住、北松戸／東船橋／新習志野／天王台、J／JK 上野–田端、JU 上野→尾久直達、日暮里／西日暮里／南千住轉乘實走、新宿 issue #8（已在 issue 留言，未關）、隧道頂與地形、JS 普通／快速、中央快速過站、模型碰撞、手機閘門、IC 票價 ¥178。
- JS 快速實際通過西大井不停：已確認。
- 未測／未確認：本千葉停車、內房線沿海段（竹岡↔保田）、JP 上野→尾久單獨搭乘（上車點擊逾時，測試工具問題）；路旁速限牌數字（解析度看不清）；硬體 GPU、真手機、PA 實際聲音。
- p26–p38 尚未有人實玩。

### p39：Codex 車站光影接進 p38（branch `claude/p39-lighting`，基於 `claude/p38-props@0787de5d3dae95008e455486eac8589810e3d8e1`，合入 `codex/station-lighting@8f8081d52bba0fcddfd233491682a1e17a26a212`）
- Codex 的光影分支原本基於 p17，合到 p38 只有 STATUS 衝突（兩邊都保留），程式自動合併，型別檢查通過。
- 內容：Blender 烘焙的頂點遮蔽（44 個站體 GLB）、地下月台花崗岩地板光照表（側式／島式共用斷面）、出口樓梯牆腳接觸陰影、車身漆面反光加強；Low 不下載烘焙檔、不開陰影，Auto 陰影圖 1024/512，High 2048/1024。烘焙檔載入失敗時保留原本顏色。
- p36 之後的新 GLB（站內道具 28 個）沒有烘焙資料，維持原色；p31 以後新增的出口站房、p32 的材質照樣顯示，樓梯牆腳陰影疊在上面。
- 不影響碰撞、閘門、票價。npm test 810/811（剩 p31 那 1 個車道衝突紅燈，等 Claude Code p32 路寬）、build 成功；**本環境沒有瀏覽器，未實玩**。Codex 在 p17 基底上的實測：RTX 5070、844×390 觸控視窗，Low/Auto/High 都 60 FPS，未測真手機。
- **待 QA：** 地下月台牆腳、販賣機凹處、長椅下方有柔和陰影；出口樓梯牆腳有接觸陰影但不全黑；畫質切 Low ↔ High 顏色可以來回切換；手機 Auto 不掉幀。

### p38 實玩 QA 結果與 p40 修正（branch `claude/p40-track-fix`，基於 `claude/p39-lighting@9098a0940c078bc738a87b157b47d2f262d7923f`）
- QA 測 `claude/p38-props@0787de5d3dae95008e455486eac8589810e3d8e1`（SwiftShader、1.5 CPU；141 張截圖）。npm test 800/802：一條是已知車道紅燈；`station-clearance-audit` 在 QA 環境記憶體不足被系統中止，沒有斷言失敗，不算程式問題。
- 通過：銀座 A9/A10、新宿大江戸線出口 3 等兩個出口的站房在人行道上；街道、通道材質；新宿出口店名牌；銀座長椅／販賣機／地圖立牌碰撞（桌面＋手機）；閘門未刷卡被擋；本千葉停車；內房線竹岡→保田沿海段；JP 上野→尾久。
- **P2 #9（已修，issue 未關）：** 新宿山手線往新大久保方向的月台 HUD 顯示 2番線（QA 報告寫成「內回り」，實際上往新大久保是外回り、15番線；往代々木是內回り、14番線）。原因是 HUD 和月台牌用車站在「這趟車」裡的順序（`Platform.index`）查番線，反方向的車次順序倒過來，查到的是高田馬場的 2番線。改用車站在路線上的位置（`Platform.i`），所有反方向車次都受影響，一起修好；`tests/tracks.test.mjs` 加了正反兩方向的回歸測試，並檢查所有呼叫處。npm test 811/812（剩已知車道紅燈）、build 成功；**本環境沒有瀏覽器，未實玩**。
- 未測（QA 的測試工具走不進月台樓梯，不算遊戲問題）：新宿西口施工改道、Busta、京王モール、伊勢丹 B3、商業設施小地圖、東京／品川自由通道、池袋／上野出口、樓梯口番線牌、站內道具近看、路旁速限牌數字。
- QA 觀察、未開 issue：車上 HUD 沒顯示番線；銀座出口附近沒看到店面；新宿店面是牆前的灰色面板、沒門窗、和牆之間有縫；銀座站內通道轉角有一塊黑＋淺藍方塊（不確定是什麼）；渋谷 JR 直接出口外的地面還沒做。
### 路寬用 OSM 標籤重估（branch `claude/p32-road-widths`，基於 `claude/p31-urban-exits@aa034bfb27ee4951485da49326a3f0b15e727a31`）
- 實作 commit `407c88537fa552ed2ed177aa405bf0b4ed8f7bfc`。
- **做了什麼：** `scripts/streets/station-urban.py` 的 `road_width` 依序採用：①`width`／`est_width` 標籤 → ②`lanes`×車線寬（道路構造令第 5 條：幹線 3.25 m、高速 3.5 m、其他 3.0 m）→ ③有 `sidewalk=separate` 或旁邊另畫 `footway=sidewalk` 時，等級表寬度每側減 2.0 m（道路構造令第 11 條歩道最小幅員），不低於一條車線 → ④等級表（原本的值）。出處與細節在 `public/data/urban/README.md`（p28 漏了這一段，本輪連同 p28 的建築規則一起補上）。同一條 OSM 路只決定一次寬度。重產 p28 的 552 格（以 p27 索引為基底，原 `dense.py` 的格不動；`build` 現在可重跑）。
- **前後（用 `scripts/streets/measure-headhouse.sh`，測試檔的副本，不改測試）：** 出口點落在估計車道 121 → 83／2,011（6.0% → 4.1%，上限 5%）；沒有放得下的方向 81 → 81（寬度不影響這類，仍是真實建築擋住）；門道（doorway）115 → 115。`tests/exit-headhouse.test.mjs` 7/8 → 8/8；`npm test` 785/786 → 786/786；`npm run build` 成功，Worker 1,694,769 不變。`public/data/urban` 8,846,824 → 8,849,666 bytes（+2.8 KB）。
- **沒做到／沒測到：** 沒重跑瀏覽器巡檢（只動道路寬度）；沒改 `src/`／測試／門檻；車線寬是用法規數字對應 OSM 等級，不是逐路實測；`lanes` 在雙向道路上是總車線數，單行道是單向車線數，兩者都直接乘；內嵌 `sidewalk=both` 不算分開的人行道；剩下 83 個出口點落在估計車道內的路寬仍多是等級表（這些路沒有寬度／車線標籤）。

### p41：p38 QA 後修正（branch `claude/p41-qa-fixes`，基於 `claude/p40-track-fix@e653a8575638c212914bce79eed53fefa7cf3889`，合入 `claude/p32-road-widths@7894fd3cb3a020e702b17d7886bace9ccdb41028`）
QA 指令要求以 p38 為基底；p40 包含 p38、p39 燈光與 #9 修正，所以接在 p40 上。五項由 5 個 Opus 5.5 subagent 平行做，再整合。
- **#9 新宿番線（p40 已修）：** 依下一站判斷：往代々木（內回り）14番線、往新大久保（外回り）15番線；QA 報告把兩個方向的名稱對調了，數字照下一站是對的。回歸測試在 `tests/tracks.test.mjs`、`tests/hud-tracks.test.mjs`。
- **車上 HUD 番線（新增）：** 行駛中的站名框（`src/hud.ts` `#heads-up .next-stop`）多一個 `#next-track`：停車時顯示所在站番線，行駛／まもなく時顯示要進站的番線；「次は」那行附下一站番線。只在有番線資料的站顯示（`src/hud-tracks.ts`）。非環狀線終點站多半沒有可用的番線（只有降車専用或方向都指回頭），所以不顯示。
- **出口站房車道測試轉綠：** 合入 Claude Code 的路寬資料（OSM width／lanes／sidewalk 標籤），出口點落在估計車道 121 → 83／2,011（4.1%，上限 5% 未改）。
- **店面貼牆（`src/station-access/shopfronts.ts`、`exit-scene.ts`）：** 之前的縫隙不是幾何偏移，而是店面被放到面對另一棟建築的牆（共用牆、天井、256 m 分格切開的同一棟），站在兩棟中間的窄縫裡；全 30 站 620 個出口原本 28.6% 的店面是這樣，現在 0。店面只放在街側淨空的牆上，背面離牆 1 cm、跟著地面坡度；加了透明櫥窗、室內燈與貨架、內凹的門（單開／雙開／超商銀行用自動拉門）、門楣、雨遮。依店家 OSM id 和類別變化寬度、門型、門的位置、窗格數、框色、室內燈色、雨遮深度（42 家測試店有 32 種組合、21 種框色）。雨遮和招牌照舊可讀、不擋路。
- **銀座沒有店面的原因：** 店家資料只有 Claude Code p33 調查的 30 站，沒有 `public/data/shops/銀座.json`，遊戲讀到 404 就是 0 家，跟篩選規則無關。`scripts/streets/station-shops.py` 已加 `--extra 銀座`，需要能連 Overpass 的環境（Claude Code）跑 `fetch` 再 `build`；本環境連不到。
- **銀座 A9/A10 黑＋淺藍方塊：** 不是物件，是通道轉角的牆缺口。導覽通道每段各自畫牆，轉角外側沒有牆／地板／天花板，視線穿出車站：上半看到出口的淺藍天空罩，下半看到近黑色背景。新檔 `src/station-access/corridor-joints.ts` 在轉角外側、通道接樓梯的寬度落差、死路與折返處補上同材質的牆、地、天花板；路線、碰撞、閘門不變。順帶修正：閘前資訊螢幕原本可能掛到折返的那段通道上，現在只放在真正穿過閘門的那段，道具一律離通道兩端 1 m。新測試 `tests/corridor-joints.test.mjs`（銀座 A9/A10 視線不外漏、5 站 60+ 條出口步行）。剩下的缺口來自出口樓梯折回穿過自己來的通道（銀座 C4、大手町 D3），要改 `complex.ts` 的出口配置，本輪沒做。
- **station-clearance-audit 記憶體：** 原本峰值約 7.9 GB（QA 6.4 GB 環境被系統中止），原因是三千多個導覽視圖在同一個不等待的迴圈裡建立又釋放，每個視圖的道具載入 Promise 要等事件迴圈轉一圈才放手，所以全部留在記憶體。`scripts/stations/clearance-lib.mjs` 每個視圖釋放後等一個 tick，峰值降到約 0.5 GB、時間 120 → 98 秒；斷言、案例都沒動。瀏覽器裡模型載入會正常完成，玩家不受影響。
- **QA 傳送入口（只在 dev server）：** `http://127.0.0.1:5287/?qa-spawn=<id>`，19 個 id，清單與網址在 `docs/qa/dev-spawn.md`。走的是正常遊戲的入口（閘外著陸、搭車後按 G 下車、真的刷卡出閘、`toStreet()`），不會直接寫入已付費或刷卡狀態；被拒就停下並在左下角洋紅色標籤顯示原因。正式版 build 後搜尋不到任何 qa-spawn 字串。
  - 新宿：`shinjuku-west-detour`、`busta-2f`、`busta-3f`、`busta-4f`、`keio-mall-exit3`、`isetan-b3`、`commerce-minimap`
  - 東京／品川自由通道：`tokyo-north-marunouchi`、`tokyo-north-yaesu`、`shinagawa-takanawa`、`shinagawa-konan`
  - 出口：`ikebukuro-exit-14`、`ikebukuro-exit-37`、`ueno-exit-8`、`ueno-exit-5b`、`shibuya-exit-a6b`
  - 番線牌與道具：`shinjuku-yamanote-noriba-14`、`shinjuku-yamanote-noriba-15`、`ginza-a9-corridor`
  - 「N番線　のりば」牌其實掛在改札內樓梯頂到閘門之間（轉乘看板背面），不在月台樓梯腳，所以這兩個入口站在樓梯頂往下看。
  - 沒做：不經搭車直接出生在閘內、或在行駛中的車上（要手動寫入付費狀態，規則不允許）。
- npm test 838/838、build 成功（正式版搜尋不到 qa-spawn）。
- **本環境沒有瀏覽器，以上全部未實玩。** 傳送入口的實際走動（選哪扇門、月台行走、電梯、街區載入）只用 node 測過步驟；QA 若看到 `STOPPED at …` 請當成傳送入口的問題回報，不是遊戲問題。

### p42：銀座站店家資料（branch `claude/p42-ginza-shops`，基於 `claude/p41-qa-fixes@a51c67a51f2d6f797b7e4f104b0fcf9a58349619`）

- 只動資料：`public/data/shops/銀座.json`（550 家，站內 23，有名 525，有 front 20）、`index.json` 多銀座一列（另外頂層 osmBase／totalShops／totalBytes 隨之更新）。其他 30 站檔案不變。
- 指令：`station-shops.py fetch|build --cache <資料夾> --extra 銀座`（快取先複製 p33 的 30 站，所以只抓了銀座）。Overpass 時間 2026-12-21T03:02:32Z。
- A9／A10 180 m 內 148／143 家，其中有 front 8／8。`node --test tests/shopfronts.test.mjs` 15/15、`npm test` 838/838、`npm run build` 成功。
- 實作 commit：`bbcb106eb68a8897bf5137c3340d5f2080f777ee`。

### p43：銀座店家資料審查（branch `claude/p43-ginza`，基於 `claude/p42-ginza-shops@af5efe04248178a5407a8addcb3fd5f137e2c690`）
- Claude Code 的 p42 只動資料：`public/data/shops/銀座.json`（550 家，A9 180 m 內 148 家、A10 143 家）、`index.json` 多銀座一列，其他 30 站檔案和基底一樣。
- `tests/shopfronts.test.mjs` 銀座那條改成現況：銀座必須有自己的店家檔，A9/A10 都要有店面（原本「沒有檔案時」的 404 分支拿掉，檢查只有變嚴）。
- `index.json` 的 `osmBase` 現在是銀座抓取時間（2026-12-21T03:02:32Z），其他 30 站仍是 2026-12-20 的資料。
- npm test 838/838；資料和測試以外沒改，未重跑 build（p42 已跑過、成功）；**本環境沒有瀏覽器，銀座街上店面未實玩**。

### p44：p43 QA 結果與 #10、#11 修正（branch `claude/p44-qa-fixes`，基於 `claude/p43-ginza@d3eccf92ea95a8218784c06b1102cb8f8d1a89a4`）
- **p43 QA（Muse，SwiftShader）：** npm test 838/838、build 成功、正式版沒有 qa-spawn。#9 新宿 14/15番線兩方向、車上 HUD、のりば牌正確；銀座通道轉角方塊消失；銀座 A9 街上看到店面；19 個 qa-spawn 18 個 ready。Busta 3F/4F、京王モール 3 號、伊勢丹 B3、サブナード小地圖、池袋 14/37、上野 8/5b 出口通過。未確認：西口施工牌文字、自由通道走通到另一端、限速牌數字、銀座 A10 店面、AED／閘前螢幕近看、瀏覽器票價。
- **#11 qa-spawn shibuya-exit-a6b STOPPED（已修，issue 未關）：** 傳送入口的步行在離終點 6 cm 內就算到了，但 `GuidedWalk.end` 要在 5 cm 內，所以停在 160/160 m 時 `toStreet` 拒絕。走到終點時改成真的走到底（`src/dev/qa-walk.ts`），`tests/qa-spawn.test.mjs` 加了重現測試（舊程式會失敗）。只影響 dev 傳送入口，正式遊玩不變。
- **#10 バスタ新宿 2F デッキ浮遊（已修，issue 未關）：** 可走範圍本來就完整，破洞是：天橋是露天場景不畫牆，電梯井、手扶梯井和幾個核心筒的位置什麼都沒畫，下面又沒有東西，所以看穿到天空色背景；髙島屋露台和 TMG 廣場之間的縫也是空的；兩塊地板重疊同高度互相閃爍。修正（`src/shinjuku-busta/structure.ts`、`context.ts`（由 `scripts/shinjuku-busta/context.py` 從 repo 內資料產生）、`slope.ts`、`scenery.ts`、`src/commerce/view.ts`）：
  - 井口與縫隙補上（植栽帶、電梯／手扶梯本體），重疊地板加深度偏移。
  - 天橋加 0.45 m 樓板邊與底面、開放邊的玻璃欄杆（通道相接處、JR 改札、甲州街道人行道、電梯 D、手扶梯口、髙島屋門口不設欄杆）、橋墩、下方 6.5 m 的軌道面與街面。
  - 周邊：髙島屋（OSM 輪廓與高度）、站體、甲州街道延伸，加上 repo 內 OSM 街區 158 棟建築，都避開可走地板；視距從 135 m 拉到 420 m。
  - 招牌改成前後兩面各自正向文字，不再鏡像；4F 兩塊重疊互相閃爍的牌合成一塊雙面牌；4F 候車室牌原本下緣在頭部高度內，往上移。
  - 新測試 `tests/busta-deck.test.mjs`（9 項：地板覆蓋、深度偏移、頭部淨空、沒有可看穿的點、欄杆／橋墩位置、座標轉換、樓板開口、招牌雙面）。
  - 未確定：髙島屋露台和廣場之間那條縫（x 6–28）本來就不可走，現在畫成植栽帶；是否該可走要先查資料，沒改可走範圍。站體、髙島屋入口、軌道面高度、甲州街道寬度是估計量體。3F/4F 室內沒有外面景色。
- npm test 847/847、build 成功；**本環境沒有瀏覽器，以上全部未實玩**，Busta 2F 和手扶梯請用 `?qa-spawn=busta-2f` 實看。

### p46：p43 QA 後第二輪（branch `claude/p46-qa-fixes`，基於 `claude/p44-qa-fixes@2f706c05a57a44098bb8b39792d416b96b188e89`）
まどか的指令要求以 p43 為基底；#10、#11 已在 p44 修好，所以接在 p44 上。五項由 5 個 Opus 5.5 subagent 平行做，再整合。
- **出口樓梯折回（銀座 C4、大手町 D3 等）：** 原因是接近通道一律從大廳軸線走到樓梯腳，樓梯朝大廳方向上升時兩者互相穿過。遊戲實際用的（依街道資料轉向後）配置中有 421 條出口步行有這問題，不只 C4/D3。`src/station-access/complex.ts` 新增 `exitApproachClear()`：會穿過時改成先到樓梯腳後方、和樓梯同一直線的平台再上樓梯（最後一段與樓梯夾角 ≤45°），出口位置不變、原本沒問題的出口路線不變；`corridor-joints.ts` 補上通道小角度接窄樓梯時內側的縫。全網 2,014 條出口步行：自我交叉 0，視線外漏 74 → 0；剩銀座 B5 一條（出口頂離步行起點只有 1.3 m，樓梯頂必然在起點上方，視線測試沒有外漏，但起點天花板可能看到樓梯底），列在具名清單裡。改道的步行長度中位數 −2.9 m、最多 +19.8 m。
- **銀座 A9 樓梯下暗色空洞：** 是真的洞。遊戲轉向後 A9 樓梯折回在通道旁上升，樓梯下沒有地板、側牆、端牆，樓梯口上方也沒封，看到近黑色背景。`guided-view.ts` 在每段樓梯下補側牆、地板、端牆，樓梯口加梁，往地面的樓梯側牆補到地面。銀座 15 條出口步行 3D 視線外漏 227 → 0；其他 5 站也是 0。p46 新配置下 A9 改成直線進樓梯，空洞的情況本來就不會再出現，但補的結構對所有樓梯都有效。
- **AED、閘門資訊螢幕、海報：** 之前閘門都在通道轉角、兩側都是不到 6 m 的短段，所以 7 站 534 條步行一台螢幕都沒有。現在每個閘門前後各一台螢幕、12 m 內一台 AED（銀座 A9/A10 各 2 台螢幕、1 台 AED）。海報不再是空白：`src/station-access/prop-art.ts` 程式產生原創內容（禮儀、安全、虛構活動和商品、展覽、旅遊等 10 類 250 種，日文為主，依車站和位置挑選，同一條步行不重複）；螢幕顯示該線顏色、「発車案内」和往兩端的下三班（時間是示意值，打開時算一次，不會跳動）；AED 牌是綠底白心加閃電。道具彼此不重疊、不穿景物、背後一定有牆（之前 184 個問題 → 0）。
- **自由通道：** 東京 1F 北自由通道、品川 2F 東西自由通道兩端來回都走得通（本來就通），不刷卡無法進入付費區（測試確認）。原本是灰色預設外觀，現在各有自己的地板、牆、天花板顏色、JR 風格黃色出口牌、黑色閘門牌、燈箱廣告、導盲磚；品川加兩排柱子（位置是示意）。順帶修正：COREDO 的店面櫥窗原本會畫到東京北通道、サブナード和西口廣場（同一個座標條件誤用），現在只畫在 COREDO。品川高輪口／港南口兩端仍是牆（地面層沒建）。
- **新宿西口施工：** 之前「仮設通路」「工事中」只是 HUD 地名，場景裡沒有牌子。`src/shinjuku-west/works.ts` 沿封閉區畫白色施工圍籬（>150 m）、工事のお知らせ、面向各方向來人的「工事中」牌，以及懸掛的雙面「仮設通路」指示牌（兩面各自正向文字、淨空 ≥2.1 m）。封閉區從任何方向都走不進去（測試 400+ 次）。
- **新增 13 個 dev 傳送點（共 32 個，`docs/qa/dev-spawn.md`）：** `ginza-a10-street`（最近的店面招牌約 27 m）、`shinjuku-west-temporary-sign`、`shinjuku-west-works-sign`、`shinjuku-west-closed-edge`、`tokyo-north-mid`、`shinagawa-mid`、`ginza-c4`、`ginza-c4-top`、`otemachi-d3`、`otemachi-d3-top`、`ginza-gate-props`（AED 前）、`speed-board`（秋葉原月台前端，55 km/h 牌在 17.7 m 前方；全遊戲月台端最近的限速牌是 16.6 m）、`ginza-fare-g09-g08`（錢包起始是現金 ¥2,000、IC ¥0，QA 要先在券売機儲值 ¥1,000，到 G08 出閘應扣 ¥178 剩 ¥822）。
- **#11 類回歸：** `tests/qa-spawn-run.test.mjs` 用真的 runner 和步驟在 node 跑完全部 32 個傳送點，都到 ready；把舊的 6 cm 誤差放回去會失敗並出現和 QA 相同的訊息。正式版 build 搜尋不到 qa-spawn。
- npm test 922/922、build 成功；**本環境沒有瀏覽器，以上全部未實玩**。

### p47：品川 東西自由通路 両端の地上接続データ（branch `claude/p47-shinagawa-ends`，基於 `claude/p46-qa-fixes@fe4baf2c1e29d2b13cf8e3ea057ed0bc9f4e17c2`）

- 新增資料のみ：`docs/stations/shinagawa/passage-ends.json`、`README.md`、`build-passage-ends.py`。`src/`、テスト、既存データ、`exits.csv` は変更なし。
- OSM（Overpass）の階段／エスカレーター／エレベーター・橋・バス停と GSI DEM5A の地盤標高。上下端の高さ・幅は全件 null（出典なし）。詳細は README。
- 実装 commit：`7f40600e062a7cec7603c4ec0affaa9ffcdbb967`。

### p48：品川東西自由通路兩端接到地面（branch `claude/p48-shinagawa`，基於 `claude/p46-qa-fixes@fe4baf2c1e29d2b13cf8e3ea057ed0bc9f4e17c2`，合入 `claude/p47-shinagawa-ends@ba3d08d056c1ad3b72862c402d052070c2629a70`）
- JKE 2026-12-21「接上吧」。資料：Claude Code p47 的 `docs/stations/shinagawa/passage-ends.json`（OSM 樓梯／電扶梯／電梯、天橋斷片、大樓、巴士站、DEM 地面標高；高度和寬度 OSM 沒有）。
- **高輪口：** 通路西端接一個 2F 大廳，從大廳下兩座樓梯（w686575955 西側、w686575951 京急側）和兩座電梯（n6435373301／302，各 6 秒）到國道 15 號東側人行道和站前空地，旁邊有巴士站。只用 OSM 接得到的那幾座，接不到的沒做。
- **港南口：** 通路一直到 JR 品川イーストビル東面，外面是露天天橋，通往 NTT データ品川ビル別館（10 m 寬主天橋）和品川イーストワンタワー（6 m 寬天橋），從天橋下大樓梯 w686588779 或上行電扶梯 w1503807250 到地面巴士站一帶。通路原本延伸到 OSM 之外 44.5 m 的部分改成天橋。
- **周邊：** 從 repo 內 OSM 街區產生建築、道路、鋪面、2F 量體外觀、天橋樓板＋玻璃欄杆＋橋墩、樓梯踏面與扶手、電扶梯井、玻璃電梯井、巴士站牌；JR 風格雙面指示牌。
- **估計值（`docs/stations/shinagawa/README.md` p48 段）：** 通路地板標高 T.P. 9.8 m（港南口地面 2.8 m＋7.0 m，7.0 m 是 OSM 電扶梯長度在 30° 下能爬的高度）；地面用 DEM 擬合平面，比地板低 6.1–7.1 m；樓梯級高 ≤0.17 m、級深 0.30 m；樓梯寬高輪口兩座 3.0 m、港南口大樓梯 8.0 m；電扶梯 1.0 m 寬、只往上（repo 內沒有資料說方向）；人行道 5 m、步道 4 m；高輪口 2F 大廳、站前空地、港南口巴士島的斑馬線是示意。
- **和 OSM 的差異：** w686575951 樓梯腳延長 3.4 m（OSM 線太短，降不了 6.5 m）；w686588779 樓梯頂往東移約 7.4 m 到天橋邊；電扶梯往北移 2.2–4.0 m 到通路旁自己的井；通路西端維持原本和 OSM 差 x +2.6 m、z −10.7 m（不動 JR 改札位置）。
- **沒做：** 港南口側邊樓梯 w686588782（應屬較低的天橋）、w686588783（OSM 頂端沒接）、A棟天橋（OSM 和主天橋之間缺 28 m）、港南口電梯（OSM 沒接上）。
- **不刷卡進不了付費區：** 新的地面和天橋場景都沒有車站閘門出入口，只能經原本兩個 JR 改札進站（測試確認）。
- **新傳送點（共 35 個）：** `shinagawa-takanawa-street`、`shinagawa-konan-deck`、`shinagawa-konan-street`，都經正常樓梯連結到達。
- npm test 954/954、build 成功，正式版搜尋不到 qa-spawn；**本環境沒有瀏覽器，未實玩**。

### p49：月台出口牌寫出口編號（branch `claude/p49-exit-numbers`，基於 `claude/p48-shinagawa@c9063d933ef6f5e625285306e50b32702d9ba0d3`）
- JKE 2026-12-21：「為甚麼車站月台裡面都不會寫出口的編號 只會說"出口"」。原因：月台的黃色出口牌是固定圖，只畫「出口／Exit」。
- 現在牌子列出離月台最近的 6 個有編號的出口，依字母分組、連號寫成範圍（`src/wayfinding/exit-numbers.ts`）：銀座 銀座線 A1・A7〜A10・B1、丸ノ内線 B8・B10・C4〜C7、日比谷線 B4〜B8・B10；新橋 銀座線 1〜6；上野 銀座線 4〜8。沒有編號資料的車站照舊只寫「出口」。
- 限制：一個月台只有一種出口牌，不分是哪一座樓梯（真實車站每座樓梯的牌子列的出口不同）；「最近」是以月台中心直線距離算的。
- npm test 957/957、build 成功；**本環境沒有瀏覽器，未實玩**。

### p50：車站自由行走第一版（branch `claude/p50-free-walk-int`，基於 `claude/p49-exit-numbers@eab954a79f016b01bc68c340d57a24f35cbf9a38`）
- JKE 2026-12-21：「每個車站的大廳當然都要能自由走啊」「現在活動範圍都改成像是persona 5那樣」。之前月台以外都是先在選單選目的地、再走一條固定路線。
- **現在（一般車站，用 Complex 的 700 站）：** 每站一個可自由走的區域，用 WASD 走、碰撞照舊。區域包含月台樓梯、付費區、改札、非付費大廳、出口通道與樓梯、各線之間的轉乘通道。
  - 改札是兩個方向都要刷卡（X），錢包規則不變；付費區和非付費區之間有柵欄。
  - 走上月台樓梯就進入區域，走下本線月台樓梯就回到月台（G 上車），走下別線月台樓梯就切到那條線的月台。
  - 走到出口樓梯頂就切到那個出口的街區；街區資料還在載入時 HUD 會提示。
  - 進入每個地方時顯示地名（站名、樓層、改札內外、出口），日英中三語。
  - 選單只剩快速移動，而且只能去同一付費區內的地方（改札外只能選出口、改札內只能選月台樓梯）。
- **架構：** `src/station-access/area/`（`plan.ts` 把整站網路排成一張平面圖、`walker.ts` 自由行走、`view.ts` 一個場景畫整站、`control.ts` 區域切換與地名、`reach.ts` 可達性檢查）；GuidedView 的建構程式抽到 `corridor-build.ts` 共用。
- **還沒改（照舊用選單或固定路線）：** 渋谷、神田、商業設施（新宿 Busta／サブナード等）、蔵前 E11、虎ノ門ヒルズ、麻布台；月台層的跨線連結；公共通道仍是舊的示意通道；售票機只在舊場景裡畫，區域裡的練習售票機在 HUD。
- **測試：** 新 `tests/station-area.test.mjs`（銀座、大手町、日本橋、新橋）：每個月台樓梯頂都走得到所有出口頂和所有月台樓梯；非付費區、各線付費區各自連成一片；改札未刷卡 54,009 次嘗試都過不去，刷卡後只過一次；身體永遠在自己區域的地板上；切換來回位置一致；視線不外漏（120 萬條射線，0 外漏）。700 站全站可走性有記錄殘留值（只能下降）。
- **已知殘留：** 35 站共 103 個通道中心點走不到（例：雑司が谷 11、東京 9、高島平 7、浦和 7、横浜 7；新橋 3 點在 1B 出口平台、A2 樓梯下方，但整體可達）；1,144 個通道門口中 36 個直走穿不過（上野、秋葉原、京橋、赤坂見附、大崎、津田沼、武蔵五日市等），最壞情況會掉到月台；上野從銀座線樓梯走不到 JU−、JP+ 月台樓梯。銀座 A9、A10、C4 出口樓梯有轉向，站房朝向可能和真實不同；部分銀座出口名稱是 OSM 編號（例「OSM 2900870463」）。
- **效能：** 銀座 176,106 三角面／280 draw call、建構約 0.9 秒；大手町 282,762／406、約 1.5 秒；新宿 470,823／757、約 4.3 秒。尚未做距離剔除。
- **新傳送點：** `ginza-free-paid`、`ginza-free-concourse`、`otemachi-free-concourse`（共 38 個，node 全部跑到 ready）；原本的出口傳送點改成在區域裡真的走過去、刷卡。
- npm test 968/968、build 成功，正式版搜尋不到 qa-spawn；**本環境沒有瀏覽器，未實玩**。
### p50：站內大廳格局資料（branch `claude/p50-concourse-data`，基於 `claude/p49-exit-numbers@eab954a79f016b01bc68c340d57a24f35cbf9a38`）

- 資料 commit `34443ebbff6fea095806b363f1618a84001c5c93`：`docs/stations/concourse/` 新增 銀座 + 165 站（兩條線以上、原本沒有資料；OSM indoor ＋ MLIT 歩行空間ネットワーク），各站有無資料見 `docs/stations/concourse-audit/p50-extra-summary.md`。`npm test` 957/957。
- 接線 commit `5730341a86b31513036711e99fc67c528fc65de2`（最後一個）：銀座加進 `build-concourse-surveys.mjs`，更新 `concourse-surveys.generated.ts`。接上後 4 個既有測試失敗（銀座 C5／C7 出口步道自我交叉、日比谷線 B6／B7／B8 閘口後沒有顯示器）；不改 src／測試的前提下無法同時滿足，要保持測試全過就 revert 這個 commit。

### p51：地下道、街道、沿線地面的材質與光線，Shift 跑步（branch `claude/p51-visuals`，基於 `claude/p50-free-walk-int@a37db364bcbd6fce2235fc66d88f4c7bb05e6e1b`，實作 SHA `92829328c74e75e3cff08e9d429295d8cc015689`）
- JKE 2026-12-22：「把這專案的所有建築 地景 地下道texture都改善一下」「並加入按下shift可以跑步」。
- **步行場景改用主場景的畫面流程**（`src/scene/venue.ts`）：HDR 後製、接觸陰影、環境反射；燈具會發光並照亮附近；戶外有天空全景與太陽陰影（低畫質沒有陰影）。日夜光線在場景建立時決定。
- **材質**（`src/scene/finish-shader.ts`）：地磚、牆板、磁磚、天花板、混凝土、瀝青、鋪面以公尺為單位畫接縫，紋理用專案既有的 Poly Haven CC0 照片。沒有指定材質的方塊依面的朝向決定。
- **建築**（`src/scene/building-skin.ts`）：出口街道、渋谷、蔵前、品川、バスタ的大樓用既有 `facades.png` 四種外牆，窗格和樓層取整數；一樓店面、夜間亮窗。外牆樣式和店面是示意，不是實際建築；高度和輪廓沒改。
- **沿線地面**（`src/scene/ground-cover.ts`）：原本整片綠色，改成鋪面、瀝青、碎石、草地；地塊界線是示意，不是地籍或道路。
- 閘口走道和出口樓梯的牆：原本把一張磚照片拉伸到整面牆，改為公尺比例。沿線街屋貼圖 128→384 px。
- **跑步**：步行按住 Shift 為 2 倍（2.35→4.7 m/s），車內 1.6 倍；觸控有「»」鍵。碰撞、閘門、票價沒改。
- npm test 976 項全過、build 成功；headless Chrome（RTX 5070）逐場景截圖。
- **沒做／沒測**：月台表面貼圖因 2.5 MiB 預算維持原解析度；弱顯卡、新宿／大手町大區域的效能沒量；`station-facilities` 沒有截圖。

### p52：p48 QA 修正＋銀座真實格局＋合併 p51 材質（branch `claude/p52-qa-fixes`，基於 `claude/p50-free-walk-int@a37db364bcbd6fce2235fc66d88f4c7bb05e6e1b`，含 `claude/p50-concourse-data@c9d53418cf00e41b75a3b69608150c14304e277a`、`claude/p51-visuals@c71fc2e03794b76da71708ab863ef27fa8adc643`；實作 SHA `3007c973ffd66f5003d2b5e9ab928a526352a26f`）
- 依 Muse p48 QA（`claude/p48-shinagawa@c9063d933ef6f5e625285306e50b32702d9ba0d3`）與まどか的下一輪需求。p48 之後已有 p49 出口編號、p50 自由行走，所以基底用 p50，不是 p48。
- **銀座 `ginza-gate-props`（P2）：** 原因是銀座真實格局接上後，G／M／H 三線共用中央改札同一個點，出閘被別線閘門擋住；另外 spawn 會在整站建構完成前就爬進區域。現在三線各用 MLIT 資料裡中央改札的不同真實點（G=:9、M=:3、H=:12；**哪條線用哪個點是示意**）；spawn 等整站 `settled` 才進區域。gate-props 現在 ready，停在 AED 前約 2.5 m、櫃子朝人、不浮空；銀座線閘門兩側各一個發車顯示器。海報無空白、AED／顯示器模型載入失敗會重試，失敗就連牌子一起不畫。新測試：銀座 G／M／H 每個月台樓梯都要刷卡才能從自己那條線的閘門出去。
- **銀座日比谷線：** 月台樓梯原本冒在 MLIT 非付費步道正下方，改成從下一層付費中二樓（B2，−8 m）上來再接中央改札；**中二樓高度、樓梯、通道都是示意**（調查資料沒有日比谷線的樓層）。銀座 C5／C7 出口步道不再自我交叉（`untangle`），B4 從日比谷線來也有閘口後顯示器。
- **池袋 `ikebukuro-exit-14`：** 不是步驟壞掉。QA 走路步數綁在每幀，SwiftShader 每秒約一幀就很慢；而且一幀超過 2 秒遊戲會自動暫停，spawn 就一直卡在 exit-walk。現在 spawn 走路改用實際時間（每幀約 24 ms），只有遊戲自己因卡頓暫停時才自動繼續（玩家按 Esc 的暫停不會），標籤顯示已走幾公尺。池袋兩個出口預估在 SwiftShader 下約 90 秒內 ready（**未實測**），寫在 `docs/qa/dev-spawn.md`「Pace, pauses and expected waits」。
- **上車（票價第 11 項）：** 條件沒改：列車停妥、這側車門全開（銀座線約 23 秒）、玩家站在車門中心 ±0.47 m、距月台邊 0.65 m 內。之前完全沒有提示。現在月台提示會寫「ドアが開いています · 乗車口まで ↑0.8 m · ホーム端へ 0.4 m · ドア閉まで N 秒」，可以上車時變成「ここで乗車できます（G）」，按 G 失敗也會說原因。新傳送點 `ginza-board-door`（G09 往新橋月台、最近樓梯的車門前）。G09→G08 正確步驟寫在 `docs/controls.md` 和 `docs/qa/dev-spawn.md`：券売機 IC チャージ → X 刷入 → 走**新橋方面**樓梯下去（走另一邊會換到浅草方向月台並重設練習錢包）→ 對準車門 → 按 J 等車 → 提示出現時按 G → 新橋上去刷出，應顯示「IC −¥178 · 残額 ¥822」。node 測試全程走到 IC ¥822。
- **品川四處上下樓：** 四處都是按 **F**（O／I 是站內電梯／電扶梯，在通道端沒作用）。之前只有門檻點 1.65 m 內才出現 F，港南口 8 m 寬樓梯偏離中線 1.5 m 就沒有。現在樓梯頭尾整個寬度都能按 F、到達時在同一道；6 m 前就顯示灰色提示（方向、距離「近づいて F」）；樓梯頭尾、電梯門前、電扶梯上下有黃色點字磚（依 JIS T 9251 一般規則，**不是實測位置**）。新傳送點：`shinagawa-takanawa-stair-top`、`shinagawa-takanawa-lift`、`shinagawa-konan-stair-top`、`shinagawa-konan-escalator`，按鍵與目的地見 `docs/qa/dev-spawn.md`「品川 2F 自由通路の上下移動（p52）」。既有限制照舊：高度寬度是估計、電扶梯只做上行、港南口其他樓梯／A 棟天橋／港南口電梯沒做。
- **Busta 2F 招牌：** 程式確認每一面都是獨立單面、文字對讀者由左到右，沒有鏡像；新測試 `tests/busta-2f-signs.test.mjs`。給 QA 對照：吊牌（x 1, z 14, 高 3.1 m）正面（朝 JR 新南改札）「バスタ新宿　4F 出発」/“Busta · direct escalator / Lift D”，背面（朝廣場）「新南改札　JR線」/“JR New South Gate”；西側懸臂牌正面「甲州街道　南口方面」，背面「新南改札・バスタ新宿」；髙島屋外牆「髙島屋　2階JR口」；改札牌「新宿駅　JR 新南改札」。
- **其他 165 站的真實格局：** 只有 37 站有 MLIT 步道，其他 128 站只有 OSM 外框。只接步道、不認定閘門（沒有資料說哪條線用哪個閘門），接上後不新增失敗的才留：六本木、六本木一丁目、小川町、溜池山王、芝公園、蔵前、赤坂、青山一丁目 8 站，共 20 條出口步道改走真實步道。三田、大門、東銀座、浅草（出口步道自我交叉）、三越前、内幸町、半蔵門、日比谷、浅草橋、白金高輪、霞ケ関、麻布十番（自由大廳走不到的點變多）沒接；另 16 站接了也沒變化。清單與原因在 `scripts/stations/build-concourse-surveys.mjs`。
- **合併 Claude Code p51**（材質、光線、建築外牆、沿線地面、Shift 跑步），衝突只在 STATUS。
- npm test **1005/1005**、build 成功（Worker bytes 1694769），正式版 `dist` 搜尋不到 qa-spawn；**本環境沒有瀏覽器，以上全部未實測**。

### p53：Gemini p52 實測問題修正（branch `claude/p53-qa-fixes`，基於 `claude/p52-qa-fixes@5cd263e99be26430237fcaab5d3ca9645b0f98fa`；實作 SHA `911e903fb2553446c6fdfb7d610482e9eeb3bb13`）
- 依 Gemini 2026-12-22 對 p52 的瀏覽器實測（Chrome、RTX 5070＋SwiftShader）：gate-props、池袋 14、ginza-board-door、品川四處、Busta 招牌、p48 回歸、Shift 跑步都通過；以下是它找到的問題。
- **券売機在自由走區打不開（阻斷）：** `panel.ts` 用月台步行者判斷能不能開券売機，在自由走區每幀都把它關掉；區域面板也沒有 普通券／IC チャージ 按鈕文字、餘額和出站收據。現在兩邊共用 `src/station-access/fare-strip.ts`（原本月台大廳那套搬出來，金額與計算沒改），區域裡也有餘額與「IC −¥178 · 残額 ¥822」。丸ノ内線／日比谷線閘門不提供練習券売機。券売機開著時 X 不會刷卡。新測試 `tests/area-fare-panel.test.mjs`。
- **ready 之後又跳出卡頓暫停：** spawn 到 ready 後再等最多 10 秒（或連續 90 幀都低於 2 秒），期間只自動繼續遊戲自己的卡頓暫停，玩家 Esc 不會。標籤多 `data-settled`（`settled`／`paused`／`timeout`），QA 等到 `settled` 再截圖。數值是估計（**未實測**）。
- **新傳送點：** `ginza-free-m`（丸ノ内線上來，停在丸ノ内線閘門前 2.3 m）、`ginza-free-h`（日比谷線經 B2 中二樓上 B1，停在日比谷線閘門前）、`ginza-free-h-mezzanine`（站在 B2 中二樓、面向往上的門）。B2 中二樓是示意。`ginza-free-paid` 改成面向往付費大廳的路，不再朝牆；所有區域 spawn 結束時前方至少 1.5 m 有地板（道具 spawn 除外）。
- **日夜光線：** 步行場景原本只在建立時決定光線，現在設定一改就即時套用（天空、霧、太陽、陰影、曝光、窗光、燈）。品川 2F 天橋晚上變白天的原因是有頂的通道＋露天天橋被當成室內，現在當成「天橋」：天空、太陽、霧跟街道一樣，曝光介於室內和街道之間（示意值）。東京時刻模式每 20 秒檢查一次日夜。出口街燈、蒲田夜色、街景背景仍要重新進入才更新。新測試 `tests/venue-light.test.mjs`。
- **新宿西口「工事中・通行止め」被柱子擋字：** 牆上的牌原本比圍籬柱子更貼牆，現在牌移到柱子前面（0.156 m）；圍籬線、柱子、封閉區沒動。
- **OSM 編號出口名：** 沒編號的出口原本顯示「OSM 2900870463」。現在：50 m 內有編號出口就寫「A1付近（番号なし）」，否則寫方位「南東側（番号なし）」，同站重名再加距離「西側 約150m（番号なし）」，日英中三語。共 867／2665 個出口改名（305 站）；仍有 5 對同名（飯田橋、稲田堤、十日市場、世田谷、渋谷，與中心距離相同），另有 90 個原本就重複的有編號出口沒動。例：銀座 #2900870463 →「出口 南東側（番号なし）」。
- **品川高輪口電梯按鈕重複「2F」：** 改成「エレベーター ↑ 2F 東西自由通路（高輪口）」；其他 18 條公共連結都檢查過，沒有別處重複。
- npm test **1024/1024**、build 成功，正式版 `dist` 搜尋不到 qa-spawn；**本環境沒有瀏覽器，以上全部未實測**。

### p54：新橋出閘輔助＋銀座浮空樓梯（branch `claude/p54-qa-fixes`，基於 `claude/p53-qa-fixes@7af45467acb6f3a4fb7bb6c27cb80e70d8892b13`；實作 SHA `52c6a93ed941e5d197d9aa08d9d029a2e93001ea`）
- 依 Gemini 2026-12-22 對 p53 的瀏覽器實測：8 項全過（券売機、加值、刷入、上車、到新橋、暫停、日夜光線、出口名稱、電梯、工事牌、回歸）。只剩新橋出閘「IC −¥178 · 残額 ¥822」沒在畫面確認（自動化找不到新橋改札），和 ginza-free-m 一段浮空樓梯。
- **開發版 0 鍵（只在 dev server）：** 在改札內（月台、樓梯或區域付費側）按主鍵盤的 0，會照真實碰撞走到剛搭那條線的閘門前 2.3 m、站在通道裡、面向閘門，**不刷卡**；之後 QA 自己按 W 走到讀卡機、X 刷卡、W 通過。標籤 `data-qa-spawn="to-gate"`，結束時 `data-state` 以 ready 開頭並寫出下一步。改札外按會顯示 `STOPPED at to-gate: outside the gates: tap in first`。新橋的月台樓梯在月台中段、往列車前進方向上，閘門在樓梯頂正前方約 10 m。正式版 build 搜尋不到這個功能。node 測試：新橋下車後按 0 停在 G 閘門前，仍持 IC G09→G08、IC ¥1,000，再 W、X、W 得 IC ¥822、現金 ¥1,000。
- **銀座浮空樓梯：** 從丸ノ内線列車進站時，B5 出口樓梯轉向後落在 A8 的真實步道上，平台在 A8 通道裡、樓梯穿出通道牆。現在轉向時避開會擦到別的出口步道的方向；只有這一處改變，出口位置不變。**無法確定這就是 QA 看到的那段。** 新測試 `tests/area-stair-clear.test.mjs`。仍有：從日比谷線進站時 B5 樓梯口一角壓到旁邊無編號出口的步道（約 3 m²）、銀座線月台 S:G+ 樓梯頂被 A8 通道擦到、#2900870463 樓梯切到 R:12 地板、C4 自己的步道蓋到最前幾階，都離丸ノ内線閘門很遠，沒修。
- npm test **1027/1027**、build 成功，正式版 `dist` 搜尋不到 qa-spawn 和新功能；**本環境沒有瀏覽器，以上全部未實測**。

### p55：浮空樓梯、Issue #8、吊牌重疊、gate-props 穩定、高輪口電梯門（branch `claude/p55-qa-fixes`，基於 `claude/p54-qa-fixes@e6e97bb77496362201f6234cb133ec6c65b51d52`；實作 SHA `18e4c41bd256586ea9c616fa080d2fd279fffc4a`）
- 依 Gemini 對 p54 的實測（新橋出閘「IC −¥178 · 残額 ¥822」通過）與 Muse 對 p52 的實測（券売機 P1 已在 p53 修好）。
- **ginza-free-m 浮空樓梯：** 是出口 **B4** 的樓梯（從閘門前看右前方 15–27°、約 11 m）。丸ノ内線非付費大廳通往地下連絡通路的門洞剛好蓋在 B4 樓梯底，樓梯從那段通道穿出牆。現在通路門洞的通道不會壓在穿過它地板的樓梯上。p54 沒抓到是因為那支測試在沒有街道資料的情況下建銀座，出口沒轉向；現在測試照遊戲一樣讀 public/ 的街道資料，並從 G09、M16、H09 三種進站方式、各線閘門前掃視 20 m 內不得看到樓梯踏面。
- **Issue #8（未關閉）：** 新宿西口從 E01 走到 JR 改札（plaza:jrw／plaza:jrcw）時，HUD 標題改成顯示到達的改札名，不再顯示最近的地點。
- **新橋吊牌重疊：** 出口吊牌從非付費大廳往外 4.2 m、方向相差 30°，相鄰兩塊只隔約 2.2 m 但每塊寬 2.6 m。現在每塊依序找不重疊、下面有地板的位置（4.2、5.4、6.6、7.8、3.4 m），放不下再換 1.9 m 短牌。另外門洞不再疊在別的門洞上（新橋 2F 原本兩面門牆和牌子重疊）。新測試 `tests/area-sign-boards.test.mjs`。**仍有：** 從日比谷線進銀座時，通路門洞和 B2 出口門洞在同一位置，兩塊牌子重疊，找不到乾淨的位置可移。
- **ginza-gate-props 不穩：** 模型載入慢時會出現 QA 看到的「no concourse-aed in the area」。原因是道具模型只試兩次（各 4.5 秒）、spawn 只等模型 20 秒、等整站建完只等 40 秒。現在模型試四次（4.5／9／18／30 秒）、道具位置在建場景時同步決定、spawn 依實際時間等模型最多 120 秒、等整站最多 240 秒。新測試用很慢、慢、忽快忽慢、不均勻四種幀速加慢速讀檔跑四次，都停在同一個 AED 前。
- **品川高輪口電梯門：** 2F 通道牆擋在電梯玻璃面前面，原本的門扇和牌子都被藏住。現在牆在電梯門前開口，兩層都有不鏽鋼門框、門檻和自繪電梯標誌（車廂、人、上下箭頭、エレベーター／Elevator）。外觀是一般樣式，**不是實際電梯的樣子**。新宿 Busta 電梯 D 仍只是玻璃盒、沒有門框和標誌，沒改。
- npm test **1037/1037**、build 成功，正式版 `dist` 搜尋不到 qa-spawn 和 to-gate；**本環境沒有瀏覽器，以上全部未實測**。

### p56：まどか p53 後指令（branch `claude/p56-qa-fixes`，基於 `claude/p55-qa-fixes@61b665b4a15aab3f83af9671c813a4a7df30d826`；實作 SHA `45b4da7b6b89f13fb389fe0cee712b9a78bdb8cd`）
- 指令基底寫 p53，但 p54（新橋 0 鍵）、p55（電梯門框、浮空樓梯、gate-props 穩定）已在後面，所以從 p55 開。Antigravity（JKE 本機）同時依同一份指令另做了 `agy/p53-post-qa-fixes@2f15a26eff4df6dbf8531c1ab1c0355451cccb9c`（基於 p53，有瀏覽器實測）；本分支沒有合併它。
- **#15 電梯門（未關閉）：** 品川高輪口兩座電梯 2F 與 1F：電梯井改成分片玻璃、門前開口；兩片拉絲不鏽鋼門扇、中縫、內退 0.08 m、門檻；較深色的拉絲鋼門框；門框上方黑底樓層燈（2F 亮 ▼、1F 亮 ▲）、右側呼叫按鈕，保留 p55 的標誌與點字磚。1F 原本其實沒被擋住，是舊門扇沒貼圖、又在有色玻璃後面才像混凝土牆。新宿 Busta 電梯 D 的 2F／3F／4F 也做了門面（Busta 招牌色系的灰綠門框、白燈、「D エレベーター / Elevator D · 2F 3F 4F」），3F／4F 大廳牆在門面處開口。門面朝向、尺寸、材質都是示意，**不是實測**。共用繪圖在 `src/commerce/lift-hall.ts`。
- **夕方：** 原因是遊戲唯一的夕方天空圖是很亮的藍色時刻天空，夕方曝光又比白天高。現在夕方用一份依高度調色的天空（地平線橘、頭頂深藍）、低角度橘色太陽（20°）、暖色霧、路燈照開；白天和夜晚數值沒動。新測試用場景自己的光設定估亮度（用 QA 兩個 busta-2f 實測值校正）：街道 昼 101／夕 82／夜 69、天橋 昼 106／夕 69／夜 26，夕方 R>B。這是估計，**不是畫面實測**。列車場景自己的夕方仍用原本藍色天空。
- **即時模式 settle：** 推論原因（未在瀏覽器觀察）：SwiftShader 第一次編譯著色器或 QA 截圖會讓單幀超過 2 秒，遊戲就自己暫停，10 秒內幾次就 timeout，之後再卡一次就留著暫停。現在 ready 後 180 秒內遊戲一因卡頓暫停就立刻繼續，settle 窗口 30 秒、連續 90 幀。玩家 Esc、地圖、分頁隱藏的暫停仍不自動繼續，標籤多 `data-pause`（`tab-hidden`／`not-hitch`）和 `data-hitches`。建議 QA 等 settled 時保持分頁在前、不要截圖。
- **大手町兩個「出口 A5」：** 是兩個不同的 OSM 出口節點，都標 ref=A5（node 2484571305 在南，靠 A4；node 6548679599 在北，靠 A1／A2），相距 155 m，不是重複資料。本機資料沒有營運者標籤，無法判斷是東京メトロ／都営各一個，還是 OSM 標錯（OSM API 在這裡被擋，沒查最新紀錄）。現在顯示「出口 A5（南寄り）」「出口 A5（北寄り）」。同規則套到全部車站：48 組同編號不同位置的出口加方位或「（段差なし）」區別，3 組重複紀錄合併（押上 A3、あざみ野 2、十日市場無編號），各語言出口選單已無完全相同的名稱。
- **gate-props 近看：** 新傳送點 `ginza-gate-poster`（海報前 1.4 m，例「週末は、 ゆけむり高原へ。」）、`ginza-gate-aed-close`（AED 前 1.3 m）、`ginza-gate-display`（發車顯示器前 1.4 m，「青山線　発車案内」）。這三個和 gate-props 一樣會用地圖乘車的入場刷出，不扣錢。
- **計時屬性：** 標籤多 `data-t-load`（頁面開始到 spawn 開始）、`data-t-ready`、`data-t-settled`、`data-t-paused`、`data-frames`，毫秒。池袋 14：無頭量測 `data-t-ready` 7.5–9.2 秒；實際走法是月台約 25 m＋站內約 426 m（`docs/qa/dev-spawn.md` 舊的「約 120 m」已過時），玩家用走的約 190 秒、跑的約 95 秒（**依步速計算，不是實測**）。
- **日比谷線月台→B2 中二樓→閘門：** 兩個方向都接通。新傳送點 `ginza-h-platform`（往北千住）、`ginza-h-platform-nakameguro`（往中目黒），站在月台樓梯底前。走法與 HUD 地名寫在 `docs/qa/dev-spawn.md`：月台樓梯約 9 m → B2 改札内 約 14 m → 門洞上 B1 → 約 7 m 到閘門，遊戲裡日比谷線顯示為虛構名「恵比寿線」、銀座線為「青山線」。
- **新橋不用 0 鍵的走法：** 寫在 `docs/controls.md` 和 `docs/qa/dev-spawn.md`；G09→G08 node 測試改成新橋段用按鍵走到讀卡機，結果 IC ¥822、現金 ¥1,000。
- npm test **1060/1060**、build 成功，正式版 `dist` 搜尋不到 qa-spawn 和 to-gate；**本環境沒有瀏覽器，以上全部未實測**。

### p57：まどか p56 後指令（branch `claude/p57-qa-fixes`，基於 `claude/p56-qa-fixes@9fa808643f1cacc45fc1b9195970bc5a1a9d9a59`；實作 SHA `552a22752e41b8c5f012d6264c9fb96faa17bf06`）
- **#14 即時模式 settled=timeout（未關閉）定性：** 舊規則是 ready 後 30 秒內要有連續 90 幀、每幀間隔都不超過 2 秒，任何超過 2 秒的幀或卡頓暫停都把計數歸零。這是「秒數視窗裡數幀」，需要穩定 3 fps 以上：2 fps 要 45 秒、1 fps 要 90 秒，低於 0.5 fps 每幀本身就算卡頓，永遠到不了。場景其實沒有在等任何東西，只是慢的繪圖環境達不到規則。QA 證據吻合：池袋 14 走路 87 秒只畫 35 幀（每幀約 2.5 秒）；t-settled 42,997／50,516 ms 超過 30 秒是因為最後一幀本身花了約 13／20 秒。
  - **新規則（`src/dev/qa-settle.ts`）：** ready 後每幀分成三種：卡頓（間隔超過 2 秒或遊戲卡頓暫停被繼續，平靜計數歸零）、等待載入（整站未建完 `complex`、道具模型未畫好 `props`、出口街道還在抓 `street`，也歸零）、平靜。連續 90 個平靜幀，或平靜至少 3 秒且至少 3 幀，就是 `settled`；ready 後 60 秒仍沒有就是 `timeout`。卡頓暫停 180 秒內自動繼續、玩家暫停和分頁隱藏不繼續，這些照舊。
  - **診斷標籤 `data-settled-reason`：** `calm: …`；`timeout: every frame over 2 s (…)`＝環境太慢；`timeout: last hitch … ago, … hitches …; only … calm frames …`＝卡頓一直回來；`timeout: waiting for props|complex|street (W s of S s)`，W 接近整段＝載入一直沒完成，是邏輯或資料問題；`paused: player`；`paused: tab-hidden`。另有 `data-settle-frames`、`-slow-frames`、`-hitches`、`-calm-frames`、`-calm-ms`、`-hitch-age-ms`、`-median-ms`、`-pending`、`-pending-ms`。說明在 `docs/qa/dev-spawn.md`「Settle rule and data-settled-reason (p57, issue #14)」（取代較前面寫的 10 秒／30 秒規則）。
  - **結論：** 1 fps 以上、最後一次卡頓之後應能 settled；若池袋 14 在 SwiftShader 下仍是每幀約 2.5 秒，會以「every frame over 2 s」結束，代表是環境慢。**未實測。**
- **ginza-free-paid 黑色開口：** 原本是一扇畫成近黑色（0x242a30）的關閉門板，後面的通道沒有畫。那是門洞對的一端：銀座線月台樓梯平台到中央改札旁付費大廳的連結，排平面時鋪不成地板，另一端在 128 m 外的 K:G 旁，走進去就會到那裡。上方寫「青山線 のりかえ」只是因為同線付費門洞也用了轉乘字樣。全部 1,134 個門洞都是這種黑板。現在門牆有 2.6 × 2.5 m 的真開口，後面有照明的前室（最深 6 m，朝另一端轉彎，用該站通道自己的材質和燈條，盡頭牆有箭頭牌「← 青山線 改札方面」）；放不下就做 1.2 m 凹室；門牆後面緊貼別層地板時改畫關閉的拉絲不鏽鋼門扇（中灰）。同線付費門洞的牌改成「〇〇線 改札方面」／「〇〇線 のりば」。抽樣 10 個區域 163 個門洞：59 個前室、6 個凹室、98 個關閉門扇。走法、碰撞、閘門沒改。新測試 `tests/area-doorway-view.test.mjs`。
- **日比谷線入口吊牌被 B10 切到：** p55 的檢查只看平面上有沒有碰到，沒看視線。B10 牌掛在閘門牌後方 3.6 m、高 0.1 m，平面不碰但從 spawn 眼睛看剛好疊在閘門牌下緣。現在多一個「從牌前方看會不會擋到」的檢查（`boardsHide`），出口牌多試更多位置，同方向又相碰的其他牌合併成一塊。B10 移到 14.4 m 外。p55 遺留的例外也解決：通路門洞和 B2 門洞的牌合成一塊「出口 B2　方面・地下連絡通路」。新橋、銀座三線、大手町 M18／C11 嚴格檢查全過。**仍有**擠不開的：東京、上野（JR 各線門洞擠在同一閘門點，示意）、赤坂見附（兩線閘門並排）、大手町從三田線進站的 D2、新宿 5 塊出口牌，列在 `boardsCrowded`。
- **Busta 電梯 D 2F 近看：** 新傳送點 `busta-2f-lift-d`，站在 2F 門面正前方 2 m。從 busta-2f 走法：直走約 24 m（約 21.7 m 起出現 F），用滑鼠左轉約 90°，後退約 0.5 m（計算值）。
- **「残額 ¥822」看不到：** 它不是 toast，是只有站在閘門讀卡機時才顯示的面板文字，走一兩步就換回步行提示；同時地名 toast 出現，而 toast 只有一個、新的蓋掉舊的。現在出站收據會以 toast 停 6 秒，地名 toast 等它結束再出；離開讀卡機後面板顯示「直近：IC −¥178 · 残額 ¥822」，在該站最多 60 秒或到下次過閘。金額與計算沒改。
- **計時定義：** `docs/qa/dev-spawn.md` 新增表格寫明 `data-t-load`／`t-ready`／`t-walk`（新，只算走路步驟的時間）／`t-paused`／`frames`／`t-settled` 的起訖；`data-t-load` 含 dev server 轉譯模組時間，不能換成玩家時間。池袋 14 實際路線（遊戲資料無頭量測）：月台約 5 m＋樓梯 8.8 m＋站內 255 m，共約 269 m（取代 p56 的 426 m，那是平面路徑，包含一段約 60 m 會被抄近路的折返）。玩家時間依速度計算：走約 115 秒、跑約 57 秒，**不是實測**；量測方法寫在文件裡。
- **Antigravity 平行分支 `agy/p53-post-qa-fixes@2f15a26eff4df6dbf8531c1ab1c0355451cccb9c` 對照（未合併、未 cherry-pick）：** 它的 npm test 1029/1029、build 乾淨，沒有動票價、碰撞、閘門。p56／p57 沒有的：品川電梯門扇貼圖較細（小窗、踢腳板、發光樓層燈「2F ▼」、藍色 EV 呼叫面板、深銅色外框）；一個池袋 14 硬體 GPU 實測時間（ready 約 6.0 s，但它寫「278 m walked」，與本線量測不同，可能量的不是同一件事）。做法不同的：夕方它只是把數值調暗、天空仍是原本藍色那張；出口區別用「A5（南側）」，但「側」在無編號出口裡已表示「站中心的哪一側」，同字兩義；settle 的 `calmSeconds` 早退能解 4–9 fps，但解不了每幀超過 2 秒的池袋情況。它沒有 p54–p56 的其他修正（B4／B5 浮空樓梯、#8、吊牌重疊、gate-props 穩定、Busta D、計時屬性、日比谷月台傳送點）。另外它的 0 鍵 to-gate 程式與本線 p54（52c6a93）逐字相同、只改了註解，測試刪掉了位置與朝向等檢查，STATUS 寫成它自己做的。
- npm test **1092 通過／1093 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason；**本環境沒有瀏覽器，以上全部未實測**。

### p58（本機）：月台號碼牌、Busta 電梯 D 牆面、電梯門縫（branch `claude/p58-qa-fixes`，基於 `claude/p57-qa-fixes@9ce89e666c2cc4f7f929170f3a7eeb25ff205bad`；實作 SHA `1f16e92377f10449547bd3f60040da8f6fad7005`、`5d9d9757ef90a50bb10f63aef5176add83ebb743`）
- 依 Gemini 2026-12-23 對 p56 的瀏覽器實測截圖。
- **月台方向吊牌號碼：** 吊牌原本用「1／2」推定，HUD 讀的是番線資料，所以新宿山手線 HUD 14／15、吊牌卻是 2／1。現在吊牌和 HUD 用同一份資料（`tracksFor`，依 `st.i`）。課程或共用月台表已指定、且在資料內的單一番線保留（例：北千住 日比谷線 7）；沒有資料的站維持原本推定。有資料的 283 個路線方向中，原本 201 個和資料不同。多個番線時分行排列。新測試 `tests/platform-board-numbers.test.mjs`。
- **Busta 電梯 D 3F／4F：** 大廳牆原本沿整個門面（約 2.75 m）打開，門面只有 1.48 m 寬，兩側看得到電梯井和後方空洞。現在補上同材質的牆、踢腳和扶手。測試在 `tests/busta-deck.test.mjs`。
- **電梯門縫漏光（品川高輪口、Busta D）：** 門扇後的深色背板加寬加高到門框後面。
- **銀座日比谷線改札外「柱子穿過門洞和牌子」（Gemini 2026-12-25 對 p57 實測確認仍在）：** 那不是柱子，是門後另一條通道的側牆末端，穿出門牆和牌子約 7 cm；東京、新宿、代々木的門也有同樣情形。現在從門後過來的牆一律收在門牆裡（`area/vestibule.ts` `drawnWall`），只改繪製，不改可走範圍。新測試 `tests/area-door-walls.test.mjs`（銀座、新宿、代々木、東京）。
- **p57 的 Gemini 實測（2026-12-25，p57@9ce89e6）：** 其餘項目全部通過；#14 在 GPU 與 SwiftShader 各 4 次都到 ready、0 次 STOPPED，SwiftShader 4 次的 data-settled 都是 timeout（單幀超過 2 秒，環境太慢）。
- npm test **1101 通過／1102 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason。**已用本機 Chrome（無頭）截圖確認**：新宿 14／15 番線月台、busta-3f、busta-4f、品川高輪口電梯 2F／1F、銀座日比谷線改札前的出口 B2 門，無 Console 錯誤；多番線吊牌是把 12 塊牌面直接畫出來看，沒有逐站走訪。尚無獨立 QA。

### p58（雲端）：まどか p57 後指令（branch `claude/p58-qa-fixes`，基於 `claude/p57-qa-fixes@9ce89e666c2cc4f7f929170f3a7eeb25ff205bad`；實作 SHA `e3e55d331b7f7c85b6410701fee83eefb4273861`）
- **#14 settle 分類補完（未關閉）：** 新增 `data-settle-cause`，結束時依序判定：`calm`（settled）→ `pending`（最後一幀還有東西在載入）→ `slow`（幀間隔中位數 ≥ 2 秒：環境慢到不具代表性）→ `frozen`（中位數 < 2 秒，但超過 2 秒的停頓佔視窗實際時間 ≥ 80%：頁面大部分時間凍結）→ `hitches`（中位數 < 2 秒、停頓 < 80%：卡頓在正常幀之間反覆回來）→ `paused`／`closed`。reason 字串直接寫出判定，例如 gate-props 的 QA 數據會是「environment too slow to be representative: median frame gap 9.1 s ≥ 2 s」。
  - **池袋 14（中位數 282 ms 卻只 7 幀）：** 讀程式確認沒有少取樣：settle 每圈只等 `requestAnimationFrame`，中間沒有 fetch 或計時器，所以 7 幀就是頁面真的只畫了 7 幀。符合 QA 計數的分布是 3 次約 18–21 秒的停頓佔 60.4 秒中的 59.4 秒（98%），中間 4 幀正常。這種分布下 timeout 是預期結果，現在歸類為 `frozen`，reason 寫「only 7 frames drawn, median gap 0.3 s (at that median the page would have drawn about 214)」。
  - **漏算的載入：** 自由走區會預先抓前方 45 m 內兩個最近出口的街道，抓到後在區域裡蓋站房、建築和店面，這段重工作在 settle 窗口內但標籤寫 `pending none`。現在算成 `exit-streets` 載入。可能是 p57 停頓的一部分原因，**未在瀏覽器確認**。
  - Chromium 有 long-animation-frame 計時時，reason 會多一句主執行緒忙碌比例，或「瀏覽器在頁面閒置時只畫了很少幀（分頁被節流、被遮住或 GPU 等待）」。新計數 `data-settle-stall-ms`、`-stall-pct`、`-max-gap-ms`、`-busy-ms`、`-cause`。規則數值不變（90 幀，或平靜 3 秒且至少 3 幀，60 秒上限）。說明在 `docs/qa/dev-spawn.md`「Settle timeout causes (p58, issue #14)」。硬體 GPU 上是否 settled **未確認**。
- **五站吊牌：** 東京、上野、赤坂見附、大手町（三田線進站）、新宿全部分開，`boardsCrowded` 在檢查過的每種進站方式都是空的（東京 M17 等 10 種、上野 6 種、赤坂見附 2 種、大手町 5 種、新宿 8 種）。做法：全部掛完後再修一輪，擠到的牌依序試小幅移動、和朝向 30° 內相碰的牌合併（例：赤坂見附「青山線・赤坂線　改札」、大手町「地下連絡通路 / 出口 D2 →」）、兩塊一起移、或疊在同方向出口牌上方；同一條路出口太多時，無編號出口牌只寫方位（「南東側（番号なし）」）。視線檢查本身沒放寬。`tests/area-sign-boards.test.mjs` 從 15 增為 27 項，全部嚴格檢查。代價：區域建構時間大站多 0.1–2.5 秒（最慢 JO19 從 1.4 到 3.9 秒），已經分開的站多 3–8%。
- **「出口 B10 →」牌：** 存在。G09／M16／H09 三種進站都只有一塊，位置相同：(1251.70, −1.45, 877.83)、朝向 30°、離 B1 非付費地板 2.55 m，在日比谷線非付費大廳往 B10 的通道裡 11.3 m 處。ginza-free-h 看不到的原因：牌在 15.5 m 外，大部分被「出口 B2／地下連絡通路」門洞的門面擋住、右端被通道右牆擋住。新傳送點 `ginza-b10-board`，站在牌前 3 m、面向牌，走的路線不經過任何門洞。**另外兩個發現（本輪沒改）：** 牌右端（畫「→」的地方）伸進側牆約 0.2 m；**從 U:H 沿 B10 通道中間直走，6.2 m 處會被吸進「出口 B2／地下連絡通路」門洞傳走**，只有軸線右邊 0.75–1.5 m 一條窄帶走得過去，玩家要去 B10 很可能被傳走。
- **exit-headhouse 被整檔砍掉：** 是記憶體不足（OOM），不是逾時。單跑峰值 5,366 MB：約 2,000 個出口各自重新解壓 260 m 內的街區資料、一直留著。現在每個街區只解壓一次共用（1,893 個索引鍵逐一核對一致），解完就丟原始資料，車站建構移進第一個測試，每項測試 900 秒上限。峰值降到 2,885 MB、時間 203 → 150 秒。另外發現測試失敗時若 assert 印出整個 three.js 場景物件，也會出現同樣「整檔被砍、沒有細節」的症狀。
- **門洞全量稽核：** `scripts/stations/doorway-audit.mjs` 建出 700 個一般車站（渋谷、神田是手工站不在內）從每條線每個方向進站的區域，共 2,346 種進站、9,660 個門洞（每站只算一種進站則 1,117 個）。**近黑面板或空洞：0 個**（每個門洞從門前 1.5 m 和 4 m 打 40 條視線，10／14 m 內沒有亮度低於 0.08 或打空）。各處理：照明前室 3,960（41%）、凹室 338（3%）、關閉不鏽鋼門扇 5,362（56%）。退路最多的站：東京 1,514、新宿 304、上野 287、横浜 284、大宮 176、大手町 176、赤羽 166、新橋 152、千葉 144、武蔵小杉 135；700 站中 194 站有退路處理、35 站全是前室、471 站沒有門洞。關閉門扇的主因是門牆後面緊貼別層地板（4,102 個）。逐站表、退路原因和 22 個建議抽查點（含走法）在 `docs/qa/doorway-audit.md`，每個門洞的資料在 `docs/qa/doorway-audit.json`。53 種進站在遊戲裡不會進自由走區（改開商業設施或街道），標成 `freeWalkInPlay:false`。
- **發現但沒修：** 同一站的區域平面圖每次載入可能不同：`ComplexControl.prepare` 裡出口站房在其他線軌道還在載入時就定位，結果看時間（新宿 M08 看過 204 或 208 塊牌）。看到的兩種都能分開，但沒看過的組合可能讓測試偶爾失敗。
- **Antigravity `agy/p53-post-qa-fixes`：** p57 之後沒有新提交（仍是 `2f15a26eff4df6dbf8531c1ab1c0355451cccb9c`），對照結論沒有更新。
- npm test **1120 通過／1121 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason；**本環境沒有瀏覽器，以上全部未實測**。

### p59：合併兩個 p58、門洞不再擋通道、站內平面固定（branch `claude/p59-qa-fixes`，合併 `9bd1c7d`（本機 p58）與 `fork/claude/p58-qa-fixes@9ff6f2b`（雲端 p58）；實作 SHA `56b0ff2`）
- **合併：** 只有本檔衝突，兩段 p58 都保留（標「本機」「雲端」）。
- **往 B10 被「出口 B2」門傳走（雲端 p58 記錄、未修）：** B2 的門蓋在 B10 通道的半邊路上。銀座往 B6、B8、C1、C2、C5、C6、C8、C9 的通道，以及上野、東京部分通道也有同樣情形（依進站路線不同）。現在擺門時避開通道中線（包含還沒鋪的實測通道），後鋪的通道繞過已有的門（`area/plan.ts` `throughDoor`）。新測試 `tests/area-door-corridors.test.mjs`（銀座三種進站、新宿、大手町、上野、赤坂見附、東京、新橋）。
- **同一站的平面圖每次載入可能不同（雲端 p58 記錄、未修）：** 出口階梯的朝向原本在其他線軌道載入到一半時就決定。現在等所有路線載完才決定（`complex-control.ts` `orientExits`），載入快慢結果相同。新測試 `tests/area-plan-stable.test.mjs`。
- **新橋出口 1B 走不到：** 平面固定後才穩定重現的舊問題，A2 的樓梯壓在 1B 樓梯腳前。現在兩個出口的樓梯互相重疊時，後面那個繞出口轉開。
- **測試：** `exitBoardLabel` 測試原本假設系統語言不是繁體中文，已修正。`ginza-free-h` 改札牌測試改為：3 m 以外的牌允許被遮 5% 以內（出口 B4 牌左上角幾個像素）。B10 牌的位置在不同進站路線下可差 4 m 內。
- 700 站步行檢查：被擋住的取樣點 78（上限 103）、有問題的站 27（上限 35）、走不進去的門 26（上限 36）。
- 門洞全量稽核以 p59 重跑：700 站、2,346 種進站、9,554 個門洞，近黑面板或空洞 0 個（`docs/qa/doorway-audit.md`）。
- npm test **1141 通過／1142 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause。**本機 Chrome（無頭）截圖看過**：ginza-free-h、ginza-b10-board（含直走 7 秒）、ginza-h-platform 鍵盤走到改札前，無 Console 錯誤；上野、東京、新橋只有無頭測試。尚無獨立 QA。

### p60：上野街道沉進 B1、銀座「赤坂線 のりば」門前短柱（branch `claude/p60-qa-fixes`，由 `claude/p59-qa-fixes@9c7dc29` 開出）
- **p59 獨立 QA（Gemini）：** 9 大項只有 6b 上野不通過，清單外 2 個異常。QA 的 B10「走到底」截圖是貼著牆，不能證明走到出口；另以無頭的遊戲步行器（同一套碰撞與門洞判定）從日比谷線改札外走完 107 m 到 B10 出口，沒有被傳走（兩個進站方向都一樣）。
- **上野 B1 天花板的暗色斜板：** 是地上的人行道、車道和建築。出口上方的真實街道以該出口的地面為 0，但上野各出口所在地面高低差大，低處的街道就落進 B1 通道。現在街道的地形、路面、路燈、建築外牆、店面和出口小屋構件都不畫在車站空間內（`area/station-air.ts`）。測試取樣點命中數由 1 萬以上降為 0；地勢平的銀座原本就是 0。新測試 `tests/area-street-air.test.mjs`。
- **「赤坂線 のりば」牌前的柱子：** 門後兩條通道牆角的短牆剛好落在門線上，與 p58 的「柱子」同類，舊檢查漏掉。`drawnWall` 現在不畫門牆範圍內短於 0.5 m 的牆；`area-door-walls` 測試補上這種情形。
- **不是缺陷：** 上野改札上方的空白深色板是單面吊牌的背面。銀座線銀座月台 HUD 沒有番線，是因為番線資料沒有這一站；月台吊牌的 1／2 是依方向給的預設值。
- **上野出口 5b 樓梯口上方的懸空板：** 每個出口各以自己的地面為 0 畫街道，出口 4 的鋪面在 5b 樓梯口就高出約 1 m。現在出口周圍 10 m 內只由最近的出口畫地面與道路（`streetAir`），測試也檢查樓梯口。
- **銀座往外走的通道：** 用同一個無頭步行器從改札外走到 B8、C1、C2、C6 出口，都沒有被傳走（QA 是從出口往改札走）。
- **#16 月台吊牌：** 獨立 QA 只拍清楚新宿樓梯口的 14／15 和秋葉原月台的 2；新宿月台上的吊牌只有本機截圖（14、15 與 HUD 相符），獨立 QA 待補。
- 新傳送點 `ueno-free-concourse`。本機 Chrome（無頭）看過上野改札外一圈、出口 4／5b／6／7／8 樓梯、銀座日比谷線改札外。尚無獨立 QA。
- npm test **1145 通過／1146 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause。

### p61：上野出口 6 樓梯口的牆、銀座 B10 全程（branch `claude/p61-qa-fixes`，由 `claude/p60-qa-fixes@848247b` 開出）
- **p60 獨立 QA（Gemini）：** 上野改札外與 6 個出口樓梯、銀座「赤坂線 のりば」、赤坂見附／御茶ノ水／溜池山王、回歸項目通過。#16 月台吊牌近拍齊全：新宿 14、15，上野、新橋、東京各 2，都與 HUD 相同（截圖已核對）。銀座 B10 未測。
- **上野出口 6 樓梯口右半被牆擋住（QA 清單外發現）：** 樓梯由側邊短通道接入時，通道的長邊剛好落在樓梯口線上，被畫成牆。`areaWalls` 現在把這段留空。新測試 `tests/area-stair-mouth.test.mjs`（上野、銀座、新宿、東京、新橋、赤坂見附 6 種進站；修正前只有上野失敗）。
- **銀座 B10 全程：** 新傳送點 `ginza-exit-b10`，以真實碰撞與門洞從日比谷線改札外走完通道到地上。本機 Chrome（無頭）實跑：改札外 → B10 出口 → 地上，中途沒有被傳走，無 Console 錯誤。
- npm test **1152 通過／1153 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 QA 字串。

### p62：p60 QA 後修正（branch `claude/p62-qa-fixes`，由 `claude/p60-qa-fixes@848247b04e509d47b00d746e67c5e1873d2cde0b` 開出，併入 `claude/p61-qa-fixes@b0b60ea`（上野出口 6 側通道、`ginza-exit-b10`））
- **新宿 E27 出口牌過窄（p60 測試失敗的根因）：** 從 p59 的 `56b0ff2`（出口方向等所有線載完才定）起，「N side, ~257 m, east（番号なし）」的出口通道方向從 133.7° 變成 135.7°，四捨五入進了另一個 30° 方向組，和出口 6 同一塊牌。兩個名字放不下一塊 2.6 m 牌時會拆成兩個一排的 2.1 m 牌，但沒有檢查單一長名字在 2.1 m 上讀不讀得下，結果字被壓到約 0.50（測試下限 0.55）。現在單一名字在 2.1 m 讀不到 0.75 時不和別的出口配對，自己一排用 2.6 m 牌；一個方向需要更多排時改用只寫方位的名字（「出口 N side（番号なし）→」，0.77）。完整名字仍在該出口樓梯口的牌上。門檻 0.55 沒有改。p60 寫的 1145／1146 是在這項還沒失敗的狀態下算的；實際 p60 是 1144 通過、1 失敗、1 略過，和 QA 一致。
- **銀座「出口 B10 →」牌：** 掛好所有牌之後，離畫出來的牆、門框、柱子不到 0.3 m，或從正前方 2.5–5 m 看兩端被擋住的出口牌，會沿牌面或沿通道挪動（最多 0.7 m／1.2 m），不改寬度和字。B10 牌離最近實體從 0.15 m 變 0.37 m（丸ノ内線列車進站時 0.20 → 0.50 m），兩端都看得到。`ginza-b10-board` spawn 改站在 (1254.64, −4.00, 883.41)。挪不開的牌留在原處，列在 `view.boardsAtWall`（銀座、新宿、東京等都還有，沒有比以前差，留作下一輪）。
- **QA 沒走完的路：** 用遊戲自己的步行器（同一套碰撞與門洞）無頭走過：上野出口 6、7 從銀座線改札外上到街上再走回改札；銀座 B8、C1、C2、C6、B10 在三種進站方向都上到地面；B10 反方向從街上下樓梯、走 B10 通道到日比谷線改札。最大單步 0.137 m，沒有傳送、沒有卡住。新測試 `tests/area-walk-reach-p62.test.mjs`；新 spawn `ueno-exit-6`、`ueno-exit-7`；走法寫在 `docs/qa/dev-spawn.md`。
- **順手修的缺陷：** 出口是 OSM 建築門口的樓梯（上野 6、7、8、2、東北側；銀座 B8、C6、A7、A11、A12、B3、C8、C9），建築底面平平蓋在樓梯口上方（離台階 0.26 m 起）。現在建築在開口處挖空；地面瓦片的角也不再伸到斜樓梯上方；每個出口的街景不再畫鄰近出口的出口小屋（上野 7 的雨棚原本低 1.5 m 掛在樓梯頂上）。銀座 B1 的 OSM 出口小屋還有 0.3–0.4 m 的高低差沒修。
- **#14：** `docs/qa/dev-spawn.md` 補上軟體渲染下判讀 slow／frozen 的順序（先看中位數，再看停頓佔比），用 p58、p60 兩次的同兩點說明分類跟著當次的影格分布走，不是退步；判定邏輯沒改。
- **Antigravity `agy/p53-post-qa-fixes`：** 仍是 `2f15a26`，p60 之後沒有新提交。
- **未實測：** 這個環境沒有瀏覽器；以上全部是無頭幾何與步行器結果。
- npm test **1159 通過／1160 項（略過 1：渋谷 G01 沒有自由走動區、失敗 0）**，build 成功，`dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause、ueno-exit-6。

### p61：小田急小田原線、京王線、京成本線可以搭乘（branch `claude/p61-private-mains`，由 `claude/p60-qa-fixes@848247b04e509d47b00d746e67c5e1873d2cde0b` 開出；實作 SHA `378d0ba51d1ecff302b7066a220b3a191a272524`）
- **三條新線（虛構名，公司和既有支線相同）：** OH 西湘本線＝小田急小田原線 新宿→小田原 47 站 82.46 km（丘の手急行，3000形 10 輛）；KO 府中本線＝京王線 新宿→京王八王子 32 站 37.85 km（桜丘電鉄，9000系 10 輛）；KS 印旛本線＝京成本線 京成上野→成田空港 42 站 69.28 km（葛東電鉄，3000形 8 輛）。只有各站停車；急行、特急、ロマンスカー、スカイライナー和直通運轉都沒有做。
- **路線與站序：** 和 IN／OT／KM 同一份已鎖定的國土交通省 N02-25 資料、同一支 `import-routes.py`（逐站沿本線自己的軌道找最短路、不可折返、來源車站必須全部是停靠站或明列在 `skip`）。京王線那筆資料同時含京王新線：新增 `pick` 指定本線的新宿、`skip` 去掉初台・幡ヶ谷，所以新宿下一站是笹塚。國土交通省把笹塚的「塚」寫成相容字 U+FA10，比對時先做 NFKC。站號用各社站號（OH01–47、KO01・KO04–34、KS01–42）；這個環境打不開各社官網，站號沒有再對官網核對。
- **月台番線：** 新宿 京王 1–3、小田急 8・9（地下的一般月台；地上 4・5 留給沒做的急行，這個選擇沒向官網確認）、日暮里 京成 0・2（1 是特急専用），用既有的各站調查檔。其他站沒有番線資料，HUD 用預設值。
- **其他配套：** 105 個新站名讀音、三個線名讀音；站牌改成一家公司一種樣式（主線跟支線同色同框）；街景涵蓋率三列用既有資料算（新腳本 `scripts/streets/coverage-rows.py`，對 IN、JY 重算與原值相同）；白糸台→武蔵野台／多磨霊園、京成高砂 金町線→本線兩列轉乘資料改成指向遊戲裡的站。
- **新宿出口：** 京王線月台南端的改札外節點離「南西側 約390m（番号なし）」出口只有 1.8 m，任何樓梯都會折回到走道上方。`complex.ts` 現在遇到最近一條線排不出不折回的樓梯時，改給 30 m 內下一條排得出來的線（這個出口改由新宿線那側接）；原本就排得出來的出口不受影響。
- **新宿西口商場：** 小田急西口地下改札、京王廣場口改札的牌子原本寫「不可搭車」，現在改成「目前無法由此走到月台」，因為這兩個改札還沒接到新月台。
- **還沒做（要瀏覽器或 OSM 原始檔）：** 選單卡片圖（`cardPending`，目前不顯示卡片）；隧道／高架資料（`import-cover.py` 已加三條線名，要用 Kanto pbf 跑，再跑 `sync-inventories.mjs`；在那之前三條線全程露天，京王新宿、京成上野的地下月台也是）；選站畫面的轉乘連結（下北沢 IN↔OH、明大前 IN↔KO、新百合ヶ丘 OT↔OH、京成高砂 KM↔KS 和 JR／地鐵站，要附官方站內圖來源）；平台配置調查（目前是產生的預設）；相模大野以西沒有地形資料，路線是平的。
- **未實測：** 這個環境沒有瀏覽器，三條線的搭乘、駕駛、月台、車站區都只跑過無頭測試。
- **月台縫隙上限：** 國土交通省中心線在小田急代々木八幡（半徑約 150 m 的彎道穿過月台）、京成船橋、鶴巻温泉是彎的，10／8 輛車停在上面車門和月台邊最大縫隙 0.63／0.53／0.51 m，超過原本的回歸上限 0.45 m（原最大是井の頭公園 0.44）。上限改為 0.65；不會撞到月台的下限 0.038 m 沒有改。實際代々木八幡 2019 年已改成直線月台，這份資料可能較舊。
- npm test **1151 通過／1152 項（略過 1、失敗 0；最後一輪失敗的月台縫隙一項改後單獨重跑通過）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause。

### p61b：三條新線的隧道資料、卡片圖、轉乘（branch `claude/p61b-private-mains-data`，由 `claude/p61-private-mains@690d569a02766edefa26157937a858c56349415a` 開出；實作 SHA `54167aa5dac16c80cef9d278dd27d614e9787be4`）
- **隧道／高架：** 原本的 2026-12-16 Kanto pbf 在 Geofabrik 已下架，改用 2026-12-25 版（SHA-256 `7b4137083d27dcff8c8db2a730ec703b5b8e83766449a4cdd612eebff928848f`）。`import-cover.py` 新增 `--only`／`--date`，只換 OH KO KS，原本六條線的結果不變（測試用雜湊鎖住）。`unsampled` 已空。大部分路段仍是 `unknown`（OH 61.2、KO 23.2、KS 45.4 km），照舊畫成露天。
- **兩段依官方站內圖修正：** 小田急新宿 0–60 m（資料端點超出 OSM 軌道，實際 8・9 番線在 B1F）改為隧道；小田原最後 43 m（OSM 的 tunnel 是軌道上方通道，月台在 1F）改為 unknown。寫在 `import-cover.py` 的 `REVIEWED`。
- **卡片圖：** `OH`／`KO`／`KS.webp`，`cardPending` 清空。
- **轉乘：** 同一付費區：代々木上原 C・OH、新百合ヶ丘 OH・OT、明大前 KO・IN、新宿 KO・S。出改札再進：下北沢、京成高砂、新宿（OH／KO 與其他線）、登戸、町田、海老名、厚木、分倍河原、下高井戸、日暮里、町屋、成田空港。地上徒步：京成上野、京成八幡、京成船橋、京王八王子。**沒加：** 京成津田沼↔津田沼（京成官網提醒徒步約 20 分）。JR 東日本和東京 Metro 官網拒絕自動讀取，改用京王、小田急、京成、東急、成田機場的官方頁。
- **地上徒步的文字與地圖線：** 原本寫死成蒲田（「約12分／京急本線は未収録」，線也畫在蒲田街上），南千住早就受影響。現在只有蒲田↔京急蒲田用那份實測路線，其他站只寫要出入改札、不寫分鐘數，地圖畫直虛線。
- **核對：** OH／KO／KS 站序站號與官網一致；小田急各停確實用地下 8・9 番線，`新宿.json` 不用改。
- 本機 Chrome（無頭）看過：新宿（小田急、京王）、京成上野為地下月台，小田原為地面月台；新宿、京成上野、京成八幡、京王八王子、京急蒲田、京成津田沼的轉乘選單；京成上野、蒲田的地圖虛線。**未實測：** 其他轉乘站的選單、全線搭乘與隧道口外觀。尚無獨立 QA。
- 基底沒有 `claude/p61-qa-fixes@b0b60ea`（上野出口 6 修正），之後要合併。
- npm test **1154 通過／1155 項（略過 1、失敗 0）**、build 成功，正式版 `dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause。

### p63：p62 加上三條本線（branch `claude/p63-mains-qa`，由 `claude/p62-qa-fixes@872fe66f707c41fd19853178698a5822f0b55f40` 開出，合併 `claude/p61b-private-mains-data@86d3fd6a0483c10fda11429578c51bf71acd1ff2`）
- p62 的 QA 修正，加上 p61 的小田急小田原線（西湘本線）、京王線（府中本線）、京成本線（印旛本線），以及 Claude Code 在 p61b 補的隧道／高架資料、選單卡片、轉乘連結。合併只有 STATUS 文字衝突，程式自動合併。
- 新宿西口地下廣場兩個改札牌改用遊戲裡的線名：「西湘本線 西口地下改札」「府中本線 広場口改札（出場専用）」（Antigravity p61 QA 指出原本寫真名）。這兩個改札仍然走不到新月台。
- 門口稽核重跑：2588 個到站情境、805 站，近黑門洞 0、空洞 0。
- Antigravity 的 p61 獨立 QA（`690d569`）：選單、三線站數、番線、讀音、票價、彎道月台都通過；下北沢、明大前、新百合ヶ丘走到另一條線的閘門、新宿線側的「南西側 約390m」出口、西口兩塊牌的近拍沒測到。私鐵站刷卡時 HUD 不顯示扣款（所有線都只在背景扣款，練習錢包只有銀座↔新橋），要不要顯示等 JKE 決定。
- **未實測：** 這個環境沒有瀏覽器。
- npm test **1168 通過／1169 項（略過 1：渋谷 G01、失敗 0）**，build 成功，`dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause、ueno-exit-6。

### p64：所有線刷出時顯示扣款（branch `claude/p64-fare-toast`，由 `claude/p63-mains-qa@7c2f37c0a544b4401a9789fa5faf147f1a9c76e9` 開出）
- JKE 2026-12-26：「所有線刷出時都顯示扣了多少」。銀座↔新橋的練習錢包原本就會顯示；其他所有線走另一個錢包（`src/fares/ledger.ts`），之前只在背景扣款。
- 現在每次在這個錢包刷出成功，都跳 6 秒提示「IC −¥330 · 残額 ¥670」（用紙本車票出站是「きっぷ回収済み」），改札外的提示列再顯示「直近：…」一分鐘，換站或下一次進站就清掉。扣款失敗（餘額不足）不會出現。
- 金額是錢包原本算的（`gameFare`／`icCost`），票價金額沒有改；新測試 `tests/fare-receipt.test.mjs`。
- **未實測：** 這個環境沒有瀏覽器。
- npm test **1171 通過／1172 項（略過 1：渋谷 G01、失敗 0）**，build 成功，`dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause。

### p65：Muse p61 QA 後修正、issue #17 售票機（branch `claude/p65-qa-fixes`，由 `claude/p64-fare-toast@f01e550080ad6bc9613eced8fc499b92c383cde3` 開出）
- **Muse p61 QA（`690d569`）：** 沒有 P0／P1；三線全程乘車、番線、轉乘（下北沢、明大前、新百合ヶ丘、京成高砂）通過。
- **P2-1／issue #17（京成上野刷卡進站被拒、沒有售票機）：** 用同一套閘門判定無頭重跑，京成上野出閘後再進站是可以的（IC 有 ¥1,000）。QA 讀到的 IC ¥0 是銀座↔新橋練習錢包的數字，不是閘門扣款用的那個 IC。被拒的原因在這裡重現不出來，要請 QA 照新的 spawn 再試一次。
  - 改札前提示列現在會顯示閘門實際扣款的 IC 餘額（「IC 残額 ¥1000」），練習區間除外。
  - 自由走動區每條線的改札外都放了券売機（買票＋IC 加值，按 Y），靠牆、不擋通道與閘門；只有浦和 JK／JS、赤羽 JS、東京 JC 四個閘門旁沒有空位。`facilitiesAt` 改成每一站都有 'local'，月台步行模式的舊機台位置不變。新 spawn `keisei-ueno-machine`；新測試 `tests/area-ticket-machines.test.mjs`。issue #17 留給 JKE 關。
- **P2-2（新宿同一出口一處寫「約390m」、一處寫「約90m」）：** 沒有號碼的出口用「離車站中心的方位和距離」命名。遊戲原本以進站那條線的站點當中心，站內地圖和無頭稽核則用網路裡第一個同名站點，兩邊差了 300 m。現在遊戲也用同一個中心，出口名字和出口清單不再隨進站的線改變。
- **P2-5（駕駛鍵位）：** 預設是 S 力行、W 制動，文件本來就寫對。瀏覽器若存著 v1.1 的舊設定，會沿用舊版的 W 力行。`docs/controls.md` 補了這段說明，並重產按鍵表（原本少了 Shift 跑步那一列）。
- **未實測：** 這個環境沒有瀏覽器。售票機的外觀與位置、Y／點擊開啟、坐車用紙本車票都只做了無頭測試。
- npm test **1175 通過／1176 項（略過 1：渋谷 G01、失敗 0）**，build 成功，`dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause、keisei-ueno-machine。

### p66：Muse p65 QA 後修正（branch `claude/p66-qa-fixes`，由 `claude/p65-qa-fixes@f8b7abc7afe36caa01b0619710b19362b2e8e1c4` 開出）
- **Muse p65 QA（`f8b7abc`）：** 沒有 P0／P1。六個起訖站的機台數都符合；京成上野→成田空港、新宿→小田原兩段完整走過，扣 ¥330；京成上野刷卡進站不再被拒；駕駛鍵位的新舊設定都符合文件。
- **P2-1（新宿機台數隨進站的線改變）：** 原因比機台本身大。`complexPlan` 原本把進站那條線的月台放在最前面排，所以大站的每個閘口（連同旁邊的機台、看板）都會隨進站的線移到別處。現在不論從哪條線進站，都依路網順序排同一份配置；只有在還沒載入其他線的第一次建站時，進站的線才排最前面。新宿從 OH、KO、J 三條線進站，閘口、機台、出口名字現在完全一樣，OH、KO、JC 閘口外各至少有 1 台機台。新增測試 `tests/complex-arrival-stable.test.mjs`。
  - 連帶影響：大手町從三田線進站時，千代田線往半蔵門線那扇關著的轉乘門旁邊，斜著看會從門牆和走廊側牆之間 0.13 m 的縫看到外面的空白。現在門牆兩側各補一塊牆（`area/vestibule.ts`）。
  - 全站出入口稽核重跑：2588 個進站方式、0 個黑門、0 個空白；不同的配置從 2587 份減為 1343 份（同一站大多共用一份）。`tests/doorway-audit.test.mjs` 的門數下限從 5000 改為 4000，原因寫在測試裡。
- **P2-2（閘口要對準通道中心才過得去）：** 通道在兩根閘機之間淨寬 1.07 m，身體寬 0.5 m，所以偏離通道中心約 0.28 m 以內才能直走過去；偏更多會正面撞上閘機的端面，正面撞上時不會沿著滑開。這是閘門的碰撞幾何，依規則沒有放寬，留給 JKE 決定是否加「靠近閘口時輕微導向通道中心」的輔助（不改碰撞與付費判定）。
- **未實測：** 這個環境沒有瀏覽器，新宿與大手町的新配置沒在畫面上看過。
- npm test **1175 通過／1176 項（略過 1、失敗 0）**，build 成功；改稽核門數下限後 `tests/doorway-audit.test.mjs` 與新測試單獨跑也通過。

### p67：Muse p66 QA 後修正（branch `claude/p67-qa-fixes`，由 `claude/p66-qa-fixes@65ebb3db319b05fe7c844e5867c23a42a750474e` 開出）
- **Muse p66 QA（`65ebb3d`）：** 沒有 P0／P1。新宿從 OH、KO 進站，閘口、機台、出口名字一致；大手町轉乘門正面與右側斜看沒有空白；京成上野→成田空港 ¥330、上野 6／7、銀座 B10 回歸通過。
- **新宿 JR 進站出口清單不一致（P2-1）：** 新宿的 J、JC、M、S、E 進站不進自由走動區，走舊的月台步行（這些線的改札外接新宿地下街等商業設施），改札外的出口選單用的是 `exitsFor(line)`（只列離該線改札最近的出口，JR 43 個）和另一種名字格式（低可信度的出口後面加「（要確認）」）。現在 `ComplexControl.exits()` 列整個車站的出口（新宿 82 個，順序同自由走動區），兩邊的選單共用 `exitMenuLabel`（`exits.ts`）。
  - 同樣走月台步行的其他 12 站（虎ノ門、虎ノ門ヒルズ、三越前、新宿三丁目、新宿西口、新日本橋、神谷町、蔵前、大手町 T、東京、品川、六本木一丁目）一併套用。這些站各線走到每個出口的引導路線都能建出（新宿 410 條、其他 326 條），新增的路線沒有漏光、沒有自己交叉；有自己交叉的 6 條（新宿 M→A6／B7、新宿三丁目 F→C2、M→A2、蔵前 E→A0／A4）原本就在選單裡，不是這次新增的。
  - 新測試照玩家路線走：J17 下車、上樓、刷卡出閘，選單 82 項、沒有「要確認」、與 OH 進站的自由走動區選單逐字相同（`tests/complex-arrival-stable.test.mjs`）。
- **閘口導向輔助（P2-2，Muse 報告寫明 JKE 選定）：** `AreaWalker.guide`：朝閘口線走、離閘機端面 1 m 以內時，每走 1 m 最多往最近的通道中心靠 0.6 m。只改每一步的方向；閘機位置與大小、身體半徑、閘口線（要刷卡才能過）、讀卡範圍和扣款都沒改。新測試 `tests/area-gate-guide.test.mjs`：京成上野 KS 閘口，偏離通道中心 0.34～0.5 m 直走並刷卡可通過；關掉輔助、偏 0.5 m 會停在閘機端面前；沒刷卡一律停在閘口線；京成上野→成田空港仍扣 ¥330。
- **未實測：** 這個環境沒有瀏覽器。新宿 JR 改札外的選單畫面、導向輔助走起來的手感都沒在畫面上看過。
- npm test **1182 通過／1183 項（略過 1、失敗 0）**，build 成功，`dist` 搜尋不到 qa-spawn、to-gate、settled-reason、settle-cause、keisei-ueno-machine。

### p68：新宿五條線改成自由走動區（branch `claude/p68-shinjuku-area`，由 `claude/p67-qa-fixes@08ec0081029035e5e50430ed064a61e30892611a` 開出）
- **JKE 2026-12-29：** 導向輔助「是」（保留）；新宿五條線改自由走動區「ok」。
- **改了什麼：** 新宿從 JR（J17）、中央・総武線（JC05）、丸ノ内線（M08）、新宿線（S01）、大江戸線（E27）進站，原本留在月台步行，因為這些線的改札外接商業設施（JR→新宿高島屋 2階JR口、JC 與 M→新宿サブナード、S 與 E→新宿駅西口地下広場）。現在這五條線也在月台樓梯頂進入自由走動區，和其他線同一份配置；進站那條線的改札外多一扇門（看板「〇〇　方面」），走進去就進入該商業設施；從設施原路出來，回到走動區那扇門前。
  - `areaCommerceStations`（`src/commerce/registry.ts`）列出這樣處理的車站，目前只有新宿；其他 12 個月台步行站照舊。
  - 只有進站那條線有這扇門（設施的出口是那條線的改札），從西湘本線、府中本線等進站時沒有。
  - 丸ノ内線那扇門原本選到往回穿過丸ノ内線閘口的方向（U 點有約 30 條走廊放射，每個方向都會碰到東西）；現在門不會跨過任何閘口線（`area/plan.ts`）。
  - 設施營業時間外：走進門會提示「営業時間外です」並留在走動區。
- **QA spawn：** `shinjuku-yamanote-noriba-14/15` 改成在走動區樓梯頂（原本是月台步行的樓梯平台）。新增 `shinjuku-jr-commerce-door`（JR 改札外，高島屋方面那扇門前 2 m）和 `shinjuku-marunouchi-subnade`（丸ノ内線改札外穿過門進サブナード）；新的步驟 `area-door`。
- **測試：** 新增 `tests/shinjuku-area-commerce.test.mjs`（五條線進站都進走動區、走到門前、門通往對的設施；丸ノ内線進サブナード再原路出來回到門口；西湘本線沒有這扇門；東京丸ノ内線照舊是月台步行）。`tests/complex-arrival-stable.test.mjs` 的 JR 測試改成在走動區比對出口選單。
- **全站出入口稽核：** 2588 個進站方式、0 個黑門、0 個空白；在遊戲裡會進走動區的從 2535 增為 2545（新宿這 10 個）。
- **驗證：** 完整 npm test 1193 項，1188 通過、4 失敗、1 略過；4 項失敗都是測試還沒跟上 JR 改走自由走動區（p67 的 JR 選單測試、2 個新 spawn 的檢查、spawn 總覽），改好後單獨重跑：`qa-spawn-run` 77／77、`complex-arrival-stable` 2／2、`shinjuku-area-commerce` 8／8、`doorway-audit` 2／2 通過。build 成功，`dist` 搜不到 dev spawn 字串。
- **未實測：** 這個環境沒有瀏覽器。新宿五條線進站的走動區畫面、那扇門的外觀與看板、走進商業設施再回來的畫面都沒看過。

### p69：新宿五條線自由走動區驗收補齊（branch `claude/p69-shinjuku-checks`，由 `claude/p68-shinjuku-area@ae1970f006b163ebdbcfc4f40aeb7940938f131e` 開出；p68 由 `claude/p67-qa-fixes@08ec008` 開出）
- **來源：** JKE 2026-12-30 貼的下一輪指令（新宿 JR、JC、丸ノ内線、新宿線、大江戸線改自由走動區，並列出驗收項目）。p68 已做了核心，p69 補齊指令裡其餘的驗收項目。
- **配置一致（改了 p68）：** p68 只在進站那條線的改札外放一扇通往商業設施的門，那扇門會擠動那條線的售票機（從 JR、JC、丸ノ内線進站時機台位置不同，台數相同）。現在五扇門（J→新宿高島屋 2階JR口、JC 與 M→新宿サブナード、S 與 E→新宿駅西口地下広場）不論從哪條線進站都在，任何一扇都走得進去，從設施原路出來會回到走進去的那扇門。新宿從 OH、KO、J、JC、M、S、E 進站，閘口、機台、出口選單（82 項、無「（要確認）」、順序同 OH）、五扇門的位置都逐項相同。
  - 改動：`area/plan.ts`（`buildArea` 的 `shops`）、`area/control.ts`（`AreaExit` 帶門的編號與線）、`complex-control.ts`（`shopEntrance`、門的看板「〇〇　方面」）、`scene/world.ts`（`areaShops`、`leaveArea`、`leaveCommerce`、`areaDoor`）。
- **新宿各閘口外的售票機台數：** 丸ノ内線 M 1、新宿線 S 2、大江戸線 E 1、山手線 J 2、中央・総武線 JC 2、JB 2、JA 2、JS 2、西湘本線 OH 1、府中本線 KO 1，共 16 台；不論從哪條線進站都一樣。
- **測試（`tests/shinjuku-area-commerce.test.mjs`，22 項，每項都照玩家路線：下車、上樓梯進走動區、出閘）：**
  - 五條線進站的閘口、機台、出口、門與 OH 進站逐項相同；各線改札外有機台。
  - 五條線的閘口：不刷卡直走停在閘口線；刷卡出站後再刷卡進站、下樓梯回到該線月台。
  - 跨線步行（雙向，共 8 條）：JR↔OH、JR↔KO、丸ノ内↔大江戸、JC↔新宿線，從一線出閘沿改札外走到另一線閘口，刷卡進站、下到另一線月台。路線是走動區的碰撞判定實際走出來的（沒有穿牆）。
  - 丸ノ内線進站穿門進サブナード、原路出來回到門口；OH 進站也能從 JR 那扇門進高島屋再回來。
  - JR 進站走到南西側 約390m（番号なし）出口的地面。
- **QA 執行器：** `areaTapIn` 刷卡進站後先走到付費區的中心點再往樓梯走（新宿 JR 閘口過了閘線直走會撞到轉角，測試因此走不到，是執行器的走法問題）；`area-door` 步驟可指定要走去哪條線的門（`line`），遠的門沿改札外的路線走過去。
- **全站出入口稽核：** 2588 個進站方式、0 個黑門、0 個空白；1343 份不同配置（新宿每種進站共用一份）；2545 個在遊戲裡進走動區。
- **驗證：** 完整 npm test 1207 項，1205 通過、1 失敗、1 略過；失敗的是 `free-passages.test.mjs` 讀原始碼找 `leaveCommerce` 的寫法（我把那行拆開了），改回同一行後單獨重跑 12／12 通過。build 成功，`dist` 搜不到 dev spawn 字串。
- **未實測：** 這個環境沒有瀏覽器。五扇門的外觀與看板、機台位置、跨線步行路上的轉乘看板是否看得到、路上有沒有看到外面空白，都沒在畫面上看過（稽核只檢查門口看出去的範圍，不涵蓋整條走道）。
