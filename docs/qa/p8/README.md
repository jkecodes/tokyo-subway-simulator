# 東京模擬器：commerce × p8 合併驗收
分支 `codex/tokyo-integrated-p8`。雙親合併 [cdf3e76](https://github.com/jkecodes/tokyo-subway-simulator/commit/cdf3e76e7b11a2745a83ad54bec2ff14c45ff08d) 的父節點依次是 `46b9c63b12e0d0723c9f43bd751e86636f6c20b3`、`6cdda92a75be0f7958fab8ce4a752939ac6b4d14`。沒有 rebase、squash、更新 main 或操作 issue。

**npm test：576/576，失敗 0、略過 0。** 雙親測試檔完整保留（63 與 71 個檔案，聯集 78 個），額外加入 1 個測試檔、4 個計費／閘門回歸案例。未加這 4 項時同一份執行碼亦通過 572/572。**npm run build：成功**（TypeScript、Vite client／worker；有原有的大 chunk 警告）。

下列為本次整合的真實 Chromium 遊戲流程與截圖。每列的圖是同一流程的原始截圖縮圖，兩張圖的案例上下排列；不是舊版證據或概念圖。前六列是 [commerce 文件](../commerce-ticket-integration.md) 所列六項。

| 路徑 | 結果 | 實測內容 | 截圖 |
|---|---|---|---|
| 虎之門 G07 → 虎之門之丘 H06 | 通過 | 步行兩側廊、兩個獨立閘口；等下一班 P197 步行上車。 | [看圖](images/toranomon.webp) |
| 麻布台 H05 → N05 | 通過 | 公共通道約 700 m；出閘、再入閘，等南北線 P098 上車發車。 | [看圖](images/azabudai-h05.webp) |
| 麻布台 N05 → H05 | 通過 | 反向公共通道、兩個閘口，搭日比谷線 P157。 | [看圖](images/azabudai-n05.webp) |
| JR 蒲田 → 京急蒲田 | 通過 | 地面步行、JR 出閘和京急入閘各一次，再上車。 | [看圖](images/kamata-jr.webp) |
| 蒲田：池上線 → 多摩川線 | 通過 | 抵達終點後在付費區內走向另一月台，上車；過閘紀錄為空。 | [看圖](images/kamata-tokyu.webp) |
| 銀座 G09 → 京橋 G10 | 通過 | 實體售票機加值 ¥500、買普通票、同站取消、再進閘。搭 P186 到京橋出閘，紙票回收，IC 維持 ¥1,500。 | [看圖](images/ginza-paper.webp) |
| 新橋 G08 → 銀座 G09 | 通過 | 同站取消紙票試乘後改刷 IC；目的地出閘僅扣一次 ¥178，讀到 ¥822。 | [看圖](images/ic-g08-g09.webp) |
| 銀座 G09 → 新橋 G08 | 通過 | 反向獨立重開。相同起始 IC ¥1,000，出閘後 ¥822，沒有重複扣款。 | [看圖](images/ic-g09-g08.webp) |
| 澀谷 B3 → B5 | 通過 | Z01 B3E → B4 → TQ01 B5S，連續步行 74.57 m，已到另一月台，零刷卡。 | [看圖](images/shibuya-b3-b5.webp) |
| 澀谷 B5 → B3 | 通過 | TQ01 B5S → B4 → Z01 B3E，連續反向步行 74.57 m，零刷卡。 | [看圖](images/shibuya-b5-b3.webp) |
| 澀谷 A8 → 地面 | 通過 | 八公改札未刷卡時被擋；刷卡後走到 A8，進入實際地面路網並再走 7.05 m。沒有走到 A6b。 | [看圖](images/shibuya-a8.webp) |

## 重跑
在此分支安裝專案相依套件與 Playwright Chromium，啟動 Vite，讓 `PORT` 對應本機開發伺服器，`CHROME` 可指定 Chromium，`CAPTURE_DIR` 為每項設定獨立輸出目錄。下列命令均從 repo 根目錄執行。

```sh
node scripts/passenger/toranomon-browser.mjs
node scripts/commerce/azabudai-player.mjs H05
node scripts/commerce/azabudai-player.mjs N05
node scripts/surface/kamata-browser.mjs JK AP
node scripts/surface/kamata-browser.mjs IK TM
node scripts/passenger/walk-browser.mjs --ticket-machine --reboard-after-walk
node scripts/passenger/walk-browser.mjs --tickets --left --reboard-after-walk
node scripts/passenger/walk-browser.mjs --tickets --reboard-after-walk
node scripts/passenger/shibuya-p8-browser.mjs
```

## 邊界與證據

- 使用正常遊戲地圖、鍵盤／位置接近讀卡機等互動；依原測試控制離線時刻及每一幀時間，用軟體 WebGL。不代表硬體 GPU／手機效能、真實時刻或營運商票價。使用旅程中必要的讀卡動作，沒有修改玩家座標、授權旗標或餘額來使結果通過。
- 合併保留 commerce 實體售票機及票券選擇、p8 的二站票務練習與票價表。G08/G09 的 IC 使用 p8 現有的 ¥178，原短程紙票仍 ¥180；一般距離票價表沒有更動。車站 gate 由實際選用的付款方式處理一次，不並行扣兩個錢包。
- 澀谷 A8 測到模擬器裡的 OSM/GSI 地面步道，不是只走到樓梯頂端。主 HUD 已切換成地面，小地圖在這條 p8 特殊路徑仍可能寫「Platform」，不能把它算成小地圖定位通過。本輪不是所有出口、站體或其他路線的實測。G08↔G09 的兩趟紙票全程模式（`--paper-trip`）、手機與硬體 GPU 均未跑；本輪紙票全程實跑為 G09→G10，亦非 Muse 獨立簽核。
- [澀谷原始狀態紀錄](shibuya.json)、[截圖清單與校驗值](screenshots.json)。澀谷紀錄中的本地提交 `261b6e00e89a3ef1d2728014217c4f13cbb453d2` 與遠端合併提交雙親一致、樹完全相同（`5ddc6c6d775130d864e5d14dd2c014fd3c969bd3`）。後續提交僅補驗收文件、腳本、單元測試與截圖，不改受測執行碼。
