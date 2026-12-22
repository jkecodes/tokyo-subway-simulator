import type {Painter} from '../scene/venue.ts'
import * as T from 'three'
import {displayCode} from '../identity.ts'
import {font} from '../scene/materials.ts'
import {TransferWalk,spine,spurs,sample,gateG,gateH,type End,type Point} from './walk.ts'
/** Original schematic geometry: one continuous public path, intentional openings into
 * the two public landings. No architectural photo textures or retail interiors. */
export class PassageView{
 walk:TransferWalk;look=0;pitch=0
 private scene=new T.Scene();readonly camera=new T.PerspectiveCamera(67,1,.045,125)
 private cube=new T.BoxGeometry();private mats:T.Material[]=[];private batches:T.InstancedMesh[]=[];private signs:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[]=[]
 constructor(start:End){
  this.walk=new TransferWalk(start);const s=this.scene
  s.background=new T.Color(0x555c62);s.fog=new T.FogExp2(0xb7bdbe,.012)
  s.add(new T.HemisphereLight(0xfff7e7,0xe4d1c0,2.0))
  const light=new T.DirectionalLight(0xfff7e8,1.7);light.position.set(11,23,4);s.add(light)
  const mats=new Map<number,T.Matrix4[]>(),o=new T.Object3D()
  const box=(x:number,y:number,z:number,w:number,h:number,l:number,yaw:number,col:number,slope=0)=>{
   o.position.set(x,y,z);o.rotation.set(-slope,yaw,0,'YXZ');o.scale.set(w,h,l);o.updateMatrix()
   const b=mats.get(col)??[];b.push(o.matrix.clone());mats.set(col,b)
  }
  const poster=(p:Point,yaw:number,ja:string,en:string,w=2.55,h=.57,accent='#ecad47')=>{
   const c=document.createElement('canvas');c.width=896;c.height=192;const g=c.getContext('2d')!
   g.fillStyle='#202d34';g.fillRect(0,0,c.width,c.height);g.fillStyle=accent;g.fillRect(0,0,14,c.height);g.fillStyle='white';g.textAlign='center';g.textBaseline='middle'
   for(const [t,y,f] of [[ja,60,63],[en,140,43]] as const){let px:number=f;do{g.font='600 '+px+'px '+font;if(g.measureText(t).width<854)break;px--}while(px>18);g.fillText(t,453,y)}
   const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;const m=new T.MeshBasicMaterial({map:tx});const mesh=new T.Mesh(new T.PlaneGeometry(w,h),m);mesh.position.set(p.x,p.y,p.z);mesh.rotation.y=yaw;s.add(mesh);this.signs.push(mesh)
  }
  const gallery=(a:Point,b:Point,width:number,h:number,wall:number,floor:number,isSpur=false)=>{
   const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),slope=Math.atan2(dy,len),n=Math.max(1,Math.ceil(len/2.2))
   for(let j=0;j<n;j++){
    const u=(j+.5)/n,x=a.x+dx*u,z=a.z+dz*u,y=a.y+dy*u,span=len/n
    const put=(off:number,up:number,w:number,high:number,l:number,col:number,sl=0)=>box(x+Math.cos(yaw)*off,y+up,z-Math.sin(yaw)*off,w,high,l,yaw,col,sl)
    // Sloping structure is stepped (not an asserted wheelchair route).
    if(Math.abs(dy)>1){const steps=Math.ceil(Math.abs(dy/n)/.15);for(let j=0;j<steps;j++){const f=(j+.5)/steps-.5;box(x+dx/n*f,y+dy/n*f-.09,z+dz/n*f,width,.18,span/steps+.018,yaw,0xb8b9b4)}}else put(0,-.08,width,.16,span+.05,floor)
    put(0,h+.05,width+.22,.16,Math.hypot(span,dy/n)+.05,0xe0ddcf,slope)
    // Open square at a bend, not a sealed wall across the adjoining bay.
    for(const side of [-1,1]){if(!isSpur&&Object.values(spurs).some(v=>{const p=sample(v.at);return side===v.sign&&Math.hypot(p.x-x,p.z-z)<3.3}))continue
      if(isSpur&&j<Math.ceil(2.45/span))continue
      put(side*width/2,h/2,.15,h,span+.09,wall,slope);put(side*(width/2-.09),.56,.075,1.12,span+.05,0xa4aaa8,slope);if(j%2===0)put(side*(width/2-.095),h*.52,.018,h*.91,.025,0x929794,slope)
      put(side*(width/2-.15),1.19,.065,.055,span+.05,0xb8a17b,slope)
    }
    if(j%3===0)put(0,h-.06,.31,.06,Math.min(1.9,span),0xffedd1,slope)
    put(-.65,.018,.22,.025,span+.015,0xd0ac54,slope)
    if(j%2===0)put(0,.015,width,.018,.027,0x969f9e)
   }
  }
  for(let i=1;i<spine.length;i++)gallery(spine[i-1],spine[i],4.9,3.45,0xd1cfc5,0xcbc7bd)
  for(const [id,v] of Object.entries(spurs)){
   const p=sample(v.at),angle=p.yaw+v.sign*Math.PI/2,u={x:p.x-Math.sin(angle)*v.length,y:p.y,z:p.z-Math.cos(angle)*v.length},atrium=id==='atrium',h=atrium?8.4:3.9,w=atrium?8:4.2
   gallery(p,u,w,h,atrium?0xc3cecf:0xbaaf9d,atrium?0xd4d0bf:0xc5b3a1,true)
   // Keep the stopping point inside a composed space, not directly against a text plane.
   const far={x:u.x-Math.sin(angle)*5.6,y:u.y,z:u.z-Math.cos(angle)*5.6}
   gallery(u,far,w,h,atrium?0xc3cecf:0xbaaf9d,atrium?0xd4d0bf:0xc5b3a1)
   const detail=(x:number,y:number,dist:number,width:number,height:number,depth:number,c:number)=>
    box(u.x+Math.cos(angle)*x-Math.sin(angle)*dist,u.y+y,u.z-Math.sin(angle)*x-Math.cos(angle)*dist,width,height,depth,angle,c)
   detail(0,h/2,5.58,w+.22,h,.22,atrium?0xc5dce0:0xbdad94)
   if(atrium){
    // Original interpretation of the B2 double-height, daylit station plaza. High glazing,
    // reveals and rafters suggest the public volume; not a replica of shops or the skyline.
    for(let x=-3.8;x<3.82;x+=.95){detail(x,4.9,5.38,.075,6.86,.12,0x637a84);detail(x,8.08,.8,.09,.20,9.6,0x87959b)}
    for(const y of [1.55,3.8,6.3,7.95])detail(0,y,5.31,7.9,.085,.13,0x647983)
    for(const side of [-1,1]){detail(side*3.7,3.95,.65,.55,7.9,.65,0xc8c7bf);detail(side*3.46,.7,3.7,.68,1.4,3.25,0xa69a88)}
   }else{
    // Exit B3 marker + open public vestibule, separated from unmodeled private shopping space.
    for(const side of [-1,1]){detail(side*1.38,1.44,5.31,1.1,2.88,.08,0x879b9d);detail(side*.90,1.45,5.20,.08,2.90,.14,0x52646b);detail(side*1.4,1.14,5.13,.89,.06,.12,0xc1c0b5)}
    detail(0,2.97,5.16,w,.16,.15,0x705943)
   }
   poster({x:far.x+Math.sin(angle)*.45,y:u.y+(atrium?2.8:2.38),z:far.z+Math.cos(angle)*.45},angle,atrium?'ステーションアトリウム':'B3 出口 · ビジネスタワー',atrium?'Station Atrium · B2':'Exit B3 · Business Tower',atrium?3.6:2.9,.64)

  }
  // Close the walkable model boundary behind each platform transition.
  for(const d of [0,spine.at(-1)!.d]){const p=sample(d),side=d===0?-1:1;box(p.x-side*Math.sin(p.yaw)*.65,p.y+1.65,p.z-side*Math.cos(p.yaw)*.65,5.0,3.3,.12,p.yaw,0xa3a8a4)}
  for(const d of [5,28,91,164,247,279,337,412,gateH-13,483]){
    const p=sample(d)
    for(const side of [1,-1]){
      const name=side>0?'虎ノ門ヒルズ駅':'虎ノ門駅',en=side>0?displayCode('H06')+' · Toranomon Hills':displayCode('G07')+' · Toranomon'
      poster({x:p.x+side*Math.sin(p.yaw)*.06,y:p.y+2.61,z:p.z+side*Math.cos(p.yaw)*.06},p.yaw+(side>0?0:Math.PI),name+' ↑',en,2.55,.55,side>0?'#b0b6c1':'#ed9a30')
    }
  }
  for(const d of [gateG,gateH]){const p=sample(d);for(const side of [-1,1]){const x=p.x+Math.cos(p.yaw)*side*.69,z=p.z-Math.sin(p.yaw)*side*.69
   box(x,p.y+.47,z,.38,.94,1.40,p.yaw,0x738a91);box(x,p.y+.97,z,.4,.07,1.42,p.yaw,0x333c40);box(x,p.y+1.02,z,.26,.02,.37,p.yaw,0x35abbe)}
   const title=d===gateG?'西新橋方面改札':'虎ノ門ヒルズ駅　改札'
   for(const side of [1,-1])poster({x:p.x-side*Math.sin(p.yaw)*2.85,y:p.y+2.24,z:p.z-side*Math.cos(p.yaw)*2.85},p.yaw+(side>0?0:Math.PI),title,d===gateG?'B1 · Nishi-shimbashi gate':'B2 · Toranomon Hills gate',2.55,.49)
  }
  for(const [col,matrices] of mats){const material=new T.MeshStandardMaterial({color:col,roughness:.78,metalness:col===0x738a91?.42:.09,...(col===0xffedd1?{emissive:0xffe7bb,emissiveIntensity:.55}:{})});this.mats.push(material);const mesh=new T.InstancedMesh(this.cube,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));s.add(mesh);this.batches.push(mesh)}
 }
 render(r:Painter,aspect:number){const p=this.walk.pose(),c=this.camera;c.position.set(p.x,p.y+1.59,p.z);c.rotation.set(this.pitch,p.yaw+this.look,0,'YXZ');c.aspect=aspect;c.updateProjectionMatrix();r.setRenderTarget(null);r.render(this.scene,c)}
 dispose(){for(const b of this.batches)b.dispose();this.cube.dispose();for(const m of this.mats)m.dispose();for(const s of this.signs){s.geometry.dispose();s.material.map?.dispose();s.material.dispose()}this.scene.clear()}
}
