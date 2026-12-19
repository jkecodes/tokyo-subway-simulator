import {tr} from '../i18n.ts'
import {displayCode} from '../identity.ts'
import type {RailWorld} from '../scene/world.ts'
import {other,endpoints,gateG,gateH,type End,type Branch} from './walk.ts'
const station=(e:End)=>displayCode(e)+' '+tr(endpoints[e].name,e==='G07'?'Toranomon':'Toranomon Hills',e==='G07'?'虎之門':'虎之門之丘')
const side=(b:Branch)=>b==='atrium'?tr('ステーションアトリウム B2','Station Atrium B2','車站中庭 B2'):tr('B3出口・ビジネスタワー','Exit B3 · Business Tower','B3 出口・商業大樓')
export const toraControls='<label hidden id="tora-select"><select name="tora-direction" aria-label="Destination platform direction"></select></label><button data-act="tora-start" hidden></button>'
export function showTora(el:HTMLElement,w:RailWorld){
 const t=w.toranomon?.walk,orig=w.toraEnd,start=el.querySelector<HTMLButtonElement>('[data-act=tora-start]')!,sel=el.querySelector<HTMLElement>('#tora-select')!,picker=sel.querySelector('select')!
 sel.hidden=start.hidden=true
 if(!orig||!w.walker||w.walker.upper||!w.walker.paid)return false
 if(!t){start.hidden=false;const delta=w.toraOffset;start.disabled=Math.abs(delta)>2.1;start.textContent=station(other(orig))+' · '+(start.disabled?(delta>0?'↑':'↓')+Math.round(Math.abs(delta))+' m':tr('乗換通路へ (F)','Walk transfer (F)','步行轉乘 (F)'));return false}
 for(const b of el.querySelectorAll<HTMLElement>('[data-act]:not([data-act=fare-adjust])'))b.hidden=true
 const btn=(k:string)=>el.querySelector<HTMLButtonElement>('[data-act=access-'+k+']')!,tap=btn('tap'),link=btn('link')
 const zone=t.branch?side(t.branch):t.d<=gateG?'B1 · '+station('G07'):t.d>=gateH?'B2 · '+station('H06'):tr('地下歩行者通路','Underground public passage','地下公共步道')
 el.dataset.zone='toranomon-transfer';el.querySelector('#foot-zone')!.textContent=zone+' · '+(t.paid?tr('改札内','Inside gates','付費區'):tr('改札外','Outside gates','非付費區'))
 let hint=tr('W/S 歩行 · A/D 見回す','W/S walk · A/D look','W/S 行走 · A/D 環顧')
 if(t.branch)hint+=tr(' · Sで通路に戻る',' · S to return to passage',' · 按 S 原路返回通道')
 else if(t.reader!==undefined)hint=tr('IC タッチ後に通過 (E)','Tap IC (E), then walk through','按 E 刷卡後步行過閘')
 else if(t.platform&&t.platform!==orig)hint=tr('方面を選んでホームへ','Choose a direction, then enter the platform','選擇方向，步行至月台')
 el.querySelector('#foot-directions')!.textContent=hint+' · '+station(other(orig))+' · '+Math.round(t.branch?t.offset:Math.abs(t.d-(orig==='G07'?gateH:gateG)))+' m'
 tap.hidden=t.reader===undefined||!!t.branch;tap.textContent=tr('IC タッチ (E)','Tap IC (E)','刷卡 (E)')
 link.disabled=false;link.hidden=false
 if(t.branch){link.hidden=t.offset>.02;link.textContent=tr('連絡通路へ戻る (F)','Return to passage (F)','回到連通道 (F)')}
 else if(t.nearby)link.textContent=side(t.nearby)+' (F)'
 else if(t.platform===orig)link.textContent=tr('元のホームへ (F)','Back to original platform (F)','返回原月台 (F)')
 else if(t.platform){sel.hidden=false;const target=t.platform,key=target+document.documentElement.lang
   if(picker.dataset.for!==key){const labels=target==='G07'?[tr('浅草方面','For Asakusa','往淺草'),tr('渋谷方面','For Shibuya','往澀谷')]:[tr('北千住方面','For Kita-senju','往北千住'),tr('中目黒方面','For Naka-meguro','往中目黑')];picker.replaceChildren(...labels.map((v,i)=>new Option(v,i?'-1':'1')));picker.dataset.for=key}
   link.textContent=tr('ホームへ (F)','Join platform (F)','走上月台 (F)')
 }else link.hidden=true
 return true
}
