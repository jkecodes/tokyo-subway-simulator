# 武蔵小杉: JR east platform access

The Yokosuka (JO15) and Shonan-Shinjuku (JS15) services use the same elevated JR platform pair. In the simulator their **2F platform stairs now descend to 1F**; the generic platform-to-roof path was wrong. Both directions have a collision-checked opening in the deck. Follow the signed **1F 新南改札（横須賀線口）** toward the fare reader, tap with **X**, walk through and select **New South Gate** from the exit list. The separately loaded outdoor path begins at the named OpenStreetMap entrance, not at the procedural gate.

Transfers can be selected from the platform stair foot or from JR's paid 1F concourse. The JR connection to Nambu stays within the paid area (no reader). The official 1F Nambu platforms / 2F North Gate level and 2F Tokyu platforms / 1F JR Lines gate now replace terrain-derived floor labels. The physical platform-stair cutout in this branch is scoped to the east JR side only. The eastern JR platform pair↔Tokyu requires exiting JR and entering Tokyu (two existing virtual fare readers). Corridor layout, width and placement are schematic; the walk does not reproduce the precise opening-hour-dependent Tsunashima route, the mall interior or step-free lifts. The real JR paid connection is approximately 500m; the representative simulated route's distance is not a survey. Unnamed OSM entrances have not been assigned speculative names.

## Primary references
- [JR East official floor plans and exit labels](https://www.jreast.co.jp/estation/stations/1527.html)
- [JR East architectural project: shared platform pair and ~500 m paid connector](https://www.jred.co.jp/projects/p158.html)
- [Kawasaki city: public JR↔Tokyu link and walkthrough](https://www.city.kawasaki.jp/500/cmsfiles/contents/0000082/82006/joukyouannai.pdf#page=2)
- [Tokyu station plan](https://www.tokyu.co.jp/railway/station_map/pdf/ty11-musashi-kosugi.pdf)
- [OSM named New South Gate entrance](https://www.openstreetmap.org/node/9903823696)

Collision, fare and gate rules are unchanged. The access test checks both directions of JS/JO and a paid JR plus separate-gate Tokyu route using the shipping graph. The map access works through existing generic exit and transfer rendering; the model is not a full station replica.
