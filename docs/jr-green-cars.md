# Ordinary-train Green Cars
Applies only to formation numbers 4 and 5 of the matching representative service, series and length. The ordinary coaches retain their existing layout. Coach numbers follow the direction and route orientation rather than always counting from the front.
| Simulator code | Representative base consist |
| --- | --- |
| JC (Chūō Rapid, Tokyo–Takao) | E233-0, 12 cars |
| JJ (Jōban suburban) | E531, 10 cars |
| JO (Yokosuka), JF (Sōbu Rapid/Narita) | E235-1000, 11 cars |
| JS (Shōnan–Shinjuku), JT (Tōkaidō), JU/JP (Utsunomiya/Takasaki) | E233-3000, 10 cars |

Sources: [JR East's Green Car lines and service guide](https://www.jreast.co.jp/railway/train/green/), [Chūō Rapid: positions, service operation and formation](https://www.jreast.co.jp/press/2024/hachioji/20241213_hc01.pdf), [Chūō Rapid: double sliding doors](https://www.jreast.co.jp/press/2024/hachioji/20240726_hc01.pdf), [Yokosuka/Sōbu platform and numbering chart](https://www.jreast.co.jp/equipment/equipment_1/wheelchair/pdf/yokosuka_sobu.pdf), [E235 introduction](https://www.jreast.co.jp/press/2020/yokohama/20201112_y02.pdf), [E531 basic set, cars 4/5](https://www.jreast.co.jp/mito/press/170616/press_02m.pdf). No photo or third-party mesh used.

Enter a Green Car with the usual car controls. From a vestibule take the positive-X lane upstairs or negative-X lane downstairs; a lane stays selected while walking the stairs. Seats on both decks use the game's normal sit/stand controls. Return to the end vestibule to change decks or leave the train. The clearance, fabrics, seat rows, lighting and stair geometry are a procedural interpretation, not exact drawings or an accessibility survey. Consists selected as short/local sets stay single-deck; this is not a full real-world working timetable, ticket system or seat reservation service.

Validation: npm test; npm run build. With the dev server running, node scripts/check-green-cabin.mjs exercises the real JT consist, Simulation and RailWorld passenger movement/camera in a small rendered scene. node scripts/check-green-ride.mjs runs the full JT ride through the map/menu (needs enough WebGL memory). Optionally set PORT, CHROME, or GREEN_DIR (focused screenshots).
