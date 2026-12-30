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
import {publicLinks} from '../commerce/links.ts'
import {westPlaza} from '../shinjuku-commerce/west-footprint.ts'
import {footprints} from '../shinjuku-commerce/footprints.ts'
import {levels} from '../shinjuku-busta/levels.ts'
import {westGeometry} from '../shinjuku-west/geometry.ts'
import {stationPublicCorridors} from '../station-passages/public-corridors.ts'
import {stationRun} from '../services.ts'
import type {Journey,Network} from '../lines.ts'
import type {ShibuyaExit} from '../shibuya/plan.ts'
import type {PropName} from '../station-access/concourse-props.ts'
import {th as shinagawaTh} from '../shinagawa-ends/geometry.ts'
import {liftDFace} from '../shinjuku-busta/lift-d.ts'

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
  |{do:'stand';site:string;at:Point;toward:Point;
    /** p52: the public link the HUD must offer (F) where the spawn stands; the runner stops the spawn if it is not. */
    offers?:string}
  /** RailWorld.usePublicLink(key), from its threshold: lifts, stairs and public doors only. */
  |{do:'link';key:string}
  /** RailWorld.getOff() at the door nearest the platform stair (before it), as with the G key. */
  |{do:'alight';near:'stair'|'shibuya'}
  /** Walk up the platform stair and stop on the paid side at u (m past the stair top), facing back down. */
  |{do:'stair-landing';u:number}
  /** Walk up the stair, Walker.tap() at the reader and cross the gate out (the wallet decides). */
  |{do:'tap-out'}
  /** RailWorld.beginComplex({kind:'exit'}) for the exit with this label, then walk its corridor:
   * part-way ('corridor'), to 1.2 m short of the exit stair's foot ('stair-foot', facing up it), to the
   * exit top ('top', not out), out onto the street ('street', toStreet; `face:'shops'` turns the camera
   * to the nearest drawn shopfront sign), or to 2.5 m short of the first `prop` placed along the walk,
   * facing it ('prop'). */
  |{do:'exit-walk';label:string;until:'corridor'|'street'|'stair-foot'|'top'|'prop';prop?:PropName;face?:'shops'}
  /** Across to `lane` m in from the platform edge, then along the platform (no tap, no stair) to the
   * walkable end in direction `end` (+1: +d, the train's front), facing out along the track. */
  |{do:'platform-end';end:1|-1;lane:number}
  /** After tap-out: back down the unpaid concourse to the reader (stopped by the closed gate, never
   * tapping), facing the gate. The ticket machine / IC top-up buttons are offered there. */
  |{do:'reader'}
  /** Up the platform stair into the free-walk station area (p50: the stair top hands over), standing on the
   * stair's top landing facing the paid concourse (`toward:'concourse'`) or, past the gate, at the line's unpaid
   * concourse facing away from the gate, toward the exit corridors (`toward:'exits'`). p53: or along the paid side to
   * 2.3 m before the line's own gate, in a lane, facing it, not tapped (`toward:'gate'`: through any doorway pair on
   * the way, as a line's own mezzanine below the shared concourse has); or on that mezzanine, 2.5 m short of its doorway
   * up to the concourse, facing it (`toward:'mezzanine'`; the spawn stops if the line has none). Every area spawn ends
   * facing at least 1.5 m of floor (the runner turns it off a wall: qa-area.ts openYaw). */
  |{do:'area-enter';toward:'concourse'|'exits'|'gate'|'mezzanine'}
  /** On the platform floor inside the gates: to the door of this platform's train nearest the stair foot (short of
   * it, where the train berths at its stopping mark), `lane` m in from the edge (within boarding reach), facing the
   * track. It never skips time: with the doors open G boards from here, otherwise J (the player's) brings the next. */
  |{do:'board-door';lane:number}
  /** p56: on the platform floor inside the gates, from the alighting door to 1.2 m short of the platform stair's foot, in
   * line with it, facing up it (the stair the HUD hint 「階段入口」 points to; it climbs toward the train's front). W from
   * here climbs it; at its top a free-walk station area takes over. Nothing is tapped, no time is skipped. */
  |{do:'stair-foot'}
  /** RailWorld.beginShibuya({kind:'exit'}) from the arrival platform, through the gate (tap). */
  |{do:'shibuya-exit';exit:ShibuyaExit;until:'street'}
  /** p54, the 0 key's helper (not a spawn of its own: Game.qaToGate, docs/qa/dev-spawn.md): from where the player stands
   * inside the gates (on a platform, on its stair, or anywhere on the paid side of a free-walk station area) to 2.3 m
   * before the gate of the line just ridden, in a lane, facing it, not tapped. Walked with the platform and area
   * drivers (real collision); the player then taps (X) and walks through (W). */
  |{do:'to-gate'}
  /** p56 (QA had not seen the 銀座 gate-area props up close): in the free-walk station area, on the walker's side of the
   * gates (after tap-out: the unpaid side), `at` m straight in front of a wall prop of kind `prop`, facing its centre (a
   * display high on the wall sits in the middle of the view): the first one the way from the line's unpaid concourse to
   * exit `exit` passes (within 4 m of it), or, without `exit`, the one nearest the line's gate on that side of its gate
   * line. Walked over the area plan's runs with the area walker's own steps (real collision); nothing taps here. The ready
   * note names what it faces (a poster's title, a display's line). */
  |{do:'face-prop';prop:PropName;at:number;exit?:string}
  /** p58 (p57 QA never saw 銀座's 「出口 B10 →」 board from ginza-free-h): in the free-walk station area, on the walker's side
   * of the gates, `at` m straight out in front of the face of the exit board (area/view.ts `area-exit-board`) that names
   * exit `exit` among its numbers (the one nearest the line's own concourse on that side, where several do), facing its
   * centre (looking up at it: it hangs about 2.55 m over the floor). Walked over the area plan's runs with the area
   * walker's own steps (real collision); nothing taps here. The ready note gives the board's text, both languages. */
  |{do:'face-exit-board';exit:string;at:number}
  /** p65 (issue #17): in the free-walk station area, outside the gates, `at` m straight out in front of the ticket machine
   * (券売機・IC チャージ, area/machines.ts) nearest the line's own gate, facing its screen, within its reach: the HUD offers
   * its button (Y). Walked over the area plan's runs with the area walker's own steps (real collision); nothing taps or
   * buys here. The ready note names the machine and the line's tickets it sells. */
  |{do:'face-machine';at:number}
  |{do:'area-door';at:number;through?:boolean;line?:string}
