# p36 站內通道道具

[一般版圖錄](concourse-normal.webp) · [低細節版圖錄](concourse-low.webp) · [檔案清單](../../public/models/concourse-props.json) · [MIT 授權](../../public/models/LICENSE.md)

![Chrome 載入一般版 GLB，各物件獨立縮放](concourse-normal.webp)

## 尺寸與三角面

清單中 `size` 的順序為 X 寬、Y 高、Z 深，單位公尺。下表為了方便比對規格，採同一順序、改用 **mm**。每列各有 `public/models/concourse-名稱.glb` 和 `concourse-名稱-low.glb`。兩版外框相同。尺寸參考只用於比例，外形與配色為自製，並未確認特定車站的設備、廠牌或位置。

| 名稱 | 物件 | 外框 W × H × D（mm） | 一般／低三角面 | 實物參考與模型差異（mm） |
|---|---|---:|---:|---|
| column-square-tile | 貼磚方柱 | 900 × 3020 × 900 | 600／60 | [阪神神戶三宮柱面](https://hcl-c.com/sites/default/files/upload_files/all_users/ban_ji_ban_shen_bei_ji_medeiagaido2020_zui_zhong__hanshin.pdf#page=8) 每面寬 890、高 2100 或 1700。以面板寬估算柱包覆外寬 900。 |
| column-square-steel | 不鏽鋼護角方柱 | 900 × 3020 × 900 | 440／72 | [神戶三宮四面柱板](https://hcl-c.com/sites/default/files/upload_files/all_users/ban_ji_ban_shen_bei_ji_medeiagaido2020_zui_zhong__hanshin.pdf#page=8) 同為寬 890。護角及下段護板高度為造型取值。 |
| column-round-tile | 貼磚圓柱 | 1000 × 3020 × 1000 | 1368／220 | [大阪 Metro 媒體指南](https://osakametro-adera.jp/hubfs/download/OsakaMetro-MediaGuide2025.pdf#page=34) 柱巻き E–I 展開寬 3030–3150，若視為整圈，直徑約 965–1003。 |
| column-round-steel | 不鏽鋼護圍圓柱 | 1000 × 3020 × 1000 | 872／264 | [大阪 Metro 柱面](https://osakametro-adera.jp/hubfs/download/OsakaMetro-MediaGuide2025.pdf#page=34) 同上。圓柱以護圍與四道接縫代替直角護條。 |
| light | 吸頂燈條 | 1225 × 60 × 150 | 212／60 | [Panasonic 40 形直付燈](https://www2.panasonic.biz/jp/catalog/lighting/products/nsl/image/preview/doc/XLX400KENCRX9.pdf#page=1) 長 1225、厚 60、寬 150。 |
| sign | 出口／方向吊牌 | 1240 × 620 × 80 | 264／120 | [BELK 7J707](https://www.shokubi.jp/shop/g/g101257220/) 牌面 1200 × 300，外框 1205 × 340 × 25。保留牌面尺寸，另設厚框及 280 高吊件。 |
| bench | 扶手長椅 | 1850 × 720 × 600 | 824／240 | [テラモト スワール 1800](https://www.teramoto.co.jp/products/1772/) 約 1850 × 720 × 600，座高 400。 |
| bin | 三格分類桶 | 1350 × 1100 × 420 | 628／180 | [山崎產業 NK-4245 三連型規格](https://www.twin-stars.co.jp/new-shop/item/dustbox/yama-dustbox_bunbetu_nk_4245.html) 寬 135、高 110、深 42 cm，三個投入口自行設計。 |
| vending | 飲料販賣機 | 1185 × 1830 × 731 | 1392／300 | [富士電機飲料機規格](https://www.fujielectric.co.jp/products/vending_machine/box/doc/29D1-J-0069a.pdf#page=2) 外形同表，安裝深度 746。一般版三排各十個品項，低版合併為色塊。 |
| kiosk | 站內小賣店亭 | 3081 × 2694 × 2230 | 1408／288 | [三協 Frontier 小型販售店案例](https://www.sankyofrontier.com/unithouse/showcase/detail.php?product_id=1665) 長 3081、寬 2230、高 2694。取長邊為店面，這是小型店鋪的類比尺寸。 |
| display | 發車資訊顯示器框 | 1213 × 684 × 110 | 300／96 | [Sharp 55 型外形圖](https://www.sharp.co.jp/business/digital-signage/lcd-display/lineup/download-files/pnun/pnun553s_pnun553v_spec.pdf#page=2) 1212.7 × 683.5 × 109.7（含把手），取整數。 |
| poster | 橫式牆面廣告框 | 1507 × 1081 × 21 | 120／72 | [BELK 346 B0 橫式](https://belk.jp/composition/ippin/poster-panel-346/) 外框同表，可視區 1441 × 1015。 |
| hydrant | 消防栓箱 | 750 × 1300 × 200 | 504／172 | [立売堀製作所單獨型 PR30](https://www.itachibori.co.jp/products/151/) 箱體高 1300、寬 750、深 200。 |
| aed | AED 壁箱 | 390 × 400 × 174 | 244／72 | [日本光電壁掛箱](https://www.aed-life.com/products/option/wallcase/) 外形同表。以提把和橙色急救包表現內容，不含文字或圖標。 |

柱面資料只提供廣告尺寸。柱高 3020 取自 p35 [通道場景](../../src/station-access/guided-view.ts) 的平直段天花板下緣（中心 3.10 m，板厚 0.16 m）。柱寬、直徑均為通用建模值，不代表結構柱測量結果。

## 建議擺放規則

以下距離為遊戲配置建議，單位 m。只適用於沒有專用佈置的通用場景，不作施工規範或真實站內導航依據。先扣除樓梯、閘門、門扇、轉向區、導盲磚、既有設施和必要的通行範圍。候選位置若侵入保留區就略過。可依 [p32 地磚](../../src/scene/passage-finishes.ts) 的 0.6 m 模數對齊。

| 道具 | 建議位置 |
|---|---|
| 四款柱 | 大廳或寬度 ≥ 7.2 的平直段，單排中心距 6.0–7.2。避開路口，兩側分別留至少 2.4。每區選一款，天花板高度不同時只調整 Y 比例。 |
| 吸頂燈條 | 長軸沿通道，中心距 2.4–3.6。頂面貼天花板，避開吊桿。白色擴散罩本身不產生場景光源。 |
| 方向吊牌 | 交叉口前 2.4–3.6，正面朝來人。頂面貼天花板，底緣低於 2.3 就略過，轉向資訊由場景提供。 |
| 長椅 | 通道寬 ≥ 6 才沿牆設置。椅前另留 1.2 坐站區，避免與排隊區重疊。 |
| 分類桶 | 靠牆或放在販賣機旁，另留 0.3 側距和 1.0 正面操作區。 |
| 販賣機 | 優先選寬 ≥ 6 的凹位，後方留 0.015 以上，前方留 1.5，避開轉乘分流點。 |
| 小賣店亭 | 僅大廳，優先用至少 4.2 × 4.8 的側邊空地。長邊朝人流，櫃前留 2.4 排隊區，與通行帶分開。 |
| 發車框 | 轉乘分流前的牆面，中心高約 2.0，避開人流停留會遮擋的出口。背面靠牆，無吊架。 |
| 廣告框 | 平直實牆，中心高 1.5，橫向中心距 ≥ 2.4。避開導向牌和緊急設備。 |
| 消防栓箱 | 優先牆凹位，底緣靠地，正面留 1.2 空地，不與長椅或商品機重疊。 |
| AED 箱 | 設在服務區旁的可見牆面，中心高約 1.25。正面留 1.2，不用隨機道具位置提供救援指引。 |

## 載入與重建

- 每個 GLB 僅含一個 `body` 網格，使用索引、法線和頂點色，無外部材質、圖片或字型。使用支援頂點色的材質。原點在底面中心，+Y 向上，+Z 為正面。壁掛物的原點沿牆面法線前移半個深度，吊掛物的原點高度為天花板下緣減去物件高度。
- [既有模型解碼器](../../src/scene/station-models.ts) 會置中並縮放成單位外框。若使用它，需依清單還原寬高深，並額外上移半高。直接使用 GLTFLoader 時已是公尺尺寸，不要再次縮放。
- 加入動態內容時，以下是本地座標的淨開口與內板位置（m）。內容平面可放在內板前方 0.001，避免重疊閃爍。吊牌 1.200 × 0.300，中心 (0, 0.170, 0.024)。發車框 1.168 × 0.648，中心 (0, 0.342, 0.0324)。廣告框 1.441 × 1.015，中心 (0, 0.5405, 0.0063)。
- 在專案根目錄執行 `blender --background --factory-startup --python-exit-code 1 --python scripts/concourse-props.py`。Blender 5.3 會重建這 28 個模型和清單，檢查兩版外框及預算。既有月台模型和程式載入清單維持原樣。
- 一般版合計 9,176 三角面、592,828 bytes，低細節版 2,216 三角面、162,376 bytes。每檔分別最高 1,408 和 300 面。Chrome 圖錄以 GLTFLoader 個別載入兩套模型，使用頂點色與固定燈光，沒有實際放入車站。[查看低細節版](concourse-low.webp)。

## 引導通道內的實際擺放與內容（p46）

[concourse-props.ts](../../src/station-access/concourse-props.ts) 只在 4.4 m 寬的平直通道牆上放廣告框、消防栓箱、AED 箱與發車框。p46 起：

- 每條閘門線在步行距離 ±12 m 內放一個 AED 箱（同一區域兩條閘門線共用一個），並在閘門前、後各放一面發車框（先找離閘門 3 m 處，往外找空牆）。沒有閘門的步行只在起點附近放一個 AED。發車框和 AED 可放在 3 m 以上的短直段（閘門常在轉角）。
- 所有道具：離直段兩端各 1 m、背牆在兩側邊緣與中央都有實體、不與場景方塊（轉角牆、交叉樓梯）相交、不侵入步行淨空、彼此不重疊（間隔 0.25 m，AED 含上方標誌）。
- 內容由 [prop-art.ts](../../src/station-access/prop-art.ts) 在執行時以小型 canvas 繪製，全部原創虛構：禮儀宣導、安全告示、虛構活動、飲料、展覽、旅遊、才藝教室、街區地圖、IC 卡告知等 10 類、250 種組合；依站名與位置決定，同一步行內不重複，各站不同。發車框顯示該閘門路線的顯示名稱、線色、往各終點方向的下三班（時間為示意，以開啟時的東京時間起算）。AED 箱上方牆面加綠白「AED」愛心閃電標誌（簡單形狀繪製）。紋理依內容共用並以參照計數釋放。
