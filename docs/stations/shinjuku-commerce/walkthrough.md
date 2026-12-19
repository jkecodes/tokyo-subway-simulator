# Shinjuku: where you can actually walk

These are modelled public passages, not a single paid interchange. Walk out of the open train, up the platform stairs and **tap out** first. At the public passage sign, walk in or use **F**. WASD and mouse look work inside. At a station portal, F returns you to the unpaid side: tap in and wait for a real train before boarding. Leaving the passage at its shop or non-playable terminal is deliberately not a way to jump aboard.

| In this build | What you can follow |
| --- | --- |
| Shinjuku Metro Promenade / Subnade | JR East Gate (JC05), Marunouchi East Gate (M08) and the Isetan side of Shinjuku-sanchome (M09). At B10 descend into the shopping arcade, turn down the shopping aisle and follow the public passage toward Seibu-Shinjuku. The public landing near exits 1/2 is walkable in both directions: it does **not** offer a simulated Seibu train. You do not need to detour through the arcade to reach the next Metro station. |
| Shinjuku-sanchome F13 → Takashimaya | Approximately 219 model metres along the outside-gate basement approach. The **B1 subway entrance to the department store** and the nearby **E8 street lift** are distinct. Walk back the same way to use the station. The lift is signed in this batch, not simulated. |
| JR Shinjuku J17 → Takashimaya | Exit via the New South Gate, take the **2F pedestrian deck** and follow it about 106 model metres to the 2F JR-side entrance. This is open air, not the B1 subway corridor. No through-store passage or lift between the two levels is inferred. |
| West Underground Plaza (schematic) | Oedo Shinjuku-nishiguchi (E01) ↔ 西口地下広場 ↔ Marunouchi west gate (M08, arrival only); Keio Mall ↔ Keio New Line gate (S01) ↔ Oedo gate B (E27). Odakyu west underground gate and Keio plaza gate are signed places only (no Odakyu/Keio trains in the game). One B1 level; outline schematic, anchors from the repo atlas. |

[Every connection, paid/unpaid, source and what is still missing](connections.md). [Source register and reproducible data attribution](sources.md). The city indoor polygons and OSM supply coordinates for parts of the basement; concourse alignment at unmeasured junctions, widths, three-dimensional heights, retail fixtures and the JR deck are reconstructions. This is not a surveyed replica or a live opening-hours/accessibility guide.

## Player checks

`scripts/shinjuku-commerce/player.mjs FROM TO [--seibu]` uses the game's station search, ride view, keyboard, mouse and WebGL geometry. It advances the simulation at fixed frame intervals for repeatability, without setting the player's position, the gate state or the train state. It also verifies that the viewpoint has drawn nonempty geometry. Run the dev server and supply `CHROME` and `PORT` if needed.

Verified in desktop Chromium/SwiftShader: M08 → B10 → west public Seibu landing (F cannot board) → B10 → M09; the two station barriers required separate taps. The player waited for P188, was blocked by closed doors and boarded after they opened, then departed. Original station textures were used for this run.

![Inside the modelled Subnade retail arcade during that journey](subnade-m08.webp)
