import type {Painter} from '../scene/venue.ts'
import * as T from 'three'
import {frame,KamataWalk,type Face} from './walk.ts'
import {buildKamataStreetBackdrop} from '../surface/kamata-street-backdrop.ts'
import type {LightMode} from '../scene/materials.ts'
import {plainBack} from '../scene/sign-back.ts'
/** Schematic station interior around the authored path; exact line/side facts are separate from the mesh. */
export class KamataView{
 readonly walk:KamataWalk;readonly camera=new T.PerspectiveCamera(68,1,.05,500)
 readonly scene=new T.Scene();look=0;pitch=0
 private box=new T.BoxGeometry();private resources:{dispose():void}[]=[this.box];private street?:T.Group
 private liftFloor?:T.Mesh
 constructor(from:Face,to:Face,lift:boolean,mode:LightMode='day'){const w=this.walk=new KamataWalk(from,to,lift),night=mode==='night'
  this.scene.userData.venue='street';this.scene.background=new T.Color(night?0x222b42:0xb4cbd6);this.scene.fog=new T.FogExp2(night?0x222b42:0xb4cbd6,.0035)
  this.scene.add(new T.HemisphereLight(night?0xc9d8f9:0xeaf6ff,0xbbad99,1.8))
  const sun=new T.DirectionalLight(night?0xa9bdff:0xffe7c4,1.45);sun.position.set(-80,120,30);this.scene.add(sun)
  if(w.pts.some(n=>n.out)){this.street=buildKamataStreetBackdrop(frame,{mode});this.scene.add(this.street)}
  const buckets=new Map<number,T.Matrix4[]>(),m=new T.Object3D()
  const box=(x:number,y:number,z:number,sx:number,sy:number,sz:number,ry:number,rx:number,color:number)=>{
   m.position.set(x,y,z);m.rotation.set(rx,ry,0,'YXZ');m.scale.set(sx,sy,sz);m.updateMatrix()
   const group=buckets.get(color)??[];group.push(m.matrix.clone());buckets.set(color,group)}
  for(let i=1;i<w.pts.length;i++){const a=w.pts[i-1],b=w.pts[i],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),len=Math.hypot(run,dy),slope=-Math.atan2(dy,run)
   if(a.out&&b.out){if(w.legs[i-1]==='lift'){const mat=new T.MeshStandardMaterial({color:0x586b70});this.resources.push(mat);this.liftFloor=new T.Mesh(this.box,mat);this.liftFloor.scale.set(2,.14,2);this.liftFloor.position.set(a.x,a.y-.07,a.z);this.scene.add(this.liftFloor)
     for(const side of [-1,1])box(a.x+side*1.1,(a.y+b.y)/2+1.4,a.z,.09,Math.abs(dy)+2.8,1.85,0,0,0x93a6a5)}
    continue}
   const x=(a.x+b.x)/2,y=(a.y+b.y)/2,z=(a.z+b.z)/2
   if(Math.abs(dy)>1){const count=Math.ceil(Math.abs(dy)/.16);for(let j=0;j<count;j++){const f=(j+.5)/count;box(a.x+dx*f,a.y+dy*f-.08,a.z+dz*f,4.2,.19,run/count+.04,yaw,0,0xc4c3bc)}}
   else box(x,y-.09,z,4.4,.18,len+.15,yaw,slope,0xc6c5be)
   box(x,y+3.65,z,4.7,.17,len+.2,yaw,slope,0xe0dfda);box(x,y+3.51,z,.11,.06,len*.9,yaw,slope,0xfff6d6)
   for(const side of [-1,1])box(x+side*2.25*Math.cos(yaw),y+1.45,z-side*2.25*Math.sin(yaw),.14,3.2,len+.1,yaw,slope,0xb5bdba)
  }
  for(const [index,d] of w.readers.entries()){const v=w.sample(d),ahead=w.sample(Math.min(w.length,d+3))
   // A readable board on the far side of each reader gives a first-person destination
   // cue even at a change of direction. Original artwork, not operator assets.
   const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160
   const ctx=canvas.getContext('2d')!;ctx.fillStyle='#202c39';ctx.fillRect(0,0,768,160);ctx.fillStyle=index===0?'#f3c34c':'#71d5b9';ctx.fillRect(0,0,15,160)
   ctx.fillStyle='white';ctx.font='bold 48px sans-serif';ctx.fillText(index===0?'↑ 出場 · のりかえ':'↑ 入場 · ホーム',32,62,700)
   const name=w.to==='AP'?'Keikyu Kamata':w.to==='JK'?'JR Kamata':'Tokyu Kamata'
   ctx.font='34px sans-serif';ctx.fillText((index===0?'Exit / transfer':'Enter / platform')+'  ·  '+name,32,123,700)
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;const geo=new T.PlaneGeometry(3.1,.65)
   const mat=plainBack(new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})),sign=new T.Mesh(geo,mat);sign.position.set(ahead.x,ahead.y+2.50,ahead.z)
   sign.rotation.y=Math.atan2(v.x-ahead.x,v.z-ahead.z);this.scene.add(sign);this.resources.push(tex,geo,mat)
   for(const s of [-1,1]){const x=v.x+s*Math.cos(v.yaw)*.75,z=v.z-s*Math.sin(v.yaw)*.75
    box(x,v.y+.48,z,.48,.96,1.6,v.yaw,0,0x898f90);box(x,v.y+.99,z,.36,.08,.49,v.yaw,0,0x478d9e)}}
  for(const [color,ts] of buckets){const mat=new T.MeshStandardMaterial({color}),mesh=new T.InstancedMesh(this.box,mat,ts.length);ts.forEach((t,i)=>mesh.setMatrixAt(i,t));this.scene.add(mesh);this.resources.push(mat,mesh)}
 }
 render(r:Painter,aspect:number){const w=this.walk,p=w.sample(),a=w.sample(w.distance-.4),b=w.sample(w.distance+.4),ang=Math.hypot(b.x-a.x,b.z-a.z)>.02?Math.atan2(a.x-b.x,a.z-b.z):p.yaw
  if(this.liftFloor&&w.lift!==undefined){const a=w.pts[w.lift],b=w.pts[w.lift+1];this.liftFloor.position.y=Math.max(Math.min(a.y,b.y),Math.min(Math.max(a.y,b.y),p.y))-.07}
  // Exterior shells are context only: never draw a closed shop wall across a modeled indoor passage.
  if(this.street)this.street.visible=w.pts[p.segment].out===true&&w.pts[p.segment+1].out===true
  this.camera.position.set(p.x,p.y+1.62,p.z);this.camera.rotation.set(this.pitch,ang+this.look,0,'YXZ');this.camera.aspect=aspect;this.camera.updateProjectionMatrix();r.setRenderTarget(null);r.render(this.scene,this.camera)}
 dispose(){this.street?.userData.dispose();for(const r of this.resources)r.dispose();this.scene.clear()}
}
