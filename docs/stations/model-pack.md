# 車站模型包

模型在 `public/models/`。一套 22 檔，含 8 個設施、5 種出口各 2 款及 4 個路旁設備。一般版和低細節版合計 864,536 bytes。用三角形計算面數，檔案預算包含所有子網格。單檔及兩套合計上限由 `tests/station-models.test.mjs` 檢查。

| 版本 | 每檔上限 | 每檔最大實測 | 全套實測 |
|---|---|---|---|
| 一般 | 1,600 面、100 KiB | 1,516 面、98,048 bytes | 9,156 面、628,524 bytes |
| 低細節 | 300 面、25 KiB | 276 面、24,196 bytes | 2,764 面、236,012 bytes |
| 合計 | 兩套共 900 KiB | — | 11,920 面、864,536 bytes |

每次進遊戲依低畫質設定或主要指標是否為粗略觸控選取一套，低細節檔名以 `-low.glb` 結尾。單檔載入逾時 4.5 秒、失敗或解碼失敗時沿用原有建構函式。幾何在同頁重用，沿軌設施走原有 Batch 實例化。售票機局部複製機殼，避免關閉畫面時釋放共用幾何。

## 幾何與範圍

- Blender 以公尺建模，GLB 為 Y 朝上、正 Z 朝前，內含頂點色。載入後以各子網格中心為原點，正規化成單位外框，再依場景既有尺寸放置。車門框在幾何上轉向，實例 Z 軸仍與滑門玻璃一致。
- 販賣機和垃圾桶共用既有 1.18 × 0.835 m 區域，沿線寬度分別為 0.86、0.32 m。兩者任一缺失即回到原販賣機。長椅 2.50 × 0.50 m。神田月台站名牌保留動態標牌。一般圓柱使用模型，方柱及專用包柱保留原設計。
- 售票機保留觸控面、付款槽與標題。閘機只替換兩側機身，感應區、擋板與通行條件不變。月台門保留既有玻璃、路線色帶和動畫。
- 出口檔包含標準展示外形，遊戲取 wall、header、post 構件套到原有設計位置。依既有 variant 的奇偶選款。玻璃、屋頂多邊形、實際地面高差、標牌、門洞與階梯仍由原出口系統負責。示意造型沒有測繪意義。
- 架線桿保留原吊線、橫樑和底座。號誌保留動態燈色與號牌。轉轍器箱沿用原號誌旁設備箱位置，未新增軌道或認定實際轉轍器位置。隔音牆保留曲線玻璃與頂緣，新增分段吸音板。
- 原創幾何與配色採用 [MIT 授權](../../public/models/LICENSE.md)。以 Blender 5.3 在專案根目錄的乾淨工作階段執行 `blender --background --factory-startup --python scripts/station-models.py` 可重建。此操作會重新匯出兩套 GLB。

## 驗證

`npm test` 涵蓋原方塊淨空、通行與模型預算、損壞處理、滑門位移。另分別帶入環境變數 `STATION_MODELS=full` 及 `STATION_MODELS=low` 執行 `node --test tests/station-clearance-audit.test.mjs tests/platform-collision.test.mjs`，用原稽核的座標轉換紀錄模型外框。

啟動 `npm run dev` 後執行 `node scripts/stations/model-browser.mjs`。可設 PORT、CHROME 及 CAPTURE_DIR。這是 Chrome 固定視角檢查，使用實際 Station、AccessScene、TicketBank、tracksideSection 和出口建構器。出口使用測試用平地與標準輪廓，不代表特定出口現場。產出月台、閘門、售票機、五種出口、路旁設備、開門、低細節及損壞回退畫面。另在正式建置上跑 `node scripts/smoke.mjs --offline` 驗證銀座上車、語言、行駛、切換視角與退出。未測實機手機幀率。
