import {shinjukuSites} from './sites.ts'
import {westSite} from './west.ts'
import {bustaLevels,bustaLinks,extendTerrace} from '../shinjuku-busta/index.ts'
import {isetanEast,isetanEastLinks} from '../shinjuku-east/sites.ts'
import {westSites,westLinks} from '../shinjuku-west/index.ts'
export const publicLinks=[...bustaLinks,...isetanEastLinks,...westLinks]
// Order matters: entrance(code) returns the first site that lists the code (M08 → Subnade, then the west plaza).
// Busta, Isetan B3 and the Koshu stair/sidewalk have no railway ends; they are reached only by public links.
export const publicSites=[...shinjukuSites.map(site=>site.id==='takashimaya-deck'?extendTerrace(site):site),westSite,...bustaLevels,isetanEast,...westSites]