export interface QaSpawn{id:string;title:string;shows:string;entry:QaEntry;steps:readonly QaStep[]}

const site=(id:string)=>{const s=sites.find(q=>q.id===id);if(!s)throw Error('qa-spawn: no site '+id);return s}
const pt=(p:readonly number[]):Point=>[p[0],p[1]]
const W=westPlaza.temporary,deck=levels.deck.anchors,arr=levels.arrivals.anchors,dep=levels.departures.anchors
const sub=footprints.subnade.anchors
const tokyo=stationPublicCorridors.find(s=>s.id==='tokyo-north-free-1f')!.guide
const shinagawa=stationPublicCorridors.find(s=>s.id==='shinagawa-east-west-2f')!.guide
const isetan=site('isetan-b3').guide
const west=site('shinjuku-west'),mark=(ja:string)=>{const p=west.points.find(q=>q.ja.startsWith(ja));if(!p)throw Error('qa-spawn: no mark '+ja);return pt(p.at)}
const tempMark=mark('仮設通路'),worksMark=mark('工事中')
/** `m` metres back from `to` toward `from`. */
const back=(from:Point,to:Point,m:number):Point=>{const l=Math.hypot(to[0]-from[0],to[1]-from[1]);return [to[0]+(from[0]-to[0])*m/l,to[1]+(from[1]-to[1])*m/l]}
/** Point at fraction `f` of a polyline's length, and the point 1 m further on (the heading). */
function along(line:readonly (readonly number[])[],f:number):[Point,Point]{
  const len=[0];for(let i=1;i<line.length;i++)len.push(len[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]))
  const at=(s:number):Point=>{const i=Math.max(1,len.findIndex((v,k)=>k>0&&v>=s)),a=line[i-1],b=line[i],u=(s-len[i-1])/(len[i]-len[i-1]||1);return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]}
  const s=len.at(-1)!*f;return [at(s),at(Math.min(len.at(-1)!,s+1))]
}
const [tokyoMid,tokyoAhead]=along(tokyo,.5),[shinagawaMid,shinagawaAhead]=along(shinagawa,.5)
/** `m` metres from `t` on the side away from `toward` (standing in front of a threshold, facing through it). */
const behind=(t:readonly number[],toward:readonly number[],m:number):Point=>{const l=Math.hypot(toward[0]-t[0],toward[1]-t[1]);return [t[0]-(toward[0]-t[0])*m/l,t[1]-(toward[1]-t[1])*m/l]}
// p52: the four 品川 vertical moves, each spawn standing 0.8 m in front of the threshold (inside its F zone).
const tkStair=shinagawaTh.w686575955,tkLift=shinagawaTh.n6435373301,knStair=shinagawaTh.w686588779,knEsc=shinagawaTh.w1503807250
const konanStreetSteps:QaStep[]=[{do:'enter-commerce'},{do:'link',key:'shinagawa-konan-stair-top:out'},{do:'link',key:'shinagawa-konan-stair-foot:out'}]
// The closed JR-side block (west-plaza.py `closed`): its west edge runs along the temporary passage.
const closedWest=Math.min(...westPlaza.closed[0].map(p=>p[0])),closedAt:Point=[closedWest-3,-60],closedFace:Point=[closedWest+5,-60]

