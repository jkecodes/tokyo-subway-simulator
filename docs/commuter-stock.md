# JR and Tokyu passenger stock

The 27 JR and 9 Tokyu base route IDs in the simulator now resolve a procedural cab, shell treatment and saloon. Routes which run the same series intentionally share its geometry; changing the route badge does not repaint the physical train. The Metro and Toei bodies keep their own renderer. Code and parametric geometry are original contributions under the repository's MIT license. Operator pages below were used to identify features, not as textures, traced drawings, liveries bearing corporate trademarks, or redistributed assets.

| Simulator fleet | Distinguishing features |
|---|---|
| E235 and E235-1000 | Upright cab with upper lamps; dithered lower panel. Yamanote gets coloured door leaves, vestibules and grips; Yokosuka gets horizontal blue/cream body bands, not green doors. |
| E233 | Broad commuter face, high lamps, glazed seat dividers; the subway-through 2000 has an intermediate escape-door window and different lamp pockets. Standardised batches intentionally share tooling. |
| E231-0 / -500, E531, legacy E217 | Different windshield outlines, rake, lamp pockets and belt treatments. Shonan colours on JS/JT/JU/JP describe the stock rather than the service badge. |
| E131 | Compact cab face, square matrix paint and glazed dividers. Tsurumi uses the narrower 2.778 m E131-1000, three cars and a blue passenger saloon; Sagami uses the wider E131-500. |
| Tokyu 2020 / 6020 / 3020 | Common rounded black mask, double lower light clusters, curved sill and raised individual seat backs. The 3020 stays blue on both MG and SH. |
| Tokyu 5050-4000, 1000, Y000 | Distinct glazing/lighting arrangements; 5050-4000 is ten cars. 18 m 1000 units retain three doors; the two 20 m Y000 cars also have three per side. |
| Setagaya 300 | Representative green/cream 301, panoramic cab glass, two shortened 11.99 m sections, two passenger doors per side per section, 2.50 m width, one common centre truck and individual seats along one side. |

### Evidence

