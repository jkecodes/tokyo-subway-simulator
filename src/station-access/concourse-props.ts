/**
 * Concourse props (Codex p36, public/models/concourse-*.glb, docs/stations/concourse-props.md) along the
 * guided walk's level corridors. The corridors are 4.4 m wide, so only the wall and ceiling items the
 * placement rules allow in a passage that narrow are used: posters (centre 1.5 m, ≥ 2.4 m apart),
 * hydrant cabinets (floor, about every 45 m), an AED cabinet at every fare-gate area (or near the start of a
 * walk with no gate), and departure displays on the walls either side of each gate line. Columns, benches, vending machines, bins and kiosks need a
 * hall or a corridor ≥ 6 m wide and are not placed here. Nothing goes where the walk passes or where a
 * side corridor has cut the wall away.
 */
import * as T from 'three'
import {OBB} from 'three/addons/math/OBB.js'
import {loadStationAsset} from '../scene/station-models.ts'
import {displayLine} from '../identity.ts'
import {aedArt,displayArt,paint,posterArt,posterDesigns,tokyoMinutes,type Art,type GateBoard} from './prop-art.ts'

export type PropName='concourse-poster'|'concourse-hydrant'|'concourse-aed'|'concourse-display'
/** Sizes from public/models/concourse-props.json (metres: width along the wall, height, depth). */
export const propSize:Record<PropName,[number,number,number]>={
  'concourse-poster':[1.507,1.081,.021],'concourse-hydrant':[.75,1.3,.2],'concourse-aed':[.39,.4,.174],'concourse-display':[1.213,.684,.11],
}
export interface PropPlace{name:PropName;x:number;y:number;z:number;yaw:number
  /** The gate line (index into the walk's readers) an AED or departure display serves. */
  reader?:number}
