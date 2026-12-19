# Station access: explicit models only

A passenger can still leave an open door, walk on the protected platform, wait and reboard. The
presence of a station marker, platform survey or mapped entrance alone never enables a staircase,
gate reader, ticket machine or transfer. On a platform without a modeled approach, the Japanese,
English and Traditional Chinese HUD explicitly says access is not modeled. The deck and canopy
are not cut for a missing staircase, nor is a stair marker drawn in the minimap.

`src/station-access/profiles.ts` contains the station + stop-code allowlist of **modeled approaches
to named gates** and their actual floor direction. Width, length, materials, and route between
floor levels are representations, not measurements. A profile does not promise all gates, ground
exits, lifts, step-free access or opening hours. The chosen gate-only routes stop at the unpaid
concourse. Onward gameplay is enabled only where a separately implemented link exists.

- Musashi-Kosugi JS15/JO15: eastern JR 2F → 1F New South Gate. The actual map entrance is
  pinned to OSM node 9903823696; the paired JR/Tokyu transfer keeps the original separate readers.
- JR Kanda: 2F → 1F North Gate, with dedicated station transfer/equipment unchanged.
- JR Tokyo JC01: Chuo Rapid 3F → 1F Marunouchi Central Gate. Three existing virtual ticket
  interfaces are at this modeled approach; this is not a new physical street exit.
- Ginza G08/G09/G10 and Azabudai H05/N05: named gate approaches and existing ticket
  / dedicated public-passage actions. Tokyo Metro pairs N05 South Gate with Exit 4; its precise gate floor is not resolved, so the model shows the named gate without a level claim. Ginza’s existing drawn path to Hibiya Midtown is the
  sole walk enabled from its shared old passage table; the other records remain planning data.
- Kuramae A17/E11: the A4 route is only available from the northbound Asakusa platform;
  A6 from the supported Oedo path. The station-side landings are schematic. The separate
  on-street route continues at the mapped entrances, not at the model stair coordinates.
- Shibuya B3/B5/A8, Kamata and Toranomon: authored routes remain distinct. Their normal
  platform has no automatic walk upstairs and no extra conjectural gate.

Operator and source URLs are recorded per profile. Other surveyed networks (for example Shinjuku
east/south, Shinagawa conventional tracks, and Sakuragicho) remain reference, not gameplay, until
their platforms, gates and corridors have been independently modeled and checked. Preserved
station signs are not permission to walk through the scenic shell.

The fare tables, reader permit/parity rules, railbed boundary, alighting and reboarding checks,
and main repository branch are unchanged. See the QA folder for browser evidence on this revision.
