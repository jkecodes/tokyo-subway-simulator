import * as T from 'three'
import type {CommerceSite} from './registry.ts'

/** Original instanced fixtures. All locations are within an authored schematic
 * public floor; no facility photographs, tenant marks or floorplan textures. */
export function makeMallScenery(scene:T.Scene,site:CommerceSite,sky:boolean){
 const items=new Map<number,T.Matrix4[]>(),dummy=new T.Object3D(),geo=new T.BoxGeometry(),meshes:T.InstancedMesh[]=[],mats:T.Material[]=[]
 const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,a=0)=>{
   const set=items.get(c)??[];if(!items.has(c))items.set(c,set)
   dummy.position.set(x,site.elevation(x,z)+y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,a,0);dummy.updateMatrix();set.push(dummy.matrix.clone())
 }
 const tread=(a:number[],b:number[],count:number,width:number)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],ln=Math.hypot(dx,dz),an=Math.atan2(dx,dz),ex=dz/ln,ez=-dx/ln
  for(let i=0;i<count;i++){const t=(i+.5)/count,x=a[0]+dx*t,z=a[1]+dz*t
   box(0x697777,x,.045,z,width,.09,ln/count,an);box(0xe9c766,x,.098,z,width-.07,.016,.065,an)
   for(const s of [-1,1]){const xx=x+s*ex*(width/2+.06),zz=z+s*ez*(width/2+.06)
    box(0x91a5a0,xx,.43,zz,.13,.76,ln/count+.025,an);box(0x484c51,xx,.86,zz,.16,.10,ln/count+.03,an)}
  }
 }
 if(!sky){
  // The stair only crosses the one-storey B1→B2 step. The lobby ascent
  // is a *side branch*: it is not between the two railway gates.
  tread([81,-108],[99,-108],24,1.85);tread([116,-49],[140,-49],42,2.1)
  for(let z=-18;z>=-87;z-=7){for(const side of [-1,1]){
   box(0x9c9282,11+side*2.42,1.32,z,.15,2.63,1.6);box(0xd9cfaf,11+side*2.31,2.76,z,.15,.12,2.3)
  }}
  for(let x=122;x<187;x+=7){box(0x5d7471,x,1.36,-137.1,.54,2.72,.46);box(0xb7a681,x,2.80,-135.0,.55,.20,4.55)}
  for(let z=-101;z<-68;z+=5){for(const s of [-1,1]){
   box(0x728687,101+s*2.37,1.35,z,.13,2.29,3.40);box(0xaf9878,101+s*2.23,.48,z,.12,.08,3.46)
  }}
  for(let x=134;x<144;x+=3){box(0x89969b,x,1.4,-53.65,2.8,2.82,.16);box(0xa59774,x-1.3,1.4,-53.51,.11,2.82,.22)}
 }else{
  for(const [a,b] of [[13,26],[28,43],[45,58],[68,86]]){
   const x=a===13?0:a===28?9:a===45?1:9;tread([x,-a],[x,-b],20,2.04)
  }
  tread([-12,-313],[-35,-313],23,2.1)
  // East Yard panel bays, Tower Yard structural frames, and a different
  // rhythm of timber shopfronts and market awnings in West Yard.
  for(let z=-93;z>=-326;z-=4){
   const p=site.guide.reduce((a,b)=>Math.abs(a[1]-z)<Math.abs(b[1]-z)?a:b);const x=p[0]
   for(const s of [-1,1]){const xx=x+s*3.60,west=z< -223,ctr=z< -143&&!west
    box(west?0x67452d:ctr?0x506070:0x7b8c94,xx,1.40,z,.16,2.74,3.37)
    box(west?0xd09d65:0xc6c7b7,xx-s*.13,2.78,z,.41,.15,3.65)
    box(west?0x9b784f:0xb5b0a4,xx-s*.08,1.38,z-1.72,.17,2.8,.11)
    if(west){for(let j=0;j<4;j++)box(j%2?0xd4a36b:0x785842,xx-s*.20,2.51,z-.96+j*.64,.50,.15,.61)
     box(0x8f7152,xx-s*.28,.6,z,.50,.42,2.49)}
    else if(ctr&&(-z-1)%8<4)box(0xe0d8bd,xx-s*.16,1.43,z,.24,2.86,.37)
   }
  }
 }
 for(const [color,transforms] of items){const mat=new T.MeshStandardMaterial({color,roughness:.68});mats.push(mat)
  const m=new T.InstancedMesh(geo,mat,transforms.length);transforms.forEach((v,i)=>m.setMatrixAt(i,v));m.computeBoundingSphere();scene.add(m);meshes.push(m)}
 return ()=>{for(const m of meshes){scene.remove(m);m.dispose()}for(const mat of mats)mat.dispose();geo.dispose()}
}
