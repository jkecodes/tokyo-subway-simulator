import type {SaleContext} from '../shinkansen-stations/sales.ts'
import type {Course,Platform} from '../course.ts'
import type * as T from 'three'
import {coord} from '../scene/geometry.ts'
import {isEnglish,isTraditionalChinese,tr} from '../i18n.ts'
import type {Walker} from '../station-access/walker.ts'
import {createTicketMachineView} from '../ticket-machine/controls.ts'
import type {MachineKind,TicketLocale} from '../ticket-machine/types.ts'
import {facilitiesAt,makeFareAdapter,virtualWallet} from './adapter.ts'
export const ticketLanguage=():TicketLocale=>isEnglish()?'en':isTraditionalChinese()?'zh-Hant':'ja'
export const stationMachineLabel=(k:MachineKind)=>k==='local'?tr('券売機・ICチャージ','Tickets / IC top-up','自動售票機／IC 加值'):k==='reserved'?tr('指定席券売機','Reserved-seat machine','指定席售票機'):tr('みどりの窓口','Staffed ticket counter','綠色窗口（人工）')
export class TicketBank{
 private terminals:{kind:MachineKind;u:number;view:ReturnType<typeof createTicketMachineView>}[]=[]
 constructor(scene:T.Scene,course:Course,st:Platform,private w:Walker,ctx?:SaleContext){const loc=ticketLanguage(),s=w.stair;for(const [index,kind] of facilitiesAt(course.line,st.stop).entries()){
   const u=7.05+index*1.97,frame=course.frame(w.top+u),view=createTicketMachineView(kind,makeFareAdapter(virtualWallet,kind,course.line,st.stop,course.dir,ctx),loc)
   view.group.scale.setScalar(.82);view.group.position.copy(coord(frame,s.x-1.13,s.floor+s.rise+(s.rise<0?0:.36)));view.group.rotation.y=frame.yaw+Math.PI/2;scene.add(view.group)
   this.terminals.push({kind,u,view});w.machineObstacles.push({u,half:kind==='counter'?.72:.42})
 }}
 get nearest(){const w=this.w;if(!w.upper||w.paid||w.inPassage||w.lateral>.75)return;return this.terminals.find(t=>Math.abs(t.u-w.u)<.97)}
 private dialog?:HTMLDialogElement
 open(root:HTMLElement){const t=this.nearest;if(!t||this.dialog?.open)return false
   const d=this.dialog=document.createElement('dialog');d.setAttribute('aria-label',stationMachineLabel(t.kind));d.style.cssText='position:fixed;inset:0;margin:auto;width:min(94vw,38rem);max-height:94dvh;overflow:auto;padding:8px;background:#152e28;color:white;border:1px solid #64847b;border-radius:14px;z-index:9999'
   const done=document.createElement('button');done.type='button';done.textContent=tr('窓口を閉じる','Leave machine','離開售票處');done.style.cssText='padding:8px 15px;margin:0 0 6px;border-radius:6px';done.onclick=()=>d.close();d.append(done);root.append(d)
   t.view.setLocale(ticketLanguage());t.view.mount(d);d.addEventListener('close',()=>{t.view.unmount();d.remove();this.dialog=undefined;if(!root.isConnected)return;root.querySelector<HTMLElement>('[data-act=ticket-machine]')?.focus()},{once:true});d.showModal();done.focus();return true
 }
 get openNow(){return !!this.dialog?.open}
 dispose(){this.dialog?.close();this.dialog?.remove();this.dialog=undefined;for(const t of this.terminals)t.view.dispose();this.terminals=[]}
}
