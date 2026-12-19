import * as T from 'three'
import {CommerceWalk} from './walk.ts'
import type {CommerceSite,CommerceEnd} from './registry.ts'
// Original procedural materials. No photographs, operator logos or copied map tiles.
export class CommerceView{
 readonly walk:CommerceWalk
 private scene=new T.Scene();private cam=new T.PerspectiveCamera(66,1,.055,135)
 private geos=new Set<T.BufferGeometry>();private mats=new Set<T.Material>();private textures:T.Texture[]=[];private meshes:T.InstancedMesh[]=[]
 constructor(site:CommerceSite,from:CommerceEnd){
  this.walk=new CommerceWalk(site,from)
  const oazo=site.id==='oazo',walls=oazo?0xc9b9a0:0xcec6b7,base=oazo?0xab9982:0x8b877d,height=oazo?3.55:3.1
  this.scene.background=new T.Color(0xbcb6a7);this.scene.fog=new T.FogExp2(0xb5aea0,.013)
  this.scene.add(new T.HemisphereLight(0xfff5df,0xaaa6a2,1.85))
  const sun=new T.DirectionalLight(0xffeed7,1.22);sun.position.set(2,7,4);this.scene.add(sun)
  const colors=new Map<number,T.MeshStandardMaterial>()
  const mat=(color:number)=>{let m=colors.get(color);if(!m){m=new T.MeshStandardMaterial({color,roughness:.73,side:T.DoubleSide});colors.set(color,m);this.mats.add(m)}return m}
  const batches=new Map<number,T.Matrix4[]>(),dummy=new T.Object3D(),unit=new T.BoxGeometry();this.geos.add(unit)
  const box=(color:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0)=>{
   let b=batches.get(color);if(!b){b=[];batches.set(color,b)}dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,angle,0);dummy.updateMatrix();b.push(dummy.matrix.clone())
  }
  const vec=(p:number[])=>new T.Vector2(p[0],p[1])
  const xy=(v:T.Vector2,y:number)=>[v.x,y+site.elevation(v.x,v.y),v.y]
  const tri=(col:number,pos:number[])=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();this.geos.add(g);this.scene.add(new T.Mesh(g,mat(col)))}
  for(const rings of site.floor){
   const r=rings.map(ring=>ring.slice(0,-1).map(vec)),points=r.flat(),f:number[]=[],ceiling:number[]=[],wall:number[]=[]
   const infill=(a:T.Vector2,b:T.Vector2,c:T.Vector2)=>{
    const edges=[[a,b,c],[b,c,a],[c,a,b]].sort((l,r)=>r[0].distanceToSquared(r[1])-l[0].distanceToSquared(l[1]))
    if(edges[0][0].distanceToSquared(edges[0][1])>9&&new Set([a,b,c].map(p=>Math.round(site.elevation(p.x,p.y)*100))).size>1){
     const [u,v,w]=edges[0],m=u.clone().lerp(v,.5);infill(u,m,w);infill(m,v,w);return
    }
    f.push(...xy(a,0),...xy(b,0),...xy(c,0));ceiling.push(...xy(c,height),...xy(b,height),...xy(a,height))
   }
   for(const [i,j,k] of T.ShapeUtils.triangulateShape(r[0],r.slice(1)))infill(points[i],points[j],points[k])
   tri(oazo?0xd1bea3:0xb4b2a8,f);tri(oazo?0xe1d8c4:0xd1d1c8,ceiling)
   for(const ring of r)for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],len=a.distanceTo(b);if(len<.03)continue
    const count=Math.ceil(len/2.6),ang=-Math.atan2(b.y-a.y,b.x-a.x)
    for(let j=0;j<count;j++){
     const p=a.clone().lerp(b,j/count),q=a.clone().lerp(b,(j+1)/count),m=p.clone().lerp(q,.5),floor=site.elevation(m.x,m.y)
     wall.push(...xy(p,0),...xy(q,0),...xy(q,height),...xy(p,0),...xy(q,height),...xy(p,height))
     box(base,m.x,floor+.16,m.y,len/count,.31,.09,ang)
     if(len/count<.70)continue
     const gallery=oazo?m.y>92&&m.y<222:Math.abs(m.y+137)<6&&m.x>4
     if(gallery){
      box(oazo?0x67777b:0x624b3c,m.x,floor+1.47,m.y,len/count-.14,2.30,.12,ang)
      box(oazo?0x387776:0xa4322a,m.x,floor+2.68,m.y,len/count,.18,.16,ang)
      if(!oazo)for(let k=-2;k<=2;k++)box(0x755741,m.x+(q.x-p.x)*k*.15,floor+1.50,m.y+(q.y-p.y)*k*.15,.05,2.26,.18,ang)
     }else box(oazo?0xaba18e:0x938879,m.x,floor+1.10,m.y,len/count,.075,.095,ang)
    }
   }
   tri(walls,wall)
  }
  const len=[0];for(let i=1;i<site.guide.length;i++)len.push(len[i-1]+Math.hypot(site.guide[i][0]-site.guide[i-1][0],site.guide[i][1]-site.guide[i-1][1]))
  const nearIndex=(p:number[])=>site.guide.reduce((best,c,i)=>Math.hypot(c[0]-p[0],c[1]-p[1])<Math.hypot(site.guide[best][0]-p[0],site.guide[best][1]-p[1])?i:best,0)
  const chain=(s:number)=>{const i=Math.max(1,len.findIndex((v,k)=>k>0&&v>=s)),a=site.guide[i-1],b=site.guide[i],u=(s-len[i-1])/(len[i]-len[i-1]);return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]}
  const plaque=(x:number,z:number,y:number,ang:number,ja:string,en:string,wide=3)=>{
   const c=document.createElement('canvas');c.width=768;c.height=145;const t=c.getContext('2d')!
   t.fillStyle=oazo?'#314642':'#3a302d';t.fillRect(0,0,768,145);t.fillStyle=oazo?'#bd9c62':'#bb4132';t.fillRect(0,0,14,145)
   t.textBaseline='middle';t.fillStyle='#fffcf1';t.font='600 48px "Noto Sans JP Variable", sans-serif';t.fillText(ja,28,45,713)
   t.fillStyle='#eee1c8';t.font='30px sans-serif';t.fillText(en,29,108,708)
   const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;this.textures.push(tex)
   const m=new T.MeshBasicMaterial({map:tex}),g=new T.PlaneGeometry(wide,wide*145/768);this.mats.add(m);this.geos.add(g)
   const mesh=new T.Mesh(g,m);mesh.rotation.y=ang;mesh.position.set(x,y,z);this.scene.add(mesh)
  }
  const sorted=site.ends.map(e=>({e,s:len[nearIndex(e.point)]})).sort((a,b)=>a.s-b.s)
  for(let s=2;s<len.at(-1)!-.1;s+=4){
   const p=chain(s),q=chain(s+.015),a=Math.atan2(q[0]-p[0],q[1]-p[1]),y=site.elevation(p[0],p[1])
   box(0xfff1d8,p[0],y+height-.08,p[1],.30,.08,1.75,a)
   if((s-2)%32===0){
    const dest=sorted.find(d=>d.s>s+2)??sorted.at(-1)!,back=sorted.filter(d=>d.s<s-2).at(-1)??sorted[0]
    plaque(p[0],p[1],y+height-.53,a+Math.PI,'↑ '+dest.e.name+'　'+dest.e.gate,dest.e.en+' · '+site.en)
    plaque(p[0],p[1],y+height-.53,a,'↑ '+back.e.name+'　'+back.e.gate,back.e.en+' · '+site.en)
   }
  }
  for(const place of site.points){const [x,z]=place.at,y=site.elevation(x,z)+height-.92
   if(place.kind==='shop'||place.kind==='stairs'){plaque(x,z,y,0,place.ja,place.en,2.5);plaque(x,z,y,Math.PI,place.ja,place.en,2.5)}
  }
  for(const e of site.ends){const [x,z]=e.point;box(0xe6ad44,x,site.elevation(x,z)+.012,z,1.2,.016,.30,e.facing);plaque(x,z,site.elevation(x,z)+2.17,e.facing+Math.PI,e.name+'駅　'+e.gate,e.en+' · '+e.code,2.45)}
  for(const [col,ms] of batches){const obj=new T.InstancedMesh(unit,mat(col),ms.length);ms.forEach((m,i)=>obj.setMatrixAt(i,m));obj.computeBoundingSphere();this.scene.add(obj);this.meshes.push(obj)}
 }
 render(renderer:T.WebGLRenderer,aspect:number){const w=this.walk,c=this.cam;c.aspect=aspect;c.updateProjectionMatrix();c.position.set(w.x,w.elevation+1.6,w.z);c.rotation.set(w.pitch,w.look,0,'YXZ');renderer.setRenderTarget(null);renderer.render(this.scene,c)}
 dispose(){for(const m of this.meshes)m.dispose();for(const g of this.geos)g.dispose();for(const m of this.mats)m.dispose();for(const t of this.textures)t.dispose();this.scene.clear()}
}
