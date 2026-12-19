import * as T from 'three'
import type {Course,Platform} from '../course.ts'
import {gapAt} from './way.ts'
import {opposingRoom} from './clearance.ts'

export type EnvelopeHit={track:'ridden'|'opposite';label:string;d:[number,number];x:[number,number];y:[number,number]}

/** Course-local coordinates (d along the track, x to the right, y above the railhead). */
export function localizer(c:Course,st:Platform,reach=120){
  const frames:[number,ReturnType<Course['frame']>][]=[]
  for(let d=st.d-st.half-reach;d<=st.d+st.half+reach;d+=1)frames.push([d,c.frame(d)])
  return (v:T.Vector3)=>{
    let best=Infinity,bd=st.d
    for(const [d,p] of frames){
      const a=Math.abs((v.x-p.x)*p.dx+(v.z-p.z)*p.dz)+Math.abs((v.x-p.x)*-p.dz+(v.z-p.z)*p.dx)*.01
      if(a<best){best=a;bd=d}
    }
    for(let k=0;k<2;k++){const p=c.frame(bd);bd+=(v.x-p.x)*p.dx+(v.z-p.z)*p.dz}
    const p=c.frame(bd)
    return {d:bd,x:(v.x-p.x)*-p.dz+(v.z-p.z)*p.dx,y:v.y-p.y}
  }
}

/** Every triangle (or instanced box) of `root` that enters a train's swept envelope around
 * one station: the ridden track (platform-edge envelope in the platform) for half+60 m each
 * way, and the opposite track wherever an opposing car may be drawn within half+13 m.
 * Parts lower than 0.45 m above the railhead (rail fastenings, sleepers, sills) are ignored. */
export function envelopeHits(c:Course,st:Platform,root:T.Object3D):EnvelopeHit[]{
  const local=localizer(c,st),train=c.line.train,hits:EnvelopeHit[]=[]
  const check=(points:T.Vector3[],label:string)=>{
    const l=points.map(local)
    const d0=Math.min(...l.map(q=>q.d)),d1=Math.max(...l.map(q=>q.d))
    const x0=Math.min(...l.map(q=>q.x)),x1=Math.max(...l.map(q=>q.x))
    const y0=Math.min(...l.map(q=>q.y)),y1=Math.max(...l.map(q=>q.y))
    if(y1<=.45||y0>=train.height+.05)return
    const dm=(d0+d1)/2,inside=Math.abs(dm-st.d)<st.half
    const ridden={x:0,half:inside?st.edge-.066:train.width/2+.02,reach:st.half+60}
    const opposite={x:gapAt(c,dm),half:train.width/2+.02,reach:st.half+13}
    for(const [track,e] of [['ridden',ridden],['opposite',opposite]] as const){
      if(d1<st.d-e.reach||d0>st.d+e.reach)continue
      if(track==='opposite'&&!opposingRoom(c,st,dm))continue
      if(x1>e.x-e.half&&x0<e.x+e.half)hits.push({track,label,d:[d0-st.d,d1-st.d],x:[x0,x1],y:[y0,y1]})
    }
  }
  const m=new T.Matrix4()
  root.updateMatrixWorld(true)
  root.traverse(o=>{
    const mesh=o as T.Mesh
    if(!mesh.isMesh)return
    const g=mesh.geometry,name=(o.parent?.name||'')+'/'+((mesh.material as T.Material).name||'')
    if((mesh as T.InstancedMesh).isInstancedMesh){
      const inst=mesh as T.InstancedMesh
      g.computeBoundingBox();const b=g.boundingBox!
      for(let i=0;i<inst.count;i++){
        inst.getMatrixAt(i,m);m.premultiply(inst.matrixWorld)
        const pts:T.Vector3[]=[]
        for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])pts.push(new T.Vector3(x,y,z).applyMatrix4(m))
        check(pts,name)
      }
      return
    }
    const pos=g.attributes.position,idx=g.index,n=(idx?idx.count:pos.count)/3
    for(let i=0;i<n;i++)check([0,1,2].map(j=>new T.Vector3().fromBufferAttribute(pos,idx?idx.getX(i*3+j):i*3+j).applyMatrix4(mesh.matrixWorld)),name)
  })
  return hits
}