type P={x:number;y:number;z:number}
type Blocks=(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>boolean

/** Every prop keeps this far (metres, its own edge) from both ends of the run it hangs on: the run's ends are
 * where the corridor turns, steps to a stair or ends (corridor-joints.ts), not straight wall. */
export const RUN_END_MARGIN=1
/** How far along the walk (metres either side of a gate line) its AED cabinet and departure displays may
 * hang: within sight of the gates, as at a real station's fare-gate area. */
export const GATE_REACH=12
/** On a run that lies over or beside a gate line without being the run the walk crosses it on, a gate-area prop
 * hangs at least this far (metres, plan) from the reader: never on the gate line's own stretch of corridor. */
export const GATE_CLEAR=4.5
/** Space kept between two props on a wall (metres, edge to edge). */
export const PROP_GAP=.25
/** The AED's green-white sign hangs flush on the wall above its cabinet (drawn in drawProps): kept clear too. */
export const AED_SIGN={w:.34,h:.2,above:.04}
/** Vertical extent of a prop around its centre, its sign included: [below, above] in metres. */
export function propSpan(name:PropName):[number,number]{
  const h=propSize[name][1]/2
  return name==='concourse-aed'?[h,h+AED_SIGN.above+AED_SIGN.h]:[h,h]
}
type Run={a:P;b:P;width:number;
  /** Walk distance at `a`, when the runs come from a walk (guided-view.ts). */
  d0?:number}
/** Placements on the walls of level corridor runs. `blocks` is the walk clearance test (a box standing in
 * the walk); a wall probe that blocks means the corridor wall is not there (a junction) or the walk crosses.
 * Readers with a walk distance `d` get their display on the run the walk crosses them on (runs with `d0`):
 * a walk that turns back past a gate line has other runs lying over the same point.
 *
 * Gate areas come first (p46): each gate line gets an AED cabinet and a departure display on the corridor
 * wall within GATE_REACH of it, on each side of the gates where a wall is free (the side a passenger
 * approaches from first, 3 m from the gates where it can). A walk with no gate gets one AED near its start
 * (it starts or ends in the unpaid concourse by the gates). Posters and hydrant cabinets then fill the rest,
 * never overlapping a placed prop. */
export function placeProps(runs:readonly Run[],readers:readonly (P&{d?:number;ux?:number;uz?:number})[],blocks:Blocks,solid?:Blocks):PropPlace[]{
  const out:PropPlace[]=[]
  let hydrantGap=20,side=1
  /** Another prop already there: centres closer than their half widths plus the gap, heights overlapping. */
  const taken=(name:PropName,x:number,y:number,z:number)=>{
    const [w]=propSize[name],[lo,hi]=propSpan(name)
    return out.some(q=>{
      const [qw]=propSize[q.name],[qlo,qhi]=propSpan(q.name)
      return Math.hypot(q.x-x,q.z-z)<(w+qw)/2+PROP_GAP&&y-lo<q.y+qhi&&q.y-qlo<y+hi
    })
  }
  const put=(name:PropName,run:Run,u:number,s:number,centre:number,extra?:Partial<PropPlace>)=>{
    const {a,b}=run,dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l,px=uz*s,pz=-ux*s
    const [w,h,d]=propSize[name],off=run.width/2-d/2-.01,x=a.x+ux*u+px*off,z=a.z+uz*u+pz*off
    if(u-w/2<RUN_END_MARGIN||u+w/2>l-RUN_END_MARGIN)return false
    // Faces the corridor centre: the model's front (+Z) points away from the wall.
    const yaw=Math.atan2(-px,-pz),y=a.y+centre
    if(taken(name,x,y,z))return false
    if(blocks(x,y,z,w,h,d,yaw))return false
    // Nothing of the scenery inside the prop (another corridor's wall at a sharp turn, a stair passing over),
    // and the wall it hangs on solid behind both its edges and its middle.
    if(solid){
      if(solid(x,y,z,w-.004,h-.004,d-.004,yaw))return false
      for(const k of [.05-w/2,0,w/2-.05]){
        const cx=a.x+ux*(u+k)+px*(run.width/2+.07),cz=a.z+uz*(u+k)+pz*(run.width/2+.07)
        if(!solid(cx,y,cz,.1,Math.min(h,.4),.04,yaw))return false
      }
    }
    if(name==='concourse-aed'){
      // Its sign, flush on the wall above it.
      const sy=y+h/2+AED_SIGN.above+AED_SIGN.h/2,sx=a.x+ux*u+px*(run.width/2-.02),sz=a.z+uz*u+pz*(run.width/2-.02)
      if(blocks(sx,sy,sz,AED_SIGN.w,AED_SIGN.h,.02,yaw)||solid?.(sx,sy,sz,AED_SIGN.w,AED_SIGN.h,.016,yaw))return false
    }
    // The wall behind must be there: a thin probe where the wall stands.
    const wx=a.x+ux*u+px*(run.width/2+.07),wz=a.z+uz*u+pz*(run.width/2+.07)
    if(blocks(wx,a.y+1.5,wz,w+.4,.5,.05,yaw))return false
    out.push({name,x,y,z,yaw,...extra});return true
  }
  const len=(r:Run)=>Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)
  /** The reader's gate line lies across this run (projected inside it, same floor). */
  const across=(r:P,run:Run)=>{
    const dx=run.b.x-run.a.x,dz=run.b.z-run.a.z,l=len(run)
    const u=((r.x-run.a.x)*dx+(r.z-run.a.z)*dz)/l,v=Math.abs((r.x-run.a.x)*dz-(r.z-run.a.z)*dx)/l
    return u>-1&&u<l+1&&v<run.width/2+.5&&Math.abs(r.y-run.a.y)<.2
  }
  /** Hang `name` at walk distance near `t` (searched outward from it, staying between `lo` and `hi`), on the
   * runs the walk itself passes there; never on a run that only lies over the gate line (a walk turning back). */
  const nearGate=(name:PropName,r:P&{d:number},t:number,lo:number,hi:number,sides:number[],centre:number,extra:Partial<PropPlace>)=>{
    for(let k=0;k<=2*(hi-lo)/.5;k++){
      const step=Math.ceil(k/2)*.5*(k%2?1:-1),at=t+step
      if(at<lo||at>hi)continue
      for(const run of runs){
        if(run.d0===undefined)continue
        const l=len(run);if(at<run.d0||at>run.d0+l)continue
        // A run the walk passes before or after crossing the gate line that lies over or beside it (a walk turning back,
        // or a surveyed gate that opens sideways onto a passage, 銀座 中央改札): only well clear of the gate line itself.
        if((r.d<run.d0||r.d>run.d0+l)&&across(r,run)){
          const u=at-run.d0,px=run.a.x+(run.b.x-run.a.x)*u/l,pz=run.a.z+(run.b.z-run.a.z)*u/l
          if(Math.hypot(px-r.x,pz-r.z)<GATE_CLEAR)continue
        }
        for(const s of sides)if(put(name,run,at-run.d0,s,centre,extra))return true
      }
    }
    return false
  }
  // Gate areas: departure displays (2.0 m centre) and AED cabinets (1.25 m), within reach of each gate line.
  let aed=false
  /** A gate line given as a point with its direction (the free-walk area's gates, area/plan.ts: (ux, uz) from the paid
   * side to the unpaid side) and no walk through it: its props go on any level corridor within GATE_REACH of it in
   * plan, a departure display on each side (at least 1.5 m off the gate line, nearest 3.5 m from it first) and an AED,
   * on the unpaid side first, nearest 5 m from it first (one AED for gates closer together than the reach). */
  const gateArea=(r:P&{ux:number;uz:number},i:number)=>{
    const cands:{run:Run;u:number;dist:number;along:number}[]=[]
    for(const run of runs){
      if(Math.abs(run.a.y-r.y)>.2||Math.abs(run.b.y-r.y)>.2)continue
      const l=len(run);if(l<2*RUN_END_MARGIN+.6)continue
      for(let u=RUN_END_MARGIN+.3;u<=l-RUN_END_MARGIN-.3+1e-9;u+=.5){
        const x=run.a.x+(run.b.x-run.a.x)*u/l,z=run.a.z+(run.b.z-run.a.z)*u/l,dist=Math.hypot(x-r.x,z-r.z)
        if(dist<=GATE_REACH-.5)cands.push({run,u,dist,along:(x-r.x)*r.ux+(z-r.z)*r.uz})
      }
    }
    for(const side of [-1,1]){
      const list=cands.filter(c=>c.along*side>=1.5&&c.dist>=2.5).sort((a,b)=>Math.abs(a.dist-3.5)-Math.abs(b.dist-3.5))
      for(const c of list)if(put('concourse-display',c.run,c.u,1,2.0,{reader:i})||put('concourse-display',c.run,c.u,-1,2.0,{reader:i}))break
    }
    if(out.some(q=>q.name==='concourse-aed'&&Math.hypot(q.x-r.x,q.z-r.z)<=GATE_REACH-.5))return
    const score=(c:{dist:number;along:number})=>(c.along>0?0:100)+Math.abs(c.dist-5)
    for(const c of cands.filter(c=>c.dist>=2.5).sort((a,b)=>score(a)-score(b)))
      if(put('concourse-aed',c.run,c.u,-1,1.25,{reader:i})||put('concourse-aed',c.run,c.u,1,1.25,{reader:i})){aed=true;break}
  }
  readers.forEach((r,i)=>{
    if(r.d===undefined&&r.ux!==undefined&&r.uz!==undefined){gateArea({...r,ux:r.ux,uz:r.uz},i);return}
    if(r.d===undefined){
      // A reader given as a point only: its display 3 m before it on the run that holds it.
      for(const run of runs){
        const dx=run.b.x-run.a.x,dz=run.b.z-run.a.z,l=Math.hypot(dx,dz);if(l<5)continue
        const u=((r.x-run.a.x)*dx+(r.z-run.a.z)*dz)/l,v=Math.abs((r.x-run.a.x)*dz-(r.z-run.a.z)*dx)/l
        if(v<.5&&u>3.5&&u<l&&Math.abs(r.y-run.a.y)<.2){
          put('concourse-display',run,u-3,1,2.0,{reader:i})
          for(const du of [-6,-8,-10,-4.5])if(put('concourse-aed',run,u+du,-1,1.25,{reader:i})){aed=true;break}
          break
        }
      }
      return
    }
    const g={...r,d:r.d},rd=r.d
    // Before the gates (the side this walk approaches from), then beyond them.
    nearGate('concourse-display',g,r.d-3,r.d-GATE_REACH,r.d-1,[1,-1],2.0,{reader:i})
    nearGate('concourse-display',g,r.d+3,r.d+1,r.d+GATE_REACH,[1,-1],2.0,{reader:i})
    // One AED per gate area (two gate lines closer than the reach share one).
    if(out.some(q=>q.name==='concourse-aed'&&q.reader!==undefined&&Math.abs((readers[q.reader].d??0)-rd)<GATE_REACH))return
    if(nearGate('concourse-aed',g,r.d-5,r.d-GATE_REACH,r.d+GATE_REACH,[-1,1],1.25,{reader:i}))aed=true
  })
  for(const run of runs){
    const l=len(run);if(l<6)continue
    if(!aed&&l>=8){aed=put('concourse-aed',run,3,-side,1.25)}
    for(let u=3.5;u<l-3.5;u+=6.2){put('concourse-poster',run,u,side,1.5);side=-side}
    hydrantGap+=l
    if(hydrantGap>=45&&l>=10&&(put('concourse-hydrant',run,l/2+1.4,side,.65)||put('concourse-hydrant',run,l/2-1.4,-side,.65)))hydrantGap=0
  }
  return out
}

