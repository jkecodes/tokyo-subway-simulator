# Tokyo-centred Shinkansen practice corridors
This is a bounded simulator slice, not the complete national network or a live timetable. The JR Central and JR East platforms at Tokyo are separate; there is no through service between the two corridors.

* **BX** (Tokaido): Tokyo → Shinagawa → Shin-Yokohama. 303 points, 25,556.86 projected metres, Shinagawa at 6,621.24 m.
* **NX** (Tohoku main trunk): Tokyo → Ueno → Omiya. 534 points, 31,428.01 projected metres, Ueno at 3,712.64 m. Tohoku, Joetsu and Hokuriku services may share this trunk but no branches beyond Omiya are part of this dataset.

`python scripts/shinkansen/geometry.py` deterministically derives the independent centerlines from the bundled rail atlas. All segments trace connected edges of [MLIT N02-2025](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2025.html), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), in the game's ground-scaled Mercator frame. Station survey midpoints were projected onto the correct named operator/line before routing. Distances are approximate centreline travel, not tariff kilometres or surveyed separate running tracks.

Passenger sources: [JR Central station diagrams](https://global.jr-central.co.jp/en/info/station/); JR East [Tokyo](https://www.jreast.co.jp/estation/stations/1039.html), [Ueno](https://www.jreast.co.jp/estation/stations/204.html), [Omiya](https://www.jreast.co.jp/estation/stations/350.html), [Shin-Yokohama](https://www.jreast.co.jp/estation/stations/888.html), [Shinagawa](https://www.jreast.co.jp/estation/stations/788.html). Diagrams are references, not copied assets.

