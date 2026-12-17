# Looking through a closed inter-car door

The door leaf, metal rim, gasket and handle are still there. The pane alone uses a clear, slightly reflective interior-glass finish. The corridor bellows are a hollow sleeve with ribs around the opening, not opaque boxes blocking the entire width. The neighboring car is drawn normally through both panes, including from the trailing car. No render-to-texture, second camera or per-frame raycasting is used in the game. Distant traffic retains one rib per sleeve; ordinary and selected cars keep the same four material buckets. Neither movement nor collisions changed.

`npm test` checks the opening in both directions at both detail levels. Run `npm run dev`, then `node scripts/check-gangway-glass.mjs` for the Chromium/WebGL test. It checks no opaque mesh crosses the passenger sight line and compares actual image pixels with and without the next car visible. Optional `GANGWAY_DIR` stores local images, never shipped as in-game scenery.
