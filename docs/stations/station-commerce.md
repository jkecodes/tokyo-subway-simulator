# Tokyo station-to-shopping-complex evidence ledger

**What ships:** a source registry, a reproducible audit of its game/atlas anchors, and a modeling queue, based on simulator `eedb6fc`. **No new transfer, geometry, or train is enabled by this inventory.** Existing gameplay on its base is unchanged. See [MLIT atlas provenance](../tokyo-rail-atlas.md); modified station facts/group identifiers use the existing CC BY 4.0 attribution there. No operator imagery, maps or storefront artwork copied.

## Scope as of 2026-12-19

- The [discovery ledger](commerce/discovery-ledger.json) covers every one of the baseline's 657 Tokyo N02 station groups, grouped into 652 distinct source names. Each name was searched in Japanese for station-connected shopping/underground passages. Up to two candidate URLs per name were retained after filtering for station mentions, access terminology and railway/municipal/facility domains. **677 URL leads across 424 names (644 distinct URLs)**. Results depend on the date, spelling and search engine; omission is not evidence no connection exists. Leads are not game data or permission to reproduce a plan.
- The rebuilt [verified registry](../../public/data/station-commerce/verified.json) contains **121 cases / 139 station endpoints**, referencing **90/657 geographic groups (88 names)**. A case is a facility or specifically different access route; not a count of pedestrian links/independent sites. Unlinked names and remaining leads need review. This is not presented as a restoration of an earlier unpublished 108-entry file.
- **63 direct-endpoint cases, 10 public-passage spurs, 3 documented public-through cases, 44 station-retail cases, 1 contrasting street approach.** Shops inside the railway station must not be counted as public passages. The province's published [eight principal underground shopping streets, Table 1](https://www.toshiseibi.metro.tokyo.lg.jp/documents/d/toshiseibi/r7-tokyo-chikashinsuitaisaku-guidelines-1#page=12) are all accounted for. That list is not every shopping facility in Tokyo.
- **108 endpoints match an explicit playable stop; 25 are atlas-only at this baseline; 6 have same-name service but no verified ride binding for the relevant operator.** These are endpoint counts, not totals of built/walkable corridors. Repeated brand names, exits or the same geographic name do not grant transfers.
- [Exclusions & closures](commerce/exclusions.json) keep unproven links out of the verified registry. In particular COREDO **Nihonbashi** closed for refurbishment after 2026-10-15. COREDO **Muromachi 1**, at Mitsukoshimae A6/Shin-Nihombashi, is a separate active property. A redevelopment plan is not evidence an underground passage is open.

## How to use it

```sh
node scripts/stations/commerce-evidence.mjs                # denominators / queue
node scripts/stations/commerce-evidence.mjs 東京            # exact N02 station name
node scripts/stations/commerce-evidence.mjs 六本木一丁目
node --test tests/station-commerce.test.mjs
```

`groupId` is an MLIT geometric anchor, **not an entrance**, height, platform, or fare union. Eg JR Keiyo's Tokyo anchor differs from the Marunouchi Tokyo anchor. Each evidence row has primary URLs and a scope note. Null exit/level/hours/accessibility means not confirmed: distinguish actual pedestrian hours from shop hours and vertically align each building's floor labels against surveyed elevations. `rideCode` uses simulator data; official code can differ (JR Shin-Nihombashi JO20 vs game JF20). No inferred service at station namesakes.

`direct-endpoints`: documented station access, **not automatically** a station-to-station through-edge just because two stations use the facility. `public-through`: sources also describe traversal across the site; neither an official rail transfer nor a 24-hour guarantee follows. `public-passage-spur`: public connector with a venue branch, deck, moving walkway or vertical approach; never force through a tenant. `station-facility`: shops at/in the station, sometimes inside fare gates. `street-approach`: explicit control case. Distinguish `fareSide:null` from a documented inside or outside gate. The shared term 駅ナカ does not establish any individual tenant's gate side.

## Modeling batches and QA

See the [complete, non-overlapping case list](commerce/build-batches.json). The queue is **not** a release or a progress claim.

| Batch | Cases | Work |
|---|---:|---|
| A | 2 | Azabudai Hills: H05 exit 5 ↔ N05 exit 4 via outside-gate Central Walk. Toranomon G07 ↔ H06: official out-of-gate pedestrian transfer; shops are optional. These are separate modeling assignments. |
| B | 5 | OAZO M17/T09, COREDO Muromachi 1, Tokyo International Forum (JR **Keiyo** ↔ Yurakucho **D5** B1), Midtown Hibiya, GINZA SIX. Verify actual uninterrupted entrances before opening through paths. |
| C | 10 | Shinjuku/Subnade and Ikebukuro: branching entrances, paid boundaries, map-only Seibu Shinjuku, and Sunshine City's 07:00–23:00 eastern passage versus **street** from Ikebukuro exit 35. |
| D | 10 | Hibiya Fort Tower via Hibiya Kokusai/escalator; Solamachi (Oshiage B3 ⇄ Skytree station, map-only end); Shimbashi/Shiodome via public district paths; Carrot Tower/Sancha Patio; 2F decks and terminal approaches. |
| E | 94 | Other direct station buildings and retail. Model district by district; split paid/outer branches at actual gate. Distinct branding or shops are not new walkable station pairs. |

**Acceptance for each newly modeled path:** source/current gate/level/hours on both sides; bounded geometry, real escalator/lift only if evidenced; ordinary player camera traverses both directions with actual input; correct taps, closure and return through entrance; wait and board only real supported service; attach daytime player-visible evidence, missing lift/geometry details, exact SHA/test/build. A map-only station remains a walking destination rather than a fabricated train service. Inspect the actual current operating conditions before activating an endpoint. No blanket step-free or overnight claims.

**Next inventory pass:** resolve the per-station evidence leads before modeling, starting with unrepresented transfer hubs and the six unresolved operator/ride bindings. Expand search to alternate names, adjoining property names and current operator plans for names with no retained URL; add evidence/explicit closure rather than a negative by absence. No claim every facility has been found or built.
