import {skinWalls} from '../scene/building-skin.ts'
import * as T from 'three'
import {context as C} from './context.ts'
import {levels as L} from './levels.ts'
import {finishMetres,finishTexture,worldUV,type PassageFinish} from '../scene/passage-finishes.ts'

/** What stands around the open Busta / JR New South 2F deck and the direct escalator: the deck's own
 * slab (soffit, fascia, piers), the 3F and 4F decks above it, the station building between the deck arms,
 * Takashimaya (its OSM footprint) and its 2F entrance block, Koshu-kaido and the OSM buildings around, down to a
 * track bed below. Footprints come from
 * scripts/shinjuku-busta/context.py (TMG floors, OSM footprints); heights marked ≈ are estimates.
 * Nothing stands in a walkable floor's head room: tests/busta-deck.test.mjs checks every solid. */
export type View='deck'|'slope'
type Poly=number[][][]
export type Solid={kind:string;polys:Poly[];y0:number;y1:number;top:boolean;bottom:boolean;walls:boolean}
export type Block={kind:string;x:number;z:number;w:number;d:number;yaw:number;y0:number;y1:number}
/** ≈ Track bed and street level below the deck (one storey and the deck structure; not surveyed). */
export const GROUND=-6.5
export const DECK_T=.45,SLAB_T=.4
const closed=(floor:number[][][][])=>floor.map(p=>p.map(r=>r.slice(0,-1)))

export function contextSolids(view:View):Solid[]{
 const out:Solid[]=[]
 const add=(kind:string,polys:Poly[],y0:number,y1:number,o:Partial<Solid>={})=>{if(polys.length)out.push({kind,polys,y0,y1,top:true,bottom:true,walls:true,...o})}
 // The 2F structure: walk, holes, planted strips and paved continuations. On the deck its top is the
 // walkable floor CommerceView draws, so only the paved continuation gets a top of its own here.
 add('deck-slab',C.deck,-DECK_T,0,{top:view==='slope'})
 if(view==='deck')add('apron',C.aprons,-DECK_T,0,{walls:false,bottom:false})
 const standing={bottom:false}
 add('planter',C.gaps,0,.45,standing)
 // Lift D's glass walls are drawn with its doors (lift-d.ts, p56): here only its roof.
 for(const h of C.holes)add(h.kind==='lift'?'lift':h.kind==='well'?'planter':'core',h.rings,0,h.top,h.kind==='lift'?{...standing,walls:false}:standing)
 add('station',C.station,GROUND,4.1,standing)
 add('takashimaya',C.takashimaya,GROUND,GROUND+C.takashimayaHeight,standing)   // OSM footprint and height
 add('takashimaya',C.takashimayaDoor,GROUND,8.5,standing)                         // ≈ the 2F JR entrance block
 add('road',C.road.carriageway,-1.2,0);add('sidewalk',[...C.road.sidewalk,...C.road.north],-1.2,0)
 add('slab',C.slab3,4.5-SLAB_T,4.5);add('slab',C.slab4,9-SLAB_T,9)
 add('roof',closed(L.departures.floor),12.1,12.6)       // the 4F hall's roof (its ceiling is 3.1 m)
 for(const [h,poly] of C.osm as [number,Poly][])add('osm',[poly],GROUND,GROUND+h,standing)
 return out
}
/** Parapets along the open edges, 4F glass, piers. Each is a box (centre, size, yaw, y range). */
export function contextBlocks(view:View):Block[]{
 const out:Block[]=[],seg=(kind:string,x0:number,z0:number,x1:number,z1:number,off:number,d:number,y0:number,y1:number,nx=0,nz=0,trim=0)=>{
  const l=Math.hypot(x1-x0,z1-z0);if(l<.05)return
  out.push({kind,x:(x0+x1)/2+nx*off,z:(z0+z1)/2+nz*off,w:Math.max(.02,l-trim),d,yaw:-Math.atan2(z1-z0,x1-x0),y0,y1})
 }
 for(const [x0,z0,x1,z1,nx,nz] of C.rails as number[][]){
  // Kept 4 cm clear of the edge: the walker's body (0.2 m) stays inside the floor, so it never touches them.
  seg('upstand',x0,z0,x1,z1,.12,.15,-.02,.32,nx,nz)
  seg('glass',x0,z0,x1,z1,.12,.025,.32,1.02,nx,nz,.06)
  seg('handrail',x0,z0,x1,z1,.12,.09,1.02,1.1,nx,nz)
  out.push({kind:'post',x:x0+nx*.12,z:z0+nz*.12,w:.07,d:.09,yaw:-Math.atan2(z1-z0,x1-x0),y0:.3,y1:1.04})
 }
 for(const [x0,z0,x1,z1] of C.walls4 as number[][]){
  // 4F hall envelope: glass between the floor slab and the roof, a mullion at each vertex.
  const l=Math.hypot(x1-x0,z1-z0),nx=(z1-z0)/l,nz=-(x1-x0)/l
  seg('glass',x0,z0,x1,z1,.24,.03,9,12.1,nx,nz)
 }
 for(const [x,z] of C.mullions4 as number[][])out.push({kind:'mullion',x,z,w:.1,d:.1,yaw:0,y0:9,y1:12.1})
 for(const [x,z] of C.piers as number[][]){
  const road=C.road.carriageway.concat(C.road.sidewalk,C.road.north).some(p=>inside(x,z,p))
  out.push({kind:'pier',x,z,w:road?1.4:1,d:road?1.4:1,yaw:0,y0:GROUND,y1:road?-1.2:-DECK_T})
 }
 void view
 return out
}
export function inside(x:number,z:number,poly:Poly){
 const ring=(r:number[][])=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
 return ring(poly[0])&&!poly.slice(1).some(ring)
}