* JR East: [Yamanote exterior, door and floor design](https://recruit.jreast.co.jp/business/pj_yamanote/), [E235-1000 vs E235-0](https://media.jreast.co.jp/articles/2484), [E233 Nambu dimensions](https://www.jreast.co.jp/press/2013/20130703.pdf), [E233 Joban through-service design](https://www.jreast.co.jp/e/press/20070301/index.html), [E231-500 vs E231-0](https://media.jreast.co.jp/articles/1723), [E531](https://www.jreast.co.jp/train/local/e531.html), [E217](https://www.jreast.co.jp/press/2025/yokohama/20250407_y01.pdf).
* JR East, 2023: [Tsurumi/Sagami drawing, dimensions, seating and display comparison, pp. 2–4](https://www.jreast.co.jp/press/2023/yokohama/20230724_y2.pdf). Values in mm converted to metres. Tsurumi and Sagami have 460 mm nominal seat width; the game fits each row to its bay.
* Tokyu: [2020/6020/3020 faces and high-back seats](https://www.tokyu.co.jp/railway/trains/01/), [5050 and LCD](https://www.tokyu.co.jp/railway/trains/02/), [ten-car 5050-4000, eight-car 3020](https://www.tokyu.co.jp/company/information/detail/53786.html), [1000](https://www.tokyu.co.jp/railway/trains/06/), [Y000 three doors](https://www.tokyu.co.jp/area/nagatsuta/article/arti-01KB2HY8MVMQ6KKBS2D65DAF46/), [Y000 20 m two-car units](https://www.tokyu.co.jp/railway/train-history/kd/).
* Tokyu: [300 shape and doors](https://www.tokyu.co.jp/railway/trains/08/), [23.98 m x 2.50 m envelope and original green 301](https://www.tokyu.co.jp/company/news/pdf/990624.pdf), [articulation and individual seats, vehicle inventory](https://www.tokyu.co.jp/history/pdf/tokyu100th_all_data.pdf), [tram gauge](https://www.tokyu.co.jp/history/chapter01_2_3/).

### What is not a replica

This is a stock-family pass, not an assertion that every simulator service, consist, seat trim or photomode badge matches a present-day train. The route-card pass below corrects the representative stock for JF, JY and the Boso area; a map corridor can still encompass different rolling-stock territories. There are no double-deck Green Cars, Q Seat/premium coaches or batch-specific wrap variants in this pass. Window pitch, body curvature, seat locations, tram floor height/door-slide kinematics and underfloor detail are visual approximations, not measured CAD. The inherited seat camera is sideways even on tram individual seats. The two rigid Setagaya sections follow their existing course samples; the shared truck is attached to the lead section, not a dynamic joint.

The production LCD painter and fictional operator/line mark atlas still own their images. All current player-train over-door slots use the existing Train Vision texture binding, even on older stock where this is a simulated retrofit. No LCD page logic, station maps or real corporate marks were copied in. This is not an assertion of page-for-page parity with Train-Display.

### Reproduce the visual check

1. Start `npm run dev`. Visit `/scripts/commuter-stock-view.html?line=DT` on that local server. The fixture builds the actual train with the route's station list, an approaching event and both LCD sides; it does not use the live feed.
2. With Playwright Chromium installed, run `node scripts/check-commuter-stock.mjs J DT SG`. Set `PORT` for another dev server, `CHROME` for an installed Chromium executable, and `STOCK_PNG_DIR` to save matching outside/inside views.
3. In the regular game, choose one of those lines; use camera **2** for the passenger saloon and **4** for the exterior. Base route IDs (not letters printed by fictional mode) are used in the fixture.

### Route chooser pictures

All 27 JR and nine Tokyu base lines have 900 × 500 original WebP renders from the same `makeTrain()` used by the ride. They are not photographs. Lighting, meshes and the generic platform set are procedural. The destination board, body, car count, livery and fictional markings come from the selected simulated train. Shared physical stock legitimately looks similar on different routes. The images show the lead end, **not** a photograph of every coach or a census of live fleets. Assets are covered by the repository’s MIT license. No operator photographs, Blender downloads or external textures were used for these images.

Representative stock corrections used in these renders:
- JW/JX/JZ: the Chiba-end Sobu, Sotobo and Uchibo local services use a four-car 209-2100 with a blue/yellow belt, not Sagami E131-500. [JR East: 209 routes](https://www.jreast.co.jp/train/local/209.html), [Makuhari fleet](https://media.jreast.co.jp/articles/1718), [2/4/6-car comparison](https://www.jreast.co.jp/press/2020/20200512_ho01.pdf), [209-2100 reference](https://media.jreast.co.jp/articles/1342).
- JF: the simulated Tokyo–Narita Airport local rapid uses E235-1000, represented by its 11-car main set. It is not the limited express and no longer uses a retired E217 as the default. [JR East: service area and formations](https://www.jreast.co.jp/press/2020/yokohama/20201112_y02.pdf).
- JY: the four-car E231-3000 represents Hachioji–Komagawa; it is not a train for the entire map line to Kodama. The card names this section. JD’s E233-7000 likewise represents Omiya–Kawagoe, not the western section. [JR East: Hachiko traction boundary and E231 formation](https://media.jreast.co.jp/articles/1833), [JR East: Kawagoe stock](https://www.jreast.co.jp/train/local/e233.html). The current map still joins these sections; a traction changeover has not been simulated.
- JC: the Tokyo–Takao rapid E233-0 is now labeled as twelve cars rather than ten. The separate JV representative remains the six-car local, not a 12-car Green-equipped through train. [JR East: Chuo E233 formations](https://media.jreast.co.jp/articles/3342).

To rebake, start `npm run dev` and run `node scripts/private-rail/render-cards.mjs J JK JC …` with the base codes listed in `src/train/commuter-card.ts`. The studio is shared with the new private rail models. Get a system Chromium path via `CHROME` if necessary. On a memory-constrained computer run one route per invocation. `node scripts/check-commuter-cards.mjs` walks the entire live route picker; `npm test` independently checks asset dimensions, actual rolling stock and labels.
