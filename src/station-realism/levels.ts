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
 if(code==='J29')return {platform:'2F',rows:[{level:'2F',ja:'山手線ホーム',en:'Yamanote platforms',zh:'山手線月台'},{level:'1F',ja:'出口・南北改札方面',en:'Street and north/south gates',zh:'地面及南北閘口'},{level:'B1F',ja:'汐留地下改札・公共地下歩道',en:'Shiodome underground gate / public passage',zh:'汐留地下閘口、公共地下步道'}]}
 if(code==='E19')return {platform:'B3F',rows:[{level:'B2F',ja:'新橋駅方面改札',en:'Shimbashi-side gate',zh:'新橋站方向閘口'},{level:'B3F',ja:'大江戸線ホーム',en:'Oedo line platforms',zh:'大江戶線月台'}]}
 if(code==='JE01')return {platform:'B4F',rows:[{level:'B1F',ja:'京葉線4番出口・フォーラム方面',en:'Exit 4 / Forum connection',zh:'4號出口、國際論壇方向'},{level:'B4F',ja:'京葉線ホーム',en:'Keiyo Line platforms',zh:'京葉線月台'}]}
 if(['J02','JK27','JC02','G13'].includes(code))return {platform:code==='G13'?'B2F':'2F',rows:kanda}
 const level=({M19:'B1F',C12:'B2F',S07:'B4F'} as Record<string,string>)[code]
 if(level)return {platform:level,rows:awaji}
}
