# JR 東京 JC01：售票機按鍵、滑鼠與觸控驗收

兩個完整遊戲案例皆經公開站點選單搭車，以原遊戲移動與碰撞規則走下車、出閘並走到普通售票機、指定席售票機與人工窗口。未注入票券、餘額或玩家座標。為避免軟體 GPU 啟動速度改變開門時間，腳本控制畫格推進；機台、錢包、閘門與輸入使用正式程式。以低材質／平面著色執行，本證據不驗收環境美術。

| 實測 | 結果 | 截圖索引 |
| --- | --- | --- |
| 完整遊戲，960×720 桌面 Chromium | 78 種按鈕或停用狀態；377 次受信任滑鼠 pointerdown；84 張 | [桌面索引](kiosk-game-mouse/evidence.json) |
| 完整遊戲，390×844 Chromium 觸控模擬 | 78 種按鈕或停用狀態；381 次受信任觸控 pointerdown；82 張 | [觸控索引](kiosk-game-touch/evidence.json) |
| 相同正式售票元件／JR 東京真實遊戲票務資料，獨立容器 | 桌面與觸控各 82 張；不是完整 3D 場景 | [桌面](kiosk-component-mouse/evidence.json)／[觸控](kiosk-component-touch/evidence.json) |

- 普通機與人工窗口各 23 個該方向可售目的地逐項點選；每一頁的普通票票種、上下頁、頭尾停用頁、返回／回首頁均實測。
- ¥500／1,000／2,000／5,000 加值按鈕逐一點進確認頁。實際提交 ¥500，IC 由 ¥1,000 變 ¥1,500；其他金額返回或取消。確認頁取消／關閉未提交、再開新畫面均沒扣款。普通票實購、人工變更／退款後，現金回到加值後的 ¥4,500。
- 桌面由已鎖定的 POV 按 Y，另直接點 3D 人工窗口模型；面板開啟後瀏覽器真實 pointer lock 解除，不用 Esc 才能點。按關閉鈕及 Esc 都驗證恢復原生 pointer lock。以觸控進入時不強制鎖滑鼠。
- 指定席機：該版本 JC01 不販售可搭的指定席列車，實點灰色按鈕未發票；指定席庫存／選位 fixture 與可搭乘的真實班次不可混稱。
- 僅驗 Chromium；觸控模擬不是實體手機。觸控案例的進站／步行用一般輸入，機台服務按鈕全部用真正 touchscreen.tap。

## 複驗

在同一份 checkout 啟動 Vite 後，設 PORT 與 CHROME（若無內建測試用 Chromium）。KIOSK_OUT 可指定逐張原圖及事件紀錄的路徑。使用 INSPECT_CAPTURE_ONLY=1 可降低軟體 WebGL 負擔，不改變原輸入與票價。

```sh
node scripts/passenger/walk-browser.mjs --controls-kiosk --flat-station
node scripts/passenger/walk-browser.mjs --controls-kiosk --touch-kiosk --flat-station
node scripts/passenger/kiosk-component-qa.mjs --mouse-only
node scripts/passenger/kiosk-component-qa.mjs --touch-only
```

各 evidence.json 的 controls 對應逐張截圖檔名，contactSheets 指向編號照片索引（橙框指出正在抽查的按鈕），fullSizeExamples 為關鍵單張。完整原始 JPEG 與可信事件紀錄另附 p10-kiosk-browser-evidence.zip。