/** A `solid` test for placeProps over the view's scenery boxes (unit boxes placed by their matrices): does any of
 * them meet the box at (x, y, z), w × h × d, turned `yaw`? */
export function solidTest(boxes:readonly T.Matrix4[]):Blocks{
  const unit=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5))
  const list=boxes.map(m=>{const o=new OBB().fromBox3(unit).applyMatrix4(m);return {o,r:o.halfSize.length()}})
  const q=new OBB(),rot=new T.Matrix4()
  return (x,y,z,w,h,d,yaw)=>{
    q.center.set(x,y,z);q.halfSize.set(w/2,h/2,d/2);q.rotation.setFromMatrix4(rot.makeRotationY(yaw))
    const r=q.halfSize.length()
    for(const b of list){if(b.o.center.distanceTo(q.center)>b.r+r)continue;if(b.o.intersectsOBB(q))return true}
    return false
  }
}

/** What the faces of a walk's props show: the station (seeds the posters) and, per gate line of the walk (in
 * the walk's reader order), the board its departure displays carry. */
export interface PropInfo{station:string;gates:GateBoard[]}
type InfoWalk={path:readonly string[];complex?:{plan:{station:string;faces:readonly {line:string;code:string;towards:string}[]}}}
/** The faces' content for a walk: a complex walk names its station and each gate's line, with the directions
 * (terminal stations) of that line's faces; other walks (Shibuya's) get the gate sign's name and colour. */
