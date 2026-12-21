/**
 * DEV-ONLY QA spawn table (docs/qa/dev-spawn.md). `?qa-spawn=<id>` on the Vite dev server starts the
 * game at a named place for screenshot QA. Nothing here moves a player or touches a fare: every
 * spawn begins with an entry normal play already has, and each step names an ordinary game
 * function the runner (qa-runner.ts) calls.
 *
 * - `commerce` entries are the commerce landing a player gets when walking out of a public
 *   passage at another gate (Game.open → RailWorld.enterCommerce): outside the gates, unpaid,
 *   no ride admission (Game.open only calls virtualWallet.scenarioRide() without a landing).
 * - `ride` entries are the map's "ride" start at a station (the on-board scenario admission every
 *   map ride gets). The player then steps off with the G-key function (getOff); anything past the
 *   gate goes through Walker.tap() and the normal gate crossing, which the wallet may refuse.
 *
 * main.ts only imports this module inside `if(import.meta.env.DEV)`, so a production build drops it.
 */
import type {CommerceLanding} from '../commerce/registry.ts'
import {sites} from '../commerce/registry.ts'
import {publicLinks} from '../shinjuku-commerce/network.ts'
import {westPlaza} from '../shinjuku-commerce/west-footprint.ts'
import {footprints} from '../shinjuku-commerce/footprints.ts'
import {levels} from '../shinjuku-busta/levels.ts'
import {westGeometry} from '../shinjuku-west/geometry.ts'
import {stationPublicCorridors} from '../station-passages/public-corridors.ts'
import {stationRun} from '../services.ts'
import type {Journey,Network} from '../lines.ts'
import type {ShibuyaExit} from '../shibuya/plan.ts'

export const QA_SPAWN_PARAM='qa-spawn'
export type Point=readonly [number,number]
export type QaEntry=
  /** Commerce landing at `stop` (a gate end of `site`), then the walk into the site. */
  |{kind:'commerce';line:string;stop:string;site:string}
  /** Map ride starting at `stop` on `line` in direction `dir`. */
  |{kind:'ride';line:string;stop:string;dir:1|-1}
export type QaStep=
  /** RailWorld.beginCommerce(): the walk from the stair-top entrance into the site. */
  |{do:'enter-commerce'}
  /** Stand at a point of the current public site (commerce floors are all outside the gates). */
  |{do:'stand';site:string;at:Point;toward:Point}
  /** RailWorld.usePublicLink(key), from its threshold: lifts, stairs and public doors only. */
  |{do:'link';key:string}
  /** RailWorld.getOff() at the door nearest the platform stair (before it), as with the G key. */
  |{do:'alight';near:'stair'|'shibuya'}
  /** Walk up the platform stair and stop on the paid side at u (m past the stair top), facing back down. */
  |{do:'stair-landing';u:number}
  /** Walk up the stair, Walker.tap() at the reader and cross the gate out (the wallet decides). */
  |{do:'tap-out'}
  /** RailWorld.beginComplex({kind:'exit'}) for the exit with this label, then walk its corridor. */
  |{do:'exit-walk';label:string;until:'corridor'|'street'}
  /** RailWorld.beginShibuya({kind:'exit'}) from the arrival platform, through the gate (tap). */
  |{do:'shibuya-exit';exit:ShibuyaExit;until:'street'}
export interface QaSpawn{id:string;title:string;shows:string;entry:QaEntry;steps:readonly QaStep[]}

const site=(id:string)=>{const s=sites.find(q=>q.id===id);if(!s)throw Error('qa-spawn: no site '+id);return s}
const pt=(p:readonly number[]):Point=>[p[0],p[1]]
const W=westPlaza.temporary,deck=levels.deck.anchors,arr=levels.arrivals.anchors,dep=levels.departures.anchors
const sub=footprints.subnade.anchors
const tokyo=stationPublicCorridors.find(s=>s.id==='tokyo-north-free-1f')!.guide
const shinagawa=stationPublicCorridors.find(s=>s.id==='shinagawa-east-west-2f')!.guide
const isetan=site('isetan-b3').guide

const busta2:QaStep[]=[{do:'enter-commerce'},{do:'stand',site:'takashimaya-deck',at:pt(deck.plaza),toward:pt(deck.lift)}]
const busta3:QaStep[]=[...busta2,{do:'link',key:'busta-lift-d-2-3:out'},{do:'stand',site:'busta-3f',at:pt(arr.lift),toward:pt(arr.info)}]

