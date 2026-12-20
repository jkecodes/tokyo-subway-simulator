/**
 * Real shops (OpenStreetMap shop=* / amenity=cafe|restaurant|fast_food|bank|atm|pharmacy, ODbL) as
 * shopfronts: on the street around an exit, a glazed ground-floor front, an awning and a sign with
 * the shop's own name on the wall of the mapped building it is in; in a station, a lit front on the
 * wall of the concourse corridor it is beside. Names only, never logos. Data: public/data/shops/
 * (one file per station, written by scripts outside src/; see public/data/shops/README.md).
 */
import * as T from 'three'
import type {Footprint} from '../shibuya/footways.ts'
import {edgeDistance,inside} from './exit-street.ts'
import {plainBack} from '../scene/sign-back.ts'

type XY=[number,number]
export type ShopCategory='convenience'|'food'|'cafe'|'retail'|'service'|'bank'|'other'
export interface Shop{
  osm:string;name?:string;'name:en'?:string;brand?:string;kind:string;category:ShopCategory
  x:number;z:number;level:number|null;inStation:boolean;front?:{x:number;z:number};opening_hours?:string
}
export interface ShopFile{station:string;shops:Shop[]}
/** Awning / sign accent per category (neutral, not a brand's colours). */
export const categoryColour:Record<ShopCategory,number>={
  convenience:0x2f7d6d,food:0xa4442f,cafe:0x6b4a32,retail:0x3c5a8a,service:0x5f6670,bank:0x34506a,other:0x6d6a63,
}
export interface Box{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number;colour:number;glow?:boolean}
export interface Front{shop:Shop;boxes:Box[];sign:{x:number;y:number;z:number;yaw:number;w:number;h:number}}

/** The edge of a building wall a shop opens onto: the building containing it (or within 6 m), and
 * of its edges the one nearest the shop's mapped street front (else the shop point itself). */
function wallOf(shop:Shop,buildings:readonly Footprint[]){
  const p:XY=[shop.x,shop.z]
  let host:Footprint|undefined,best=6
  for(const b of buildings){
    if(b.ring.length<3)continue
    if(inside(p,b.ring)){host=b;break}
    const d=Math.min(...b.ring.map((a,i)=>edgeDistance(p,a,b.ring[(i+1)%b.ring.length])))
    if(d<best){best=d;host=b}
  }
  if(!host)return
  const r=host.ring,q:XY=shop.front?[shop.front.x,shop.front.z]:p
  let k=0,kd=Infinity
  for(let i=0;i<r.length;i++){const d=edgeDistance(q,r[i],r[(i+1)%r.length]);const l=Math.hypot(r[(i+1)%r.length][0]-r[i][0],r[(i+1)%r.length][1]-r[i][1]);if(l>=2.4&&d<kd){kd=d;k=i}}
  const a=r[k],b=r[(k+1)%r.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])
  if(l<2.4)return
  const ex=(b[0]-a[0])/l,ez=(b[1]-a[1])/l
  // Outward normal: away from the ring's interior.
  let nx=ez,nz=-ex
  const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2
  if(inside([mx+nx*.3,mz+nz*.3],r)){nx=-nx;nz=-nz}
  // Along the edge, centred on the foot of the shop point, kept inside the edge.
  const s=Math.max(0,Math.min(l,(q[0]-a[0])*ex+(q[1]-a[1])*ez))
  return {a,ex,ez,nx,nz,l,s,k,host,depth:edgeDistance(p,a,b)}
}

