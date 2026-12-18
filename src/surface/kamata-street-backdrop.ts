import * as T from 'three'
import { KAMATA_STREET as K, KAMATA_LIFT as L } from './kamata-street.ts'
import { StreetSkins } from '../streets/skins.ts'
import { chooseSkin, polygonArea } from '../streets/skin-profile.ts'
import type { LightMode } from '../scene/materials.ts'

type LL = readonly [number,number]
type Point = {x:number;y:number;z:number}
type Project = (lon:number,lat:number)=>{x:number;z:number;y?:number}
export type KamataContext = {
  buildings:{osm:number;ring:LL[];groundM:number[];type:string;heightM:number|null;levels:number|null;omitSolid:boolean}[]
  roads:{osm:number;type:string;path:LL[];groundM:number[]}[]
  terrain:[number,number,number][][]
}
type Route = {points:readonly LL[];segments:readonly (readonly [string,number])[];surfaceY:readonly number[]}
const lerp=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const normal=(a:Point,b:Point)=>{const l=distance(a,b)||1;return {x:(b.z-a.z)/l,z:(a.x-b.x)/l}}
const off=(p:Point,n:{x:number;z:number},w:number,h=0)=>({x:p.x+w*n.x,y:p.y+h,z:p.z+w*n.z})
const datum=K.groundM[0]
const palette={road:0x4d5357,plaza:0xbcbab0,sidewalk:0xc9c2b6,deck:0xbac2c3,metal:0x737e80,trim:0x46585f,stone:0xaaa597,paint:0xf9f2ce}

/** Render geography only. Player navigation, fare readers and operating lifts live in the
 * host scene. World X/Z may be translated/rotated/reflected by the supplied metre projector;
 * y is an additive origin (normally 0). Data is in WGS84, vertical origin is JR East 1F. */
