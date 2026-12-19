/**
 * Station body finishes: walls, columns, ceiling, lighting and sign backing, chosen per
 * station platform face (name/code) with an operator-group fallback. Pure data, no three.js.
 *
 * Every platform resolves to one of the five operator-group palettes below, or to a
 * hand-tuned profile for the three example complexes (銀座, 新橋, 渋谷). All surface keys
 * are the existing original procedural finishes in src/scene/station-surfaces.ts; the
 * colours are artistic approximations, not sampled operator specifications, and no
 * operator logo or official artwork is implied. See docs/stations/station-finishes.md.
 */
import type {StationSurfaceKey} from '../scene/station-surfaces.ts'
import {jrCodes,tokyuCodes,toeiCodes} from '../identity.ts'
import {privateRail} from '../private-rail/catalog.ts'
import {baseCode} from '../through.ts'

export type OperatorGroup='metro'|'toei'|'jr'|'tokyu'|'private'
/** Cladding drawn around the unchanged structural column (collision bounds stay the same). */
export type ColumnForm='tiled-square'|'clad-square'|'steel-square'|'fluted-round'|'smooth-round'|'steel-round'
/** slats: longitudinal strips; grid: strips plus cross ribs; louvre: dense deep fins;
 * coffer: square cross beams; lattice: diagonal ribs forming triangles; deck: sparse purlins;
 * plain: a smooth shell, no applied members. */
export type CeilingPattern='slats'|'grid'|'louvre'|'coffer'|'lattice'|'deck'|'plain'

export interface FinishProfile{
  readonly id:string
  readonly scope:'station'|'group'
  readonly group:OperatorGroup
  /** Operator key inside the group: 'metro', 'toei', 'jr', 'tokyu' or a private-rail route code. */
  readonly operator:string
  readonly wall:{readonly key:StationSurfaceKey;readonly tint:number;readonly scale:number
    /** Lower plinth in another finish, up to `height` above the platform floor. */
    readonly dado?:{readonly key:StationSurfaceKey;readonly tint:number;readonly height:number}}
  readonly column:{readonly key:StationSurfaceKey;readonly tint:number;readonly form:ColumnForm;readonly foot:number;readonly joint:number}
  readonly ceiling:{readonly key:StationSurfaceKey;readonly tint:number;readonly pattern:CeilingPattern;readonly pitch:number;readonly member:number}
  /** Fixtures stay the existing emissive lamp boxes: only colour, spacing and length change. */
  readonly light:{readonly kelvin:number;readonly tint:number;readonly spacing:number;readonly length:number;readonly intensity:number;readonly wash:number}
  readonly sign:{readonly backing:number;readonly frame:number}
  readonly note:string
}

type Spec=Omit<FinishProfile,'id'|'scope'|'group'|'operator'|'light'>&{
  light:Omit<FinishProfile['light'],'tint'>&{tint?:number}
}

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
const rgb=(c:number)=>[c>>16&255,c>>8&255,c&255] as const
const pack=(r:number,g:number,b:number)=>(Math.round(clamp(r,0,255))<<16)|(Math.round(clamp(g,0,255))<<8)|Math.round(clamp(b,0,255))
export const mixColor=(a:number,b:number,k:number)=>{
  const [r,g,bl]=rgb(a),[r2,g2,b2]=rgb(b)
  return pack(r+(r2-r)*k,g+(g2-g)*k,bl+(b2-bl)*k)
}
/** Surface colour under a lamp tint: multiply by the tint, `wash` of the way. */
export const litColor=(c:number,lamp:number,wash:number)=>{
  const [r,g,b]=rgb(c),[lr,lg,lb]=rgb(mixColor(0xffffff,lamp,wash))
  return pack(r*lr/255,g*lg/255,b*lb/255)
}
/** Approximate black-body colour of a lamp (Tanner Helland fit), softened 35% toward white
 * because the lamp material already renders above 1.0. Deterministic integer output. */
