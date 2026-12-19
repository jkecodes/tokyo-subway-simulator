// Isolated QA only; no imports or changes to game runtime.
import * as T from 'three'
import {TicketBank} from '/src/fares/station.ts'
import {Walker} from '/src/station-access/walker.ts'
import {loadNetwork} from '/src/lines.ts'
import {setLanguage} from '/src/i18n.ts'
import {bindPovPointer} from '/src/pov-pointer.ts'
setLanguage('en')
const line=(await loadNetwork()).JC, canvas=document.querySelector('#view'),root=document.querySelector('#test-bank')
const w=new Walker(0,0,{minD:-12,maxD:30,minX:-4,maxX:4},{d:1,x:0,width:3,floor:0,rise:6,run:6})
const c={line,dir:1,frame(d){return {x:0,y:0,z:-d,dx:0,dz:-1,yaw:0,pitch:0}}}
const bank=new TicketBank(new T.Scene,c,{stop:line.stops[0]},w)
const target=document.querySelector('[data-act="ticket-machine"]')
const pointer=bindPovPointer(canvas,()=>!bank.openNow,()=>{},new AbortController().signal)
target.onclick=()=>bank.open(root,pointer.suspend)
window.addEventListener('keydown',e=>{if(e.code==='KeyY'&&!bank.openNow)target.click()})
w.move(w.top+4.2,0);if(!w.tap())throw Error('Test fixture could not tap the normal gate');w.move(1.2,0)
window.qaMoveTo=d=>w.move(d-w.d,0);window.qaSnapshot=()=>({top:w.top})
document.documentElement.dataset.ready='yes'
