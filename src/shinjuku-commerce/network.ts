import {shinjukuSites} from './sites.ts'
import {bustaLevels,bustaLinks,extendTerrace} from '../shinjuku-busta/index.ts'
import {isetanEast,isetanEastLinks} from '../shinjuku-east/sites.ts'
import {westSites,westLinks} from '../shinjuku-west/index.ts'
export const publicLinks=[...bustaLinks,...isetanEastLinks,...westLinks]
export const publicSites=[...shinjukuSites.map(site=>site.id==='takashimaya-deck'?extendTerrace(site):site),...bustaLevels,isetanEast,...westSites]