/** Street shopfront boxes on the building wall (ground floor). `ground` gives the terrain height. */
/** Wall spans already taken by a front, per building outline and edge (fronts never overlap). */
export type WallUse=Map<Footprint,Map<number,[number,number][]>>
export function streetFront(shop:Shop,buildings:readonly Footprint[],ground:(x:number,z:number)=>number,used?:WallUse):Front|undefined{
  // Named shops only (the sign is the shop's own name); 182 of the 9,713 surveyed have none.
  if(!shop.name||shop.inStation||(shop.level!==null&&shop.level!==undefined&&shop.level!==0))return
  const w=wallOf(shop,buildings);if(!w)return
  // A tenant deep inside a large building (a mall's inner aisle) has no street front of its own.
  if(!shop.front&&w.depth>12)return
  const width=Math.min(5.4,w.l-.4)
  let c=Math.max(width/2+.2,Math.min(w.l-width/2-.2,w.s))
  if(used){
    const edges=used.get(w.host)??new Map<number,[number,number][]>(),taken=edges.get(w.k)??[]
    const free=(m:number)=>m-width/2>=.2&&m+width/2<=w.l-.2&&taken.every(([a,b])=>m+width/2+.3<=a||m-width/2-.3>=b)
    // Nearest free place along the same wall, else no front.
    let at:number|undefined
    for(let step=0;step<=w.l;step+=.5){if(free(c+step)){at=c+step;break}if(free(c-step)){at=c-step;break}}
    if(at===undefined)return
    c=at;taken.push([c-width/2,c+width/2]);edges.set(w.k,taken);used.set(w.host,edges)
  }
  const at=(along:number,out:number):XY=>[w.a[0]+w.ex*(c+along)+w.nx*out,w.a[1]+w.ez*(c+along)+w.nz*out]
  const yaw=Math.atan2(w.nx,w.nz),[cx,cz]=at(0,0),y0=ground(cx,cz),col=categoryColour[shop.category]
  const boxes:Box[]=[]
  const B=(along:number,out:number,y:number,bw:number,h:number,d:number,colour:number,glow=false)=>{const [x,z]=at(along,out);boxes.push({x,y:y0+y,z,w:bw,h,d,yaw,colour,glow})}
  B(0,.03,1.35,width-.3,2.5,.06,0xfff3d6,true)          // lit interior behind the glass
  B(0,.07,1.35,width-.3,2.5,.03,0x9fb3bb)               // glazing
  for(const v of [-width/2+.08,width/2-.08])B(v,.08,1.4,.16,2.8,.12,0x3d4246)  // jambs
  B(0,.5,2.95,width,.12,1,col)                          // awning
  B(0,.08,2.86,width,.12,.14,0x3d4246)                  // head rail
  const [sx,sz]=at(0,.16)
  return {shop,boxes,sign:{x:sx,y:y0+3.45,z:sz,yaw,w:Math.min(width,4.2),h:.62}}
}

/** Concourse shopfront on the corridor wall nearest the shop, when a level corridor segment passes
 * within `reach` metres. `segments` are the walk's level runs (plan a→b at height y, corridor width). */
export function concourseFront(shop:Shop,segments:readonly {a:{x:number;y:number;z:number};b:{x:number;y:number;z:number};width:number}[],reach=12):Front|undefined{
  if(!shop.name||!shop.inStation)return
  let best:{seg:typeof segments[number];u:number;side:number;d:number}|undefined
  for(const seg of segments){
    const dx=seg.b.x-seg.a.x,dz=seg.b.z-seg.a.z,l=Math.hypot(dx,dz);if(l<5)continue
    const u=((shop.x-seg.a.x)*dx+(shop.z-seg.a.z)*dz)/l,v=((shop.x-seg.a.x)*dz-(shop.z-seg.a.z)*dx)/l
    if(u<2.5||u>l-2.5)continue
    const d=Math.abs(v);if(d>reach||(best&&d>=best.d))continue
    best={seg,u,side:v>=0?1:-1,d}
  }
  if(!best)return
  const {seg,u,side}=best,dx=seg.b.x-seg.a.x,dz=seg.b.z-seg.a.z,l=Math.hypot(dx,dz),ux=dx/l,uz=dz/l
  // Wall plane: the corridor walls stand at ±(width/2 + 0.07); the front sits just in front of it.
  const off=seg.width/2-.02,px=uz*side,pz=-ux*side,yaw=Math.atan2(dx,dz)
  const at=(along:number,inward:number):XY=>[seg.a.x+ux*(u+along)+px*(off-inward),seg.a.z+uz*(u+along)+pz*(off-inward)]
  const y0=seg.a.y,len=Math.min(4.4,l-1),col=categoryColour[shop.category],boxes:Box[]=[]
  const B=(along:number,inward:number,y:number,w:number,h:number,d:number,colour:number,glow=false)=>{const [x,z]=at(along,inward);boxes.push({x,y:y0+y,z,w,h,d,yaw,colour,glow})}
  B(0,0,1.3,.04,2.4,len-.3,0xfff3d6,true)
  B(0,.03,1.3,.02,2.4,len-.3,0x9fb3bb)
  for(const a of [-len/2+.07,len/2-.07])B(a,.05,1.3,.1,2.6,.14,0x3d4246)
  B(0,.05,2.72,.1,.24,len,col)
  const [sx,sz]=at(0,.09)
  return {shop,boxes,sign:{x:sx,y:y0+2.72,z:sz,yaw:Math.atan2(-px,-pz),w:Math.min(len-.4,3.4),h:.42}}
}

