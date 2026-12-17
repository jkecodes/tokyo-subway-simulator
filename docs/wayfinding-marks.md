# Fictional wayfinding marks

The display alias is the route identifier passengers see. A station adds its two digits on a second row. Colour is the existing route colour; read the code to distinguish lines with similar colours. The symbol above the code identifies the operator even in monochrome.

| Fictional operator | Mark and design language | Examples |
| --- | --- | --- |
| 都心高速鉄道 · Toshin Rapid Railway | **Portal**: two offset tunnel mouths on a vaulted tile | AK / AK19 |
| 武蔵都市交通 · Musashi City Transit | **Terrace**: three stepped decks above a bridge opening | TK / TK28 |
| 関東旅客鉄道 · Kanto Passenger Railway | **Junction**: diverging fast-track ribbons, clipped ticket corners and condensed type | GL / GL05 |
| 城西急行電鉄 · Josei Express Railway | **Current**: two counter-curving swells along a river corridor | RM / RM02 |

**Source:** Original vector geometry in `src/identity.ts` for this simulator; no downloaded, traced, or official marks. Font families are the existing locally bundled Inter Variable and Barlow Condensed (see [ASSETS.md](../ASSETS.md) for the project's software, font and artwork terms). These marks do not represent the real railway operators.

**Integration:** Use `badge` (HTML) or `drawMark` (Canvas) for routes and station numbers, and `operatorSvg` or `drawOperator` for company-only signs. Pass the **raw feed code**, not a translated display alias. A through-service badge takes the family of its existing base service; a station retains its own raw ID. Do not use the marks to choose routes, fares, stop patterns, or transfer options.

**Checks:** `npm test` verifies registered route/station aliases, contrast, family paths, and pixel-scaled Canvas glyphs. With `npm run dev` running, `node scripts/test-wayfinding-marks.mjs` checks the menu, SVG and Canvas rendering plus AK19 and GL05 on a real coach's over-door WebGL screen. Set `PORT` and `CHROME` if needed; `BRAND_SCREENSHOTS` is an optional *local* output directory.
