import type {Course,Platform} from '../course.ts'
import * as T from 'three'
import {coord} from '../scene/geometry.ts'
import type {Walker} from '../station-access/walker.ts'
import {createTicketMachineView} from '../ticket-machine/controls.ts'
import type {MachineKind} from '../ticket-machine/types.ts'
import {concourseFacilities,makeFareAdapter,virtualWallet} from './adapter.ts'
import {MachineDialog,stationMachineLabel,ticketLanguage} from './machine-dialog.ts'
export {stationMachineLabel,ticketLanguage}
export class TicketBank{
 private terminals:{kind:MachineKind;u:number;view:ReturnType<typeof createTicketMachineView>}[]=[]
 private w:Walker
 constructor(scene:T.Scene,course:Course,st:Platform,w:Walker){this.w=w;const loc=ticketLanguage(),s=w.stair;for(const [index,kind] of concourseFacilities(course.line,st.stop).entries()){
   const u=7.05+index*1.97,frame=course.frame(w.top+u),view=createTicketMachineView(kind,makeFareAdapter(virtualWallet,kind,course.line,st.stop,course.dir),loc)
   view.group.scale.setScalar(.82);view.group.position.copy(coord(frame,s.x-1.13,s.floor+s.rise+(s.rise<0?0:.36)));view.group.rotation.y=frame.yaw+Math.PI/2;scene.add(view.group)
   this.terminals.push({kind,u,view});w.machineObstacles.push({u,half:kind==='counter'?.72:.42})
 }}
 get nearest(){const w=this.w;if(!w.upper||w.paid||w.inPassage||w.lateral>.75)return;return this.terminals.find(t=>Math.abs(t.u-w.u)<.97)}
 hit(camera:T.Camera,point:T.Vector2){
   const terminal=this.nearest;if(!terminal)return false
   const ray=new T.Raycaster();ray.setFromCamera(point,camera)
   return ray.intersectObject(terminal.view.group,true).length>0
 }
 private dialog=new MachineDialog()
 open(root:HTMLElement,suspend:()=>()=>void=()=>()=>{}){const t=this.nearest;if(!t)return false;return this.dialog.open(root,t.kind,t.view,suspend)}
 get openNow(){return this.dialog.openNow}
 dispose(){this.dialog.dispose();for(const t of this.terminals)t.view.dispose();this.terminals=[]}
}