/** Draw fronts: boxes (lit interiors glow) and a name sign each. Returns what was added for disposal. */
export function drawFronts(target:T.Object3D,fronts:readonly Front[],opts:{fog?:boolean;skip?:(b:Box)=>boolean}={}){
  const disposables:{dispose():void}[]=[]
  if(!fronts.length)return disposables
  const byColour=new Map<string,Box[]>()
  for(const f of fronts)for(const b of f.boxes){if(opts.skip?.(b))continue;const k=b.colour+(b.glow?'g':'');const l=byColour.get(k)??[];l.push(b);byColour.set(k,l)}
  const unit=new T.BoxGeometry(1,1,1),m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),s=new T.Vector3()
  disposables.push(unit)
  for(const [k,list] of byColour){
    const glow=k.endsWith('g'),c=Number(glow?k.slice(0,-1):k)
    const m=glow?new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(1.05),fog:opts.fog??true}):new T.MeshLambertMaterial({color:c,fog:opts.fog??true})
    m.name=glow?'shopfront-lit':'shopfront';disposables.push(m)
    const mesh=new T.InstancedMesh(unit,m,list.length);mesh.name='shopfronts'
    list.forEach((b,i)=>{m4.compose(v.set(b.x,b.y,b.z),q.setFromEuler(e.set(0,b.yaw,0)),s.set(b.w,b.h,b.d));mesh.setMatrixAt(i,m4)})
    target.add(mesh)
  }
  if(typeof document==='undefined')return disposables
  for(const f of fronts){
    const c=document.createElement('canvas');c.width=512;c.height=96;const p=c.getContext('2d') as CanvasRenderingContext2D|null
    if(!p)continue
    p.fillStyle='#'+new T.Color(categoryColour[f.shop.category]).getHexString();p.fillRect(0,0,512,96)
    p.fillStyle='#fff';p.font='bold 54px "Noto Sans JP Variable", sans-serif';p.textBaseline='middle';p.fillText(f.shop.name??'',20,50,472)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
    const m=plainBack(new T.MeshBasicMaterial({map:t,side:T.DoubleSide,fog:opts.fog??true})),g=new T.PlaneGeometry(f.sign.w,f.sign.h)
    m.name='shop-sign';disposables.push(t,m,g)
    const sign=new T.Mesh(g,m);sign.name='shop-sign:'+f.shop.osm;sign.position.set(f.sign.x,f.sign.y,f.sign.z);sign.rotation.y=f.sign.yaw;target.add(sign)
  }
  return disposables
}

/** A station's shop file (public/data/shops/<station>.json), loaded once; none → no shops. */
const files=new Map<string,Promise<Shop[]>>()
export function loadShops(station:string):Promise<Shop[]>{
  let f=files.get(station)
  if(!f){f=fetch('/data/shops/'+encodeURIComponent(station)+'.json').then(r=>r.ok?r.json() as Promise<ShopFile|Shop[]>:null).then(j=>Array.isArray(j)?j:j?.shops??[]).catch(()=>[]);files.set(station,f)}
  return f
}
