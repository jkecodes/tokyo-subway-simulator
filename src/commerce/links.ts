import {publicLinks as shinjukuLinks} from '../shinjuku-commerce/network.ts'
import {shinagawaLinks} from '../shinagawa-ends/index.ts'
/** Every public-to-public link the game offers (RailWorld.commercialChoices, the QA runner): the Shinjuku
 * network (Busta, Isetan B3, the Koshu stair) and the two ends of the Shinagawa 2F passage (p48). */
export const publicLinks=[...shinjukuLinks,...shinagawaLinks]
