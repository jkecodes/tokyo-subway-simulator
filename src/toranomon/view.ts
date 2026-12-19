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
  s.background=new T.Color(0xc0cbd1);s.fog=new T.FogExp2(0xb7bdbe,.012)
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
      if(j===0||j===n-1)continue
      put(side*width/2,h/2,.15,h,span+.09,wall,slope);put(side*(width/2-.09),.56,.075,1.12,span+.05,0xa4aaa8,slope)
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
   // Cap beyond the public landing; no false invitation to walk into shops.
   box(u.x-Math.sin(angle)*1.5,u.y+h/2,u.z-Math.cos(angle)*1.5,w,h,.18,angle,atrium?0x8bafc2:0x95734f)
   poster({x:u.x-Math.sin(angle)*1.38,y:u.y+1.7,z:u.z-Math.cos(angle)*1.38},angle,atrium?'ステーションアトリウム':'B3 出口 · ビジネスタワー',atrium?'Station Atrium · B2':'Exit B3 · Business Tower',3,.64)
  }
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
   for(const side of [1,-1])poster({x:p.x+side*Math.sin(p.yaw)*.09,y:p.y+2.06,z:p.z+side*Math.cos(p.yaw)*.09},p.yaw+(side>0?0:Math.PI),title,d===gateG?'B1 · Nishi-shimbashi gate':'B2 · Toranomon Hills gate',2.55,.49)
  }
  for(const [col,matrices] of mats){const material=new T.MeshStandardMaterial({color:col,roughness:.78,metalness:col===0x738a91?.42:.09,...(col===0xffedd1?{emissive:0xffe7bb,emissiveIntensity:.55}:{})});this.mats.push(material);const mesh=new T.InstancedMesh(this.cube,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));s.add(mesh);this.batches.push(mesh)}
 }
 render(r:T.WebGLRenderer,aspect:number){const p=this.walk.pose(),c=this.camera;c.position.set(p.x,p.y+1.59,p.z);c.rotation.set(this.pitch,p.yaw+this.look,0,'YXZ');c.aspect=aspect;c.updateProjectionMatrix();r.setRenderTarget(null);r.render(this.scene,c)}
 dispose(){for(const b of this.batches)b.dispose();this.cube.dispose();for(const m of this.mats)m.dispose();for(const s of this.signs){s.geometry.dispose();s.material.map?.dispose();s.material.dispose()}this.scene.clear()}
}
