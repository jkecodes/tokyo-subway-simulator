import * as T from 'three'
import {datum,floorLabel,serviceName} from './profiles.ts'
import {StationWalk} from './walk.ts'
import type {Choice} from './connection.ts'
/** Original schematic interior, metric in local coordinates; stations share construction
 * details, not a recycled floor sequence. No railway operator photos or diagram textures. */
export class StationView {
 readonly walk:StationWalk;readonly choice:Choice;look=0;pitch=0
 private scene=new T.Scene();private camera=new T.PerspectiveCamera(66,1,.05,175)
 private material=new Map<number,T.MeshStandardMaterial>();private cube=new T.BoxGeometry();private bits:T.InstancedMesh[]=[]
 private signs:{t:T.CanvasTexture;g:T.PlaneGeometry;m:T.MeshBasicMaterial}[]=[]
 private cabin:T.Group;private leaves:T.Mesh[]=[];private wings:T.Mesh[]=[];private readerLamp:T.Mesh
 constructor(walk:StationWalk,choice:Choice){
  this.walk=walk;this.choice=choice;const sheet=walk.sheet,scene=this.scene
  const warm=sheet.code==='BX';scene.background=new T.Color(0xb7bec1);scene.fog=new T.FogExp2(0xc0c5be,.012)
  scene.add(new T.HemisphereLight(0xfffbf1,0xb0b5bb,2));const key=new T.DirectionalLight(0xffe2b8,1.65);key.position.set(-18,42,13);scene.add(key)
  const instance=new Map<number,T.Matrix4[]>(),temp=new T.Object3D()
  const mat=(col:number)=>{let v=this.material.get(col);if(!v){v=new T.MeshStandardMaterial({color:col,roughness:.78});this.material.set(col,v)}return v}
  const box=(x:number,y:number,z:number,w:number,h:number,l:number,col:number,ry=0,rx=0)=>{
   temp.position.set(x,y,z);temp.rotation.set(rx,ry,0,'YXZ');temp.scale.set(w,h,l);temp.updateMatrix()
   const arr=instance.get(col)??[];arr.push(temp.matrix.clone());instance.set(col,arr)}
  const loose=(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,l:number,col:number)=>{const m=new T.Mesh(this.cube,mat(col));m.scale.set(w,h,l);m.position.set(x,y,z);parent.add(m);return m}
  const sign=(d:number,a:string,b:string,c:string,reverse=false,above=3.12)=>{
   const p=walk.sample(d),yaw=p.yaw+(reverse?Math.PI:0),cn=document.createElement('canvas');cn.width=960;cn.height=180;const g=cn.getContext('2d')!
   g.fillStyle='#18282c';g.fillRect(0,0,960,180);g.fillStyle=warm?'#f3973a':'#6fd1a4';g.fillRect(0,0,54,180)
   g.textBaseline='middle';g.fillStyle='#ffffff';g.font='bold 55px "Noto Sans JP Variable",sans-serif';g.fillText(a,72,53,860)
   g.fillStyle='#cad9dc';g.font='32px "Noto Sans JP Variable",sans-serif';g.fillText(b,72,117,850)
   g.font='20px sans-serif';g.fillText(c,73,158,850)
   const t=new T.CanvasTexture(cn);t.colorSpace=T.SRGBColorSpace;const m=new T.MeshBasicMaterial({map:t,side:T.DoubleSide}),geo=new T.PlaneGeometry(3.55,.68),mesh=new T.Mesh(geo,m)
   mesh.position.set(p.x,p.y+above,p.z);mesh.rotation.y=yaw;scene.add(mesh);this.signs.push({t,g:geo,m})
  }
  for(let i=0;i+1<walk.nodes.length;i++){
   const a=walk.nodes[i],b=walk.nodes[i+1],dx=b.x-a.x,dz=b.z-a.z,dy=datum(b.floor)-datum(a.floor),run=Math.hypot(dx,dz),span=walk.marks[i+1]-walk.marks[i],yaw=Math.atan2(dx,dz),x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(datum(a.floor)+datum(b.floor))/2
   const width=(a.after==='hall'?5.9:a.after==='lift'?2.2:3.55),crossX=Math.cos(yaw),crossZ=-Math.sin(yaw)
   if(a.after==='lift'){
     for(const h of [datum(a.floor),datum(b.floor)]){box(a.x,h-.08,a.z,3,.16,3.2,0x939c9a);box(a.x,h+2.65,a.z,2.6,.20,2.45,0x465963);box(a.x+1.14,h+1.1,a.z,.25,.38,.26,0x248187)}
     for(const edge of [-1,1])box(a.x+edge*1.20,y+1.4,a.z,.10,Math.abs(dy)+2.8,2.5,0x677d87)
     continue
   }
   const slope=-Math.atan2(dy,run),stair=a.after!=='hall'
   if(stair){
    const steps=Math.ceil(Math.abs(dy)/.164);for(let n=0;n<steps;n++){const k=(n+.5)/steps,ey=datum(a.floor)+(n+1)/steps*dy
     box(a.x+dx*k,ey-.1,a.z+dz*k,width,.20,run/steps+.015,n%2&&a.after==='escalator'?0x61717a:0x798b8e,yaw)
     box(a.x+dx*(k-.34/steps),ey+.004,a.z+dz*(k-.34/steps),width,.009,.045,0xd6c269,yaw)}
    for(const side of [-1,1]){box(x+crossX*side*(width/2-.06),y+.74,z+crossZ*side*(width/2-.06),.13,.68,span,0x8b9a9c,yaw,slope);box(x+crossX*side*(width/2-.06),y+1.11,z+crossZ*side*(width/2-.06),.15,.08,span,0x34454b,yaw,slope)}
   }else{
    box(x,y-.10,z,width,.20,run+.12,0xbdc2bd,yaw)
    for(let k=1;k<run-.5;k+=1.8)box(a.x+dx*k/run,y+.003,a.z+dz*k/run,width,.006,.025,0xa4aaa5,yaw)
    box(x+crossX*1.58,y+.014,z+crossZ*1.58,.29,.028,run,0xd6b246,yaw)
   }
   const margin=Math.min(2,run*.17),open=Math.max(.1,run-2*margin),h=stair?3.25:4.15
   for(const side of [-1,1]){
    const off=side*(width/2+.12);box(x+crossX*off,y+h/2,z+crossZ*off,.18,h,open,stair?0xb6c0bd:0xe1ded1,yaw,slope)
    box(x+crossX*(off-side*.10),y+1.25,z+crossZ*(off-side*.10),.03,.17,open,sheet.accent,yaw,slope)
    if(!stair)for(let k=4;k<run-2;k+=6.4)box(a.x+dx*k/run+crossX*(off-side*.05),y+h*.48,a.z+dz*k/run+crossZ*(off-side*.05),.32,h*.96,.50,warm?0xd0c9b8:0xc2cdcc,yaw)
   }
   box(x,y+h+.12,z,width+.28,.20,span+.5,0xc0c4bc,yaw,slope)
   for(let k=Math.min(3,run/2);k<run-.3;k+=5.3){const rt=k/run;box(a.x+dx*rt,datum(a.floor)+dy*rt+h-.04,a.z+dz*rt,2.4,.06,.26,0xfff1c4,yaw)}
  }
  const door=walk.sample(walk.gate),near=walk.sample(walk.gate-.1),turn=near.yaw,owner=new T.Group();owner.rotation.y=turn;owner.position.set(door.x,door.y,door.z);scene.add(owner)
  for(const i of [-2,-1,1,2]){
   const xx=i<0?(i+.5)*1.6:(i-.5)*1.6
   loose(owner,xx,.51,0,.49,1.02,1.70,0x7e969c);loose(owner,xx,1.05,0,.51,.065,1.70,0x263e44);loose(owner,xx,1.095,.49,.28,.025,.24,0x4a958f)
  }
  for(const side of [-1,1])this.wings.push(loose(owner,side*.35,.65,0,.59,.55,.09,0xcc644b))
  this.readerLamp=loose(owner,.8,1.096,.49,.20,.022,.13,0xf99544)
  this.cabin=new T.Group();scene.add(this.cabin)
  loose(this.cabin,0,-.07,0,2.22,.14,2.4,0x9ba29b);loose(this.cabin,0,2.4,0,2.28,.1,2.42,0xd8d5b8)
  loose(this.cabin,0,1.13,-1.19,2.22,2.26,.09,0xbac7c9)
  for(const side of [-1,1]){loose(this.cabin,side*1.1,1.13,0,.08,2.26,2.36,0xc2caca);loose(this.cabin,side*1.03,.94,0,.06,.07,1.96,0x758a8e);this.leaves.push(loose(this.cabin,side*.53,1.14,1.17,1.07,2.25,.08,0xa8b9bd))}
  const gate=walk.access==='transfer'?sheet.transferGate:sheet.publicGate!
  sign(walk.gate-2.1,'↑ '+gate,sheet.en+' · '+(walk.access==='public'?'Public entrance':'JR transfer gate'),serviceName(sheet.code));sign(walk.gate+2.3,'↑ '+(walk.access==='public'?'出口':'JR線のりかえ'),'Exit / transfer · '+sheet.en,gate,true)
  sign(walk.length-4,'↑ '+walk.track+'番線　'+serviceName(sheet.code),sheet.en+' · Track '+walk.track,floorLabel(sheet.platformFloor))
  sign(3,'JR '+sheet.station,walk.access==='public'?'Public concourse':'Conventional platform',floorLabel(walk.access==='public'?sheet.gateFloor:sheet.conventionalFloor),true)
  for(let i=1;i+1<walk.nodes.length;i++){const n=walk.nodes[i];if(n.after==='hall'&&n.tag&&n.tag.charAt(0)==='B')sign(walk.marks[i]+1,'↑ 新幹線　'+n.tag,'Shinkansen concourse',sheet.en)}
  // Deck visible beyond endpoint in both orientations. Boundaries stay in walk, not camera.
  for(const d of [0,walk.length]){const p=walk.sample(d),out=d===0?1:-1,fac=out*8
    const px=p.x+Math.sin(p.yaw)*fac,pz=p.z+Math.cos(p.yaw)*fac
    box(px,p.y-.11,pz,8,.22,16.1,0xb2bab3,p.yaw);box(px,p.y+4.18,pz,8,.18,16.1,0xc7c8bf,p.yaw)
    box(p.x+Math.sin(p.yaw)*fac*1.95,p.y+2,p.z+Math.cos(p.yaw)*fac*1.95,8,4,.18,0xc5c9bf,p.yaw)
    box(px,p.y+4.06,pz,3,.06,.35,0xffefc4,p.yaw)
  }
  for(const [c,arr] of instance){const m=new T.InstancedMesh(this.cube,mat(c),arr.length);arr.forEach((v,i)=>m.setMatrixAt(i,v));scene.add(m);this.bits.push(m)}
 }
 render(r:T.WebGLRenderer,aspect:number){const w=this.walk,p=w.sample(),a=w.sample(w.position-.35),b=w.sample(w.position+.35)
  const away=w.inbound?0:Math.PI,yaw=Math.hypot(b.x-a.x,b.z-a.z)>.001?Math.atan2(a.x-b.x,a.z-b.z):p.yaw
  const pSide=w.lateral;this.camera.position.set(p.x+Math.cos(yaw)*pSide,p.y+1.65,p.z-Math.sin(yaw)*pSide)
  this.camera.rotation.set(this.pitch+(w.inbound?1:-1)*Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z)||1)*.22,yaw+this.look+away,0,'YXZ');this.camera.aspect=aspect;this.camera.updateProjectionMatrix()
  const c=w.cabin;this.cabin.visible=!!c;if(c){this.cabin.position.set(p.x,p.y,p.z);this.cabin.rotation.y=yaw+away;const total=2.8+Math.abs(c.end-c.start)/1.9;const slide=Math.max(0,1-c.t/.9,(c.t-total+.85)/.85);this.leaves.forEach((v,i)=>v.position.x=(i?1:-1)*(.53+slide*.94))}
  const moving=!!w.lastFare&&Math.abs(w.position-w.gate)<1.15||w.armed;this.wings.forEach((v,i)=>{v.scale.x=moving?.14:.59;v.position.x=(i?1:-1)*(moving?.56:.35)})
  ;(this.readerLamp.material as T.MeshStandardMaterial).color.setHex(w.denied?0xe1644c:moving?0x75db77:0xf99544)
  r.setRenderTarget(null);r.render(this.scene,this.camera)
 }
 dispose(){this.bits.forEach(m=>m.dispose());this.signs.forEach(x=>{x.g.dispose();x.t.dispose();x.m.dispose()});this.material.forEach(m=>m.dispose());this.cube.dispose();this.scene.clear()}
}