export const qaSpawns:readonly QaSpawn[]=[
  {id:'shinjuku-west-detour',title:'新宿 西口地下広場 仮設通路',shows:'2026-12-19 works detour: the 仮設通路 mark ahead, the 工事中 mark of the closed JR-side passage nearby; try walking into the closed area.',
    entry:{kind:'commerce',line:'M',stop:'M08',site:'shinjuku-west'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinjuku-west',at:pt(W[1]),toward:pt(W[2])}]},
  {id:'busta-2f',title:'バスタ新宿 2F（新南改札側デッキ）',shows:'Busta 2F pedestrian plaza on the New South deck, facing lift D.',
    entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},steps:busta2},
  {id:'busta-3f',title:'バスタ新宿 3F 到着階',shows:'Busta 3F arrivals, reached by lift D from 2F, facing the tourist information centre.',
    entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},steps:busta3},
  {id:'busta-4f',title:'バスタ新宿 4F 出発階',shows:'Busta 4F departures, reached by lift D 2F→3F→4F, facing the departure concourse.',
    entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},
    steps:[...busta3,{do:'link',key:'busta-lift-d-3-4:out'},{do:'stand',site:'busta-4f',at:pt(dep.lift),toward:pt(dep.hall)}]},
  {id:'keio-mall-exit3',title:'京王モール 3番出入口（甲州街道方面）',shows:'Foot of the Keio Mall exit 3 stair, facing up toward Koshu-kaido; walk up for the sidewalk and the Busta deck link.',
    entry:{kind:'commerce',line:'J',stop:'J17',site:'shinjuku-west'},
    steps:[{do:'enter-commerce'},{do:'link',key:'shinjuku-west-mall-stair:out'},{do:'stand',site:'shinjuku-west-koshu-stair',at:pt(westGeometry.stairs[0]),toward:pt(westGeometry.stairs[1])}]},
  {id:'isetan-b3',title:'伊勢丹 本館B1・B3連絡口',shows:'Isetan B3 connection from the Metro Promenade (Subnade site), facing into the B3 passage.',
    entry:{kind:'commerce',line:'M',stop:'M09',site:'subnade'},
    steps:[{do:'enter-commerce'},{do:'link',key:'subnade-isetan-b3:out'},{do:'stand',site:'isetan-b3',at:pt(isetan[0]),toward:pt(isetan[1])}]},
  {id:'commerce-minimap',title:'新宿サブナード B1（商業施設ミニマップ）',shows:'Subnade shopping floor; the commerce mini-map is the corner inset (Settings → POV map must be on, the default).',
    entry:{kind:'commerce',line:'M',stop:'M09',site:'subnade'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'subnade',at:pt(sub.arc),toward:pt(sub.b10)}]},
  {id:'tokyo-north-marunouchi',title:'東京 1F 北自由通路（丸の内北口側）',shows:'Outside the 丸の内北口 gate, facing east along the free passage.',
    entry:{kind:'commerce',line:'J',stop:'J01',site:'tokyo-north-free-1f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'tokyo-north-free-1f',at:pt(tokyo[0]),toward:pt(tokyo[1])}]},
  {id:'tokyo-north-yaesu',title:'東京 1F 北自由通路（八重洲北口側）',shows:'Outside the 八重洲北口 gate, facing west along the free passage.',
    entry:{kind:'commerce',line:'JK',stop:'JK26',site:'tokyo-north-free-1f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'tokyo-north-free-1f',at:pt(tokyo.at(-1)!),toward:pt(tokyo.at(-2)!)}]},
  {id:'shinagawa-takanawa',title:'品川 2F 東西自由通路（高輪口側）',shows:'West (高輪口) end of the free passage, facing east toward the JR gates.',
    entry:{kind:'commerce',line:'J',stop:'J25',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:pt(shinagawa[0]),toward:pt(shinagawa[1])}]},
  {id:'shinagawa-konan',title:'品川 2F 東西自由通路（港南口側）',shows:'East (港南口) end of the free passage, facing west toward the Shinkansen and JR gates.',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:pt(shinagawa.at(-1)!),toward:pt(shinagawa.at(-2)!)}]},
  // J numbers rise 東京→上野→池袋→新宿→渋谷 (complex-panel.ts calls that 内回り): at 新宿 dir 1 is the
  // 代々木 / 渋谷・品川 platform (14番線), dir -1 the 新大久保 / 池袋・上野 one (15番線), per tracks.generated.ts.
  {id:'shinjuku-yamanote-noriba-14',title:'新宿 山手線 14番線（渋谷・品川方面）階段上',shows:'Paid side at the top of the J platform stair (next stop 代々木), facing down the stair: back face of the transfer board, "14番線　のりば". Walk forward (W) to go down to the platform.',
    entry:{kind:'ride',line:'J',stop:'J17',dir:1},steps:[{do:'alight',near:'stair'},{do:'stair-landing',u:3.6}]},
  {id:'shinjuku-yamanote-noriba-15',title:'新宿 山手線 15番線（池袋・上野方面）階段上',shows:'Paid side at the top of the J platform stair (next stop 新大久保), facing down the stair: "15番線　のりば".',
    entry:{kind:'ride',line:'J',stop:'J17',dir:-1},steps:[{do:'alight',near:'stair'},{do:'stair-landing',u:3.6}]},
  {id:'ikebukuro-exit-14',title:'池袋 出口14（西側）',shows:'Ikebukuro J: off the train, out through the gate (tap), the exit 14 corridor, then the street.',
    entry:{kind:'ride',line:'J',stop:'J13',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'14',until:'street'}]},
  {id:'ikebukuro-exit-37',title:'池袋 出口37（東側）',shows:'Ikebukuro J: off the train, out through the gate (tap), the exit 37 corridor, then the street.',
    entry:{kind:'ride',line:'J',stop:'J13',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'37',until:'street'}]},
  {id:'ueno-exit-8',title:'上野 出口8',shows:'Ueno G: off the train, out through the gate (tap), the exit 8 corridor, then the street.',
    entry:{kind:'ride',line:'G',stop:'G16',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'8',until:'street'}]},
  {id:'ueno-exit-5b',title:'上野 出口5b',shows:'Ueno G: off the train, out through the gate (tap), the exit 5b corridor, then the street.',
    entry:{kind:'ride',line:'G',stop:'G16',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'5b',until:'street'}]},
  {id:'shibuya-exit-a6b',title:'渋谷 出口A6b（道玄坂改札・スクランブル交差点側）',shows:'Shibuya second exit: Hanzomon B3 platform, through the 道玄坂 gate (tap), up A6b, then the street.',
    entry:{kind:'ride',line:'Z',stop:'Z01',dir:1},steps:[{do:'alight',near:'shibuya'},{do:'shibuya-exit',exit:'A6b',until:'street'}]},
  {id:'ginza-a9-corridor',title:'銀座 A9 方面通路（駅構内道具）',shows:'Ginza G: out through the gate (tap), stopped part-way along the guided corridor toward A9 (posters, AED, hydrant box, gate display).',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'A9',until:'corridor'}]},
]

