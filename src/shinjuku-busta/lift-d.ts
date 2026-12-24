import * as T from 'three'
import {context as C} from './context.ts'
import {levels as L} from './levels.ts'
import {finishMetres,finishTexture,worldUV} from '../scene/passage-finishes.ts'
import {hairline,indicator,callPlate,type LiftFinish} from '../commerce/lift-hall.ts'
/** Busta Shinjuku lift D (p56; p55 noted it was a plain glass box with no door, frame or sign): its glass shaft (the
 * TMG obstacle ring, context.ts holes 'lift', 0–12.6 m) open at one door on each of its three floors (2F deck 0 m, 3F
 * 4.5 m, 4F 9 m), and at each door a lift front: a frame, two hairline stainless leaves set back in it with a dark gap
 * between them, a sill, a transom with the lift D sign, the hall indicator and the call plate. The door is on the
 * shaft face toward the lift's walk anchor (the same point on all three floors, levels.ts): a schematic choice, as are
 * every size and finish here; not a survey of the real lift. Nothing here stands on a walk: all of it is inside the
 * shaft ring, at most 5 mm proud of its face (tests/busta-deck.test.mjs). */
export const LIFT_D_FLOORS=[{y:0,floor:'2'},{y:4.5,floor:'3'},{y:9,floor:'4'}] as const
export const LIFT_D_TOP=(C.holes.find(h=>h.kind==='lift')!).top
/** Half the door opening, the jamb and head, the leaves' height and set-back, the gap between the leaves, the transom's
 * top above the floor (m). */
export const LIFT_D={half:.6,jamb:.14,head:2.32,door:2.1,recess:.08,seam:.03,transom:3.0} as const
/** Busta's own finish (schematic): warm hairline stainless leaves, a dark green-grey frame in the family of Busta's
 * green signs (scenery.ts board colours), white lamps on black. */
export const BUSTA_LIFT:LiftFinish={leaf:'#c6c7c1',leafEdge:'#3a3d3b',frame:'#3f5652',frameEdge:'#1f2b29',
 indicator:'#0d0f0f',lamp:'#f4f2e8',lampOff:'#2c302f',plate:'#b6b9b4',button:'#f3f3ef',ring:'#3f5652'}
type P=[number,number]
const ring=(C.holes.find(h=>h.kind==='lift')!.rings[0][0] as number[][]).map(p=>[p[0],p[1]] as P)
/** The door face: the shaft edge nearest the walk anchor, `u` along it (the reader's right as they face the door),
 * `out` its normal toward the walk, `mid` its middle, `len` its length. */
export const liftDFace=(()=>{
 const a=L.deck.anchors.lift as number[];let best:{mid:P;u:P;out:P;len:number;i:number;d:number}|undefined
 for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length],len=Math.hypot(q[0]-p[0],q[1]-p[1]),u:P=[(q[0]-p[0])/len,(q[1]-p[1])/len]
  const mid:P=[(p[0]+q[0])/2,(p[1]+q[1])/2];let out:P=[u[1],-u[0]];if((a[0]-mid[0])*out[0]+(a[1]-mid[1])*out[1]<0)out=[-out[0],-out[1]]
  const d=Math.hypot(a[0]-mid[0],a[1]-mid[1]);if(!best||d<best.d)best={mid,u,out,len,i,d}}
 const f=best!,right:P=[f.out[1],-f.out[0]]   // a reader facing the door (looking along −out) has this on the right
 if(right[0]*f.u[0]+right[1]*f.u[1]<0)f.u=[-f.u[0],-f.u[1]]
 return f
})()
/** Where the frame's and the transom's face stands: 5 mm inside the shaft face (k, m toward the walk). */
export const LIFT_D_FACE=-.005
/** On 3F and 4F the hall's own wall runs round the shaft (the lift ring is a hole in those floors): it is left open
 * along the door face (CommerceSite.openings), so the glass and the door front stand there instead. */
export const liftDOpening=():number[][]=>{const F=liftDFace,h=F.len/2-.02,at=(s:number,k:number)=>[F.mid[0]+F.u[0]*s+F.out[0]*k,F.mid[1]+F.u[1]*s+F.out[1]*k]
 const r=[at(-h,-.3),at(h,-.3),at(h,.3),at(-h,.3)];return [...r,r[0]].map(p=>[Math.round(p[0]*1000)/1000,Math.round(p[1]*1000)/1000])}
export type LiftDPart={kind:string;s:number;k:number;w:number;d:number;y0:number;y1:number}
/** The boxes of the front at one floor, in the face's frame: `s` along u from the face's middle, `k` toward the walk
 * from the face (negative: inside the shaft), heights above that floor. */
