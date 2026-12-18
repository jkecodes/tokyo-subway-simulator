// Original procedural silhouettes and saloons, not scans. See docs/commuter-stock.md.
// Identifiers are the simulator's physical series (not the advertised service).
export interface StockBody {
  width:number; curve:number; rake:number
  /** Front mullions as fractions of the glazing width; no fictitious escape door on plain windscreens. */
  seams:[number,number]; gangway:boolean
  lamp:'high'|'paired'|'low'|'square'|'smile'
  paint:'belt'|'pixel'|'doors'|'smile'|'tram'|'heritage'
  saloon:'standard'|'glass'|'high-back'|'tram'
  windowRadius:number
}
function body(width:number,curve:number,rake:number,seams:[number,number],gangway:boolean,
              lamp:StockBody['lamp'],paint:StockBody['paint'],saloon:StockBody['saloon'],windowRadius:number):StockBody {
  return {width,curve,rake,seams,gangway,lamp,paint,saloon,windowRadius}
}
const bodies={
  e235:body(.947,.13,.04,[-.06,.992],false,'high','doors','glass',.083),
  e235sub:body(.947,.13,.04,[-.06,.992],false,'high','pixel','glass',.083),
  e233:body(.945,.155,.117,[-.11,.992],false,'high','belt','glass',.062),
  e233through:body(.948,.112,.082,[-.21,.35],true,'paired','belt','glass',.063),
  boso209:body(.936,.069,.030,[-.15,.992],false,'low','belt','standard',.041),
  e231:body(.95,.087,.074,[-.09,.992],false,'low','belt','standard',.047),
  e231wide:body(.956,.127,.12,[-.13,.992],false,'high','belt','standard',.05),
  e531:body(.925,.205,.174,[-.16,.32],true,'high','belt','standard',.062),
  e217:body(.94,.102,.142,[-.18,.31],true,'low','belt','standard',.051),
  e131:body(.925,.107,.064,[-.20,.31],true,'paired','pixel','glass',.080),
  tokyu5050:body(.93,.16,.083,[-.38,.26],true,'paired','belt','standard',.075),
  tokyu2020:body(.94,.242,.16,[-.36,.975],true,'smile','smile','high-back',.097),
  tokyu1000:body(.942,.075,.035,[-.30,.27],true,'low','heritage','standard',.045),
  y000:body(.93,.14,.063,[-.24,.28],true,'square','belt','standard',.059),
  tram:body(.984,.061,.198,[-.998,.998],false,'square','tram','tram',.032)
} satisfies Record<string,StockBody>
type Shape=keyof typeof bodies
const families:Record<string,Shape>={
  E235:'e235','E235-1000':'e235sub','E233-2000':'e233through','E233-0':'e233',
  'E233-1000':'e233','E233-3000':'e233','E233-5000':'e233','E233-6000':'e233','E233-7000':'e233','E233-8000':'e233',
  '209-2100':'boso209','E231-3000':'e231','E231-500':'e231wide','E231-0':'e231',E217:'e217',E531:'e531','E131-500':'e131','E131-80':'e131','E131-1000':'e131',
  '5050-4000':'tokyu5050','2020':'tokyu2020','3020':'tokyu2020','6020':'tokyu2020',
  '300':'tram','Y000':'y000'
}
export function stockBody(code:string,series:string):StockBody|undefined {
  // Ginza and Tokyu both use "1000"; only the latter two are our stainless commuter fleet.
  const family=(code==='IK'||code==='TM')&&series==='1000'?'tokyu1000':families[series]
  return family&&bodies[family]
}
export type Stripe=[number,number,number]
/** Fractional heights above floor in metres. Keep line logos in the central atlas. */
export function stockStripes(p:StockBody,base:number,accent:number):Stripe[] {
  switch(p.paint){
    case 'doors': return []
    case 'smile': return [[.49,.546,base]]
    case 'tram': return [[-.21,-.02,base],[.72,.772,base]]
    case 'heritage':return [[.39,.55,base],[.55,.63,accent]]
    default:return [[.305,.402,accent],[.402,.584,base]]
  }
}

/** Bodyside colours are independent of the map badge (e.g. Shonan-Shinjuku and Shin-Yokohama). */
const colours:Record<string,[number,number]>={
  JW:[0x2d5b9a,0xf0ba3d],JX:[0x2d5b9a,0xf0ba3d],JZ:[0x2d5b9a,0xf0ba3d],JY:[0xe1772e,0x729c54],
  JA:[0x168c73,0x168c73],JD:[0x168c73,0x168c73],JL:[0x00a28b,0x00a28b],
  JJ:[0x356a9e,0x356a9e],JO:[0x25518f,0xf2dcaa],JF:[0x25518f,0xf2dcaa],
  JS:[0xe68d32,0x267b50],JT:[0xe68d32,0x267b50],JU:[0xe68d32,0x267b50],JP:[0xe68d32,0x267b50],
  JM:[0xe67734,0x654c3e],JN:[0xf3bd30,0xe47f29],JH:[0x9dc645,0x39795c],
  JQ:[0x6bb9d4,0xe3c649],JG:[0x56aab8,0x39698b],
  DT:[0x259d79,0xeff3ed],OM:[0xeb7727,0xf4f0e6],MG:[0x3e93bd,0xf4f1ea],SH:[0x3e93bd,0xf4f1ea],
  TQ:[0xdb656e,0xacafb9],IK:[0x426646,0xc5b381],TM:[0xb9373e,0xb9373e],KD:[0xd9c963,0x88bfcb]
}
export function stockLivery(code:string,band:number,accent:number):readonly [number,number]{
  return colours[code]??[band,accent]
}
export const seatPitch=(series:string)=>series.startsWith('E131')?.460:.457
/** The tram has individual seats on one side, not full-length metro benches. */
export function tramSeatCenters(a:number,b:number):number[]{
  const n=Math.max(1,Math.floor((b-a)/.79))
  return Array.from({length:n},(_,i)=>a+(i+.5)*(b-a)/n)
}
