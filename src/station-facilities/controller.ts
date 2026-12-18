import {entries,rejoin,VerticalSession,type Floor,type Facility} from './model.ts'
import {FacilityView} from './view.ts'
import type {Walker} from '../station-access/walker.ts'
export class FacilityControl{
  active?:VerticalSession
  view?:FacilityView
  private parked:Partial<Record<Facility,Floor>>={}
  action(code:string,name:string,w:Walker,which:'lift'|'escalator'){
    const v=this.active
    if(v){
      if(which!=='lift')return false
      if(v.endpoint!==undefined&&rejoin(w,v)){
        if(!v.escalator)this.parked[v.id]=v.floor
        this.reset(false);return true
      }
      v.use();return true
    }
    const e=entries(code,name,w)
    const id:Facility|undefined=which==='escalator'?'A6-escalators':e['platform-lift']!==undefined?'platform-lift':'A5-lift'
    if(e[id]===undefined)return false
    this.active=new VerticalSession(id,e[id]!,this.parked[id])
    this.view=new FacilityView(this.active);return true
  }
  reset(clear=true){this.active=undefined;this.view?.dispose();this.view=undefined;if(clear)this.parked={}}
}