export function buildKamataStreetBackdrop(project:Project,opts:{context?:KamataContext;mode?:LightMode}={}) {
  const group=new T.Group();group.name='Kamata street geography'
  const skins=new StreetSkins(),geos:T.BufferGeometry[]=[],mats:T.Material[]=[],tex:T.Texture[]=[]
  const box=new T.BoxGeometry(),inst:T.InstancedMesh[]=[];geos.push(box)
  let dead=false
  const absolute=(ll:LL,y:number):Point=>{const p=project(ll[0],ll[1]);return {x:p.x,y:y+(p.y??0),z:p.z}}
  // Material-colour batched triangles and boxes, no mesh per shop, truss, or zebra stripe.
  const faces=new Map<number,number[]>(),boxes=new Map<number,T.Matrix4[]>()
  const tri=(a:Point,b:Point,c:Point,color:number)=>{
    const arr=faces.get(color)??[];arr.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);faces.set(color,arr)
  }
  const quad=(a:Point,b:Point,c:Point,d:Point,color:number)=>{tri(a,b,c,color);tri(a,c,d,color)}
  const strip=(a:Point,b:Point,width:number,h:number,color:number)=>{
    const n=normal(a,b);quad(off(a,n,width/2,h),off(b,n,width/2,h),off(b,n,-width/2,h),off(a,n,-width/2,h),color)
  }
  const o=new T.Object3D()
  const cube=(p:Point,w:number,h:number,d:number,yaw:number,c:number)=>{
    o.position.set(p.x,p.y,p.z);o.rotation.set(0,yaw,0);o.scale.set(w,h,d);o.updateMatrix()
    const v=boxes.get(c)??[];v.push(o.matrix.clone());boxes.set(c,v)
  }
  const matMap=new Map<number,T.MeshLambertMaterial>()
  function pavementTexture(){
    // Drawn pavers repeat at physical metre scale; do not use real-world photographic artwork.
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d')!
    g.fillStyle='#92958e';g.fillRect(0,0,128,128)
    for(let y=0;y<8;y++)for(let x=-1;x<5;x++){const shade=182+((y*71+x*31+34)&15)
      g.fillStyle='rgb('+shade+','+(shade-2)+','+(shade-7)+')';g.fillRect(x*32+(y%2)*16,16*y,31,15)
    }
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;tex.push(t);return t
  }
  const mat=(c:number)=>{let m=matMap.get(c);if(!m){m=new T.MeshLambertMaterial({color:c,side:T.DoubleSide})
    if(c===palette.sidewalk||c===palette.deck){m.color.setHex(0xfffefa);m.map=pavementTexture()}
    matMap.set(c,m);mats.push(m)}return m}
  function flush(){
    for(const [c,v] of faces){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));if(c===palette.sidewalk||c===palette.deck){const uv=[];for(let i=0;i<v.length;i+=3)uv.push(v[i]/1.75,v[i+2]/1.75);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))};g.computeVertexNormals();geos.push(g);group.add(new T.Mesh(g,mat(c)))}
    for(const [c,v] of boxes){const m=new T.InstancedMesh(box,mat(c),v.length);v.forEach((a,i)=>m.setMatrixAt(i,a));m.computeBoundingSphere();inst.push(m);group.add(m)}
    faces.clear();boxes.clear()
  }
  function label(p:Point,face:Point,width:number,height:number,title:string,sub:string,color:string){
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160
    const ctx=canvas.getContext('2d')!;ctx.fillStyle='#23343c';ctx.fillRect(0,0,768,160)
    ctx.fillStyle=color;ctx.fillRect(0,0,12,160);ctx.fillStyle='#fff';ctx.textAlign='center'
    ctx.font='bold 64px "Noto Sans JP Variable",sans-serif';ctx.fillText(title,384,78,725);ctx.font='36px sans-serif';ctx.fillText(sub,384,133,735)
    const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;tex.push(t)
    const m=new T.MeshBasicMaterial({map:t});mats.push(m)
    const g=new T.PlaneGeometry(width,height);geos.push(g);const sign=new T.Mesh(g,m)
    sign.position.set(p.x,p.y,p.z);sign.lookAt(face.x,p.y,face.z);group.add(sign)
  }
  function walk(route:Route,shared=false){
    const ps=route.points.map((ll,i)=>absolute(ll,route.surfaceY[i]))
    let truss=0,shop=0
    route.segments.forEach(([kind],i)=>{
      const a=ps[i],b=ps[i+1],len=distance(a,b);if(len<.01)return
      const n=normal(a,b),yaw=Math.atan2(b.x-a.x,b.z-a.z)
      // Low, wide apron stays below every sidewalk, including in the unmodelled far field.
      if(!shared){const ga=absolute(route.points[i],K.groundM[i]-datum),gb=absolute(route.points[i+1],K.groundM[i+1]-datum);strip(ga,gb,125,-.95,0xb9b6ab)}
      const isCross=kind.startsWith('crossing'),deck=kind==='deck',stair=kind==='escalator'
      strip(a,b,kind==='arcade'?5.1:deck?3.65:stair?2.8:isCross?3.0:2.75,.055,isCross?palette.road:deck?palette.deck:stair?palette.metal:palette.sidewalk)
      if(isCross){for(let m=.5;m<len-.15;m+=1.25){const p=lerp(a,b,m/len);cube({...p,y:p.y+.075},2.72,.021,.45,yaw,palette.paint)}}
      if(stair){
        const count=Math.ceil(Math.abs(b.y-a.y)/.175)
        for(let j=0;j<count;j++){const p=lerp(a,b,(j+.5)/count);cube({...p,y:p.y-.035},2.7,.26,len/count+.04,yaw,0x838b8a);cube({...p,y:p.y+.103},2.68,.018,.045,yaw,0xe1bd62)}
      }
      if(deck||stair){
        for(const side of [-1,1]){
          const p=off(a,n,side*(stair?1.52:1.93)),q=off(b,n,side*(stair?1.52:1.93))
          quad(p,q,off(q,n,0,.83),off(p,n,0,.83),stair?0x8c9b99:0xa4b5b6)
          strip(off(p,n,0,.98),off(q,n,0,.98),.11,.02,palette.trim)
        }
      }
      if(kind==='arcade'){
        // A distinctive covered arcade, not a solid building shell. OSM confirms the cover,
        // not its measured eaves, colours or column spacing. Pitch follows each street bend.
        for(const side of [-1,1]){
          quad(off(a,n,0,6.23),off(b,n,0,6.23),off(b,n,3.65*side,4.83),off(a,n,3.65*side,4.83),0xdddac4)
          strip(off(a,n,3.0*side,5),off(b,n,3.0*side,5),.23,.01,0x797c72)
        }
        for(let v=truss;v<len;v+=6.5){
          const p=lerp(a,b,v/len);cube({...p,y:p.y+4.79},6.9,.095,.15,yaw,0x777d70)
          for(const side of [-1,1]){cube(off(p,n,3.38*side,2.40),.12,4.8,.14,yaw,0x69746e);cube(off(p,n,2.8*side,4.63),.19,.12,1.26,yaw,0xf7e9b9)}
        }
        truss=(truss-len%6.5+6.5)%6.5
      }
      // Pōpurādo is a sidewalk arcade, not a roof over the adjoining traffic lanes.
      if(route.segments[i][1]===898467200){
        quad(off(a,n,-1.5,3.64),off(b,n,-1.5,3.64),off(b,n,1.6,3.4),off(a,n,1.6,3.4),0xb8b6a8)
        for(let v=shop;v<len;v+=8.2){const p=lerp(a,b,v/len);cube(off(p,n,-1.54,1.71),.10,3.43,.10,yaw,0x78817e)}
        shop=(shop-len%8.2+8.2)%8.2
      }
    })
    return ps
  }
  const path=walk(K);walk(L,true)
  function threshold(i:number,j:number,title:string,english:string,c:string){
    const p=path[i],towards=path[j],n=normal(p,towards),yaw=Math.atan2(towards.x-p.x,towards.z-p.z)
    for(const side of [-1,1])cube(off(p,n,3.23*side,2.35),.35,4.7,1.9,yaw,palette.trim)
    cube({...p,y:p.y+4.79},7.1,.46,2.3,yaw,palette.metal)
    const front=lerp(p,towards,Math.min(1,1.18/distance(p,towards)))
    label({...front,y:front.y+4.48},towards,5.8,1.05,title,english,c)
  }
  threshold(0,1,'蒲田駅　東口','KAMATA  ·  EAST EXIT','#69a74a')
  threshold(path.length-1,path.length-2,'京急蒲田駅　西口','KEIKYU KAMATA  ·  WEST DECK','#dc4858')
  // Gameplay direction sign, facing the long deck approach *before* its final right angle.
  const deckStart=K.nodeIds.findIndex(n=>n===4426093435),join=K.nodeIds.findIndex(n=>n===4426093439)
  const dst=path[join],from=path[deckStart],to=path.at(-1)!,straight=lerp(from,dst,.83),norm=normal(from,dst)
  for(const side of [-1,1])cube(off(straight,norm,side*1.95,1.72),.115,3.45,.12,0,palette.trim)
  label(off(straight,norm,0,3.49),from,4.1,.86,'京急蒲田駅　西口','KEIKYU KAMATA  ·  WEST ENTRANCE','#df505c')
  // Keep the last turn understandable from the paid-side approach as well.
  if(distance(dst,to)>1)label(off(straight,norm,0,3.49),to,4.1,.86,'蒲田駅 東口方面','ASUTO  /  JR & TOKYU KAMATA','#73a878')
  const crossing=K.nodeIds.findIndex(n=>n===2398927369)
  for(const direction of [-1,1]){
    const p=path[crossing+direction],f=normal(path[crossing-1],path[crossing+1]),arm=off(p,f,1.7*direction,0)
    cube(off(arm,f,0,1.7),.09,3.4,.09,0,palette.trim);cube(off(arm,f,0,3.05),.29,.51,.22,0,0x293b3b)
    // Neutral signal cabinet; no made-up green interval or on-demand crossing permission.
  }
  const arc=K.segments.findIndex(([k])=>k==='arcade'),arcP=path[arc],arcN=normal(arcP,path[arc+1])
  label(off(arcP,arcN,0,4.36),path[arc-1],4.45,.9,'あすと','ASUTO  SHOPPING ARCADE','#c98747')
  // Lift enclosure belongs to the interactive station scene, not a duplicate solid here.
  flush()
  function context(d:KamataContext){
    if(dead)return
    const terrain=d.terrain.map(row=>row.map(([x,y,h])=>absolute([x,y],h-datum-.16)))
    for(let j=1;j<terrain.length;j++)for(let i=1;i<terrain[j].length;i++)quad(terrain[j-1][i-1],terrain[j-1][i],terrain[j][i],terrain[j][i-1],0xaca9a0)
    const hwidth:Record<string,number>={trunk:10.6,primary:9.2,secondary:7.9,tertiary:7.1,service:3.0,living_street:4.4}
    for(const r of d.roads)for(let i=1;i<r.path.length;i++){
      strip(absolute(r.path[i-1],r.groundM[i-1]-datum),absolute(r.path[i],r.groundM[i]-datum),hwidth[r.type]??4.8,.012,palette.road)
    }
    flush()
    const pos:number[]=[],uv:number[]=[],key:number[]=[]
    for(const b of d.buildings){
      // Preserve the real station outline above open entrances. No solid boxed ground-floor
      // station hall: interior geometry/boarding and real paid-area boundaries are independent.
      const shell=b.osm===215445892||b.osm===432120160
      if((b.omitSolid&&!shell)||b.ring.length<3)continue
      const floor=b.ring.map((p,i)=>absolute(p,b.groundM[i]-datum)),ring=floor.map(p=>new T.Vector2(p.x,p.z)),area=polygonArea(ring)
      const height=shell?(b.osm===215445892?16:14):b.heightM??(b.levels?b.levels*3.05:area>900?19:area>240?13:area>100?9:6.6)
      const top=Math.max(...floor.map(p=>p.y))+height
      const center=floor.reduce((s,p)=>({x:s.x+p.x/floor.length,z:s.z+p.z/floor.length}),{x:0,z:0})
      const byArcade=path.some((p,i)=>i<path.length-1&&K.segments[i][0]==='arcade'&&(()=>{const b=path[i+1],dx=b.x-p.x,dz=b.z-p.z,t=Math.max(0,Math.min(1,((center.x-p.x)*dx+(center.z-p.z)*dz)/(dx*dx+dz*dz)))
        return Math.hypot(center.x-p.x-t*dx,center.z-p.z-t*dz)<18})())
      const {style,variant}=shell?{style:4,variant:0}:chooseSkin(floor[0].x,floor[0].z,height,area,byArcade||b.type==='retail'||b.type==='supermarket'?3:b.type==='office'?2:b.type==='apartments'?1:0)
      const vertex=(p:Point,h:number,u:number,v:number,k:number)=>{pos.push(p.x,h,p.z);uv.push(u,v);key.push(k+variant*16)}
      for(let i=0;i<floor.length;i++){
        const a=floor[i],z=floor[(i+1)%floor.length],w=distance(a,z)/3.6,at=(top-a.y)/3.05,bt=(top-z.y)/3.05
        // Bottom stays beneath local grade. Keep facade UVs aligned between the two triangles.
        if(shell){
          // Open only spans adjoining a real portal/station route. The rest reaches street
          // grade: do not suspend the whole station in the air. Host interior remains open.
          const span=distance(a,z),steps=Math.max(1,Math.ceil(span/2))
          for(let k=0;k<steps;k++){
            const lo=lerp(a,z,k/steps),hi=lerp(a,z,(k+1)/steps),mid=lerp(lo,hi,.5)
            const onWalk=path.some((p,i)=>{if(i===path.length-1)return false;const q=path[i+1],dx=q.x-p.x,dz=q.z-p.z,t=Math.max(0,Math.min(1,((mid.x-p.x)*dx+(mid.z-p.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(mid.x-p.x-t*dx,mid.z-p.z-t*dz)<4.7})
            const ceiling=b.osm===215445892?10.7:5.2
            if(!onWalk){const u=k*w/steps,v=(k+1)*w/steps
              vertex(lo,lo.y-.35,u,0,3);vertex(hi,hi.y-.35,v,0,3);vertex(hi,hi.y+ceiling,v,ceiling/3,3)
              vertex(lo,lo.y-.35,u,0,3);vertex(hi,hi.y+ceiling,v,ceiling/3,3);vertex(lo,lo.y+ceiling,u,ceiling/3,3)
            }
          }
        }
        const baseA=a.y+(shell?(b.osm===215445892?10.7:5.2):-.38),baseZ=z.y+(shell?(b.osm===215445892?10.7:5.2):-.38)
        vertex(a,baseA,0,0,style);vertex(z,baseZ,w,0,style);vertex(z,top,w,bt,style)
        vertex(a,baseA,0,0,style);vertex(z,top,w,bt,style);vertex(a,top,0,at,style)
      }
      for(const f of T.ShapeUtils.triangulateShape(ring,[]))for(const ix of f){const p=floor[ix];vertex(p,top,p.x/5,p.z/5,6+style)}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('skinKey',new T.Float32BufferAttribute(key,1));g.setAttribute('skinPaint',new T.Float32BufferAttribute(new Float32Array(4*key.length),4));g.computeVertexNormals();geos.push(g)
    const buildings=new T.Mesh(g,skins.material(opts.mode??'day'));buildings.name='OSM street frontages';group.add(buildings)
  }
  const controller=new AbortController()
  group.userData.ready=opts.context?Promise.resolve(context(opts.context)):fetch('/data/surface-transfer/kamata-context.json',{signal:controller.signal})
    .then(r=>{if(!r.ok)throw Error('Kamata street evidence unavailable: '+r.status);return r.json() as Promise<KamataContext>}).then(context)
    .catch(e=>{if(!dead){group.userData.loadError=String(e);console.warn(group.userData.loadError)}})
  group.userData.dispose=()=>{if(dead)return;dead=true;controller.abort();skins.dispose();inst.forEach(m=>m.dispose());geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());tex.forEach(t=>t.dispose());group.clear()}
  return group
}
