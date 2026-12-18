import {lineName,tr} from '../i18n.ts'
import type {RailWorld} from '../scene/world.ts'
import {shibuyaTargets,shibuyaExits,type ShibuyaTarget} from './plan.ts'
import {shibuyaFaceTowards} from './names.ts'
import {otherExit} from './trip.ts'
export const shibuyaControls='<label id="shibuya-select" hidden><span></span><select name="shibuya-target"></select></label><button data-act="shibuya-start" hidden></button>'
export const targetValue=(t:ShibuyaTarget)=>t.kind==='face'?t.face+':'+t.code+':'+t.dir:'exit:'+t.exit
export function parseTarget(v:string):ShibuyaTarget|undefined{
  const [a,b,c]=v.split(':')
  if(a==='exit')return shibuyaExits.some(e=>e.id===b)?{kind:'exit',exit:b as 'A8'|'A6b'}:undefined
  if(!b||!c)return
  return {kind:'face',face:a as 'B3E',code:b,dir:Number(c)===1?1:-1}
}
const title=(t:ShibuyaTarget)=>{
  if(t.kind==='face')return lineName(t.code)+' · '+tr(shibuyaFaceTowards(t.face)+'方面','for '+shibuyaFaceTowards(t.face,true),shibuyaFaceTowards(t.face)+'方向')+' · '+t.face.slice(0,2)
  const e=shibuyaExits.find(x=>x.id===t.exit)!
  return tr('出口 ','Exit ','出口 ')+e.id+' · '+tr(e.place,e.placeEn,e.place)+tr('（'+e.gate+'経由）',' (via '+e.gateEn+')','（經'+e.gate+'）')
}
/** HUD for the Shibuya routes. Returns true while a route has the screen. */
export function showShibuya(el:HTMLElement,w:RailWorld){
  const sel=el.querySelector<HTMLLabelElement>('#shibuya-select'),start=el.querySelector<HTMLButtonElement>('[data-act=shibuya-start]')
  if(!sel||!start)return false
  start.hidden=sel.hidden=true
  const face=w.shibuyaFace;if(!face||!w.walker)return false
  const trip=w.shibuya,btn=(id:string)=>el.querySelector<HTMLButtonElement>('[data-act=access-'+id+']')!
  const label=(id:string,text:string)=>{const node=el.querySelector(id)!;if(node.textContent!==text)node.textContent=text}
  if(trip){
    for(const b of el.querySelectorAll<HTMLElement>('[data-act]'))b.hidden=true
    el.dataset.zone='shibuya-route'
    const tap=btn('tap'),link=btn('link');link.disabled=false
    if(trip.phase==='street'){
      const s=trip.street!,to=s.to
      label('#foot-zone','渋谷 '+s.from+' → '+to+' · '+tr('地上（改札外）','Street level · outside gates','地面（非付費區）'))
      label('#foot-directions',(s.walk.atEnd?to+tr(' 到着・F で駅へ降りる',' reached · F to go down into the station',' 已抵達・按 F 下樓進站'):tr('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧')+' · '+Math.round(s.walk.distance)+' / '+Math.round(s.walk.length)+' m')+' · © OpenStreetMap contributors · ODbL · DEM: GSI')
      link.hidden=!s.walk.atStart&&!s.walk.atEnd;link.textContent=s.walk.atEnd?tr('駅へ降りる（F）','Go down (F)','下樓進站 (F)'):tr('出口へ戻る（F）','Back down (F)','返回出口 (F)')
      return true
    }
    const walk=trip.walk as import('./plan.ts').ShibuyaWalk
    const dest=trip.phase==='return'?tr('元のホームへ','back to your platform','回到原月台'):title(trip.target)
    label('#foot-zone','渋谷 · '+walk.floor+' · '+(walk.paid?tr('改札内','Inside gates','付費區'):tr('改札外','Outside gates','非付費區'))+' → '+dest)
    const m=Math.round(walk.distance)+' / '+Math.round(walk.length)+' m'
    const arrived=walk.end&&(trip.phase==='return'?walk.paid:trip.target.kind==='face'?walk.paid:!walk.paid)
    const waiting=walk.end&&trip.phase==='inside'&&trip.target.kind==='exit'&&!trip.streetReady
    label('#foot-directions',m+' · '+(waiting?tr('地上の地図を読み込み中','Loading the street','載入地面地圖中'):arrived?(trip.phase==='inside'&&trip.target.kind==='exit'?tr('地上へ：F で '+otherExit(trip.target.exit)+' まで歩く','Street level: F to walk to '+otherExit(trip.target.exit),'到地面：按 F 走到 '+otherExit(trip.target.exit)):tr('到着：F でホームへ','Arrived: F to join platform','已抵達：按 F 走上月台')):walk.atReader!==undefined?tr('IC タッチ（E）して通過','Tap IC (E), then walk through','按 E 刷卡，再步行通過'):tr('W/S 歩行・A/D 見回す','W/S walk · A/D look','W/S 步行、A/D 環顧'))+' · © OpenStreetMap')
    tap.hidden=walk.atReader===undefined;tap.textContent=tr('IC タッチ（E）','Tap IC (E)','刷卡 (E)')
    link.hidden=!(arrived&&!waiting)&&walk.distance>.05
    link.textContent=arrived?(trip.phase==='inside'&&trip.target.kind==='exit'?tr('地上を歩く（F）','Walk the street (F)','走上街道 (F)'):tr('ホームへ（F）','Join platform (F)','走上月台 (F)')):tr('戻る（F）','Back (F)','返回 (F)')
    return true
  }
  const visible=!w.walker.upper&&w.walker.paid&&w.onPlatform
  if(!visible)return false
  sel.hidden=start.hidden=false
  const list=sel.querySelector('select')!,key=face+':'+document.documentElement.lang
  if(list.dataset.source!==key){
    sel.querySelector('span')!.textContent=tr('渋谷 経路 ','Shibuya route ','澀谷 路線 ')
    list.replaceChildren(...shibuyaTargets(face).map(t=>new Option(title(t),targetValue(t))));list.dataset.source=key
  }
  const delta=w.shibuyaOffset
  start.disabled=Math.abs(delta)>2.1
  start.textContent=start.disabled?tr('乗換・出口通路','Transfer / exit walk','轉乘・出口通道')+' '+(delta>0?'↑':'↓')+' '+Math.round(Math.abs(delta))+' m':tr('通路へ（F）','Walk route (F)','走通道 (F)')
  return false
}
