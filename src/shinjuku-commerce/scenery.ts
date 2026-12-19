import * as T from 'three'
import {footprints} from './footprints.ts'
type Kind='subnade'|'basement'|'deck'
/** Original materials and signs. Fixtures follow actual gallery walls, never an invented through-shop route. */
export function decorate(scene:T.Scene,kind:Kind,floor:number[][][][],height:(x:number,z:number)=>number){
 const group=new T.Group();scene.add(group)
 const unit=new T.BoxGeometry(),mats=new Map<number,T.MeshStandardMaterial>(),matrix=new Map<number,T.Matrix4[]>(),dummy=new T.Object3D(),bitmaps:T.CanvasTexture[]=[],plaques:T.Mesh[]=[],meshes:T.InstancedMesh[]=[]
 const block=(cl:number,x:number,y:number,z:number,w:number,h:number,d:number,dir=0)=>{dummy.position.set(x,y+height(x,z),z);dummy.scale.set(w,h,d);dummy.rotation.set(0,dir,0);dummy.updateMatrix();if(!matrix.has(cl))matrix.set(cl,[]);matrix.get(cl)!.push(dummy.matrix.clone())}
 function sign(x:number,z:number,y:number,yaw:number,jp:string,en:string,green:boolean,w=3){
  const c=document.createElement('canvas');c.width=768;c.height=154;const ct=c.getContext('2d')!;ct.fillStyle=green?'#214638':'#26323b';ct.fillRect(0,0,768,154);ct.fillStyle=green?'#94be77':'#e1b45f';ct.fillRect(0,0,768,9);ct.fillStyle='white';ct.textBaseline='middle';ct.font='bold 46px "Noto Sans JP Variable",sans-serif';ct.fillText(jp,18,53,735);ct.font='30px sans-serif';ct.fillStyle='#e9ede2';ct.fillText(en,20,117,730)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;bitmaps.push(tex);const obj=new T.Mesh(new T.PlaneGeometry(w,w*.2),new T.MeshBasicMaterial({map:tex}));obj.position.set(x,y+height(x,z),z);obj.rotation.y=yaw;group.add(obj);plaques.push(obj)
 }
 if(kind==='subnade'){
  // Blank display windows, warm frames, botanical bands and lights along both public aisles.
  // Shop boundaries are holes in the collision polygon; facade panels stay at those boundaries.
  for(const poly of floor)for(const ring of poly)for(let j=1;j<ring.length;j++){
   const a=ring[j-1],b=ring[j],len=Math.hypot(b[0]-a[0],b[1]-a[1]),num=Math.ceil(len/2.25);if(len<.8)continue
   for(let i=0;i<num;i++){const t=(i+.5)/num,x=a[0]*(1-t)+b[0]*t,z=a[1]*(1-t)+b[1]*t;if(z>-45)continue
    const theta=-Math.atan2(b[1]-a[1],b[0]-a[0]),d=len/num
    block((j%4===0)?0x688070:0x52716e,x,1.33,z,Math.max(.12,d-.14),2.27,.145,theta);block(0xb59e76,x,2.58,z,d,.12,.22,theta)
    block(j%2?0x82a36d:0x668666,x,2.84,z,d,.25,.21,theta);block(0xf5e5c1,x,2.66,z,d*.84,.048,.24,theta)
    if(d>1.2){block(0xb79169,x,.82,z,d*.8,.07,.22,theta);block(0x9ca98a,x,1.41,z,d*.41,.51,.19,theta)}
   }
  }
  const p=footprints.subnade.paths,loop=[...p['b10:arc'],...p['arc:west'].slice(1),...p['west:seibu'].slice(1)]
  // Repeated *two-face* wayfinding on the B10 branch even off the main Metro guide.
  let until=6,offset=0
  for(let i=1;i<loop.length;i++){const a=loop[i-1],b=loop[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
   for(;until<offset+len;until+=23){const k=(until-offset)/len,x=a[0]+k*dx,z=a[1]+k*dz;block(0xffe8ad,x,2.99,z,.42,.065,2,yaw)
    sign(x,z,2.26,yaw+Math.PI,'↑ 西武新宿駅方面','Seibu-Shinjuku · public passage',true);sign(x,z,2.26,yaw,'↑ B10　メトロプロムナード','Metro Promenade · Shinjuku / Sanchome',true)}
   offset+=len
  }
  sign(186,-19.1,2.03,.95,'↗ B10　新宿サブナード','Subnade / Seibu-Shinjuku',true)
  sign(42,-231,1.98,0,'西武新宿駅方面　1・2','Public landing only · no boarding',true,2.85)
 }else if(kind==='basement'){
  sign(237.5,502.9,1.95,1.65,'髙島屋　地下鉄口','Department store entrance · B1',false,2.85)
  sign(247.1,473,1.95,0,'E8　地上方面','Lift toward street · not the B1 store door',false,2.5)
 }else{
  scene.background=new T.Color(0xb8cbd4);scene.fog=new T.FogExp2(0xc6d2d6,.008)
  for(const ring of floor[0])for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n=Math.ceil(l/2.3);if(!n)continue
   for(let j=0;j<n;j++){const f=(j+.5)/n,x=a[0]+dx*f,z=a[1]+dz*f,rot=-Math.atan2(dz,dx)
    block(0xafb8ac,x,.56,z,l/n,.75,.09,rot);block(0x5f7076,x,1.04,z,l/n,.07,.13,rot);block(0x687776,x,.53,z,.07,1.02,.08,rot)}}
  for(let x=9;x<96;x+=8){block(0x999e96,x,1.6,8.8,.23,3.2,.23);block(0xc1cac7,x,3.24,7.85,7.98,.13,2.85);block(0xe3dbb7,x,3.12,7.4,.3,.035,1.1)}
  for(let i=0;i<6;i++){const x=16+i*15;block(0x929b9e,x,2.8,-14,11.3,10.5,6);for(let j=0;j<4;j++)block(0x637f8e,x,1.5+j*1.65,-10.95,9.8,.85,.12)}
  block(0xabc0be,102,1.4,3,2.5,2.8,.22,Math.PI/2);sign(100.98,3,2,-Math.PI/2,'髙島屋　2階JR口','Takashimaya · 2F JR entrance',false,2.62)
 }
 for(const [color,ms] of matrix){const mat=new T.MeshStandardMaterial({color,roughness:.72});mats.set(color,mat);const o=new T.InstancedMesh(unit,mat,ms.length);ms.forEach((m,i)=>o.setMatrixAt(i,m));group.add(o);meshes.push(o)}
 return ()=>{scene.remove(group);for(const m of meshes)m.dispose();for(const p of plaques){p.geometry.dispose();(p.material as T.Material).dispose()}for(const t of bitmaps)t.dispose();for(const m of mats.values())m.dispose();unit.dispose()}
}