export function kelvinTint(kelvin:number){
  const t=clamp(kelvin,1500,12000)/100
  const r=t<=66?255:329.698727446*Math.pow(t-60,-.1332047592)
  const g=t<=66?99.4708025861*Math.log(t)-161.1195681661:288.1221695283*Math.pow(t-60,-.0755148492)
  const b=t>=66?255:t<=19?0:138.5177312231*Math.log(t-10)-305.0447927307
  return mixColor(pack(r,g,b),0xffffff,.35)
}

/** Operator group of a platform from its own station code prefix (G09, TQ01, IN01...),
 * so a through route (FT, ZD...) still gets the owner of the platform it calls at. */
export function operatorOf(code:string,line?:string):{group:OperatorGroup,operator:string}{
  const prefix=/^[A-Za-z]+/.exec(code)?.[0]
  const key=prefix==='Mb'?'M':prefix&&(Object.hasOwn(privateRail,prefix)||jrCodes.includes(prefix)||tokyuCodes.includes(prefix)||toeiCodes.includes(prefix)||/^[GMHTCYZNF]$/.test(prefix))?prefix:baseCode(line??prefix??'G')
  if(Object.hasOwn(privateRail,key))return {group:'private',operator:key}
  if(toeiCodes.includes(key))return {group:'toei',operator:'toei'}
  if(jrCodes.includes(key))return {group:'jr',operator:'jr'}
  if(tokyuCodes.includes(key))return {group:'tokyu',operator:'tokyu'}
  return {group:'metro',operator:'metro'}
}

const groups:Record<OperatorGroup,Spec>={
  metro:{
    wall:{key:'sf-glazed-tile',tint:0xf6f3ea,scale:1,dado:{key:'sf-granite',tint:0x8c8b86,height:.86}},
    column:{key:'sf-glazed-tile',tint:0xefebe2,form:'tiled-square',foot:0x505962,joint:0x9a9890},
    ceiling:{key:'sf-perforated-panel',tint:0xd8dbd7,pattern:'slats',pitch:.6,member:0x8e9497},
    light:{kelvin:4200,spacing:2.8,length:2.46,intensity:1,wash:.16},
    sign:{backing:0x2f363d,frame:0x8d979b},
    note:'Warm-white offset enamel tile, dark stone plinth, tiled square columns, perforated slatted ceiling, neutral 4200 K lines.'
  },
  toei:{
    wall:{key:'sf-mosaic',tint:0xe8eef0,scale:.8,dado:{key:'sf-terrazzo',tint:0x9fa3a3,height:.62}},
    column:{key:'sf-brushed-steel',tint:0xc9cfd3,form:'steel-round',foot:0x4a5560,joint:0x7d8890},
    ceiling:{key:'sf-perforated-panel',tint:0xe3e6e7,pattern:'grid',pitch:1.2,member:0xa4abb0},
    light:{kelvin:5000,spacing:3.2,length:2.9,intensity:1,wash:.14},
    sign:{backing:0x263346,frame:0x9aa4ad},
    note:'Cool small-square mosaic over a grey terrazzo plinth, round brushed-steel columns, gridded ceiling, cooler 5000 K fixtures at a wider pitch.'
  },
  jr:{
    wall:{key:'sf-cast-concrete',tint:0xd9d9d2,scale:1.4},
    column:{key:'sf-cast-concrete',tint:0xcfd2cc,form:'clad-square',foot:0x5a625e,joint:0x8d938f},
    ceiling:{key:'sf-roof-sheet',tint:0xc6c9c3,pattern:'deck',pitch:2.8,member:0x7a7e79},
    light:{kelvin:5600,spacing:3.6,length:2.4,intensity:.95,wash:.1},
    sign:{backing:0x2b3436,frame:0x7d8784},
    note:'Fair-faced concrete parapets and cladding, corrugated canopy underside on sparse purlins, daylight 5600 K fixtures spaced 3.6 m.'
  },
  tokyu:{
    wall:{key:'sf-ribbed-metal',tint:0xf1efe8,scale:1.2,dado:{key:'sf-terrazzo',tint:0x6f6a64,height:.5}},
    column:{key:'sf-ribbed-metal',tint:0xe2e1dc,form:'fluted-round',foot:0x3d3a37,joint:0x8c877f},
    ceiling:{key:'sf-brushed-steel',tint:0xcfd0cc,pattern:'louvre',pitch:.3,member:0x9c9a94},
    light:{kelvin:3600,spacing:2.4,length:2.2,intensity:1.02,wash:.2},
    sign:{backing:0x3a3532,frame:0x9c958c},
    note:'Horizontal ribbed metal wall panels on a dark terrazzo skirting, fluted round columns, dense metal louvre ceiling, warmer 3600 K light at a closer pitch.'
  },
  private:{
    wall:{key:'sf-granite',tint:0xe8e4dc,scale:1.2,dado:{key:'sf-granite',tint:0x7c7a74,height:.9}},
    column:{key:'sf-terrazzo',tint:0xe4ded3,form:'tiled-square',foot:0x4c4a46,joint:0x8f8a80},
    ceiling:{key:'sf-cast-concrete',tint:0xcfcac0,pattern:'coffer',pitch:1.8,member:0x9b958b},
    light:{kelvin:4000,spacing:3,length:2.6,intensity:1,wash:.15},
    sign:{backing:0x2a2d30,frame:0x8a8f92},
    note:'Pale speckled stone slabs, terrazzo-tiled columns, coffered concrete ceiling, 4000 K lines; each private operator adds a faint accent from its route colour.'
  }
}

