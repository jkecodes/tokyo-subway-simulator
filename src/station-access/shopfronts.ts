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
export type BoxRole='interior'|'shelf'|'riser'|'frame'|'window'|'door'|'door-glass'|'handle'|'fascia'|'awning'|'valance'
export interface Box{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number;colour:number;glow?:boolean;glass?:boolean;role?:BoxRole}
/** `wall`: the wall plane a street front is built on (a point on the host outline's edge at the
 * front's centre, its outward normal, the ground height used). `host` is that building outline. */
export interface Front{shop:Shop;boxes:Box[];sign:{x:number;y:number;z:number;yaw:number;w:number;h:number}
  host?:Footprint;wall?:{x:number;z:number;nx:number;nz:number;y:number};layout?:string}

/** Buildings on a 16 m grid (bounding boxes), built once per building list. */
type Grid={map:Map<string,number[]>;box:Float64Array}
const grids=new WeakMap<readonly Footprint[],Grid>()
const G=16
function gridOf(bs:readonly Footprint[]):Grid{
  let g=grids.get(bs);if(g)return g
  const map=new Map<string,number[]>(),box=new Float64Array(bs.length*4)
  bs.forEach((b,n)=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
    for(const [x,z] of b.ring){x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x);z1=Math.max(z1,z)}
    box.set([x0,z0,x1,z1],n*4)
    if(b.ring.length<3)return
    for(let i=Math.floor(x0/G);i<=Math.floor(x1/G);i++)for(let j=Math.floor(z0/G);j<=Math.floor(z1/G);j++){const k=i+','+j,l=map.get(k);if(l)l.push(n);else map.set(k,[n])}
  })
  g={map,box};grids.set(bs,g);return g
}
/** Indices (ascending, so array order is kept) of the buildings whose bounding box lies within r of p. */
function near(bs:readonly Footprint[],p:XY,r:number){
  const g=gridOf(bs),out=new Set<number>()
  for(let i=Math.floor((p[0]-r)/G);i<=Math.floor((p[0]+r)/G);i++)for(let j=Math.floor((p[1]-r)/G);j<=Math.floor((p[1]+r)/G);j++)for(const n of g.map.get(i+','+j)??[]){
    const b=g.box;if(p[0]>=b[n*4]-r&&p[0]<=b[n*4+2]+r&&p[1]>=b[n*4+1]-r&&p[1]<=b[n*4+3]+r)out.add(n)
  }
  return [...out].sort((a,b)=>a-b)
}
/** Is p inside any mapped building outline? */
export function inBuilding(p:XY,bs:readonly Footprint[]){return near(bs,p,0).some(n=>inside(p,bs[n].ring))}
/** Free street space in front of a wall span: nothing mapped within `out` metres of it. */
export const FRONT_CLEAR=2.4
type Wall={a:XY;ex:number;ez:number;nx:number;nz:number;l:number;s:number;k:number;host:Footprint;depth:number}
/** The walls a shop could open onto, best first: of the building containing it (or the nearest
 * within 6 m), the edges at least 2.4 m long whose outward side is open street at the point nearest
 * the shop, ordered by distance from the shop's mapped street front (else the shop point). A wall
 * facing another building a metre or two away (a party wall, a light well, or the cut where the
 * urban packs split one building at a 256 m cell line) is not a shop front. */
