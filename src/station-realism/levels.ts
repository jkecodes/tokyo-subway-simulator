// Sources: docs/stations/platform-realism.md. These are passenger-facing floor names,
// not an elevation above sea level and not a promise that an unmodelled segment is walkable.
export type LevelRow={level:string;ja:string;en:string;zh:string}
export type LevelProfile={platform:string;rows:readonly LevelRow[]}
const kanda:readonly LevelRow[]=[
 {level:'2F',ja:'鉄道ホーム 1–6',en:'Rail platforms 1–6',zh:'鐵路月台 1–6'},
 {level:'1F',ja:'鉄道改札・東西南北出口',en:'Rail gates and street exits',zh:'鐵路閘門、東西南北出口'},
 {level:'B1F',ja:'地下鉄連絡通路',en:'Metro passage to street / rail',zh:'地下鐵聯絡通道'},
 {level:'B2F',ja:'地下鉄ホーム 1・2／内神田方面改札',en:'Metro 1–2 / Uchikanda gate',zh:'地下鐵月台 1、2／內神田方向閘門'}]
const awaji:readonly LevelRow[]=[
 {level:'1F',ja:'地上出入口',en:'Street entrances',zh:'地面出入口'},
 {level:'B1F',ja:'淡路町ホーム・改札',en:'Awajicho platforms and gates',zh:'淡路町月台、閘門'},
 {level:'B2F',ja:'小川町連絡階／新御茶ノ水ホーム',en:'Ogawamachi passage / Shin-ochanomizu platforms',zh:'小川町聯絡層／新御茶之水月台'},
 {level:'B4F',ja:'小川町ホーム',en:'Ogawamachi platforms',zh:'小川町月台'}]
export function reviewedLevels(code:string):LevelProfile|undefined{
 if(['IK15','TM07','JK17'].includes(code))return {platform:code==='JK17'?'1F':'2F',rows:[
 {level:'2F',ja:'東急ホーム1〜4と改札 ／ JR中央改札',en:'Tokyu platforms 1–4 and gates / JR Central Gate',zh:'東急 1–4 號月台與閘門／JR 中央閘門'},
 {level:'1F',ja:'JRホーム・東口広場',en:'JR platforms / east entrance plaza',zh:'JR 月台／東口廣場'}]}
 if(code==='AP11')return {platform:'2F / 3F',rows:[
 {level:'3F',ja:'京急1–3番線',en:'Keikyu tracks 1–3',zh:'京急 1–3 號月台'},
 {level:'2F',ja:'京急4–6番線・西口デッキ',en:'Keikyu tracks 4–6 / west access deck',zh:'京急 4–6 號月台／西側行人天橋'},
 {level:'改札階',ja:'西口改札',en:'Fare-gate mezzanine',zh:'閘門夾層'},
 {level:'1F',ja:'地上広場',en:'Street-level plaza',zh:'地面廣場'}]}
 if(['J02','JK27','JC02','G13'].includes(code))return {platform:code==='G13'?'B2F':'2F',rows:kanda}
 const level=({M19:'B1F',C12:'B2F',S07:'B4F'} as Record<string,string>)[code]
 if(level)return {platform:level,rows:awaji}
}
