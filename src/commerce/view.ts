import {DECK,OUTDOOR,type Painter} from '../scene/venue.ts'
import * as T from 'three'
import {finishMetres,finishTexture,worldUV} from '../scene/passage-finishes.ts'
import {CommerceWalk} from './walk.ts'
import type {CommerceSite,CommerceEnd} from './registry.ts'
/** Floor (and ceiling) triangles of each floor polygon, in world metres: earcut per polygon, long edges
 * split where the floor changes height. Exported so tests can check the drawn floor covers the walk. */
export function floorTriangles(site:CommerceSite,height:number){
 const vec=(p:number[])=>new T.Vector2(p[0],p[1]),xy=(v:T.Vector2,y:number)=>[v.x,y+site.elevation(v.x,v.y),v.y]
 return site.floor.map(rings=>{
  const r=rings.map(ring=>ring.slice(0,-1).map(vec)),points=r.flat(),floor:number[]=[],ceiling:number[]=[]
  const infill=(a:T.Vector2,b:T.Vector2,c:T.Vector2)=>{
   const edges=[[a,b,c],[b,c,a],[c,a,b]].sort((l,r)=>r[0].distanceToSquared(r[1])-l[0].distanceToSquared(l[1]))
   if(edges[0][0].distanceToSquared(edges[0][1])>9&&new Set([a,b,c].map(p=>Math.round(site.elevation(p.x,p.y)*100))).size>1){
    const [u,v,w]=edges[0],m=u.clone().lerp(v,.5);infill(u,m,w);infill(m,v,w);return
   }
   floor.push(...xy(a,0),...xy(b,0),...xy(c,0));ceiling.push(...xy(c,height),...xy(b,height),...xy(a,height))
  }
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(r[0],r.slice(1)))infill(points[i],points[j],points[k])
  return {floor,ceiling}
 })
}
// Original procedural materials. No photographs, operator logos or copied map tiles.
export class CommerceView{
 readonly walk:CommerceWalk
 private cleanup?:()=>void
 private scene=new T.Scene();private cam=new T.PerspectiveCamera(66,1,.055,135)
 private geos=new Set<T.BufferGeometry>();private mats=new Set<T.Material>();private textures:T.Texture[]=[];private meshes:T.InstancedMesh[]=[]
 constructor(site:CommerceSite,from:CommerceEnd){
  this.walk=new CommerceWalk(site,from);if(site.viewFar)this.cam.far=site.viewFar
  // site.look: a site's own finishes and sign colours (the free passages); the others keep these defaults.
  const look=site.look??{},oazo=site.id==='oazo',walls=look.wall??(oazo?0xc9b9a0:0xcec6b7),base=look.base??(oazo?0xab9982:0x8b877d),height=look.height??(oazo?3.55:3.1)
  const floorCol=look.floor??(oazo?0xd1bea3:0xb4b2a8),ceilCol=look.ceiling??(oazo?0xe1d8c4:0xd1d1c8)
  // A roofed passage joined to an open deck (Shinagawa 2F and its 港南口 deck) is lit by the same sky as the
  // street below it: without this its fog and background kept the bright colours set here at every hour.
  if(site.openAir)this.scene.userData.venue=OUTDOOR;else if(site.openAirFloors?.length)this.scene.userData.venue=DECK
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
  const tri=(col:number,pos:number[],layer=0)=>{if(!pos.length)return;const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
   // The stone slabs are physically scaled rather than stretched over an entire wing.
   if(col===floorCol){
    const uv=[];for(let i=0;i<pos.length;i+=3)uv.push(pos[i]/2.4,pos[i+2]/2.4)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));const c=document.createElement('canvas');c.width=c.height=128;const ct=c.getContext('2d')!;
    ct.fillStyle='#f2eee9';ct.fillRect(0,0,128,128)
    for(let i=0;i<1500;i++){const px=(i*91+Math.floor(i/43)*33)%128,py=(i*73+Math.floor(i/31)*7)%128;ct.fillStyle=i%7?'#ece7e0':'#dedbd5';ct.fillRect(px,py,1,1)}
    ct.fillStyle='#aba393';ct.fillRect(0,0,128,1.3);ct.fillRect(0,64,128,1.3);ct.fillRect(0,0,1.4,64);ct.fillRect(64,64,1.4,64)
    const m=new T.CanvasTexture(c);m.wrapS=m.wrapT=T.RepeatWrapping;m.colorSpace=T.SRGBColorSpace;m.userData.finish=site.openAir?'paving':'floor-tile';m.userData.metres=2.4;this.textures.push(m);mat(col).map=m
   }
   // Wall and ceiling panels in world metres (passage-finishes.ts); the site colour tints them.
   const panel=col===walls?'wall-panel':col===ceilCol?'ceiling-panel':undefined
   if(panel){worldUV(g,finishMetres[panel]);const m=mat(col);if(!m.map){const t=finishTexture(panel);this.textures.push(t);m.map=t;m.color.multiplyScalar(1.12)}}
   // Floor polygons of one site may overlap (the Busta deck joins the Takashimaya terrace): each later
   // polygon is drawn with a larger depth offset, so the shared area resolves the same way every frame.
   let m=mat(col);if(layer){m=m.clone();m.polygonOffset=true;m.polygonOffsetFactor=layer;m.polygonOffsetUnits=2*layer;this.mats.add(m)}
   this.geos.add(g);this.scene.add(new T.Mesh(g,m))}
  const surfaces=floorTriangles(site,height)
  // A site may join roofed and open-air floors (the Shinagawa passage and its 港南口 deck): open-air polygons
  // get neither ceiling nor walls, and a roofed polygon's edge has no wall where an opening ring covers it.
  const open=(layer:number)=>!!site.openAir||!!site.openAirFloors?.includes(layer)
  const inRing=(x:number,z:number,ring:readonly (readonly number[])[])=>{let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
  const opening=(x:number,z:number)=>!!site.openings?.some(r=>inRing(x,z,r))
  const roofed=(x:number,z:number)=>site.floor.some((p,i)=>!open(i)&&inRing(x,z,p[0])&&!p.slice(1).some(h=>inRing(x,z,h)))
  site.floor.forEach((rings,layer)=>{
   const r=rings.map(ring=>ring.slice(0,-1).map(vec)),wall:number[]=[],{floor:f,ceiling}=surfaces[layer]
   tri(floorCol,f,layer);if(!open(layer))tri(ceilCol,ceiling,layer)
   for(const ring of r)for(let i=0;i<ring.length;i++){
    if(open(layer))continue
    const a=ring[i],b=ring[(i+1)%ring.length],len=a.distanceTo(b);if(len<.03)continue
    // Pieces of at most 2.6 m; 0.8 m where the site has openings, so an opening is cut to its own width.
    const count=Math.ceil(len/(site.openings?.length?.8:2.6)),ang=-Math.atan2(b.y-a.y,b.x-a.x)
    for(let j=0;j<count;j++){
     const p=a.clone().lerp(b,j/count),q=a.clone().lerp(b,(j+1)/count),m=p.clone().lerp(q,.5),floor=site.elevation(m.x,m.y)
     if(opening(m.x,m.y))continue
     wall.push(...xy(p,0),...xy(q,0),...xy(q,height),...xy(p,0),...xy(q,height),...xy(p,height))
     box(base,m.x,floor+.16,m.y,len/count,.31,.09,ang)
     if(len/count<.70)continue
     const gallery=oazo?m.y>92&&m.y<222:site.id==='coredo'&&Math.abs(m.y+137)<6&&m.x>4
     if(gallery){
      box(oazo?0x67777b:0x624b3c,m.x,floor+1.47,m.y,len/count-.14,2.30,.12,ang)
      box(oazo?0x387776:0xa4322a,m.x,floor+2.68,m.y,len/count,.18,.16,ang)
      // Mullions, waist rail, a warm display niche and shelving behind the glass.
      const nx=Math.sin(ang),nz=Math.cos(ang),dx=(q.x-p.x),dz=(q.y-p.y)
      box(0x8e7558,m.x-dx*.46,floor+1.49,m.y-dz*.46,.09,2.37,.18,ang)
      for(const side of [-1,1]){
       const off=.085*side
       box(oazo?0xc6b7a1:0xaa967c,m.x+nx*off,floor+.64,m.y+nz*off,len/count-.22,.065,.075,ang)
       if((j+i)%3===0&&len/count>1.1){
        box(oazo?0xcbaf88:0xd4af85,m.x+nx*off,floor+1.63,m.y+nz*off,len/count*.54,.88,.075,ang)
        for(let k=0;k<3;k++)box([0x616e70,0x976b51,0xe2d8c4][k],m.x+nx*off*1.3+dx*(k-1)*.12,floor+1.58,m.y+nz*off*1.3+dz*(k-1)*.12,len/count*.09,.42,.09,ang)
       }
      }
      if(!oazo)for(let k=-2;k<=2;k++)box(0x755741,m.x+(q.x-p.x)*k*.15,floor+1.50,m.y+(q.y-p.y)*k*.15,.05,2.26,.18,ang)
     }else box(look.rail??(oazo?0xaba18e:0x938879),m.x,floor+1.10,m.y,len/count,.075,.095,ang)
    }
   }
   tri(walls,wall)
  })
  const len=[0];for(let i=1;i<site.guide.length;i++)len.push(len[i-1]+Math.hypot(site.guide[i][0]-site.guide[i-1][0],site.guide[i][1]-site.guide[i-1][1]))
  const nearIndex=(p:number[])=>site.guide.reduce((best,c,i)=>Math.hypot(c[0]-p[0],c[1]-p[1])<Math.hypot(site.guide[best][0]-p[0],site.guide[best][1]-p[1])?i:best,0)
  const chain=(s:number)=>{const i=Math.max(1,len.findIndex((v,k)=>k>0&&v>=s)),a=site.guide[i-1],b=site.guide[i],u=(s-len[i-1])/(len[i]-len[i-1]);return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]}
  const plaque=(x:number,z:number,y:number,ang:number,ja:string,en:string,wide=3)=>{
   const c=document.createElement('canvas');c.width=768;c.height=145;const t=c.getContext('2d')!
   const ps=look.plaque
   t.fillStyle=ps?.bg??(oazo?'#314642':'#3a302d');t.fillRect(0,0,768,145);t.fillStyle=ps?.bar??(oazo?'#bd9c62':'#bb4132');t.fillRect(0,0,14,145)
   t.textBaseline='middle';t.fillStyle=ps?.ja??'#fffcf1';t.font='600 48px "Noto Sans JP Variable", sans-serif';t.fillText(ja,28,45,713)
   t.fillStyle=ps?.en??'#eee1c8';t.font='30px sans-serif';t.fillText(en,29,108,708)
   const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;this.textures.push(tex)
   const m=new T.MeshBasicMaterial({map:tex}),g=new T.PlaneGeometry(wide,wide*145/768);this.mats.add(m);this.geos.add(g)
   const mesh=new T.Mesh(g,m);mesh.rotation.y=ang;mesh.position.set(x,y,z);this.scene.add(mesh)
  }
  const sorted=site.ends.map(e=>({e,s:len[nearIndex(e.point)]})).sort((a,b)=>a.s-b.s)
  for(let s=2;s<len.at(-1)!-.1;s+=4){
   const p=chain(s),q=chain(s+.015),a=Math.atan2(q[0]-p[0],q[1]-p[1]),y=site.elevation(p[0],p[1])
   const lit=!site.openAir&&(!site.openAirFloors?.length||roofed(p[0],p[1]))
   if(lit)box(0xfff1d8,p[0],y+height-.08,p[1],.30,.08,1.75,a)
   if((s-2)%32===0&&sorted.length&&lit){
    const dest=sorted.find(d=>d.s>s+2)??sorted.at(-1)!,back=sorted.filter(d=>d.s<s-2).at(-1)??sorted[0]
    const leaf=site.ends.length===1?site.points.find(p=>p.kind==='shop'):undefined
    plaque(p[0],p[1],y+height-.53,a+Math.PI,leaf?'↑ '+leaf.ja:'↑ '+dest.e.name+'　'+dest.e.gate,leaf?leaf.en:dest.e.en+' · '+site.en)
    plaque(p[0],p[1],y+height-.53,a,'↑ '+back.e.name+'　'+back.e.gate,back.e.en+' · '+site.en)
   }
  }
  for(const place of site.points){const [x,z]=place.at,y=site.elevation(x,z)+height-.92
   if(place.kind==='shop'||place.kind==='stairs'||(!sorted.length&&place.kind==='hall')){plaque(x,z,y,0,place.ja,place.en,2.5);plaque(x,z,y,Math.PI,place.ja,place.en,2.5)}
  }
  for(const e of site.ends){
   const [x,z]=e.point,f=e.facing,oy=site.elevation(x,z),width=1.98
   const gx=x+Math.sin(f)*1.15,gz=z+Math.cos(f)*1.15
   box(0xe6ad44,x,oy+.012,z,1.2,.016,.30,f)
   for(const side of [-1,1]){box(0x4d5e5c,gx+Math.cos(f)*side*width/2,oy+1.24,gz-Math.sin(f)*side*width/2,.10,2.48,.18,f)}
   box(0x364845,gx,oy+2.52,gz,width+.25,.46,.22,f)
   plaque(gx-Math.sin(f)*.13,gz-Math.cos(f)*.13,oy+2.51,f+Math.PI,e.name+'駅　'+e.gate,e.en+' · '+e.code,width)
  }
  if(oazo)for(let j=0;j<=19;j++){const z=76-j*15/19,x=241.1+(76-z)*.255
   box(0xa69b82,x,site.elevation(x,z)+.04,z,1.6,.09,.20,-.25)
   box(0xd8be73,x,site.elevation(x,z)+.087,z,1.55,.008,.046,-.25)}
  this.cleanup=site.decorate?.(this.scene)
  for(const [col,ms] of batches){const obj=new T.InstancedMesh(unit,mat(col),ms.length);ms.forEach((m,i)=>obj.setMatrixAt(i,m));obj.computeBoundingSphere();this.scene.add(obj);this.meshes.push(obj)}
 }
 render(renderer:Painter,aspect:number){const w=this.walk,c=this.cam;c.aspect=aspect;c.updateProjectionMatrix();c.position.set(w.x,w.elevation+1.6,w.z);c.rotation.set(w.pitch,w.look,0,'YXZ');renderer.setRenderTarget(null);renderer.render(this.scene,c)}
 dispose(){this.cleanup?.();for(const m of this.meshes)m.dispose();for(const g of this.geos)g.dispose();for(const m of this.mats)m.dispose();for(const t of this.textures)t.dispose();this.scene.clear()}
}