// Hand-tuned example complexes. Shared platforms share one profile: Shibuya Z01/DT01 is one
// Tokyu-managed platform pair, and F16/TQ01 is the one through platform of Fukutoshin/Toyoko.
const ginzaG09:Spec={
  wall:{key:'sf-ginza-facet',tint:0x3a3c3f,scale:1},
  column:{key:'sf-ginza-facet',tint:0x5a5c5e,form:'clad-square',foot:0x2c2d2f,joint:0x18191a},
  ceiling:{key:'sf-ginza-facet',tint:0x2c2c31,pattern:'slats',pitch:1.44,member:0x202026},
  light:{kelvin:4300,tint:0xffebcf,spacing:2.8,length:2.79,intensity:1,wash:.12},
  sign:{backing:0x44494d,frame:0x5e6165},
  note:'Keeps the reviewed charcoal wall, street prints and jade-lit columns; the charcoal becomes dark satin aluminium and the ceiling dark slats under warm lines (the radial gate motif runs lengthwise).'
}
const ginzaM16:Spec={
  wall:{key:'sf-glazed-tile',tint:0xfbf8f2,scale:.8,dado:{key:'sf-granite',tint:0x6c5f5c,height:.86}},
  column:{key:'sf-brushed-steel',tint:0xd8d6d2,form:'clad-square',foot:0x3c3434,joint:0x8c8580},
  ceiling:{key:'sf-ginza-facet',tint:0xe6e4e0,pattern:'lattice',pitch:2.4,member:0xb9b4ae},
  light:{kelvin:4000,spacing:2.8,length:2.6,intensity:1.02,wash:.14},
  sign:{backing:0x3b3536,frame:0xb0aca6},
  note:'Bright white tile over a warm dark plinth, satin aluminium lattice ceiling whose diagonal ribs repeat the triangular gate ceiling, brushed-steel column cladding.'
}
const ginzaH09:Spec={
  wall:{key:'sf-brushed-steel',tint:0xdfe3e7,scale:1},
  column:{key:'sf-brushed-steel',tint:0xc8ced6,form:'steel-round',foot:0x3a4450,joint:0x8a96a4},
  ceiling:{key:'sf-ginza-facet',tint:0xd5dae0,pattern:'coffer',pitch:1.25,member:0xa9b2bc},
  light:{kelvin:5000,spacing:2.5,length:2.3,intensity:1,wash:.12},
  sign:{backing:0x2c3540,frame:0xaab4bf},
  note:'Silver brushed stainless wall and round columns, square satin aluminium coffers echoing the square gate ceiling, cool 5000 K light.'
}
const shimbashiG08:Spec={
  wall:{key:'sf-glazed-tile',tint:0xf8eedb,scale:1,dado:{key:'sf-terracotta',tint:0xe2c0a8,height:1.36}},
  column:{key:'sf-terracotta',tint:0xd9b8a0,form:'tiled-square',foot:0x3f2d26,joint:0x6b5246},
  ceiling:{key:'sf-cast-concrete',tint:0xd8d0c2,pattern:'slats',pitch:.9,member:0x7f7466},
  light:{kelvin:3300,spacing:2.8,length:2.3,intensity:.98,wash:.22},
  sign:{backing:0x3a2a24,frame:0x8a7a6a},
  note:'A railway-heritage reading: running-bond red clay wainscot and brick-clad columns under cream glazed tile, warm 3300 K light. Interpretation, not a survey.'
}
const shimbashiA10:Spec={
  wall:{key:'sf-mosaic',tint:0xf3e9e9,scale:.7,dado:{key:'sf-granite',tint:0x9a9a96,height:.86}},
  column:{key:'sf-glazed-tile',tint:0xf0ece6,form:'clad-square',foot:0x463c40,joint:0xa29a9a},
  ceiling:{key:'sf-perforated-panel',tint:0xe0e2e0,pattern:'grid',pitch:1,member:0xa8a6a6},
  light:{kelvin:4600,spacing:3,length:2.7,intensity:1,wash:.14},
  sign:{backing:0x2a3242,frame:0x9aa4ad},
  note:'Toei mosaic with a faint rose cast, grey stone plinth, glazed-tile column cladding and a 1 m ceiling grid.'
}
const shimbashiJR:Spec={
  wall:{key:'sf-terracotta',tint:0xc89a80,scale:1},
  column:{key:'sf-brushed-steel',tint:0x8f9a96,form:'steel-square',foot:0x404846,joint:0x5c6663},
  ceiling:{key:'sf-roof-sheet',tint:0xc7cbc4,pattern:'deck',pitch:2.4,member:0x6f7672},
  light:{kelvin:5200,spacing:3.4,length:2.4,intensity:.96,wash:.1},
  sign:{backing:0x26302f,frame:0x76807d},
  note:'Elevated platforms: brick-faced parapets recall the red-brick viaduct below, painted steel posts and a corrugated canopy on 2.4 m purlins.'
}
const shimbashiJO:Spec={
  wall:{key:'sf-perforated-panel',tint:0xeef0ec,scale:1,dado:{key:'sf-granite',tint:0x83837e,height:.86}},
  column:{key:'sf-glazed-tile',tint:0xe9e6dc,form:'clad-square',foot:0x4a514f,joint:0x97968e},
  ceiling:{key:'sf-perforated-panel',tint:0xdcdfdc,pattern:'grid',pitch:1.5,member:0x9ca19e},
  light:{kelvin:4800,spacing:3.2,length:2.8,intensity:1,wash:.12},
  sign:{backing:0x2b3436,frame:0x88918e},
  note:'The deep Sobu/Yokosuka platform: pale perforated panels over a stone plinth, a 1.5 m ceiling grid, JR sign backing.'
}
// 渋谷: only the Ginza Line platform has a published finish (Tokyo Metro, 2019-10-28 press
// release on the relocated platform: M-shaped arch roof, no pillars on the platform, interior
// unified in white). The Den-en-toshi/Hanzomon (B3F) and Toyoko/Fukutoshin (B5F) platforms have
// no published material or colour description that was found, so they use deliberately plain,
// neutral finishes marked unverified rather than invented details. JR and Inokashira likewise.
// Sources and unknowns: docs/stations/shibuya-real.md.
const shibuyaG01:Spec={
  wall:{key:'sf-perforated-panel',tint:0xf4f6f6,scale:1},
  column:{key:'sf-perforated-panel',tint:0xf2f4f4,form:'smooth-round',foot:0xd8dcde,joint:0xe6e9ea},
  ceiling:{key:'sf-perforated-panel',tint:0xfbfcfb,pattern:'plain',pitch:2.8,member:0xf4f6f6},
  light:{kelvin:4000,spacing:2.8,length:2.46,intensity:1.02,wash:.12},
  sign:{backing:0x2c3236,frame:0xb7bec2},
  note:'Sourced: M-shaped arch roof over a pillar-free platform, interior unified in white (Tokyo Metro release 2019-10-28). Columns that the generic station body still draws are painted the same white. Panel texture and 4000 K lamp colour are not sourced.'
}
const shibuyaDTZ:Spec={
  wall:{key:'sf-cast-concrete',tint:0xe2e2de,scale:1.2},
  column:{key:'sf-cast-concrete',tint:0xdcdcd8,form:'clad-square',foot:0x4a4a48,joint:0xa8a8a4},
  ceiling:{key:'sf-cast-concrete',tint:0xe8e8e4,pattern:'plain',pitch:2.8,member:0xb8b8b4},
  light:{kelvin:4200,spacing:2.6,length:2.4,intensity:1,wash:.12},
  sign:{backing:0x2e3032,frame:0x9a9c9e},
  note:'Unverified: no published finish found for the B3F Den-en-toshi/Hanzomon island. Plain neutral grey placeholder (no invented panels, louvres or plinth). Z01 and DT01 share this one physical platform.'
}
const shibuyaFTQ:Spec={
  wall:{key:'sf-cast-concrete',tint:0xeeeeea,scale:1.6},
  column:{key:'sf-cast-concrete',tint:0xe8e8e4,form:'smooth-round',foot:0x55524d,joint:0xb7b4ae},
  ceiling:{key:'sf-cast-concrete',tint:0xf0f0ec,pattern:'plain',pitch:2.8,member:0xc9c6c0},
  light:{kelvin:4000,spacing:2.6,length:2.4,intensity:1.02,wash:.12},
  sign:{backing:0x2d2f31,frame:0xc9c7c2},
  note:'Unverified finish for the B5F Toyoko/Fukutoshin platforms (Tadao Ando design with the egg-shaped atrium from B5F to the B3F concourse is sourced; its materials and colours are not). Plain light neutral placeholder. F16 and TQ01 share this one physical platform.'
}
const shibuyaJR:Spec={
  wall:{key:'sf-cast-concrete',tint:0xdcdcd6,scale:1.2},
  column:{key:'sf-brushed-steel',tint:0xa5adab,form:'steel-square',foot:0x3f4745,joint:0x707a78},
  ceiling:{key:'sf-perforated-panel',tint:0xe2e4e2,pattern:'slats',pitch:1.2,member:0x8f9693},
  light:{kelvin:5000,spacing:3,length:2.6,intensity:1,wash:.1},
  sign:{backing:0x29322f,frame:0x7f8986},
  note:'Unverified: JR platform finish not researched; plain concrete, square steel posts and a panel soffit are a placeholder.'
}
const shibuyaIN:Spec={
  wall:{key:'sf-terrazzo',tint:0xe6e0d6,scale:1},
  column:{key:'sf-brushed-steel',tint:0xbfc3c4,form:'clad-square',foot:0x3e4446,joint:0x868c8e},
  ceiling:{key:'sf-perforated-panel',tint:0xdedcd6,pattern:'coffer',pitch:1.5,member:0x9a978f},
  light:{kelvin:4200,spacing:2.8,length:2.5,intensity:1,wash:.14},
  sign:{backing:0x24393a,frame:0x8a9496},
  note:'Unverified: Inokashira terminal finish not researched; terrazzo, steel-clad columns and a coffered ceiling are a placeholder.'
}
const stations:Record<string,[string,Spec]>={
  '銀座/G09':['ginza-g09',ginzaG09],'銀座/M16':['ginza-m16',ginzaM16],'銀座/H09':['ginza-h09',ginzaH09],
  '新橋/G08':['shimbashi-g08',shimbashiG08],'新橋/A10':['shimbashi-a10',shimbashiA10],
  '新橋/J29':['shimbashi-jr',shimbashiJR],'新橋/JK24':['shimbashi-jr',shimbashiJR],'新橋/JT02':['shimbashi-jr',shimbashiJR],
  '新橋/JO18':['shimbashi-jo',shimbashiJO],
  '渋谷/G01':['shibuya-g01',shibuyaG01],
  '渋谷/Z01':['shibuya-dt-z',shibuyaDTZ],'渋谷/DT01':['shibuya-dt-z',shibuyaDTZ],
  '渋谷/F16':['shibuya-f-tq',shibuyaFTQ],'渋谷/TQ01':['shibuya-f-tq',shibuyaFTQ],
  '渋谷/J20':['shibuya-jr',shibuyaJR],'渋谷/JA10':['shibuya-jr',shibuyaJR],'渋谷/JS19':['shibuya-jr',shibuyaJR],
  '渋谷/IN01':['shibuya-in',shibuyaIN]
}
/** Station names with a hand-tuned profile on every platform face present in the data. */
export const detailedStations=['銀座','新橋','渋谷'] as const