/** The spawn named by the page query, only on the dev server. Anything else (no parameter, an
 * unknown id, a production build) is undefined: the game starts normally on the map. */
export function parseQaSpawn(search:string,dev:boolean):QaSpawn|undefined{
  if(dev!==true)return
  const id=new URLSearchParams(search).get(QA_SPAWN_PARAM)
  return id?qaSpawns.find(s=>s.id===id):undefined
}

/** The ordinary game start for a spawn: the journey, plus the commerce landing for a commerce entry. */
export function qaStart(net:Network,spawn:QaSpawn,now=Date.now()/1000):{plan:Journey;landing?:CommerceLanding}|undefined{
  const e=spawn.entry,line=net[e.line],i=line?.stops.findIndex(s=>s.code===e.stop)
  if(!line||i===undefined||i<0)return
  // Same direction rule as the commerce gate end in Game.action('access-link').
  if(e.kind==='commerce')return {plan:stationRun(line,i,i===line.stops.length-1?-1:1),landing:{commerce:e.stop,site:e.site,at:now}}
  if(!line.stops[i+e.dir])return
  return {plan:stationRun(line,i,e.dir)}
}

/** Threshold a public-link key leaves from, and where it arrives (commerce/public-links.ts keys). */
export function linkEnds(key:string){
  const [id,way]=key.split(':'),l=publicLinks.find(q=>q.id===id)
  if(!l||(way!=='out'&&way!=='back')||(way==='back'&&!l.both))return
  return way==='out'?{from:l.from,to:l.to}:{from:l.to,to:l.from}
}
/** CommerceWalk.look that faces `toward` from `at` (forward is (-sin, -cos)). */
export const lookToward=(at:Point,toward:Point)=>Math.atan2(at[0]-toward[0],at[1]-toward[1])
