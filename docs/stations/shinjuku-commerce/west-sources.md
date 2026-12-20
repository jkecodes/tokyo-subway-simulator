# 新宿西口公共步行模型
- [東京都與小田急 2026-12-19 西口地下改道圖](https://www.shinjuku-kojiinfo.metro.tokyo.lg.jp/PDF/SNP12.pdf)：封閉原北側捷徑，以新臨時通道轉往西口地下廣場，再分往 JR、小田急與京王。場景是核對關係後編寫的示意中心線及寬度，不複製圖面，也不是測量過的施工界線。改道圖所示高差與坡道可達性未精確建置。
- [JR 東西自由通路](https://www.jreast.co.jp/estation/stations/866.html) 與 [OSM 691680982](https://www.openstreetmap.org/way/691680982)：B1 公共通路，與更北側的 Metro Promenade 不是同一條。後者採 OSM 670967779、1417724675、670992443、1417724674、670992442 並接原 Subnade 圖。兩者都是閘外，不設新票閘。
- [小田急新宿站](https://www.odakyu.jp/station/shinjuku/)；[京王新宿站](https://www.keio.co.jp/train/station/ko01_shinjuku/)；[京王 Mall](https://www.keiochika.co.jp/mall/)：小田急、京王兩端止於公共側；保留京王百貨方向標和京王地下街可走步道，不宣稱穿越百貨、不啟用服務，未查證的附屬門、店內和特定營業時間全部不建。舊小田急百貨不連通。
- 京王地下街公用走廊採 OSM 673644669 概略中心線，出口 3 採 [687121728](https://www.openstreetmap.org/way/687121728)（不是東京都改道圖上的臨時路段樓梯辨識）；地面採 687121730、691671332、670938288、887779307、670817238、887779308、243007651、887779306、1526436213，包含兩處已繪號誌斑馬線；場景不模擬號誌倒數。
- 南口接點採東京都公開室內圖 public hallway 29007952 與 OSM 1526436213 的公共端點。西口圖以共同原點（139.700, 35.692）存放；南口廣場原模組另用局部原點，兩圖對位不是瞬移捷徑。接點外仍得實際步行。
- 地理資料：© OpenStreetMap contributors（[ODbL](https://www.openstreetmap.org/copyright)）。東京都開放資料的授權與 Busta 底圖來源見本目錄／Busta 來源表。
- 重建：安裝 Shapely 後執行 `python scripts/shinjuku-west/prepare.py`。測試：`node --test tests/shinjuku-west.test.mjs`。