export function propInfo(walk:InfoWalk,gate?:{ja:string;accent:string}):PropInfo{
  const plan=walk.complex?.plan,station=plan?.station??''
  const gates:GateBoard[]=walk.path.filter(n=>n.startsWith('G:')).map(n=>{
    const line=n.slice(2),faces=plan?.faces.filter(f=>f.line===line)??[],code=faces[0]?.code
    const name=code?displayLine(code).name:gate?.ja.replace(/[　 ]*改札$/,'')??line
    return {station,line:name,code,color:gate&&(!code||walk.path.find(p=>p.startsWith('G:'))===n)?gate.accent:'#5b6770',dirs:[...new Set(faces.map(f=>f.towards).filter(t=>t&&t!==station))]}
  })
  if(!gates.length&&gate)gates.push({station,line:gate.ja.replace(/[　 ]*改札$/,''),color:gate.accent,dirs:[]})
  return {station,gates}
}

/** Canvas faces shared by every view that shows them (key → texture and material), released by reference
 * count: the last view to let go disposes them. */
const faces=new Map<string,{tex:T.CanvasTexture;mat:T.Material|T.Material[];refs:number}>()
/** Faces alive now (tests check that a disposed view leaves none of its own behind). */
export const liveFaces=()=>faces.size
function face(a:Art,make:(t:T.CanvasTexture)=>T.Material|T.Material[]){
  let f=faces.get(a.key)
  if(!f){
    const c=document.createElement('canvas');c.width=a.w;c.height=a.h
    const p=c.getContext('2d');if(!p)return undefined
    // A canvas that cannot draw (a stand-in document) leaves the face out rather than failing the walk.
    try{paint(p,a)}catch{return undefined}
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;tex.name=a.key
    f={tex,mat:make(tex),refs:0};faces.set(a.key,f)
  }
  f.refs++
  const key=a.key,entry=f
  let done=false
  return {mat:f.mat,tex:f.tex,dispose(){
    if(done)return;done=true
    if(--entry.refs>0)return
    faces.delete(key);entry.tex.dispose();for(const m of new Set([entry.mat].flat()))m.dispose()
  }}
}
/** Where each model's face is, in its unit box (from the GLBs: the recessed panel behind the frame).
 * [width share, height share, depth of the panel from the centre as a share of the model depth]. */
export const FACE:Partial<Record<PropName,[number,number,number]>>={'concourse-poster':[.956,.938,.3],'concourse-display':[.962,.948,.295]}

/** Instanced meshes for the placements, once the models load (missing models: nothing is drawn). Posters
 * get their artwork, departure displays their board, AEDs their sign (prop-art.ts); without a document
 * (headless) or a 2D context the faces are left out. */
/** Pause before a prop model whose load failed is fetched once more (ms). */
export const RETRY_MS=1500
/** Fetch timeouts (ms) of the tries of one prop model (p55): each longer than the last, so a model that comes in
 * slowly while a big scene is built (SwiftShader: ginza-gate-props "no concourse-aed in the area" on 2 of 4 runs, two
 * 4.5 s tries timing out) is drawn on a later try rather than left out. */
