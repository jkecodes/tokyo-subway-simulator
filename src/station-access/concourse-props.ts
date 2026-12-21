/**
 * Concourse props (Codex p36, public/models/concourse-*.glb, docs/stations/concourse-props.md) along the
 * guided walk's level corridors. The corridors are 4.4 m wide, so only the wall and ceiling items the
 * placement rules allow in a passage that narrow are used: posters (centre 1.5 m, ≥ 2.4 m apart),
 * hydrant cabinets (floor, about every 45 m), one AED near the walk's start, and a departure-display
 * frame on the wall before each gate line. Columns, benches, vending machines, bins and kiosks need a
 * hall or a corridor ≥ 6 m wide and are not placed here. Nothing goes where the walk passes or where a
 * side corridor has cut the wall away.
 */
import * as T from 'three'
import {loadStationAsset} from '../scene/station-models.ts'

export type PropName='concourse-poster'|'concourse-hydrant'|'concourse-aed'|'concourse-display'
/** Sizes from public/models/concourse-props.json (metres: width along the wall, height, depth). */
export const propSize:Record<PropName,[number,number,number]>={
  'concourse-poster':[1.507,1.081,.021],'concourse-hydrant':[.75,1.3,.2],'concourse-aed':[.39,.4,.174],'concourse-display':[1.213,.684,.11],
}
export interface PropPlace{name:PropName;x:number;y:number;z:number;yaw:number}
type P={x:number;y:number;z:number}
type Blocks=(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>boolean

/** Every prop keeps this far (metres, its own edge) from both ends of the run it hangs on: the run's ends are
 * where the corridor turns, steps to a stair or ends (corridor-joints.ts), not straight wall. */
export const RUN_END_MARGIN=1
type Run={a:P;b:P;width:number;
  /** Walk distance at `a`, when the runs come from a walk (guided-view.ts). */
  d0?:number}
/** Placements on the walls of level corridor runs. `blocks` is the walk clearance test (a box standing in
 * the walk); a wall probe that blocks means the corridor wall is not there (a junction) or the walk crosses.
 * Readers with a walk distance `d` get their display on the run the walk crosses them on (runs with `d0`):
 * a walk that turns back past a gate line has other runs lying over the same point. */
export function placeProps(runs:readonly Run[],readers:readonly (P&{d?:number})[],blocks:Blocks):PropPlace[]{
  const out:PropPlace[]=[]
  let hydrantGap=20,aed=false,side=1
  const put=(name:PropName,run:Run,u:number,s:number,centre:number)=>{
    const {a,b}=run,dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l,px=uz*s,pz=-ux*s
    const [w,h,d]=propSize[name],off=run.width/2-d/2-.01,x=a.x+ux*u+px*off,z=a.z+uz*u+pz*off
    if(u-w/2<RUN_END_MARGIN||u+w/2>l-RUN_END_MARGIN)return false
    // Faces the corridor centre: the model's front (+Z) points away from the wall.
    const yaw=Math.atan2(-px,-pz),y=a.y+centre
    if(blocks(x,y,z,w,h,d,yaw))return false
    // The wall behind must be there: a thin probe where the wall stands.
    const wx=a.x+ux*u+px*(run.width/2+.07),wz=a.z+uz*u+pz*(run.width/2+.07)
    if(blocks(wx,a.y+1.5,wz,w+.4,.5,.05,yaw))return false
    out.push({name,x,y,z,yaw});return true
  }
  for(const run of runs){
    const l=Math.hypot(run.b.x-run.a.x,run.b.z-run.a.z);if(l<6)continue
    if(!aed&&l>=8){aed=put('concourse-aed',run,3,-side,1.25)}
    for(let u=3.5;u<l-3.5;u+=6.2){put('concourse-poster',run,u,side,1.5);side=-side}
    hydrantGap+=l
    if(hydrantGap>=45&&l>=10&&put('concourse-hydrant',run,l/2+1.4,side,.65))hydrantGap=0
  }
  // A departure-display frame on the wall 3 m before each gate line, on the run that holds it.
  for(const r of readers){
    for(const run of runs){
      const dx=run.b.x-run.a.x,dz=run.b.z-run.a.z,l=Math.hypot(dx,dz);if(l<5)continue
      if(r.d!==undefined&&run.d0!==undefined&&(r.d<run.d0||r.d>run.d0+l))continue
      const u=((r.x-run.a.x)*dx+(r.z-run.a.z)*dz)/l,v=Math.abs((r.x-run.a.x)*dz-(r.z-run.a.z)*dx)/l
      if(v<.5&&u>3.5&&u<l&&Math.abs(r.y-run.a.y)<.2){put('concourse-display',run,u-3,1,2.0);break}
    }
  }
  return out
}

/** Instanced meshes for the placements, once the models load (missing models: nothing is drawn). */
export async function drawProps(target:T.Object3D,places:readonly PropPlace[],low=false){
  const disposables:{dispose():void}[]=[]
  const byName=new Map<PropName,PropPlace[]>()
  for(const p of places){const l=byName.get(p.name)??[];l.push(p);byName.set(p.name,l)}
  const m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),s=new T.Vector3()
  for(const [name,list] of byName){
    const parts=await loadStationAsset(name+(low?'-low':''));if(!parts)continue
    const [w,h,d]=propSize[name]
    for(const g of parts.values()){
      const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.6});disposables.push(mat)
      const mesh=new T.InstancedMesh(g,mat,list.length);mesh.name='prop:'+name
      list.forEach((p,i)=>{m4.compose(v.set(p.x,p.y,p.z),q.setFromEuler(e.set(0,p.yaw,0)),s.set(w,h,d));mesh.setMatrixAt(i,m4)})
      target.add(mesh)
    }
  }
  return disposables
}
