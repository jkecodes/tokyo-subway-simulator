# Original station surface kit

`src/scene/station-surfaces.ts` generates 12 repeatable PBR finishes. They are **finish options**, not a claim that every station uses them. Station profiles select only the surfaces justified by their references. Until a profile selects a key, it has no impact on that station or GPU budget. No source images, proprietary texture scans or online service calls are used.

### Specification and references

- G13 Kanda's designers, [Koken Architects](https://www.koken-archi.co.jp/works/station/w000502/), describe the office-window motif and the relationship to the historical structure. [Tokyo Metro's design release, p. 3](https://www.tokyometro.jp/news/images_h/metroNews20170929_94_2.pdf#page=3) distinguishes concourse tile from glass-finished platform pillars. `sf-kanda-glass` is an original graphic interpretation of the pale, mixed-size rectangles: opaque cladding, not a transparent window. Its slight per-panel gloss and recessed joints react to the scene light. The exact material composition of every trackside panel, its colours and sizes have **not** been surveyed.
- Ginza: [Kikukawa, metalwork fabricator](https://www.kikukawa.com/product/ginza-station/), [Nikken Sekkei, station designer](https://www.nikken.jp/ja/news/news/2020_10_16.html). The gate-side ceiling treatments vary by zone: radial at the Ginza Line gate, triangles at Marunouchi, squares at Hibiya. The silver aluminium vibration finish softly reflects light. `sf-ginza-facet` supplies a soft cross-brushed microfinish; profile geometry, **not a repeating honeycomb image**, must express the different panel shapes. This is not blanket evidence that every Ginza platform has a silver ceiling.
- Other finishes model general material families rather than a verified specification for any particular platform. They should be used only where a profile has independent visual evidence. Recipe pitches, RGBs, roughness and relief are artistic approximations, not a sampled palette or engineering dimensions.

### Usage

Use `kit.material(key)` or pass the key to `Batch.sweep` with `stationFinishes[key].repeatMetres` as its **tile** parameter. The first UV axis follows the section profile and the second follows the track. Keep vertex tints near neutral for pre-coloured panels; a grey stone can be tinted for a dark plinth. Boxes use one whole repeat per face; prefer metre-UV sweeps for long walls/canopies, and orient ribs along V.

| Key (with sf- prefix) | Visible character | Square repeat |
|---|---|---:|
| kanda-glass | Uneven groups of pale office-window-like rectangular panels | 4 m |
| ginza-facet | Satin aluminium hairline with small crossed strokes | 2 m |
| glazed-tile / mosaic / terracotta | Offset rectangular glaze, small squares, rough fired clay with recessed seams | 1 m |
| granite / terrazzo | Fine speckled mineral and larger contrasting aggregate; slab joints | 1 m |
| cast-concrete | Form tie recesses and fine pitting | 1 m |
| perforated-panel / ribbed-metal | Staggered shallow holes or narrow ribs | 1 m |
| brushed-steel / roof-sheet | Fine directional grain or deep corrugation and lap seam | 1 m |

Two power-of-two data textures per requested finish: sRGB albedo plus linear red height/green roughness. Both use trilinear mipmaps, repeat sampling and limited anisotropy. Kanda panel repeat is 256²; others 128². An entire kit of 12 costs about **2.50 MiB** of texture data including mipmaps (GPU allocation overhead is separate); typically only a few are generated. Instanced and vertex-coloured material variants share textures and the station kit owns their lifetime.

### Verification

`npm test` includes pattern uniqueness, reproducibility, a texture budget, glossy faces/rough joints, correct colour spaces, sharing and disposal. The full suite passed **354/354**, and `npm run build` passed.

With `npm run dev` running, `CHROME=/path/to/chromium CAPTURE_DIR=outputs/finish-check node scripts/stations/surface-browser.mjs` renders the actual G13 station and track with existing signs and materials at 720×480. The fixture explicitly substitutes the Kanda finish for one existing wall batch and corrects its UV scale. With the same camera, original tint, station HDR and geometry, the comparison found **79,290/345,600 pixels** changed (RGB difference sum >18) and **64,038 triangles** in both warmed-up frames. It writes before/after PNGs. This probe tests the material, not the final station profile, source-photo parity, exact platform dimensions or runtime FPS; station-profile integration requires its own normal-player verification.