export function liftDParts():LiftDPart[]{
 const D=LIFT_D,out:LiftDPart[]=[],jf=LIFT_D_FACE,j=jf-.04
 const leaf=D.half-D.seam/2,kd=jf-D.recess-.025
 for(const s of [-1,1]){out.push({kind:'frame',s:s*(D.half+D.jamb/2),k:j,w:D.jamb,d:.08,y0:0,y1:D.head})
  out.push({kind:'door',s:s*(D.seam/2+leaf/2),k:kd,w:leaf,d:.05,y0:0,y1:D.door})}
 out.push({kind:'frame',s:0,k:j,w:2*(D.half+D.jamb),d:.08,y0:D.head-.2,y1:D.head})
 // The dark back behind the leaves: past the jambs and the head's lower edge, so no light shows round the leaves (p58).
 out.push({kind:'seam',s:0,k:kd-.035,w:2*D.half+D.jamb,d:.01,y0:0,y1:D.head-.1})
 out.push({kind:'sill',s:0,k:j-.05,w:2*D.half,d:.17,y0:-.02,y1:.004})
 out.push({kind:'transom',s:0,k:j+.03,w:2*(D.half+D.jamb),d:.02,y0:D.head,y1:D.transom})
 return out
}
/** p58 (QA, busta-3f: the hall wall is cut open along the whole door face, 2.75 m, but the front is 1.48 m wide, so the
 * shaft and the void behind it showed on both sides of the frame): the hall wall made good round the front on the
 * floor the player is on, [s0,s1,y0,y1] on the door face, from the frame to the wall's corners and over the transom.
 * HALL: the hall's height, wall, skirting and rail as CommerceView draws them for these two floors. */
export const HALL={height:3.1,wall:0xcec6b7,base:0x8b877d,rail:0x938879} as const
export const liftDWall=():[number,number,number,number][]=>{const e=liftDFace.len/2+.02,f=LIFT_D.half+LIFT_D.jamb
 return [[-e,-f,0,HALL.height],[f,e,0,HALL.height],[-f,f,LIFT_D.transom,HALL.height]]}
function liftSignD(){
 const c=document.createElement('canvas');c.width=512;c.height=160;const p=c.getContext('2d')!
 p.fillStyle='#f1f2ee';p.fillRect(0,0,512,160)
 p.fillStyle='#28665e';p.fillRect(8,8,144,144)
 p.fillStyle='#ffffff';p.font='bold 112px sans-serif';p.textAlign='center';p.textBaseline='middle';p.fillText('D',80,84,120)
 p.textAlign='left';p.fillStyle='#1c1c1c';p.font='bold 54px sans-serif';p.fillText('エレベーター',172,58,326)
 p.fillStyle='#3a3a3a';p.font='34px sans-serif';p.fillText('Elevator D · 2F 3F 4F',174,118,326)
 const t=new T.CanvasTexture(c as HTMLCanvasElement);t.colorSpace=T.SRGBColorSpace;return t
}
/** Draws lift D's shaft glass and its three fronts into `parent`, and the hall wall round the front of the floor at
 * `hall` m (3F or 4F, when the player is in that hall); returns the disposer. */