function freeze<T extends object>(o:T):T{
  for(const v of Object.values(o))if(v&&typeof v==='object'&&!Object.isFrozen(v))freeze(v)
  return Object.freeze(o)
}
function build(id:string,scope:FinishProfile['scope'],group:OperatorGroup,operator:string,s:Spec):FinishProfile{
  const light={...s.light,tint:s.light.tint??kelvinTint(s.light.kelvin)}
  return freeze({id,scope,group,operator,wall:{...s.wall,...(s.wall.dado?{dado:{...s.wall.dado}}:{})},column:{...s.column},ceiling:{...s.ceiling},light,sign:{...s.sign},note:s.note})
}
/** A private operator keeps the group's materials with a faint accent from its route colour. */
function privateSpec(code:string):Spec{
  const accent=parseInt(privateRail[code].color.slice(1),16),g=groups.private
  return {...g,wall:{...g.wall,tint:mixColor(g.wall.tint,accent,.1)},
    column:{...g.column,joint:mixColor(g.column.joint,accent,.3)},
    sign:{...g.sign,backing:mixColor(g.sign.backing,accent,.22)}}
}
const cache=new Map<string,FinishProfile>()
/** The finish profile of one platform face. Deterministic; never returns undefined. */
export function stationFinish(stop:{name:string;code:string},line?:string):FinishProfile{
  const key=stop.name+'/'+stop.code+'/'+(line??'')
  let hit=cache.get(key)
  if(hit)return hit
  const own=stations[stop.name+'/'+stop.code],{group,operator}=operatorOf(stop.code,line)
  hit=own?build(own[0],'station',group,operator,own[1]):
    build(group==='private'?'group-private-'+operator.toLowerCase():'group-'+group,'group',group,operator,group==='private'?privateSpec(operator):groups[group])
  cache.set(key,hit)
  return hit
}
/** The five operator-group palettes, for documentation and tests. */
export const groupFinish=(group:OperatorGroup)=>build('group-'+group,'group',group,group,groups[group])
/** Every finish key a profile requests, for texture pre-upload. */
export const finishKeys=(p:FinishProfile)=>[...new Set([p.wall.key,p.wall.dado?.key,p.column.key,p.ceiling.key].filter((k):k is StationSurfaceKey=>!!k))]