const signed=(r:number[][])=>r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2
type Bucket={pos:number[];nor:number[]}
function prism(b:Bucket,top:Bucket|null,bottom:Bucket|null,poly:Poly,y0:number,y1:number,walls:boolean){
 const rings=poly.map((r,i)=>{const c=r.map(p=>[p[0],p[1]]);return (signed(c)>0)===(i===0)?c:c.reverse()})
 const v2=rings.map(r=>r.map(p=>new T.Vector2(p[0],p[1]))),flat=rings.flat()
 for(const [i,j,k] of T.ShapeUtils.triangulateShape(v2[0].map(v=>v.clone()),v2.slice(1).map(h=>h.map(v=>v.clone())))){
  let [p,q,r]=[flat[i],flat[j],flat[k]]
  if((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])>0)[q,r]=[r,q]      // now clockwise in (x,z): normal +y
  if(top){top.pos.push(p[0],y1,p[1],q[0],y1,q[1],r[0],y1,r[1]);top.nor.push(0,1,0,0,1,0,0,1,0)}
  if(bottom){bottom.pos.push(p[0],y0,p[1],r[0],y0,r[1],q[0],y0,q[1]);bottom.nor.push(0,-1,0,0,-1,0,0,-1,0)}
 }
 if(walls)for(const r of rings)for(let i=0;i<r.length;i++){
  const a=r[i],c=r[(i+1)%r.length],dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz);if(l<.01)continue
  const nx=dz/l,nz=-dx/l
  b.pos.push(a[0],y0,a[1],a[0],y1,a[1],c[0],y1,c[1],a[0],y0,a[1],c[0],y1,c[1],c[0],y0,c[1])
  for(let n=0;n<6;n++)b.nor.push(nx,0,nz)
 }
}
/** Track bed: ballast, concrete sleepers every 0.6 m and two rails per 4.5 m track (original pixels). */
function trackTexture(){
 const W=64,H=16,px=new Uint8Array(W*H*4)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=(x+.5)/W*4.5,v=(y+.5)/H*.6,n=((Math.imul(x+7,2654435761)^Math.imul(y+3,2246822519))>>>24)/255-.5
  let c=[118+n*36,111+n*34,101+n*30]
  if(v<.21&&u>1.1&&u<3.6)c=[150+n*10,148+n*10,141+n*10]
  if(Math.abs(u-1.7)<.05||Math.abs(u-2.77)<.05)c=[92,88,84]
  const o=(x+y*W)*4;px[o]=c[0];px[o+1]=c[1];px[o+2]=c[2];px[o+3]=255
 }
 const t=new T.DataTexture(px,W,H,T.RGBAFormat);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t
}
const LOOK:Record<string,{color:number;finish?:PassageFinish;glass?:boolean;rough?:number}>={
 'deck-slab':{color:0xbdbab1,finish:'stair'},apron:{color:0xc0bdb3,finish:'paving'},planter:{color:0xa29d92,finish:'stair'},
 'planter-top':{color:0x62794f},core:{color:0xcdc8bc,finish:'wall-panel'},lift:{color:0x9fb6bd,glass:true},
 station:{color:0xd9d4c8,finish:'facade'},'station-roof':{color:0x9c9a94},takashimaya:{color:0xcdb99a,finish:'facade'},
 road:{color:0xffffff,finish:'asphalt'},sidewalk:{color:0xc9c3b6,finish:'paver'},slab:{color:0xc4c1b8,finish:'stair'},
 roof:{color:0xa9aaa6,finish:'stair'},osm:{color:0xe2d6c9,finish:'facade'},'osm-roof':{color:0x8f8e8a},
 upstand:{color:0xb3b0a7,finish:'stair'},glass:{color:0xa8c3c8,glass:true},handrail:{color:0xc9cdcd,rough:.35},
 post:{color:0x7b8484,rough:.4},mullion:{color:0x6d7676,rough:.4},pier:{color:0xb1ada3,finish:'stair'},
}
const OSM_TINTS=[0xedeef1,0xcac1b5,0xe2d6c9,0xbcb8aa,0xbac2c5]     // as the city skyline (cityscape.ts)
export function drawContext(scene:T.Scene,view:View){
 const group=new T.Group();group.name='busta-context';scene.add(group)
 const buckets=new Map<string,Bucket>(),geos:T.BufferGeometry[]=[],mats:T.Material[]=[],texs:T.Texture[]=[]
 const bucket=(k:string)=>{let b=buckets.get(k);if(!b){b={pos:[],nor:[]};buckets.set(k,b)}return b}
 const roofKey=(k:string)=>k==='station'?'station-roof':k==='osm'?'osm-roof':k==='planter'?'planter-top':k
 contextSolids(view).forEach(s=>s.polys.forEach((poly,i)=>{
  const k=s.kind==='osm'?'osm'+(i+Math.round(Math.abs(poly[0][0][0]*7+poly[0][0][1]*3)))%OSM_TINTS.length:s.kind
  prism(bucket(k),s.top?bucket(s.kind==='osm'?'osm-roof':roofKey(s.kind)):null,s.bottom?bucket(k):null,poly,s.y0,s.y1,s.walls)
 }))
 const unit=new T.BoxGeometry();geos.push(unit)
 const blocks=new Map<string,T.Matrix4[]>(),o=new T.Object3D()
 for(const b of contextBlocks(view)){o.position.set(b.x,(b.y0+b.y1)/2,b.z);o.scale.set(b.w,b.y1-b.y0,b.d);o.rotation.set(0,b.yaw,0);o.updateMatrix()
  if(!blocks.has(b.kind))blocks.set(b.kind,[]);blocks.get(b.kind)!.push(o.matrix.clone())}
 const material=(k:string)=>{
  const look=LOOK[k.startsWith('osm')&&k!=='osm-roof'?'osm':k]??{color:0xbbbbbb}
  const color=k.startsWith('osm')&&k!=='osm-roof'?OSM_TINTS[+k.slice(3)%OSM_TINTS.length]:look.color
  const m=look.glass?new T.MeshStandardMaterial({color,roughness:.08,metalness:.1,transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide})
   :new T.MeshStandardMaterial({color,roughness:look.rough??.78})
  if(look.finish){const t=finishTexture(look.finish);texs.push(t);m.map=t}
  // Context tops never win over a walkable floor drawn in the same plane (the escalator's foot and head).
  if(k==='deck-slab'||k==='slab'||k==='apron'){m.polygonOffset=true;m.polygonOffsetFactor=2;m.polygonOffsetUnits=4}
  mats.push(m);return {m,metres:look.finish?finishMetres[look.finish]:0}
 }
 for(const [k,b] of buckets){if(!b.pos.length)continue
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.nor,3))
  const {m,metres}=material(k);if(m.map?.userData.finish==='facade')skinWalls(g,k);else if(metres)worldUV(g,metres);g.computeBoundingSphere();geos.push(g)
  const mesh=new T.Mesh(g,m);mesh.name='busta-'+k;if((m as T.MeshStandardMaterial).transparent)mesh.renderOrder=2;group.add(mesh)}
 for(const [k,ms] of blocks){const {m,metres}=material(k)
  let mesh:T.Object3D
  if(metres){/* textured boxes in world metres */const g=new T.BufferGeometry(),P:number[]=[],N:number[]=[],v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3(),pa=unit.getAttribute('position'),na=unit.getAttribute('normal'),ix=unit.getIndex()!
   for(const mm of ms){nm.getNormalMatrix(mm);for(let i=0;i<ix.count;i++){const j=ix.getX(i);v.fromBufferAttribute(pa,j).applyMatrix4(mm);n.fromBufferAttribute(na,j).applyMatrix3(nm).normalize();P.push(v.x,v.y,v.z);N.push(n.x,n.y,n.z)}}
   g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));worldUV(g,metres);g.computeBoundingSphere();geos.push(g);mesh=new T.Mesh(g,m)}
  else{const im=new T.InstancedMesh(unit,m,ms.length);ms.forEach((mm,i)=>im.setMatrixAt(i,mm));im.computeBoundingSphere();mesh=im}
  mesh.name='busta-'+k;if((m as T.MeshStandardMaterial).transparent)mesh.renderOrder=2;group.add(mesh)}
 // Ground: the track bed under the deck (along the JR tracks, bearing from the OSM platform lines in the
 // urban pack) and street paving around it, both at GROUND.
 const ground=new T.PlaneGeometry(1100,1100);ground.rotateX(-Math.PI/2);ground.translate(0,GROUND-.03,0);worldUV(ground,finishMetres.asphalt);geos.push(ground)
 const gm=new T.MeshStandardMaterial({color:0xd2d0ca,roughness:.95}),gt=finishTexture('asphalt');gm.map=gt;texs.push(gt);mats.push(gm)
 const g0=new T.Mesh(ground,gm);g0.name='busta-ground';group.add(g0)
 const bed=new T.PlaneGeometry(140,900),uv=bed.getAttribute('uv') as T.BufferAttribute
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*140/4.5,uv.getY(i)*900/.6)
 bed.rotateX(-Math.PI/2);bed.rotateY(Math.atan2(31,189));bed.translate(5,GROUND,0);geos.push(bed)
 const tt=trackTexture(),tm=new T.MeshStandardMaterial({map:tt,roughness:.95});texs.push(tt);mats.push(tm)
 const g1=new T.Mesh(bed,tm);g1.name='busta-track-bed';group.add(g1)
 return ()=>{scene.remove(group);for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of texs)t.dispose();group.traverse(o=>{if((o as T.InstancedMesh).isInstancedMesh)(o as T.InstancedMesh).dispose()})}
}