export const PROP_TRIES=[4500,9000,18000,30000] as const
export async function drawProps(target:T.Object3D,places:readonly PropPlace[],low=false,info?:PropInfo){
  const disposables:{dispose():void}[]=[]
  const byName=new Map<PropName,PropPlace[]>()
  for(const p of places){const l=byName.get(p.name)??[];l.push(p);byName.set(p.name,l)}
  const m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),s=new T.Vector3()
  // All models at once (one slow model no longer holds back the others), each tried again after a pause when a load
  // fails, with a longer timeout each time (PROP_TRIES). A prop whose model does not load is left out with its face:
  // no AED sign or poster artwork hanging on a bare wall (p52 QA: the AED's green sign without its cabinet).
  const load=async(name:PropName)=>{
    const file=name+(low?'-low':'')
    for(let i=0;i<PROP_TRIES.length;i++){
      if(i)await new Promise<void>(r=>setTimeout(r,RETRY_MS))
      const parts=await loadStationAsset(file,PROP_TRIES[i]);if(parts)return parts
    }
  }
  const models=new Map(await Promise.all([...byName.keys()].map(async n=>[n,await load(n)] as const)))
  places=places.filter(p=>models.get(p.name))
  for(const [name,list] of byName){
    const parts=models.get(name);if(!parts)continue
    const [w,h,d]=propSize[name]
    for(const g of parts.values()){
      const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.6});disposables.push(mat)
      const mesh=new T.InstancedMesh(g,mat,list.length);mesh.name='prop:'+name
      list.forEach((p,i)=>{m4.compose(v.set(p.x,p.y,p.z),q.setFromEuler(e.set(0,p.yaw,0)),s.set(w,h,d));mesh.setMatrixAt(i,m4)})
      target.add(mesh)
    }
  }
  if(typeof document==='undefined')return disposables
  // Faces: one plane per prop just in front of its panel, or a thin sign box on the wall above an AED.
  const plane=new T.PlaneGeometry(1,1),slab=new T.BoxGeometry(1,1,1);disposables.push(plane,slab)
  const station=info?.station??''
  const posters=places.filter(p=>p.name==='concourse-poster'),designs=posterDesigns(station,posters)
  const hang=(geo:T.BufferGeometry,mat:T.Material|T.Material[],p:PropPlace,up:number,out:number,sw:number,sh:number,sd=1,name='')=>{
    const mesh=new T.Mesh(geo,mat);mesh.name=name
    mesh.position.set(p.x+Math.sin(p.yaw)*out,p.y+up,p.z+Math.cos(p.yaw)*out);mesh.rotation.y=p.yaw;mesh.scale.set(sw,sh,sd)
    target.add(mesh);return mesh
  }
  const print=(t:T.CanvasTexture)=>new T.MeshStandardMaterial({map:t,roughness:.45,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  const screen=(t:T.CanvasTexture)=>new T.MeshBasicMaterial({map:t,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
  posters.forEach((p,i)=>{
    const f=face(posterArt(designs[i],station),print);if(!f)return;disposables.push(f)
    const [w,h,d]=propSize[p.name],[fw,fh,fz]=FACE[p.name]!
    hang(plane,f.mat,p,0,fz*d+.0015,fw*w,fh*h,1,'prop-face:poster')
  })
  const now=tokyoMinutes()
  for(const p of places.filter(p=>p.name==='concourse-display')){
    const b=info?.gates[p.reader??0]??info?.gates[0]??{station,line:'',color:'#5b6770',dirs:[]}
    const f=face(displayArt(b,now),screen);if(!f)continue;disposables.push(f)
    const [w,h,d]=propSize[p.name],[fw,fh,fz]=FACE[p.name]!
    hang(plane,f.mat,p,0,fz*d+.0015,fw*w,fh*h,1,'prop-face:display')
  }
  for(const p of places.filter(p=>p.name==='concourse-aed')){
    const f=face(aedArt(),t=>{const edge=new T.MeshStandardMaterial({color:0xf4f4f0,roughness:.5});return [edge,edge,edge,edge,new T.MeshStandardMaterial({map:t,roughness:.4}),edge]})
    if(!f)continue;disposables.push(f)
    const [,h,d]=propSize[p.name],sd=.014
    // Back 1 mm off the wall face (the model's back stands 1.5 cm off it), front toward the corridor.
    hang(slab,f.mat,p,h/2+AED_SIGN.above+AED_SIGN.h/2,-d/2-.014+sd/2,AED_SIGN.w,AED_SIGN.h,sd,'prop-face:aed-sign')
  }
  return disposables
}
