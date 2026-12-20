import {complexPaidNode} from './complex.ts'
import {isEnglish,lineName,tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {targetValue,type ComplexTarget} from './complex-trip.ts'
import {unverified,type Complex} from './complex.ts'

export const complexControls='<label id="complex-select" hidden><span></span><select name="complex-target"></select></label><button data-act="complex-start" hidden></button>'
const exitTitle=(c:Complex,key:string)=>{
  const e=c.exit(key)!,where=e.connects==='street'?'':' → '+(e.detail??{building:tr('建物','building','建築物'),underground_mall:tr('地下街','underground mall','地下街'),station_concourse:tr('他駅の通路','station concourse','車站通道'),pedestrian_deck:tr('ペデストリアンデッキ','pedestrian deck','人行天橋'),other:tr('その他の施設','other facility','其他設施')}[e.connects]??'')
  return tr('出口 ','Exit ','出口 ')+e.label+where+(e.source==='atlas'?tr('（OSM）',' (OSM)','（OSM）'):e.confidence==='low'?tr('（要確認）',' (unverified)','（待確認）'):'')
}
const faceTitle=(c:Complex,id:string)=>{
  const f=c.face(id)!
  // 山手線: both directions end at 東京. Numbers rise 東京→神田→秋葉原, which is 内回り (counter-clockwise).
  if(f.loop)return lineName(f.code)+' · '+(f.heading>0?tr('内回り','inner loop (anticlockwise)','內回り'):tr('外回り','outer loop (clockwise)','外回り'))
  return lineName(f.code)+' · '+tr(f.towards+'方面','for '+f.towards,f.towards+'方向')
}
const linkNote=(c:Complex,from:string,to:string,detail=true)=>{
  const l=c.linkFor(from,to)
  if(!l)return tr('乗換経路は模式（改札外経由）','schematic transfer, via the unpaid concourse','轉乘路線為示意（經非付費區）')
  const unsure=unverified(l)
  return (l.paid?tr('改札内乗換','inside the gates','付費區內轉乘'):tr('改札外乗換','via the unpaid concourse','經非付費區轉乘'))+(l.schematic?tr('・模式','· schematic','・示意'):'')+(unsure?tr('・要確認','· unverified','・待確認'):'')+(detail&&l.summary&&isEnglish()?' · '+l.summary:'')
}
/** HUD for generic exits and transfers. Returns true while a walk has the screen. */
export function showComplex(el:HTMLElement,w:RailWorld){
  const sel=el.querySelector<HTMLLabelElement>('#complex-select'),start=el.querySelector<HTMLButtonElement>('[data-act=complex-start]')
  if(!sel||!start)return false
  start.hidden=sel.hidden=true
  const ctl=w.complexes,c=ctl.complex,walker=w.walker,trip=ctl.trip
  if(!c||!walker)return false
  const label=(id:string,text:string)=>{const node=el.querySelector(id)!;if(node.textContent!==text)node.textContent=text}
  const btn=(id:string)=>el.querySelector<HTMLButtonElement>('[data-act=access-'+id+']')!
  const station=c.plan.station
  if(trip){
    for(const b of el.querySelectorAll<HTMLElement>('[data-act]'))b.hidden=true
    el.dataset.zone='complex-route'
    const tap=btn('tap'),link=btn('link');link.disabled=false
    if(trip.phase==='street'){
      const s=trip.street!,m=s.model,to=m.target?.exit.label
      label('#foot-zone',station+' '+m.exit.label+(to?' → '+to:'')+' · '+tr('地上（改札外）','Street level · outside gates','地面（非付費區）'))
      const data=m.data==='urban'?'© OpenStreetMap contributors · ODbL':m.data==='basemap'?'© OpenStreetMap contributors · ODbL · '+tr('簡略地図（建物なし）','simplified map, no buildings','簡化地圖（無建築）'):tr('この付近は歩道データなし','no mapped footways here','此處無步道資料')
      const house=m.house.kind==='none'?' · '+tr('出口構造物なし：','no headhouse: ','無出口建物：')+m.house.reason:''
      label('#foot-directions',(s.walk.atEnd?(to?to+tr(' に到着・F で駅へ降りる',' reached · F to go down into the station',' 已抵達・按 F 下樓進站'):tr('地図の歩行範囲の終点','End of the mapped walk','地圖步行範圍終點')):tr('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧')+' · '+Math.round(s.walk.distance)+' / '+Math.round(s.walk.length)+' m')+' · '+data+' · DEM: GSI'+house)
      link.hidden=!s.walk.atStart&&!(s.walk.atEnd&&to);link.textContent=s.walk.atEnd&&to?tr('駅へ降りる（F）','Go down (F)','下樓進站 (F)'):tr('出口へ戻る（F）','Back down (F)','返回出口 (F)')
      return true
    }
    const walk=trip.walk as import('./complex.ts').ComplexWalk
    const dest=trip.phase==='return'?tr('元の場所へ','back where you started','回到原處'):trip.target.kind==='face'?faceTitle(c,trip.target.face):exitTitle(c,trip.target.exit)
    label('#foot-zone',station+' · '+walk.floor+' · '+(walk.paid?tr('改札内','Inside gates','付費區'):tr('改札外','Outside gates','非付費區'))+' → '+dest)
    const m=Math.round(walk.distance)+' / '+Math.round(walk.length)+' m'
    const goal=trip.phase==='return'?walk.paid===complexPaidNode(trip.origin):trip.target.kind==='face'?walk.paid:!walk.paid
    const arrived=walk.end&&goal
    const exitEnd=trip.phase==='inside'&&trip.target.kind==='exit'
    const waiting=walk.end&&exitEnd&&!trip.sealed&&!trip.streetReady
    const sealed=walk.end&&exitEnd&&trip.sealed
    const note=trip.target.kind==='face'&&trip.phase==='inside'?' · '+linkNote(c,ctl.face!,trip.target.face):tr(' · 通路は模式・出口位置は実測',' · corridors schematic, exit position mapped',' · 通道為示意・出口位置為實測')
    label('#foot-directions',m+' · '+(sealed?tr('この出口は「','This exit leads into ','此出口通往「')+(trip.exit!.detail??trip.exit!.connects)+tr('」に通じています（内部は未実装）。S で戻る','; inside not modelled. Walk back with S','」（內部未實作）。按 S 返回')
      :waiting?tr('地上の地図を読み込み中','Loading the street','載入地面地圖中')
      :arrived?(exitEnd?tr('地上へ（F）','Street level (F)','到地面 (F)'):trip.phase==='return'?tr('到着：F で戻る','Arrived: F to continue','已抵達：按 F 繼續'):tr('到着：F でホームへ','Arrived: F to join platform','已抵達：按 F 走上月台'))
      :walk.atReader!==undefined?tr('IC タッチ（X）して通過','Tap IC (X), then walk through','按 X 刷卡，再步行通過'):tr('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧'))+note)
    tap.hidden=walk.atReader===undefined;tap.textContent=tr('IC タッチ（X）','Tap IC (X)','刷卡 (X)')
    link.hidden=!(arrived&&!waiting&&!sealed)&&walk.distance>.05
    link.textContent=arrived&&!sealed?(exitEnd?tr('地上を歩く（F）','Walk the street (F)','走上街道 (F)'):trip.phase==='return'?tr('戻る（F）','Continue (F)','繼續 (F)'):tr('ホームへ（F）','Join platform (F)','走上月台 (F)')):tr('戻る（F）','Back (F)','返回 (F)')
    return true
  }
  const exits=ctl.canExit(walker),transfers=ctl.canTransfer(walker)&&w.onPlatform
  if(!exits&&!transfers)return false
  sel.hidden=start.hidden=false
  const list=sel.querySelector('select')!,kind=exits?'exit':'face',key=station+':'+kind+':'+ctl.face+':'+document.documentElement.lang
  if(list.dataset.source!==key){
    sel.querySelector('span')!.textContent=exits?tr('出口 ','Exit ','出口 '):tr('乗換 ','Transfer ','轉乘 ')
    const targets:ComplexTarget[]=exits?ctl.exits().map(e=>({kind:'exit',exit:e.key})):ctl.transfers().map(f=>({kind:'face',face:f.id}))
    list.replaceChildren(...targets.map(t=>new Option(t.kind==='exit'?exitTitle(c,t.exit):faceTitle(c,t.face)+' · '+linkNote(c,ctl.face!,t.face,station!=='武蔵小杉'),targetValue(t))));list.dataset.source=key
  }
  if(exits){start.disabled=false;start.textContent=tr('出口へ歩く（F）','Walk to exit (F)','走向出口 (F)')}
  else{
    const delta=ctl.startD(walker)-walker.d
    start.disabled=!ctl.nearTransfer(walker)
    start.textContent=start.disabled?tr('乗換通路','Transfer walk','轉乘通道')+' '+(delta>0?'↑':'↓')+' '+Math.round(Math.abs(delta))+' m':tr('乗換へ（F）','Walk transfer (F)','走轉乘通道 (F)')
  }
  return false
}
