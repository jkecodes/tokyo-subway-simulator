/**
 * The ticket machines of a free-walk station area as the player uses them (p65, issue #17): where area/machines.ts placed
 * them, each line's bank with that line's fare adapter (fares/adapter.ts makeFareAdapter, kind 'local': the fare ledger's
 * tickets and IC top-up), solid to the area walker, drawn with the ticket machine model (createTicketMachineView, at the
 * platform concourse's scale) where the owner gives a view maker (left out headless), and opened in the machine dialog
 * the platform concourse's TicketBank uses (fares/machine-dialog.ts).
 */
import * as T from 'three'
import type {MachineKind,TicketAdapter} from '../../ticket-machine/types.ts'
import {MachineDialog,type MachineScreen} from '../../fares/machine-dialog.ts'
import {AREA_MACHINE,machineAt,machineSolid,type MachinePlace} from './machines.ts'
import type {AreaIndex} from './walker.ts'

/** What the area needs of a machine's view (ticket-machine/controls.ts createTicketMachineView). */
export type AreaMachineView=MachineScreen&{group:T.Object3D;dispose():void}
export interface AreaMachine{place:MachinePlace;kind:MachineKind;adapter:TicketAdapter;view?:AreaMachineView}
export class AreaMachines{
  readonly list:AreaMachine[]=[]
  private dialog=new MachineDialog()
  constructor(places:readonly MachinePlace[],adapters:ReadonlyMap<string,TicketAdapter>,index:AreaIndex,scene?:T.Object3D,makeView?:(kind:MachineKind,adapter:TicketAdapter)=>AreaMachineView){
    for(const place of places){
      const adapter=adapters.get(place.line);if(!adapter)continue
      index.solids.push(machineSolid(place))
      let view:AreaMachineView|undefined
      if(makeView&&scene){
        view=makeView(place.kind,adapter)
        view.group.scale.setScalar(AREA_MACHINE.scale);view.group.position.set(place.x,place.y,place.z);view.group.rotation.y=place.yaw
        scene.add(view.group)
      }
      this.list.push({place,kind:place.kind,adapter,view})
    }
  }
  /** The machine the walker stands at (outside the gates, in front of it): machines.ts machineAt. */
  nearest(w:{x:number;z:number;y:number;paid:boolean}){const p=machineAt(this.list.map(m=>m.place),w);return p?this.list.find(m=>m.place===p):undefined}
  hit(w:{x:number;z:number;y:number;paid:boolean},camera:T.Camera,point:T.Vector2){
    const m=this.nearest(w);if(!m?.view)return false
    const ray=new T.Raycaster();ray.setFromCamera(point,camera)
    return ray.intersectObject(m.view.group,true).length>0
  }
  open(w:{x:number;z:number;y:number;paid:boolean},root:HTMLElement,suspend:()=>()=>void=()=>()=>{}){
    const m=this.nearest(w);if(!m?.view)return false
    return this.dialog.open(root,m.kind,m.view,suspend)
  }
  get openNow(){return this.dialog.openNow}
  dispose(){this.dialog.dispose();for(const m of this.list)m.view?.dispose();this.list.length=0}
}