export function drawLiftD(parent:T.Object3D,hall?:number){
 const g=new T.Group();g.name='busta-lift-d';parent.add(g)
 const geos:T.BufferGeometry[]=[],mats:T.Material[]=[],texs:T.Texture[]=[],box=new T.BoxGeometry();geos.push(box)
 const F=liftDFace,yaw=-Math.atan2(F.u[1],F.u[0]),ry=Math.atan2(F.out[0],F.out[1])
 const at=(s:number,k:number):P=>[F.mid[0]+F.u[0]*s+F.out[0]*k,F.mid[1]+F.u[1]*s+F.out[1]*k]
 const look=(kind:string)=>{
  const tex=kind==='door'?hairline(BUSTA_LIFT.leaf,BUSTA_LIFT.leafEdge):kind==='frame'||kind==='transom'?hairline(BUSTA_LIFT.frame,BUSTA_LIFT.frameEdge,1):undefined
  if(tex)texs.push(tex)
  const m=kind==='glass'?new T.MeshStandardMaterial({color:0x9fb6bd,roughness:.08,metalness:.1,transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide})
   :new T.MeshStandardMaterial({color:kind==='seam'?0x141818:kind==='sill'?0x9a9e9a:0xffffff,map:tex??null,
    roughness:kind==='door'?.26:kind==='seam'?.9:.38,metalness:kind==='door'?.5:kind==='seam'?0:.4})
  mats.push(m);return m}
 const batches=new Map<string,T.Matrix4[]>(),o=new T.Object3D()
 const put=(kind:string,x:number,z:number,w:number,d:number,y0:number,y1:number,ang=yaw)=>{o.position.set(x,(y0+y1)/2,z);o.scale.set(w,y1-y0,d);o.rotation.set(0,ang,0);o.updateMatrix()
  if(!batches.has(kind))batches.set(kind,[]);batches.get(kind)!.push(o.matrix.clone())}
 // The shaft's glass walls (2 cm, just inside the ring), the door face open over each door's width up to its transom.
 const t=.02,open=LIFT_D.half+LIFT_D.jamb+.01
 for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length],len=Math.hypot(q[0]-p[0],q[1]-p[1]),u=[(q[0]-p[0])/len,(q[1]-p[1])/len]
  const mid=[(p[0]+q[0])/2,(p[1]+q[1])/2],c=[(ring[0][0]+ring[2][0])/2,(ring[0][1]+ring[2][1])/2]
  let n=[u[1],-u[0]];if((c[0]-mid[0])*n[0]+(c[1]-mid[1])*n[1]<0)n=[-n[0],-n[1]]
  const a=-Math.atan2(u[1],u[0]),piece=(s0:number,s1:number,y0:number,y1:number)=>{if(s1-s0<.01||y1-y0<.01)return
   const m=(s0+s1)/2;put('glass',mid[0]+u[0]*m+n[0]*t/2,mid[1]+u[1]*m+n[1]*t/2,s1-s0,t,y0,y1,a)}
  if(i!==F.i){piece(-len/2,len/2,0,LIFT_D_TOP);continue}
  // along this edge's own direction, the door's centre is at 0 (the face's middle)
  piece(-len/2,-open,0,LIFT_D_TOP);piece(open,len/2,0,LIFT_D_TOP)
  let y=0;for(const fl of LIFT_D_FLOORS){piece(-open,open,y,fl.y-.02);y=fl.y+LIFT_D.transom}piece(-open,open,y,LIFT_D_TOP)
 }
 for(const fl of LIFT_D_FLOORS)for(const b of liftDParts()){const [x,z]=at(b.s,b.k);put(b.kind,x,z,b.w,b.d,fl.y+b.y0,fl.y+b.y1)}
 for(const [kind,ms] of batches){const m=look(kind),im=new T.InstancedMesh(box,m,ms.length);ms.forEach((mm,i)=>im.setMatrixAt(i,mm));im.computeBoundingSphere()
  im.name='busta-lift-'+kind;if(kind==='glass')im.renderOrder=2;g.add(im)}
 if(hall!==undefined){
  // 4 mm in front of the shaft glass, which it hides; panels in world metres like the wall they join.
  const pos:number[]=[],k=.004
  for(const [s0,s1,y0,y1] of liftDWall()){const [ax,az]=at(s0,k),[bx,bz]=at(s1,k),a=hall+y0,b=hall+y1
   pos.push(ax,a,az, bx,a,bz, bx,b,bz, ax,a,az, bx,b,bz, ax,b,az)}
  const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute(pos,3));wg.computeVertexNormals();worldUV(wg,finishMetres['wall-panel']);geos.push(wg)
  const tex=finishTexture('wall-panel'),wm=new T.MeshStandardMaterial({color:HALL.wall,map:tex,roughness:.73});wm.color.multiplyScalar(1.12);texs.push(tex);mats.push(wm)
  const w=new T.Mesh(wg,wm);w.name='lift-d-wall';g.add(w)
  // The hall's skirting and handrail carried on to the frame (same sizes as CommerceView's).
  for(const [name,color,y,h,d] of [['lift-d-skirting',HALL.base,.16,.31,.09],['lift-d-rail',HALL.rail,1.1,.075,.095]] as [string,number,number,number,number][]){
   const m=new T.MeshStandardMaterial({color,roughness:.73});mats.push(m)
   for(const [s0,s1] of liftDWall().slice(0,2)){const [x,z]=at((s0+s1)/2,0),o=new T.Mesh(box,m);o.name=name;o.position.set(x,hall+y,z);o.scale.set(s1-s0,h,d);o.rotation.y=yaw;g.add(o)}}
 }
 // Sign on the transom, indicator in the head, call plate on the right-hand jamb, all facing the walk.
 const plane=(name:string,tex:T.Texture|undefined,w:number,h:number,s:number,k:number,y:number)=>{if(!tex)return;texs.push(tex)
  const pg=new T.PlaneGeometry(w,h),pm=new T.MeshBasicMaterial({map:tex});geos.push(pg);mats.push(pm)
  const q=new T.Mesh(pg,pm),[x,z]=at(s,k);q.name=name;q.position.set(x,y,z);q.rotation.y=ry;g.add(q)}
 // The lamps: the floor the car waits at; at the end floors the one way it can go lit, on 3F neither (no direction yet).
 const k=LIFT_D_FACE+.002
 LIFT_D_FLOORS.forEach((fl,i)=>{const up=i<LIFT_D_FLOORS.length-1,down=i>0,ends=!(up&&down)
  plane('lift-d-sign',typeof document==='undefined'?undefined:liftSignD(),1.3,.406,0,k,fl.y+LIFT_D.head+.36)
  plane('lift-indicator',indicator(BUSTA_LIFT,fl.floor,ends&&up,ends&&down),.5,.16,0,k,fl.y+LIFT_D.head-.1)
  plane('lift-call',callPlate(BUSTA_LIFT,up,down),.1,.3,LIFT_D.half+LIFT_D.jamb/2,k,fl.y+1.1)})
 return ()=>{parent.remove(g);g.traverse(q=>{if((q as T.InstancedMesh).isInstancedMesh)(q as T.InstancedMesh).dispose()});for(const x of geos)x.dispose();for(const m of mats)m.dispose();for(const x of texs)x.dispose()}
}
