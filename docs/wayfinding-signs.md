# In-station sign system

One sign grammar for exit, transfer (のりかえ), direction boards and nameplates; each fictional operator family speaks its own dialect of it. Every sign carries Japanese, English and Traditional Chinese (zh-Hant), and every label is fitted by size and wrapping, never squeezed or cut. Source of truth: `src/wayfinding/`.

## Grammar (shared)

| Part | Where | Notes |
| --- | --- | --- |
| Operator stripe | per family: bottom, top, left or double bottom | colour `palette.stripe` |
| Key cell | square on the left | arrow, exit-number badge, or the original "change trains" pictogram |
| Text column | right of the key | `ja` row on top, then `en`, then `zh-Hant`; same order on every sign |
| Route marks | right end | 1–2 in a row, 3–4 as a 2×2 block; drawn with `drawMark` (fictional marks) |

Sign kinds set the ground: **exit** = yellow safety convention on every operator (tuned per family), **direction** = the operator's dark ground, **transfer** and **nameplate** = the operator's light plate. `signLayout(kind, style, w, h, {key, marks, dedupeZh})` returns pixel boxes; `planSign` adds fitted text; `paintSign` draws exactly that plan.

## Operator families (fictional, from `src/identity.ts`)

| Family | Operator | Ground / stripe | Frame | Latin type |
| --- | --- | --- | --- | --- |
| `portal` | 都心高速鉄道 · Toshin Rapid Railway | deep teal `#0d2a30` / `#2fb5a6` | rounded, stripe bottom | Inter 650 |
| `terrace` | 武蔵都市交通 · Musashi City Transit | indigo `#1c2147` / `#6b72c9` | square, stripe top | Inter 750, ja 800 |
| `junction` | 関東旅客鉄道 · Kanto Passenger Railway | slate `#26232f` / `#8f7fd0` | chamfered, stripe left | Barlow Condensed 600 |
| `current` | 城西急行電鉄 · Josei Express Railway | brick `#3a1d1b` / `#c4574a` | well rounded, double stripe | Inter 600 |
| `private:*` | each private-rail brand | charcoal `#1f2528` / brand colour | one frame per badge type (petal, crest, weave, ridges, river, wing) | Inter 650 |
| `public` | public passages (city, building, retail) | `#133940` / `#4f9f93` | near square, stripe bottom | Inter 600 |

Through services and branches use their base service's family (`Mb` → portal, `TB` → junction). No real operator colours, sign typefaces or marks are reproduced; fonts are the bundled Noto Sans JP, Inter and Barlow Condensed, with system Traditional Chinese faces only as a fallback for glyphs Noto Sans JP lacks.

Contrast floors (tested): main text 7:1 on every ground, secondary text and key glyphs 4.5:1.

## Text fitting (`src/wayfinding/fit.ts`)

`fitText(text, {width, height, maxPx, minPx, maxLines, token, measure})`:

1. one line, shrinking from `maxPx` down to 72 % of it;
2. otherwise wrap at phrase breaks (spaces, `・`, `·`, `,`, `、`), so names like 上野広小路駅 stay whole; only if a phrase is wider than the box, at any permitted break (CJK between characters with kinsoku, Latin after `/`, `-`);
3. otherwise the result has `fits:false` and the overflow in px, with every character still present.

`measure` is injectable: the game uses `canvasMeasure(ctx)`; tests use `estimateWidth` (CJK 1 em, Latin per-class widths at or above Inter Bold's, condensed ×0.8). `fillText` is never given a `maxWidth`, so glyphs are never squeezed.

## Where it is used

- `src/station-access/scene.ts`: gate headers (paid side "出場 出口 / Way out · tap IC / 出站（請刷卡）", unpaid side "入場 のりば" with the line mark), exit stair end, and, where reviewed transfers exist, a hanging のりかえ board above the paid concourse with "のりば / Platforms / 月台" on its back. Exit numbers appear only where the stair's street walk is verified (蔵前 A4 / A6, `portalAt`); documented entrance views are not evidence of where the template stair leads.
- `src/station-access/passage-view.ts`: public-passage plaques, styled by the node's owner (station side or `public`), trilingual text in `src/wayfinding/labels.ts` using fictional route names.
- `src/station-access/panel.ts`: an operator-styled HUD chip (exit with verified number, or のりかえ with route marks) in the current UI language; passage hints now use the same fictional labels.

Transfers come only from the station-picker evidence tables (`sharedAreas`, `transferEdges`); a shared station name alone never adds one. More than four lines show four marks plus "ほか N 路線 / +N more / 另有 N 條路線".

## Adopting it in `src/scene/signs.ts` (integrator)

```ts
import {operatorSignStyle,signSizes} from '../wayfinding/sign-system.ts'
import {paintPair} from '../wayfinding/paint.ts'
import {platformExitPair} from '../wayfinding/station-signs.ts'

// replaces: const toei=isToei(line.code); const dark=toei?'#122e3e':'#111e35',ivory='#f4f6f0'
const style=operatorSignStyle(code)
const dark=style.palette.bg,ivory=style.palette.plate

// replaces the whole `const exit=make('exit',1024,256,…,1.18)` board
const exit=make('exit',signSizes.platformExit.w,signSizes.platformExit.h,(p,w,h)=>{
  const pair=platformExitPair(st.stop.name,code)
  paintPair(p,w,h,pair.left,pair.right,signSizes.platformExit.split)
},1.18)
```

Note: the platform board's のりかえ half then lists reviewed transfers only, not every line sharing the station name. Nameplates can use `{kind:'nameplate', style, text:{ja:name, en, zh:name}, dedupeZh:true}` at `signSizes.nameplate`; every station name fits that layout (tested).

## Checks

`npm test` (`tests/wayfinding-signs.test.mjs`) fits every label the game can paint: generic placards in every style, every exit ref in the passenger atlas, every reviewed transfer board and platform exit/transfer half, every passage plaque, every station name on the nameplate layout, and the HUD chips in all three languages at phone width. No browser screenshots were taken for this change.
