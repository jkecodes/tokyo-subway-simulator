import type {CommerceSite,CommerceEnd,Place} from '../commerce/registry.ts'
import {westPlaza as W} from './west-footprint.ts'
import {westGeometry} from '../shinjuku-west/geometry.ts'
import {tmgToWest} from '../shinjuku-west/frame.ts'
import {decorateWorks} from '../shinjuku-west/works.ts'
// Shinjuku west underground: 西口地下広場, 京王モール and the 京王新線口 concourse.
// SCHEMATIC: the outline joins anchors taken from the repo's OSM atlas (platform-end gates,
// street exits) and rail.json; widths, the single B1 level and the corridor lines are not
// surveyed. Topology per ja.wikipedia 新宿駅 / 新宿西口駅 (docs/stations/shinjuku-commerce/connections.md).
// Odakyu and Keio trains are not in the simulator: their gates are signed places, never boarding.
const a=W.anchors
type Localized={zh:string;gateEn:string;gateZh:string}
const end=(code:string,line:string,name:string,en:string,gate:string,point:number[],facing:number,l:Localized):CommerceEnd=>Object.assign({code,line,name,en,gate,point,facing},l)
const mark=(at:number[],ja:string,en:string,zh:string,kind:Place['kind']='junction'):Place=>Object.assign({at,ja,en,kind},{zh})
export const westSite:CommerceSite&{zh:string}={id:'shinjuku-west',title:'新宿駅西口地下広場',en:'Shinjuku West Underground Plaza',zh:'新宿站西口地下廣場',
 source:'https://ja.wikipedia.org/wiki/新宿駅',floor:W.floor,guide:W.spine,
 ends:[
  end('E01','E','新宿西口','Shinjuku-nishiguchi','大江戸線 改札',a.e01,Math.PI,{zh:'新宿西口',gateEn:'Oedo Line gate',gateZh:'大江戶線閘口'}),
  // Exit-only in this build: the Marunouchi platform's own concourse already enters Subnade.
  end('M08','M','新宿','Shinjuku','丸ノ内線 西改札',a.m8w,Math.PI/2,{zh:'新宿',gateEn:'Marunouchi Line west gate',gateZh:'丸之內線西側閘口'}),
  end('S01','S','新宿','Shinjuku','京王新線口改札',a.s01,-Math.PI/2,{zh:'新宿',gateEn:'Keio New Line gate (Shinjuku Line)',gateZh:'京王新線口閘口（新宿線）'}),
  end('E27','E','新宿','Shinjuku','大江戸線 改札B',a.e27,Math.PI/2,{zh:'新宿',gateEn:'Oedo Line gate B',gateZh:'大江戶線 B 閘口'}),
  // The JR gates are arrival ends like M08: the JR platform's own stair still starts the east walk (entrance() takes the first site),
  // the code only says which JR Shinjuku stop the arrival continues from. Gate rows are TMG `barrier=gate` lines (entrances.json).
  end('JC05','JC','新宿','Shinjuku','JR 西改札',a.jrw,Math.PI/2,{zh:'新宿',gateEn:'JR West gate',gateZh:'JR 西口閘口'}),
  end('J17','J','新宿','Shinjuku','JR 中央西改札（京王口）',a.jrcw,0,{zh:'新宿',gateEn:'JR Central West gate (Keio side)',gateZh:'JR 中央西口（京王口）閘口'})],
 points:[
  mark([-44,0],'新宿駅西口地下広場','West Underground Plaza','新宿站西口地下廣場','hall'),
  // 2026-12-19 works: the JR-side passage from the Marunouchi / Oedo side to the plaza centre is closed for the time
  // being; the temporary passage just west of it is the way through (see scripts/shinjuku-commerce/west-plaza.py).
  mark(W.temporary[2],'仮設通路（12月19日から）丸ノ内線・大江戸線方面','Temporary passage (from Dec 19) · Marunouchi / Oedo lines','臨時通道（12 月 19 日起）・往丸之內線、大江戶線'),
  mark([-30,-14],'工事中・JR側の通路は閉鎖（12月19日から）','Works · JR-side passage closed from Dec 19','施工中・JR 側通道自 12 月 19 日起封閉'),
  // p63: the game's names for the 小田急 and 京王 main lines (catalog.ts OH, KO), as every other gate sign.
  mark(a.odakyu,'西湘本線 西口地下改札','Seisho Main Line west underground gate · platform not walkable from here yet','西湘本線西口地下閘口（目前無法由此走到月台）','hall'),
  mark(a.keio,'府中本線 広場口改札（出場専用）','Fuchu Main Line plaza gate · exit only · platform not walkable from here yet','府中本線廣場口閘口（僅出站，目前無法由此走到月台）','hall'),
  mark([-31,190],'京王モール','Keio Mall · public passage','京王 Mall 公共通道','shop'),
  // Foot of the exit 3 stair up to Koshu-kaido (OSM way 687121728, TMG frame mapped by frame.ts); the stair, the
  // sidewalk and the Busta 2F deck continue as public links (src/shinjuku-west/index.ts).
  mark(tmgToWest(westGeometry.stairs[0]),'京王モール・3番出入口（甲州街道方面）','Keio Mall · Exit 3 stair to Koshu-kaido','京王 Mall・3 號出口（往甲州街道）','stairs'),
  // TMG records the Ace B1 shops, not an entrance: these mark where the Ace wings are, inside the plaza floor.
  mark(a['ace-s'],'小田急エース 南館 B1','Odakyu Ace · south wing B1 (TMG shop position)','小田急 Ace 南館 B1','shop'),
  mark(a['ace-n'],'小田急エース 北館 B1','Odakyu Ace · north wing B1 (TMG shop position)','小田急 Ace 北館 B1','shop'),
  mark(a['exit-9'],'出口9・8　西口バスのりば方面','Exits 9 / 8 · west bus terminal','9、8 號出口・西口巴士站','stairs'),
  mark(a['exit-B17'],'B16・B17　新宿西口駅方面','Exits B16 / B17 · toward Shinjuku-nishiguchi','B16、B17 號出口・往新宿西口站','stairs'),
  mark([-24,300],'京王新線口・都営線改札方面','Keio New Line / Toei gates','京王新線口・都營線閘口方向')],
 elevation:()=>0,
 // The works hoarding, 工事中 boards and 仮設通路 boards (src/shinjuku-west/works.ts).
 decorate:decorateWorks}
