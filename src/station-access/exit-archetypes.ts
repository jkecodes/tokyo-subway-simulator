/** Street exit archetypes: pure, deterministic selection and dimensions only (no three.js).
 * These are original, generic Tokyo-style exit forms, not copies of any operator's standard
 * headhouse, and carry no operator marks. A station's choice is a stable function of its name,
 * line code and survey data, so reloading never reshuffles exits. */
import {jrCodes,toeiCodes,tokyuCodes} from '../identity.ts'
import type {ComplexSurvey,Entrance,XY} from './atlas.ts'

export const ARCHETYPES=['canopy','glass','building','kiosk','lift'] as const
export type ExitArchetype=typeof ARCHETYPES[number]
export type OperatorFamily='metro'|'toei'|'jr'|'private'

const metroCodes=['G','M','Mb','H','T','C','Y','Z','N','F']
export function operatorFamily(code:string):OperatorFamily{
  if(metroCodes.includes(code))return 'metro'
  if(toeiCodes.includes(code))return 'toei'
  if(jrCodes.includes(code))return 'jr'
  if(tokyuCodes.includes(code))return 'private'
  return 'private'
}

/** FNV-1a, stable across runtimes (no Math.random, no locale). */
export function hash(text:string){
  let h=0x811c9dc5
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)}
  return h>>>0
}

/** Dimensions in metres. clear = headroom above the housing floor at the mouth; side = wall
 * thickness incl. cladding; pad = extra lateral room each side of the stair lane; cover = how far
 * back over the descending stair the street housing reaches (horizontal run); front = covered
 * landing in front of the top step; apron = paved sidewalk margin around the housing. */
export type ArchetypeSpec={ja:string;en:string;clear:number;side:number;pad:number;cover:number;front:number;apron:number;apronFront:number;solid:boolean}
export const archetypeSpecs:Record<ExitArchetype,ArchetypeSpec>={
  // Low stone parapet, open sides under a cantilevered mono-pitch roof on slim posts.
  canopy:{ja:'上屋付き階段',en:'Covered stair on sidewalk',clear:2.75,side:.24,pad:.10,cover:5.6,front:1.6,apron:3.6,apronFront:4.2,solid:false},
  // Full-height glazed enclosure with a dark metal frame and glass roof.
  glass:{ja:'ガラス囲い',en:'Glazed enclosure',clear:2.65,side:.14,pad:.18,cover:5.2,front:1.9,apron:4.4,apronFront:5.0,solid:false},
  // Entrance cut into the ground floor of a building block above the stair.
  building:{ja:'ビル一体型',en:'Building-integrated entrance',clear:3.1,side:.35,pad:.30,cover:6.4,front:2.4,apron:3.2,apronFront:4.6,solid:true},
  // Small solid kiosk-like housing with tiled walls and a hipped roof.
  kiosk:{ja:'小屋型出入口',en:'Kiosk housing',clear:2.55,side:.26,pad:.08,cover:5.0,front:1.4,apron:3.0,apronFront:3.8,solid:true},
  // Enclosed stair housing with an attached glass lift tower.
  lift:{ja:'エレベーター併設',en:'Stair with lift tower',clear:2.7,side:.20,pad:.14,cover:5.4,front:1.8,apron:4.0,apronFront:4.8,solid:true}
}

/** Hand-picked forms for major stations, so they are recognisably different from their
 * neighbours. These are stylistic choices, not surveys of the real exits. */
const named:Record<string,ExitArchetype>={
  '銀座':'glass','新橋':'canopy','渋谷':'building','新宿':'lift','東京':'building',
  '表参道':'glass','上野':'kiosk','浅草':'kiosk','日本橋':'lift','大手町':'canopy','六本木':'glass'
}
/** Operator families lean towards different forms: weights per archetype in ARCHETYPES order. */
const familyWeights:Record<OperatorFamily,number[]>={
  metro:[3,2,2,2,1],toei:[2,1,2,3,2],jr:[1,1,3,1,2],private:[2,1,3,2,1]
}
function weighted(seed:number,weights:number[],avoid:ReadonlySet<ExitArchetype>){
  const options=ARCHETYPES.map((a,i)=>[a,avoid.has(a)?0:weights[i]] as const)
  const total=options.reduce((t,[,w])=>t+w,0)
  if(!total)return ARCHETYPES[seed%ARCHETYPES.length]
  let k=seed%total
  for(const [a,w] of options){if(k<w)return a;k-=w}
  return options.at(-1)![0]
}

const lineCache=new Map<string,ExitArchetype[]>()
/** Archetype of each stop's template exit along one line, in stop order. A stop never repeats
 * the previous stop's archetype, nor the next stop's named archetype. */