const busta2:QaStep[]=[{do:'enter-commerce'},{do:'stand',site:'takashimaya-deck',at:pt(deck.plaza),toward:pt(deck.lift)}]
/** p57: 2 m straight out from the middle of lift D's door face on the 2F deck (lift-d.ts liftDFace: the shaft side toward the
 * walk anchor), facing it. 2 m frames the leaves, the frame and the transom sign; from 2.5 m out the walk's own hanging
 * 「D エレベーター」 plaque (at the anchor, about 1.4 m out) already covers the transom sign (tests/busta-lift-d-spawn.test.mjs). */
const LIFT_D_FRONT=2
const liftDFront:Point=[liftDFace.mid[0]+liftDFace.out[0]*LIFT_D_FRONT,liftDFace.mid[1]+liftDFace.out[1]*LIFT_D_FRONT]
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
  {id:'shinagawa-konan',title:'品川 2F 東西自由通路（港南口側）',shows:'East (港南口) end of the free passage, on the 港南口 deck at the main stair head (p48), facing west toward the Shinkansen and JR gates.',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:pt(shinagawa.at(-1)!),toward:pt(shinagawa.at(-2)!)}]},
  // J numbers rise 東京→上野→池袋→新宿→渋谷 (complex-panel.ts calls that 内回り): at 新宿 dir 1 is the
  // 代々木 / 渋谷・品川 platform (14番線), dir -1 the 新大久保 / 池袋・上野 one (15番線), per tracks.generated.ts.
  // p68: 新宿's JR arrivals open the free-walk area at the platform stair top (they were the platform walk's landing).
  {id:'shinjuku-yamanote-noriba-14',title:'新宿 山手線 14番線（渋谷・品川方面）階段上',shows:'新宿 station area, paid side, just up the J 14番線 stair (next stop 代々木), facing along the way into the JR paid concourse. Turn round (mouse / arrow keys) for the stair down to the platform.',
    entry:{kind:'ride',line:'J',stop:'J17',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'concourse'}]},
  {id:'shinjuku-yamanote-noriba-15',title:'新宿 山手線 15番線（池袋・上野方面）階段上',shows:'新宿 station area, paid side, just up the J 15番線 stair (next stop 新大久保), facing along the way into the JR paid concourse. Turn round for the stair down to the platform.',
    entry:{kind:'ride',line:'J',stop:'J17',dir:-1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'concourse'}]},
  // p68 (JKE 2026-12-29: 新宿's five commerce lines free-walk): off JR, out through the gate, up to the doorway into
  // 新宿高島屋 2階 JR 口 (the JR line's commerce end), then through it into the site.
  {id:'shinjuku-jr-commerce-door',title:'新宿 JR 改札外 → 高島屋方面の扉',shows:'新宿 station area, JR unpaid concourse: 2 m in front of the doorway signed 「新宿高島屋 2階JR口　方面」, facing it. Walk on (W) through it into the site.',
    entry:{kind:'ride',line:'J',stop:'J17',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'area-door',at:2}]},
  {id:'shinjuku-marunouchi-subnade',title:'新宿 丸ノ内線 改札外 → サブナード',shows:'Off the 丸ノ内線 at 新宿, out through the gate in the station area, through its doorway into 新宿サブナード.',
    entry:{kind:'ride',line:'M',stop:'M08',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'area-door',at:2,through:true}]},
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
  // p46: places p43 QA could not reach or see closely enough.
  {id:'ginza-a10-street',title:'銀座 出口A10 地上（店舗の正面）',shows:'Ginza G: out through the gate (tap), up exit A10 to the street, then along the street walk (as W does) to where it passes nearest a shopfront sign, facing it.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'A10',until:'street',face:'shops'}]},
  {id:'shinjuku-west-temporary-sign',title:'新宿 西口 仮設通路の標示の手前',shows:'3 m short of the 仮設通路 place mark on the temporary passage, facing it (the HUD place name reads the mark).',
    entry:{kind:'commerce',line:'M',stop:'M08',site:'shinjuku-west'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinjuku-west',at:back(pt(W[1]),tempMark,3),toward:tempMark}]},
  {id:'shinjuku-west-works-sign',title:'新宿 西口 工事中（JR側通路閉鎖）の標示の手前',shows:'3 m north of the 工事中 place mark at the plaza edge, facing it and the closed JR-side passage beyond (the HUD place name reads the mark).',
    entry:{kind:'commerce',line:'M',stop:'M08',site:'shinjuku-west'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinjuku-west',at:[worksMark[0],worksMark[1]+3],toward:worksMark}]},
  {id:'shinjuku-west-closed-edge',title:'新宿 西口 閉鎖区域の縁（仮設通路から）',shows:'On the temporary passage, 3 m from the west edge of the closed works area, facing into it: walk forward (W) to check it cannot be entered.',
    entry:{kind:'commerce',line:'M',stop:'M08',site:'shinjuku-west'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinjuku-west',at:closedAt,toward:closedFace}]},
  {id:'tokyo-north-mid',title:'東京 1F 北自由通路（中間）',shows:'Halfway along the free passage, outside the gates, facing east toward 八重洲北口.',
    entry:{kind:'commerce',line:'J',stop:'J01',site:'tokyo-north-free-1f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'tokyo-north-free-1f',at:tokyoMid,toward:tokyoAhead}]},
  {id:'shinagawa-mid',title:'品川 2F 東西自由通路（中間）',shows:'Halfway along the free passage, outside the gates, facing east toward 港南口.',
    entry:{kind:'commerce',line:'J',stop:'J25',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:shinagawaMid,toward:shinagawaAhead}]},
  // p48: the two ends of the passage down to the street (src/shinagawa-ends), reached by the stairs' public links.
  {id:'shinagawa-takanawa-street',title:'品川 高輪口 1F（国道15号 歩道・駅前）',shows:'Takanawa Exit street level: from the 2F passage down the Route 15 side stairs to the forecourt, facing the station (2F hall overhead, stairs and lift to the right).',
    entry:{kind:'commerce',line:'J',stop:'J25',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'link',key:'shinagawa-takanawa-stair-west-top:out'},{do:'link',key:'shinagawa-takanawa-stair-west-foot:out'},
     {do:'stand',site:'shinagawa-takanawa-street',at:[-134.5,-47],toward:[-118,-47]}]},
  {id:'shinagawa-konan-deck',title:'品川 港南口 2F デッキ',shows:'On the open Konan Exit deck past the East Building, facing north along the deck spine toward the NTT DATA Shinagawa Building annex (main stair down on the right).',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:[182.5,-66],toward:[191.3,-117.2]}]},
  {id:'shinagawa-konan-street',title:'品川 港南口 1F（駅前広場・バスのりば）',shows:'Konan Exit street level: down the main stair from the 2F deck to the bus island, facing back west to the station, the deck and the stair.',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'link',key:'shinagawa-konan-stair-top:out'},{do:'link',key:'shinagawa-konan-stair-foot:out'},
     {do:'stand',site:'shinagawa-konan-street',at:[208,-66.5],toward:[170,-63]}]},
  // p52: standing at each of the four vertical moves, its F hint showing (p49 QA could not find where to stand).
  {id:'shinagawa-takanawa-stair-top',title:'品川 高輪口 階段上（2F → 1F 国道15号側）',shows:'2F Takanawa hall, at the head of the Route 15 side stairs, facing down them; the HUD offers 「階段 ↓ 1F 高輪口　国道15号（第一京浜）歩道 (F)」. F steps onto the stair, W walks down it (about 20 m), F at its foot steps onto the street.',
    entry:{kind:'commerce',line:'J',stop:'J25',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:behind(tkStair.top,tkStair.bottom,.8),toward:pt(tkStair.bottom),offers:'shinagawa-takanawa-stair-west-top:out'}]},
  {id:'shinagawa-takanawa-lift',title:'品川 高輪口 エレベーター前（2F → 1F）',shows:'2F Takanawa hall, in front of the Route 15 side lift door, facing it; the HUD offers 「エレベーター ↓ 1F … (F)」. F rides it 6 s down to the street (lift door at the forecourt).',
    entry:{kind:'commerce',line:'J',stop:'J25',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:[tkLift['2f'][0],tkLift['2f'][1]+.8],toward:[tkLift['2f'][0],tkLift.ground[1]],offers:'shinagawa-takanawa-lift-west:out'}]},
  {id:'shinagawa-konan-stair-top',title:'品川 港南口 大階段上（2F デッキ → 1F 駅前広場）',shows:'2F Konan deck, at the head of the main stair (8 m wide), facing down it; the HUD offers 「階段 ↓ 1F 港南口　駅前広場・バスのりば (F)」 anywhere across its width. F steps onto the stair, W walks down it (about 17 m), F at its foot steps onto the plaza.',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'shinagawa-east-west-2f',at:behind(knStair.top,knStair.bottom,.8),toward:pt(knStair.bottom),offers:'shinagawa-konan-stair-top:out'}]},
  {id:'shinagawa-konan-escalator',title:'品川 港南口 エスカレーター乗り口（1F → 2F、上り専用）',shows:'Konan plaza at the foot of the escalator (up only), facing up it; the HUD offers 「エスカレーター ↑ 2F 自由通路・JR線（上り専用） (F)」. F steps on, W rides it up (about 19 m), F at the top steps into the 2F passage beside the JR gates.',
    entry:{kind:'commerce',line:'JK',stop:'JK20',site:'shinagawa-east-west-2f'},
    steps:[...konanStreetSteps,{do:'stand',site:'shinagawa-konan-street',at:behind(knEsc.bottom,knEsc.top,.8),toward:pt(knEsc.top),offers:'shinagawa-konan-escalator-foot:out'}]},
  {id:'ginza-c4',title:'銀座 出口C4 階段下',shows:'Ginza G: out through the gate (tap), along the corridor to 1.2 m short of the exit C4 stair, facing up it.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'C4',until:'stair-foot'}]},
  {id:'ginza-c4-top',title:'銀座 出口C4 階段上（地上に出る前）',shows:'Ginza G: out through the gate (tap), up the exit C4 stair to its top; press F for the street.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'C4',until:'top'}]},
  {id:'otemachi-d3',title:'大手町 出口D3 階段下（三田線）',shows:'Otemachi I: out through the gate (tap), along the corridor to 1.2 m short of the exit D3 stair, facing up it.',
    entry:{kind:'ride',line:'I',stop:'I09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'D3',until:'stair-foot'}]},
  {id:'otemachi-d3-top',title:'大手町 出口D3 階段上（三田線）',shows:'Otemachi I: out through the gate (tap), up the exit D3 stair to its top; press F for the street.',
    entry:{kind:'ride',line:'I',stop:'I09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'D3',until:'top'}]},
  {id:'ginza-gate-props',title:'銀座 改札外 AED（A9 方面通路の始め）',shows:'Ginza G: up into the station area, out through the 銀座線 中央改札 gate (tap), on toward A9, stopped about 2.5 m from the AED cabinet just past the gate, facing it. The gate\'s departure displays hang on the walls before and past the gate line (within 12 m).',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'A9',until:'prop',prop:'concourse-aed'}]},
  {id:'speed-board',title:'秋葉原 山手線ホーム端（速度制限標識）',shows:'Akihabara J platform (next stop 御徒町): walked to the front end of the platform, 0.8 m in from the edge, facing along the track; the 55 km/h trackside speed board stands about 18 m ahead, left of the track. Wait for the train to leave.',
    entry:{kind:'ride',line:'J',stop:'J03',dir:1},steps:[{do:'alight',near:'stair'},{do:'platform-end',end:1,lane:.8}]},
  // p50: the free-walk station area (one walkable concourse per station complex).
  {id:'ginza-free-paid',title:'銀座 改札内（自由歩行の駅構内）',shows:'Ginza G: off the train and up the platform stair into the free-walk station area, on the stair-top landing inside the gates, facing along the way into the paid concourse (p53: down the landing toward its doorway to the 中央改札 paid concourse, not the wall straight ahead). Walk anywhere with WASD; down a platform stair returns to its platform.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'concourse'}]},
  // p53: 丸ノ内線 and 日比谷線 at 銀座 up into the area (Gemini QA could not walk either line's paid side to its gate).
  {id:'ginza-free-m',title:'銀座 丸ノ内線 改札内 改札の手前（自由歩行）',shows:'Ginza M: off a 丸ノ内線 train at M16, up its platform stair into the free-walk station area, along the 丸ノ内線 paid side (through its doorway pair) to 2.3 m before the 丸ノ内線\'s own gate, in a lane, facing it, not tapped. X taps, W walks through it to the 丸ノ内線 unpaid concourse.',
    entry:{kind:'ride',line:'M',stop:'M16',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'gate'}]},
  {id:'ginza-free-h',title:'銀座 日比谷線 改札内 改札の手前（B2 中二階経由）',shows:'Ginza H: off a 日比谷線 train at H09, up its platform stair to the 日比谷線 paid mezzanine on B2 (schematic), along it and through its doorway up to the 中央改札 paid concourse, then to 2.3 m before the 日比谷線\'s own gate, in a lane, facing it, not tapped.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'gate'}]},
  {id:'ginza-free-h-mezzanine',title:'銀座 日比谷線 B2 中二階（模式）',shows:'Ginza H: off a 日比谷線 train at H09, up its platform stair onto the 日比谷線 paid mezzanine on B2 (schematic: the assignment of the stairs and the doorway up is not surveyed), along it to 2.5 m short of its doorway up to the 中央改札 paid concourse, facing it. Walking into the doorway arrives on B1.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'mezzanine'}]},
  // p56: the whole 日比谷線 way up from its platform, walked by QA (p53 QA only saw the mezzanine spawn's own walk).
  {id:'ginza-h-platform',title:'銀座 日比谷線 北千住方面ホーム 階段下（B2 中二階へ）',shows:'Ginza H (direction 北千住): off a 日比谷線 train at H09, on the platform inside the gates, 1.2 m short of the platform stair\'s foot, facing up it. W climbs it (about 9 m) to the 日比谷線 paid mezzanine on B2 (schematic); on along the mezzanine (about 14 m, bearing right), W into its doorway arrives on B1 by the 日比谷線 gate (about 9 m on, a little left). Route: docs/qa/dev-spawn.md.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:1},steps:[{do:'alight',near:'stair'},{do:'stair-foot'}]},
  {id:'ginza-h-platform-nakameguro',title:'銀座 日比谷線 中目黒方面ホーム 階段下（B2 中二階へ）',shows:'Ginza H (direction 中目黒): as ginza-h-platform, from the other 日比谷線 platform: 1.2 m short of its stair\'s foot, facing up it; the same walk up to the B2 mezzanine, its doorway and the 日比谷線 gate on B1.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:-1},steps:[{do:'alight',near:'stair'},{do:'stair-foot'}]},
  {id:'ginza-free-concourse',title:'銀座 改札外（自由歩行の駅構内）',shows:'Ginza G: up into the station area, through the gate (tap), at the 銀座線 unpaid concourse facing the exit corridors and their direction boards. Every exit can be walked to; walking up an exit stair goes out onto its street.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'exits'}]},
  // p61: p59 and p60 QA could not steer round the B10 corridor's bends by timed keys.
  {id:'ginza-exit-b10',title:'銀座 日比谷線 改札外 → 出口B10 地上（通路を全部歩く）',shows:'Ginza H: off a 日比谷線 train at H09, out through the 日比谷線 gate (tap), the whole exit B10 corridor walked with the real collision and doorways, up its stair, then the street.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'B10',until:'street'}]},
  // p60: p59 QA saw the street's pavement come down through the ceiling here (area/station-air.ts).
  {id:'ueno-free-concourse',title:'上野 改札外（自由歩行の駅構内・銀座線）',shows:'Ueno G: up into the station area, through the 銀座線 gate (tap), at its unpaid concourse facing the exit corridors.',
    entry:{kind:'ride',line:'G',stop:'G16',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'exits'}]},
  // p62: p60 QA did not reach 上野 exits 6 and 7 from ueno-free-concourse. Out through the 銀座線 gate (the map ride's
  // admission: no fare is charged) and along the free-walk area's corridors to 1.2 m short of the exit stair's foot, facing
  // up it (as ginza-c4 / otemachi-d3). W from here climbs to the street.
  {id:'ueno-exit-6',title:'上野 出口6 階段下（自由歩行の駅構内）',shows:'Ueno G: up into the station area, out through the 銀座線 gate (tap), along the unpaid corridors to 1.2 m short of the foot of the exit 6 stair, facing up it. W climbs it and goes out onto the street. Nothing may hang across the stair\'s open mouth.',
    entry:{kind:'ride',line:'G',stop:'G16',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'6',until:'stair-foot'}]},
  {id:'ueno-exit-7',title:'上野 出口7 階段下（自由歩行の駅構内）',shows:'Ueno G: up into the station area, out through the 銀座線 gate (tap), along the unpaid corridors to 1.2 m short of the foot of the exit 7 stair, facing up it. W climbs it and goes out onto the street. Nothing may hang across the stair\'s open mouth.',
    entry:{kind:'ride',line:'G',stop:'G16',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'exit-walk',label:'7',until:'stair-foot'}]},
  {id:'otemachi-free-concourse',title:'大手町 改札外（自由歩行の駅構内・三田線）',shows:'Otemachi I: up into the station area, through the 三田線 gate (tap), at its unpaid concourse facing the exit corridors; the other lines\' gates are reached along the unpaid corridors.',
    entry:{kind:'ride',line:'I',stop:'I09',dir:1},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'exits'}]},
  {id:'ginza-fare-g09-g08',title:'銀座 新橋方面 改札外（IC 運賃確認用）',shows:'Ginza G (direction 新橋): off the train, out through the gate (tap), back at the reader on the unpaid side. Practice wallet as the game starts it: cash ¥2,000, IC ¥0. Top up ¥1,000 at the ticket machine, tap in, take the next train to 新橋 (G08), tap out there: IC −¥178, balance ¥822.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:-1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'reader'}]},
  // p52: a door of the 新橋-bound train, for QA that could not board (fare QA: ginza-fare-g09-g08, docs/qa/dev-spawn.md).
  {id:'ginza-board-door',title:'銀座 新橋方面ホーム 乗車口の前（乗車確認用）',shows:'Ginza G (direction 新橋): off the train at G09, on the platform inside the gates, at the door nearest the stair 0.4 m from the edge, facing the track. The platform hint names the boarding state: 「ここで乗車できます（G）」 when the doors are open (press G), otherwise press J for the next train and G once its doors open (about 23 s). No fare is involved: the map ride\'s admission.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:-1},steps:[{do:'alight',near:'stair'},{do:'board-door',lane:.4}]},
  // p56: the 銀座線 gate area's props up close (QA never confirmed the posters' faces; the AED from nearer than 2.5 m).
  // Out through the gate as ginza-gate-props (the map ride's admission: no fare is charged), then face-prop.
  {id:'ginza-gate-poster',title:'銀座 改札外 ポスター（A9 方面通路の最初の1枚）',shows:'Ginza G: up into the station area, out through the 銀座線 中央改札 gate (tap), then 1.4 m straight in front of the first poster on the way toward A9 (about 9 m past the gate), facing it. The ready note gives the poster\'s title.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'face-prop',prop:'concourse-poster',at:1.4,exit:'A9'}]},
  {id:'ginza-gate-aed-close',title:'銀座 改札外 AED（近く）',shows:'Ginza G: up into the station area, out through the 銀座線 中央改札 gate (tap), then 1.3 m straight in front of the AED cabinet by that gate (on the unpaid side), facing it: the cabinet with its green AED sign above it.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'face-prop',prop:'concourse-aed',at:1.3}]},
  {id:'ginza-gate-display',title:'銀座 改札外 発車案内表示（改札横）',shows:'Ginza G: up into the station area, out through the 銀座線 中央改札 gate (tap), then 1.4 m straight in front of the departure display nearest that gate on the unpaid side, facing it (looking up at it: it hangs at 2 m): a header in the line\'s colour 「<line name as the game shows it>　発車案内」, the next three departures and 「銀座駅　HH:MM 現在」. The ready note gives the header and directions.',
    entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'face-prop',prop:'concourse-display',at:1.4}]},
  // p65 (issue #17): the ticket machines outside the 印旛本線 (京成本線) gate at 京成上野, where Y showed nothing in the p61 QA.
  // Out through the gate as ginza-fare-g09-g08 (the map ride's admission: no fare is charged), then face-machine.
  {id:'keisei-ueno-machine',title:'京成上野 印旛本線 改札外 券売機の前',shows:'Keisei Ueno KS: off the train at KS01, up into the station area, out through the 印旛本線 gate (tap), then 1.0 m straight in front of the first ticket machine on the unpaid side of that gate, facing its screen. The HUD offers 「券売機・ICチャージ (Y)」 and shows the fare ledger\'s IC balance (the game starts it with cash ¥5,000, IC ¥1,000). Y opens the machine: tickets to the 印旛本線 stops at the game\'s fares, IC top-up ¥500 / ¥1,000 / ¥2,000 / ¥5,000 from cash. Walking route: docs/qa/dev-spawn.md.',
    entry:{kind:'ride',line:'KS',stop:'KS01',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'face-machine',at:1}]},
  // p57: lift D's 2F door front up close (p56 QA walked past it from busta-2f; the 3F / 4F fronts were seen from busta-3f / -4f).
  {id:'busta-2f-lift-d',title:'バスタ新宿 2F エレベーターD 正面（近く）',shows:'Busta 2F deck, 2 m straight in front of the lift D door, facing it: two hairline stainless leaves with a dark seam, set back in a dark green-grey frame, the transom sign 「D エレベーター」, the floor indicator and the call plate. The HUD offers the lift up to 3F (F). Walking route from busta-2f: docs/qa/dev-spawn.md.',
    entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},
    steps:[{do:'enter-commerce'},{do:'stand',site:'takashimaya-deck',at:liftDFront,toward:pt(liftDFace.mid),offers:'busta-lift-d-2-3:out'}]},
  // p58: 銀座's 「出口 B10 →」 board (p57 moved it 14.4 m out from the 日比谷線 unpaid concourse, off the 日比谷線 gate sign;
  // QA did not see it in five views from ginza-free-h, where the B2 / passage doorway's door face stands across the line
  // to it). Out through the 日比谷線 gate as ginza-free-h's line would be (the map ride's admission: no fare is charged).
  {id:'ginza-b10-board',title:'銀座 日比谷線 改札外 「出口 B10 →」 案内板の正面',shows:'Ginza H: off a 日比谷線 train at H09, up to the 日比谷線 gate on B1 (as ginza-free-h), out through it (tap), then on the unpaid side 3 m straight in front of the hanging exit board 「出口 B10 →」 / 「Exit B10 →」 at the start of the exit B10 corridor, facing it (looking up at it: it hangs 2.55 m over the floor). The ready note gives the board\'s text. Walking route: docs/qa/dev-spawn.md.',
    entry:{kind:'ride',line:'H',stop:'H09',dir:1},steps:[{do:'alight',near:'stair'},{do:'tap-out'},{do:'face-exit-board',exit:'B10',at:3}]},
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