function wallsOf(shop:Shop,buildings:readonly Footprint[]):Wall[]{
  const p:XY=[shop.x,shop.z]
  let host:Footprint|undefined,best=6
  for(const n of near(buildings,p,6)){
    const b=buildings[n];if(b.ring.length<3)continue
    if(inside(p,b.ring)){host=b;break}
    const d=Math.min(...b.ring.map((a,i)=>edgeDistance(p,a,b.ring[(i+1)%b.ring.length])))
    if(d<best){best=d;host=b}
  }
  if(!host)return []
  const r=host.ring,q:XY=shop.front?[shop.front.x,shop.front.z]:p,out:(Wall&{qd:number})[]=[]
  for(let k=0;k<r.length;k++){
    const a=r[k],b=r[(k+1)%r.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(l<2.4)continue
    const ex=(b[0]-a[0])/l,ez=(b[1]-a[1])/l
    // Outward normal: away from the ring's interior.
    let nx=ez,nz=-ex
    const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2
    if(inside([mx+nx*.3,mz+nz*.3],r)){nx=-nx;nz=-nz}
    // Along the edge, the foot of the shop point, kept inside the edge.
    const s=Math.max(0,Math.min(l,(q[0]-a[0])*ex+(q[1]-a[1])*ez)),fs=Math.max(1.2,Math.min(l-1.2,s))
    const fx=a[0]+ex*fs,fz=a[1]+ez*fs
    if([.5,1.4,FRONT_CLEAR].some(o=>inBuilding([fx+nx*o,fz+nz*o],buildings)))continue
    out.push({a,ex,ez,nx,nz,l,s,k,host,depth:edgeDistance(p,a,b),qd:edgeDistance(q,a,b)})
  }
  return out.sort((x,y)=>x.qd-y.qd)
}

/** Deterministic per-shop numbers (FNV-1a of the OSM id), so a shop keeps its look between visits. */
function hashOf(s:string){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return h>>>0}
/** Frame / fascia finishes per category (painted or anodised, not a brand's colours). */
const FRAMES:Record<ShopCategory,number[]>={
  convenience:[0xe6e9e6,0xc6cbce,0xf2f0ea],food:[0x2b2522,0x5a3a26,0x6e2b24,0x3b3f42],cafe:[0x4a3020,0x1f2224,0x8a6a48],
  retail:[0x1f2224,0xb8bcbf,0xefece5,0x34465a,0x6a5a4a],service:[0xb8bcbf,0x5f6670,0xe6e2da,0x2f3a40],bank:[0x4b4f54,0x2d3338,0x8d8a84],other:[0x6d6a63,0xb8bcbf,0x2b2e30],
}
/** Light inside the shop seen through the glass: cool for stores and banks, warm for food and cafes. */
const INTERIOR:Record<ShopCategory,number[]>={
  convenience:[0xf4f8ff],food:[0xffe2b8,0xffd9a8],cafe:[0xffd49a,0xf6c98e],retail:[0xfff0dc,0xf7f4ee,0xffe9cf],service:[0xeef4f4,0xf7f1e6],bank:[0xe8eef6],other:[0xfff3d6],
}
const RISER=[0x55585b,0x7b756c,0x3a3d40,0x8f8a80]
/** Front widths per category, metres (a konbini is a wide bay, a cafe or ramen shop a narrow one). */
const WIDTH:Record<ShopCategory,[number,number]>={convenience:[5.4,6.4],bank:[5,6.4],food:[3.6,5.6],cafe:[3.4,5.2],retail:[3.8,6],service:[3.6,5.4],other:[3.6,5.4]}
const GLASS=0xa9c3cc,DOOR_GLASS=0x93aeb8,SHELF=0x6b6760

/** Street shopfront on a building's ground-floor wall: everything is built out from the wall plane
 * (back faces 1 cm proud of it), so nothing floats and nothing sinks into the building. A frame of
 * end piers and mullions with a stall riser, glazed window bays showing the lit shop inside, a door
 * (single, double or sliding, recessed in its frame), a fascia band, an awning above the walk and
 * the name sign on the wall over it. Layout, widths and finishes vary per shop and category.
 * `ground` gives the terrain height. `used` reserves wall spans so fronts never overlap; `drawn`
 * says which outlines are drawn (no front on a building that is not there). */
export type WallUse=Map<Footprint,Map<number,[number,number][]>>
export function streetFront(shop:Shop,buildings:readonly Footprint[],ground:(x:number,z:number)=>number,used?:WallUse,drawn?:(b:Footprint)=>boolean):Front|undefined{
  // Named shops only (the sign is the shop's own name); 182 of the 9,713 surveyed have none.
  if(!shop.name||shop.inStation||(shop.level!==null&&shop.level!==undefined&&shop.level!==0))return
  const walls=wallsOf(shop,buildings);if(!walls.length)return
  if(drawn&&!drawn(walls[0].host))return
  const h=hashOf(shop.osm),pick=<V>(l:readonly V[],bits:number)=>l[(h>>>bits)%l.length],unit=(bits:number)=>((h>>>bits)&255)/255
  const [w0,w1]=WIDTH[shop.category]
  for(const w of walls.slice(0,3)){
    // A tenant deep inside a large building (a mall's inner aisle) has no street front of its own.
    if(!shop.front&&w.depth>12)continue
    const width=Math.min(w0+(w1-w0)*unit(0),w.l-.4)
    const clear=(m:number)=>[m-width/2+.3,m,m+width/2-.3].every(u=>[.5,1.4,FRONT_CLEAR].every(o=>!inBuilding([w.a[0]+w.ex*u+w.nx*o,w.a[1]+w.ez*u+w.nz*o],buildings)))
    const edges=used?.get(w.host)??new Map<number,[number,number][]>(),taken=edges.get(w.k)??[]
    const free=(m:number)=>m-width/2>=.2&&m+width/2<=w.l-.2&&taken.every(([a,b])=>m+width/2+.3<=a||m-width/2-.3>=b)&&clear(m)
    const c0=Math.max(width/2+.2,Math.min(w.l-width/2-.2,w.s))
    // Nearest free, open place along the same wall, else the next wall.
    let c:number|undefined
    for(let step=0;step<=w.l;step+=.5){if(free(c0+step)){c=c0+step;break}if(free(c0-step)){c=c0-step;break}}
    if(c===undefined)continue
    if(used){taken.push([c-width/2,c+width/2]);edges.set(w.k,taken);used.set(w.host,edges)}
    return build(shop,w,c,width,ground,pick,unit)
  }
}
function build(shop:Shop,w:Wall,c:number,W:number,ground:(x:number,z:number)=>number,pick:<V>(l:readonly V[],bits:number)=>V,unit:(bits:number)=>number):Front{
  const at=(along:number,out:number):XY=>[w.a[0]+w.ex*(c+along)+w.nx*out,w.a[1]+w.ez*(c+along)+w.nz*out]
  const yaw=Math.atan2(w.nx,w.nz),[cx,cz]=at(0,0),cat=shop.category,col=categoryColour[cat]
  // The lowest ground under the span: the front never stands above the pavement at either end.
  const y0=Math.min(...[-W/2,0,W/2].map(u=>{const [x,z]=at(u,.3);return ground(x,z)}))
  const frame=pick(FRAMES[cat],8),interior=pick(INTERIOR[cat],12),riserCol=cat==='bank'?frame:pick(RISER,16)
  const fascia=unit(20)<.5?col:frame
  const boxes:Box[]=[]
  // `back` is the box's face toward the wall, metres out from the wall plane.
  const B=(role:BoxRole,along:number,back:number,y:number,bw:number,bh:number,d:number,colour:number,extra:Partial<Box>={})=>{const [x,z]=at(along,back+d/2);boxes.push({x,y:y0+y,z,w:bw,h:bh,d,yaw,colour,role,...extra})}
  const BACK=.01,FD=.13,top=2.88,open=2.36+.14*unit(24),pier=.12+.1*unit(28)
  const riser=cat==='food'||cat==='cafe'?.2+.2*unit(4):cat==='convenience'?.12:.3+.3*unit(4)
  // The shop inside, lit, across the whole opening (boxes[0]: the front's centre).
  B('interior',0,BACK,(open-.02)/2,W-pier*2+.02,open+.02,.02,interior,{glow:true})
  // Door: sliding pair for a konbini or bank, a double door on wide fronts, else one leaf; its side varies.
  const kind=cat==='convenience'||cat==='bank'?'sliding':W>5.2&&unit(2)<.35?'double':'single'
  const inner=W/2-pier-.06,dw=Math.min(2*inner,kind==='single'?.92+.12*unit(6):1.7+.3*unit(6))
  const side=W<2.6?0:kind==='single'?[-1,1,0][Math.min(2,(unit(10)*3)|0)]:unit(10)<.6?0:unit(14)<.5?-1:1
  const dc=Math.max(-inner+dw/2,Math.min(inner-dw/2,side*(inner-dw/2-.25*unit(18))))
  const doorTop=Math.min(open-.12,2.1+.12*unit(22))
  // End piers, run from below the pavement up to the fascia, flush on the wall.
  for(const s of [-1,1])B('frame',s*(W/2-pier/2),BACK,(top-.3)/2,pier,top+.3,FD,frame)
  // Door frame: jambs and the transom bar, glass above the door up to the head of the opening.
  for(const s of [-1,1])B('frame',dc+s*(dw/2+.03),BACK,(open-.3)/2,.06,open+.3,FD,frame)
  B('frame',dc,BACK,doorTop+.04,dw,.08,FD,frame)
  B('window',dc,.08,(doorTop+.08+open)/2,dw,open-doorTop-.08,.012,GLASS,{glass:true})
  // Leaves, set back in the frame: stiles, rails, a kick plate, glass, a pull handle.
  const leaves=kind==='single'?[{c:dc,w:dw,hs:dc<=0?1:-1}]:[{c:dc-dw/4,w:dw/2,hs:1},{c:dc+dw/4,w:dw/2,hs:-1}]
  const stile=kind==='sliding'?.04:.07
  for(const L of leaves){
    for(const s of [-1,1])B('door',L.c+s*(L.w/2-stile/2),.03,doorTop/2,stile,doorTop,.05,frame)
    B('door',L.c,.03,doorTop-.04,L.w,.08,.05,frame)
    B('door',L.c,.03,kind==='sliding'?.05:.13,L.w,kind==='sliding'?.1:.26,.05,kind==='sliding'?frame:riserCol)
    B('door-glass',L.c,.05,(doorTop+(kind==='sliding'?.1:.26))/2,L.w-stile*2,doorTop-.08-(kind==='sliding'?.1:.26),.01,DOOR_GLASS,{glass:true})
    if(kind!=='sliding')B('handle',L.c+L.hs*(L.w/2-.14),.08,1.05,.03,.5,.04,0xb7b9b6)
  }
  // Window runs either side of the door, split into bays by mullions.
  const shelves=cat==='convenience'||cat==='retail'||cat==='service'||cat==='other'?[.95,1.6]:cat==='bank'?[]:[.95]
  for(const [a,b] of [[-W/2+pier,dc-dw/2-.06],[dc+dw/2+.06,W/2-pier]] as const){
    const len=b-a;if(len<=.02)continue
    if(len<.7){B('frame',(a+b)/2,BACK,(top-.3)/2,len,top+.3,FD,frame);continue}
    const n=Math.max(1,Math.round(len/(1.5+.7*unit(26)))),bay=len/n
    B('riser',(a+b)/2,BACK,(riser-.3)/2,len,riser+.3,FD,riserCol)
    for(let i=1;i<n;i++)B('frame',a+i*bay,BACK,(open-.3)/2,.06,open+.3,FD,frame)
    B('window',(a+b)/2,.08,(riser+open)/2,len,open-riser,.012,GLASS,{glass:true})
    for(const y of shelves)if(y>riser+.1)B('shelf',(a+b)/2,.03,y,len-.1,.04,.05,SHELF)
  }
  // Fascia over the openings, then the awning (and its valance) above the walk.
  B('fascia',0,BACK,(open+top)/2,W,top-open,.15,fascia)
  const deep=cat==='convenience'||cat==='bank'?.6+.15*unit(30):.8+.25*unit(30)
  B('awning',0,BACK,2.93,W,.1,deep,col)
  if(cat!=='convenience'&&cat!=='bank')B('valance',0,deep-.03,2.8,W,.2,.03,col)
  // The name sign on the wall above the awning, 3 cm proud of it.
  const [sx,sz]=at(0,.03)
  return {shop,boxes,host:w.host,wall:{x:cx,z:cz,nx:w.nx,nz:w.nz,y:y0},layout:kind+':'+side+':'+frame.toString(16),
    sign:{x:sx,y:y0+3.45,z:sz,yaw,w:Math.min(W,4.2),h:.62}}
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
  // A front is drawn whole or not at all (no awning or sign left hanging when a box is skipped).
  const shown=opts.skip?fronts.filter(f=>!f.boxes.some(b=>opts.skip!(b))):fronts
  const byColour=new Map<string,Box[]>()
  for(const f of shown)for(const b of f.boxes){const k=b.colour+(b.glow?'g':b.glass?'t':'');const l=byColour.get(k)??[];l.push(b);byColour.set(k,l)}
  const unit=new T.BoxGeometry(1,1,1),m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),s=new T.Vector3()
  disposables.push(unit)
  for(const [k,list] of byColour){
    const glow=k.endsWith('g'),glass=k.endsWith('t'),c=Number(glow||glass?k.slice(0,-1):k)
    // Lit interiors glow; glass is a tinted see-through pane, so the lit shop shows through it.
    const m=glow?new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(1.05),fog:opts.fog??true})
      :glass?new T.MeshStandardMaterial({color:c,roughness:.08,transparent:true,opacity:.32,depthWrite:false,fog:opts.fog??true})
      :new T.MeshStandardMaterial({color:c,roughness:.6,fog:opts.fog??true})
    m.name=glow?'shopfront-lit':glass?'shopfront-glass':'shopfront';disposables.push(m)
    const mesh=new T.InstancedMesh(unit,m,list.length);mesh.name='shopfronts'
    list.forEach((b,i)=>{m4.compose(v.set(b.x,b.y,b.z),q.setFromEuler(e.set(0,b.yaw,0)),s.set(b.w,b.h,b.d));mesh.setMatrixAt(i,m4)})
    target.add(mesh)
  }
  if(typeof document==='undefined')return disposables
  for(const f of shown){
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
