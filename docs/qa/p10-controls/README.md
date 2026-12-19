# P10 整合版：快捷鍵與面板游標驗收

基底是 `claude/p11-integrated@5df9c5a3f1c543e6ef8f66e94aea75f3fb19b880`。它已包含雙親合併 `2d6d7ab89646e465a68104b2891fa37eb5788526`：第一親為 p8 `548f7013a22efc7995a4c49914d6ff4701adc1ca`、第二親為 p10-announcements `f85fe7cfcca531bae8456d8f165436587fb8a97a`。本分支單獨新增[快捷鍵功能提交](https://github.com/jkecodes/tokyo-subway-simulator/commit/1139601d4b1c8231be65e1a22be91171949baf01)，沒有重新合併、rebase、squash、改 main 或操作任何 issue。

[完整按鍵表](../../controls.md)；[本輪檔案清單](changed-files.txt)。固定鍵按遊玩情境分流；數量隨車站、列車及票種改變的選項用 F2 → 當頁編號 → Enter，不靠猜代碼。售票機上的直接鍵也印在機台畫面，返回上一層不等於取消整筆草稿。

**自動驗證**：完整 `npm test` 605 通過／0 失敗／0 略過（以單 CPU 降低與 SwiftShader 並跑的記憶體尖峰，未跳過或修改預期）；`npm run build` 成功，Vite 仍有原有的大區塊警告。`node scripts/controls/update-docs.mjs --check` 通過。掃描兩套駕駛檔位、乘客／駕駛／月台、模態選單、票機、動態編號及地圖情境，並用故意重複的 B 確認測試能報錯。沒有修改票價表、閘門通行、行走碰撞或車門上下車判定。

| 驗收範圍 | 實際結果與證據 |
| --- | --- |
| 原版遊戲首頁與三語按鍵表 | 日文 F1、英文 ?、繁中 F1 都開啟，Esc 關閉。[日](keyboard-help-ja.png)／[英](keyboard-help-en.png)／[繁中](keyboard-help-zh-Hant.png)。|
| 目前頁面每個按鈕的編號 | 真實首頁 F2 → 搜尋，打字框輸入 ? 不被攔截；動態澀谷結果上的 F2 徽章與編號相符，選取可開站點；使用 F2 切換繁中後 F1 正常。[編號選單](keyboard-f2-map-actions.png)、[動態徽章](keyboard-f2-dynamic-result-badge.png)、[選取結果](keyboard-f2-dynamic-result.png)、[切換語言](keyboard-f2-language-hant.png)。|
| 載入中 | 在真實路線資料回應前暫停載入：F1 能開啟、Esc 返回、F2→編號能取消載入回首頁，沒有遊戲世界物件也不報錯。[載入中快捷鍵](keyboard-loading-help.jpg)。|
| 乘客 B／E | 實際乘車時分別用 B 和備用 E 坐下／起身，來回均不改煞車檔位。[乘客座位](keyboard-passenger-B-E-seat.png)。|
| JR 東京售票機畫面：桌面滑鼠 | 實際 Chromium、正式 TicketBank／交易與支付狀態／pointer lock，獨立元件宿主（不是走路前往機台）。普通機與人工櫃檯各 23 個實際目的地、四種加值金額、購買、付款、翻頁、取消、改票、退票與停用項；檢查取消與錯誤離開不扣款、再開是首頁。82 張、78 個按鈕或停用狀態。[按鈕與逐張截圖索引](kiosk-component-mouse/evidence.json)、[第一張縮圖表](kiosk-component-mouse/contact-01.webp)。|
| 同一正式售票機：觸控 | Chromium 觸控模擬，以實際觸控事件重跑相同 78 項、82 張。觸控不會誤啟用滑鼠鎖；不是實體 iPhone／Android 測試。[完整索引](kiosk-component-touch/evidence.json)、[觸控圖表](kiosk-component-touch/contact-01.webp)。|
| 不可販售的指定席 | 東京目前沒有可售對應服務，指定席機停用購票；實際按停用鈕不出票。另用正式 UI＋**示範資料**，分別用滑鼠和模擬觸控點自由席、5 個可售座位、取消、前後翻頁、確認；售罄票種與 2B 不可買。這不代表新幹線在遊戲內可購票。[滑鼠座位](reserved-fixture/mouse-seats-1.jpg)、[觸控確認](reserved-fixture/touch-receipt.jpg)。|

| 駕駛 B／E | 用 C 進駕駛、Space 關門。實按 B 進入 -9 緊急煞車；E 不改煞車、座位或模式。[駕駛緊急煞車](keyboard-driver-B-emergency.png)。|
| 澀谷出口／轉乘共用選單 | 玩家從車廂走到月台、以滑鼠進入 POV，U 開啟時驗證真實 pointer lock 解除、Esc 關閉後回到 3D 視角重新鎖定。不宣稱本項走完每條目的地路線。[開](keyboard-station-options-unlocked.png)／[關](keyboard-station-options-relocked.png)。|
| 地圖與暫停 | 鎖定中用 ; 開全圖、G 回遊戲，驗證原生滑鼠鎖自動釋放／恢復；P 手動暫停／恢復也通過。[全圖](keyboard-map-unlocked.png)／[回到 POV](keyboard-map-relocked.png)／[手動暫停後復原](keyboard-manual-pause-relocked.png)。|
| JR 東京三台實體機組桌面與觸控 | 走過真實遊戲閘門到普通機、指定席機、人工櫃檯。桌面 84 張／377 次可信按下；觸控模擬 82 張／381 次。兩者逐項測 78 種操作或停用狀態。桌面從鎖定 POV 用 Y 或滑鼠點機身打開，不需 Esc；按關閉鈕與 Esc 均復原。[完整驗收](KIOSK-QA.md)、[機型](kiosk-game-mouse/001-actual-tokyo-machine.webp)、[取消](kiosk-game-mouse/004-local-cancel.webp)、[付款後](kiosk-game-mouse/010-actual-ic-receipt.webp)、[點機身](kiosk-game-mouse/084-clicked-3d-counter.webp)、[桌面](kiosk-game-mouse/evidence.json)／[觸控](kiosk-game-touch/evidence.json)。|
| 舊式票機／實物票與 IC 閘門 | G08：鎖定中以 Q 開啟票務面板，滑鼠可直接按加值；Esc 關閉時重新鎖定且沒有暫停。買實物票亦自動關閉並恢復原視角，原閘門規則不變。另以實際遊戲 IC 乘 G08→G09 收 ¥178，¥1,000→¥822。[打開](../controls/images/legacy-kiosk-open.png)、[關閉回 POV](../controls/images/legacy-kiosk-closed.png)、[收據](../controls/images/legacy-kiosk-ic-receipt.png)。|

**本輪問題清單：** P0 無／P1 無／P2 無（以上已實測範圍）。曾重現票機「返回」失焦，現在鍵盤連續返回與取消、再開交易均通過。原圖包 `p10-kiosk-browser-evidence.zip` 另交付，4 份索引與 330 張圖；遊戲和獨立元件證據分開計算。

## 說明及重跑

桌面鎖定只在原本已使用滑鼠 POV 時復原；不奪走原本自由的游標，不捕捉觸控，瀏覽器禁止重新鎖定時保留點畫面繼續的退路。測試沒有關掉瀏覽器的使用者手勢限制。

使用 Node 24，以及 Playwright Chromium（無內建 Chromium 時可設定 `CHROME`），啟動 Vite 後將 `PORT` 設為該連接埠。測試只使用遊戲內的模擬現金。

```sh
npm test
npm run build
node scripts/controls/update-docs.mjs --check
node scripts/controls/player-keyboard-qa.mjs --help-only
node scripts/controls/player-keyboard-qa.mjs --game-only --station-access
node scripts/controls/player-keyboard-qa.mjs --game-only
node scripts/controls/palette-browser.mjs
node scripts/controls/loading-keys-qa.mjs
node scripts/controls/reserved-keys-qa.mjs
node scripts/passenger/kiosk-component-qa.mjs
node scripts/passenger/walk-browser.mjs --controls-kiosk
node scripts/passenger/walk-browser.mjs --controls-kiosk --touch-kiosk
node scripts/passenger/walk-browser.mjs --tickets --left --legacy-pointer --reboard-after-walk
```

舊 P8 的六項步行與澀谷 B3↔B5／真實出口本輪未整套重跑，先前證據[另列在 P8 驗收](../p8/README.md)，**不是本 SHA 的新實測**。沒有實測所有實體手機、Safari、Firefox、所有車站／車型的所有按鈕，或真實支付。