export function lineArchetypes(code:string,stops:readonly {name:string;code:string}[]):ExitArchetype[]{
  const key=code+':'+stops.map(s=>s.code).join(',')
  const cached=lineCache.get(key);if(cached)return cached
  const family=operatorFamily(code),out:ExitArchetype[]=[]
  for(let i=0;i<stops.length;i++){
    const s=stops[i],fixed=named[s.name]
    if(fixed){out.push(fixed);continue}
    const avoid=new Set<ExitArchetype>()
    if(i>0)avoid.add(out[i-1])
    const next=stops[i+1]&&named[stops[i+1].name];if(next)avoid.add(next)
    out.push(weighted(hash(s.name+'/'+s.code),familyWeights[family],avoid))
  }
  lineCache.set(key,out)
  return out
}
export function stationArchetype(code:string,stops:readonly {name:string;code:string}[],stop:{code:string}){
  const i=stops.findIndex(s=>s.code===stop.code)
  return i<0?weighted(hash(stop.code),familyWeights[operatorFamily(code)],new Set()):lineArchetypes(code,stops)[i]
}

/** Per surveyed street entrance. Lift-tagged entrances get a lift tower; the others mostly follow
 * the station's form with a deterministic minority of a second form, so one complex is not a
 * row of identical boxes either. */
export function entranceArchetype(station:string,base:ExitArchetype,e:Pick<Entrance,'node'|'lift'|'escalator'>):ExitArchetype{
  if(e.lift)return 'lift'
  const k=hash(station+'#'+e.node)
  if(k%5>1)return base==='lift'?'glass':base
  const alt:ExitArchetype[]=e.escalator?['glass','building']:['canopy','kiosk','glass']
  const pick=alt.filter(a=>a!==base)
  return pick[k%pick.length]
}

/** The surveyed exit nearest a point that carries an exit id. The template exit flight is
 * procedural; its street housing is labelled with this id, and in-station wayfinding should
 * use the same function so the numbers agree. Returns undefined when no exit has an id. */
export function primaryExit(survey:ComplexSurvey|undefined,at:XY):Entrance|undefined{
  let best:Entrance|undefined,dist=Infinity
  for(const e of survey?.exits??[]){
    if(!e.ref||e.lift)continue
    const r=Math.hypot(e.xy[0]-at[0],e.xy[1]-at[1])
    if(r<dist||(r===dist&&best&&e.node<best.node)){best=e;dist=r}
  }
  return best
}
/** Exit ids as printed: OSM sometimes stores "1;2" for a shared mouth. */
export const exitRef=(e?:Pick<Entrance,'ref'>)=>(e?.ref??'').split(';').map(s=>s.trim()).filter(Boolean).join('・')

export type ExitPalette={wall:number;trim:number;roof:number;floor:number;accent:number;plate:number;plateInk:number;glass:number;paving:number;kerb:number}
const base:Record<ExitArchetype,Omit<ExitPalette,'accent'>>={
  canopy:{wall:0x8d8b84,trim:0x434a50,roof:0xb9bec0,floor:0x7d7b76,plate:0x1f2a30,plateInk:0xffffff,glass:0xb7d3dc,paving:0x9e9a90,kerb:0x8a8a84},
  glass:{wall:0x2f3337,trim:0x23272b,roof:0x8fb2c0,floor:0x5f6163,plate:0x23272b,plateInk:0xffffff,glass:0xa9cdda,paving:0xb3aea4,kerb:0x93918a},
  building:{wall:0xc9c1b3,trim:0x5b5650,roof:0x6e6a64,floor:0xa49d92,plate:0xf2f0ea,plateInk:0x1c2226,glass:0x8fa9b6,paving:0xa8a294,kerb:0x8f8d86},
  kiosk:{wall:0xe6e2d6,trim:0x6b5d4c,roof:0x5d6a6f,floor:0x8e8579,plate:0xf7f5ee,plateInk:0x1d2327,glass:0xbcd6de,paving:0xa39b8c,kerb:0x8b877d},
  lift:{wall:0xd7dadb,trim:0x56606a,roof:0x7b858d,floor:0x86888a,plate:0x2c353d,plateInk:0xffffff,glass:0xb2d7e4,paving:0xaba69b,kerb:0x908e87}
}
/** Family tint keeps Toei/JR/private exits from sharing Metro's colours even with one form. */
const familyTint:Record<OperatorFamily,[number,number,number]>={metro:[1,1,1],toei:[.94,1.03,.98],jr:[1.02,1.01,.95],private:[1.05,.98,.93]}
function tinted(c:number,k:[number,number,number],j:number){
  const ch=(v:number,f:number)=>Math.max(0,Math.min(255,Math.round(v*f*j)))
  return ch(c>>16&255,k[0])<<16|ch(c>>8&255,k[1])<<8|ch(c&255,k[2])
}
/** Colours per archetype, operator family and station (a small stable ±4% variation). */
export function exitPalette(arch:ExitArchetype,family:OperatorFamily,station:string,lineColor:string|number):ExitPalette{
  const p=base[arch],k=familyTint[family],j=.96+(hash(station)%9)*.01
  const accent=typeof lineColor==='number'?lineColor:parseInt(lineColor.replace('#',''),16)||0x8a8a8a
  const out={accent} as ExitPalette
  for(const [key,value] of Object.entries(p) as [keyof typeof p,number][])
    out[key]=key==='plateInk'||key==='glass'?value:tinted(value,k,j)
  return out
}
