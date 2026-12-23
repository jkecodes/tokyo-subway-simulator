import {skinWalls} from '../scene/building-skin.ts'
import * as T from 'three'
import {finishMetres,finishTexture,worldUV,type PassageFinish} from '../scene/passage-finishes.ts'
import {Boards,type BoardSpec,type Face} from '../station-passages/boards.ts'
import {ctx as C,streetY,sideOf,stairPlan,escPlan,esc,type Side} from './geometry.ts'
/** What stands around the two ends of the 品川 2F 東西自由通路 (p48): the OSM buildings (urban pack footprints and
 * heights, their lower storeys carved back where a walk passes), streets, the passage's own 2F mass seen from
 * outside, the 港南口 deck slab with parapets and piers, the stairs (treads, soffits, glass balustrades), the
 * escalator in its well, the two 高輪口 lifts, bus stop poles and JR-style wayfinding boards.
 * Original procedural finishes and drawings only. Shapes: scripts/shinagawa-ends/context.py; estimates:
 * docs/stations/shinagawa/README.md. Nothing solid stands in a walk's head room (tests/shinagawa-ends.test.mjs). */
export type EndsView={view:'2f'|'street'|'stair'|'escalator';side:Side;site:string}
type Ring=readonly (readonly number[])[]
type Poly=readonly Ring[]
export type Solid={kind:string;polys:readonly Poly[];y0:number;y1:number;top:boolean;bottom:boolean;walls:boolean;skip?:(x:number,z:number)=>boolean}
export type Block={kind:string;x:number;z:number;w:number;d:number;yaw:number;y0:number;y1:number}
export const DECK_T=1.0      // ≈ deck structure depth (girder and slab)
export const TACTILE_H=.006 // raised tactile strip above the floor it lies on
export const MASS_TOP=4.8    // ≈ roof of the 2F passage mass seen from outside (ceiling 4.2)
export const inRing=(x:number,z:number,r:Ring)=>{let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
export const inPoly=(x:number,z:number,p:Poly)=>inRing(x,z,p[0])&&!p.slice(1).some(h=>inRing(x,z,h))
const opening=(x:number,z:number)=>C.openings.some(r=>inRing(x,z,r))
const walks:Record<Side,Poly>={takanawa:C.takanawa,konan:C.konan}
const yaw=(n:readonly number[])=>Math.atan2(n[0],n[1])

/** Solids of the surroundings for a view. The walkable floor of the view's own site is drawn by CommerceView. */
export function endsSolids(v:EndsView):Solid[]{
 const out:Solid[]=[],add=(kind:string,polys:readonly Poly[],y0:number,y1:number,o:Partial<Solid>={})=>{if(polys.length)out.push({kind,polys,y0,y1,top:true,bottom:true,walls:true,...o})}
 // Each building from 1 m below its ground (the street plane slopes up to 1 %), its storeys over a walk carved back.
 for(const b of C.buildings)b.bands.forEach((band,i)=>add('osm',band.polys,i?band.y0:band.y0-1,band.y1,{bottom:i>0}))
 // The passage's 2F mass (roofed part), seen from the street, the stairs and the escalator; open at its openings.
 if(v.view!=='2f')add('station',[C.enclosed],-DECK_T,MASS_TOP,{skip:opening})
 // The 港南口 deck: slab and girders; from the deck itself its top is the walkable floor.
 add('deck',[C.deckSlab],-DECK_T,0,{top:v.view!=='2f'})
 if(v.view==='2f')add('deck-rim',C.deckRim,-DECK_T,0,{walls:false,bottom:false})   // the slab's rim beside the walk
 return out
}
export type LiftDoorSpec={
 id:string;floor:'2f'|'1f';cx:number;faceZ:number;outZ:1|-1;y:number;wallHeight:number;surroundW:number;label:{ja:string;en:string}
}
/** 2F wall cutouts for the two 高輪口 lifts so CommerceView does not draw beige tile walls over the lift doors (#15). */
export const lift2fOpenings:readonly (readonly (readonly number[])[])[]=C.lifts.map(l=>{
 const [x0,z0,x1]=l.shaft,z=l.door2f==='south'?C.landingN:z0
 const xa=l.door2f==='south'?x0-.05:x0+.15,xb=l.door2f==='south'?x1-.25:x1+.05
 return [[xa,z-.3],[xb,z-.3],[xb,z+.3],[xa,z+.3],[xa,z-.3]]
})
/** The four 高輪口 lift door portals (two shafts × 2F and 1F), each positioned on its passage-facing wall/shaft face. */
export function liftDoorSpecs():LiftDoorSpec[]{
 const out:LiftDoorSpec[]=[]
 for(const l of C.lifts){
  const [x0,z0,x1,z1]=l.shaft,cx=(x0+x1)/2,cz=(z0+z1)/2,g=streetY('takanawa',cx,cz)
  const out2f:1|-1=l.door2f==='south'?1:-1
  const wall2f=l.door2f==='south'?C.landingN:z0
  out.push({id:l.id,floor:'2f',cx,faceZ:wall2f-out2f*.06,outZ:out2f,y:0,wallHeight:4.2,surroundW:2.84,label:{ja:'エレベーター　1F',en:'Lift · 1F Route 15 / buses'}})
  const out1f:1|-1=l.doorGround==='south'?1:-1
  const wall1f=l.doorGround==='south'?z1:z0
  out.push({id:l.id,floor:'1f',cx,faceZ:wall1f+out1f*.08,outZ:out1f,y:g,wallHeight:3.2,surroundW:2.64,label:{ja:'エレベーター　2F',en:'Lift · 2F free passage / JR'}})
 }
 return out
}
/** Boxes: deck parapets, piers, stairs, the escalator, lift shafts and doors, bus stop poles. */
export function endsBlocks(v:EndsView):Block[]{
 const out:Block[]=[]
 const seg=(kind:string,x0:number,z0:number,x1:number,z1:number,off:number,d:number,y0:number,y1:number,nx=0,nz=0)=>{
  const l=Math.hypot(x1-x0,z1-z0);if(l<.05)return
  out.push({kind,x:(x0+x1)/2+nx*off,z:(z0+z1)/2+nz*off,w:l,d,yaw:-Math.atan2(z1-z0,x1-x0),y0,y1})
 }
 // Deck parapets: along every deck edge that is not the passage mouth, a stair head or a building door.
 const deck=C.deck[0],head=C.stairs.find(s=>s.id==='w686588779')!,hp=stairPlan(head)
 const ends=[C.ntt.at(-1)!,C.skyway.at(-1)!]
 for(let i=1;i<deck.length;i++){
  const a=deck[i-1],b=deck[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.05)continue
  const nx=(b[1]-a[1])/l,nz=-(b[0]-a[0])/l   // outward for a counter-clockwise ring (x east, z south)
  const n=Math.max(1,Math.ceil(l/.5))   // short pieces: an opening (stair head, door) is cut to within 0.25 m
  for(let k=0;k<n;k++){
   const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],q=[a[0]+(b[0]-a[0])*(k+1)/n,a[1]+(b[1]-a[1])*(k+1)/n],m=[(p[0]+q[0])/2,(p[1]+q[1])/2]
   if(m[0]<C.facadeX+.6)continue                                              // the passage mouth
   const d=hp.along(m[0],m[1]),across=Math.abs((m[0]-head.top[0])*hp.a[0]+(m[1]-head.top[1])*hp.a[1])
   if(d>-.6&&d<.6&&across<head.width/2+.05)continue                             // the main stair head
   if(ends.some(e=>Math.hypot(m[0]-e[0],m[1]-e[1])<3.2))continue               // building doors
   const nnx=nx,nnz=nz
   // pieces trimmed 0.1 m at a ring corner, so at an inner corner they never reach into the other edge's lane
   const tA=k===0?.1:0,tB=k===n-1?.1:0,ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,p0=[p[0]+ux*tA,p[1]+uz*tA],q0=[q[0]-ux*tB,q[1]-uz*tB]
   // 0.2 m out from the edge: the walker's axis-aligned floor test lets its centre within 0.14 m of a diagonal edge
   seg('upstand',p0[0],p0[1],q0[0],q0[1],.2,.16,-.02,.3,nnx,nnz)
   seg('glass',p0[0],p0[1],q0[0],q0[1],.2,.025,.3,1.05,nnx,nnz)
   seg('handrail',p0[0],p0[1],q0[0],q0[1],.2,.07,1.05,1.12,nnx,nnz)
  }
 }
 // Piers under the deck, from the street to the girders.
 for(const [x,z] of C.piers)out.push({kind:'pier',x,z,w:.9,d:.9,yaw:0,y0:streetY('konan',x,z)-.02,y1:-DECK_T})
 // Stairs: treads with a contrasting nosing, a soffit slab, glass balustrades with handrails, side upstands.
 for(const s of C.stairs){
  const p=stairPlan(s),ang=-Math.atan2(p.u[1],p.u[0]),w=s.width
  const at=(d:number,c=0)=>[s.top[0]+p.u[0]*d+p.a[0]*c,s.top[1]+p.u[1]*d+p.a[1]*c]
  for(const t of p.treads){
   const [x,z]=at(t.d0+p.T/2),under=p.y(t.d0+p.T)-.32
   out.push({kind:'tread',x,z,w:p.T,d:w+.5,yaw:ang,y0:under,y1:t.y})
   const [nx,nz]=at(t.d0+.03);out.push({kind:'nosing',x:nx,z:nz,w:.06,d:w-.1,yaw:ang,y0:t.y-.004,y1:t.y+.004})
  }
  {const [x,z]=at(p.s1+p.land/2);out.push({kind:'tread',x,z,w:p.land,d:w+.5,yaw:ang,y0:p.y(p.s1)-.35,y1:p.y(p.s1)})}
  for(const side of [-1,1]){
   for(let d=0;d<p.L;d+=1){
    const e=Math.min(p.L,d+1),[x0,z0]=at(d,side*(w/2+.2)),[x1,z1]=at(e,side*(w/2+.2)),y=(p.y(d)+p.y(e))/2
    out.push({kind:'upstand',x:(x0+x1)/2,z:(z0+z1)/2,w:e-d+.02,d:.18,yaw:ang,y0:y-.5,y1:y+.12})
    out.push({kind:'glass',x:(x0+x1)/2,z:(z0+z1)/2,w:e-d,d:.025,yaw:ang,y0:y+.12,y1:y+.95})
    out.push({kind:'handrail',x:(x0+x1)/2,z:(z0+z1)/2,w:e-d+.02,d:.06,yaw:ang,y0:y+.95,y1:y+1.02})
   }
  }
 }
 // The escalator: steps, balustrades, the truss below; the well's two side walls from the street up.
 {const e=escPlan(),ang=-Math.atan2(e.u[1],e.u[0])
  const at=(d:number,c=0)=>[esc.top[0]+e.u[0]*d+e.a[0]*c,esc.top[1]+e.u[1]*d+e.a[1]*c]
  for(let d=0;d<e.L+1.9;d+=.4){
   const [x,z]=at(d+.2),y=e.y(Math.min(e.L,d+.2))
   out.push({kind:'esc-step',x,z,w:.38,d:1.0,yaw:ang,y0:y-.05,y1:y-.004})
   out.push({kind:'esc-truss',x,z,w:.42,d:1.5,yaw:ang,y0:y-1.2,y1:y-.32})       // below the steps on the 30° slope
   for(const side of [-1,1]){const [bx,bz]=at(d+.2,side*.62)
    if(d>e.L+.2)continue                                                   // the balustrades end at the foot's newel
    out.push({kind:'glass',x:bx,z:bz,w:.42,d:.03,yaw:ang,y0:y+.1,y1:y+.9})
    out.push({kind:'esc-rail',x:bx,z:bz,w:.42,d:.1,yaw:ang,y0:y+.9,y1:y+1.0})
    const [wx,wz]=at(d+.2,side*(esc.half+.12))
    if(d<e.L-.4&&wx<C.facadeX)out.push({kind:'well',x:wx,z:wz,w:.42,d:.2,yaw:ang,y0:streetY('konan',wx,wz),y1:side>0?-.02:MASS_TOP})
   }
  }
 }
 // Lifts: glass shafts with a steel frame, and architectural Shinagawa Takanawa lift door portals on both 2F and 1F (#15).
 for(const l of C.lifts){
  const [x0,z0,x1,z1]=l.shaft,cx=(x0+x1)/2,cz=(z0+z1)/2,g=streetY('takanawa',cx,cz)
  out.push({kind:'lift',x:cx,z:cz,w:x1-x0,d:z1-z0,yaw:0,y0:g,y1:MASS_TOP+.4})
  for(const [x,z] of [[x0,z0],[x0,z1],[x1,z0],[x1,z1]])out.push({kind:'frame',x,z,w:.14,d:.14,yaw:0,y0:g,y1:MASS_TOP+.45})
 }
 for(const d of liftDoorSpecs()){
  const {cx,faceZ,outZ,y,wallHeight,surroundW}=d,jambW=(surroundW-2)/2,jambOff=1+jambW/2
  // Outer dark anodized bronze/charcoal surround: seals the 2F wall opening and frames the 1F shaft entrance.
  for(const s of [-1,1])out.push({kind:'lift-surround',x:cx+s*jambOff,z:faceZ,w:jambW,d:.08,yaw:0,y0:y,y1:y+2.15})
  out.push({kind:'lift-surround',x:cx,z:faceZ,w:surroundW,d:.08,yaw:0,y0:y+2.15,y1:y+wallHeight})
  // Inner satin-stainless door reveal: jamb strips, transom bar, grooved threshold sill, and dark center-split recess.
  for(const s of [-1,1])out.push({kind:'lift-frame',x:cx+s*.96,z:faceZ-outZ*.01,w:.08,d:.07,yaw:0,y0:y,y1:y+2.14})
  out.push({kind:'lift-frame',x:cx,z:faceZ-outZ*.01,w:2.0,d:.07,yaw:0,y0:y+2.10,y1:y+2.18})
  out.push({kind:'lift-frame',x:cx,z:faceZ,w:2.0,d:.08,yaw:0,y0:y,y1:y+.02})
  out.push({kind:'lift-gap',x:cx,z:faceZ-outZ*.06,w:.08,d:.03,yaw:0,y0:y,y1:y+2.10})
  // Twin recessed center-opening door leaves (rendered with bespoke brushed-stainless CanvasTexture below).
  for(const k of [-.465,.465])out.push({kind:'door',x:cx+k,z:faceZ-outZ*.045,w:.89,d:.04,yaw:0,y0:y+.02,y1:y+2.10})
 }
 // Warning tactile strips (点状ブロック, yellow, 0.3 m deep: JIS T 9251 manner, placement generic, not surveyed) across
 // every stair head and foot, before each lift door and at both escalator landings (p52): they also show where F works.
 const strip=(o:readonly number[],u:readonly number[],d0:number,d1:number,half:number,y:number)=>{
  const ang=-Math.atan2(u[1],u[0]),m=(d0+d1)/2
  out.push({kind:'tactile',x:o[0]+u[0]*m,z:o[1]+u[1]*m,w:Math.abs(d1-d0),d:half*2,yaw:ang,y0:y-.01,y1:y+TACTILE_H})
 }
 for(const s of C.stairs){
  const p=stairPlan(s),side=sideOf(s.top[0])
  strip(s.top,p.u,-.6,-.3,s.width/2,0)
  const f=[s.top[0]+p.u[0]*(p.L+.45),s.top[1]+p.u[1]*(p.L+.45)]
  strip(s.top,p.u,p.L+.3,p.L+.6,s.width/2,Math.max(s.rise,streetY(side,f[0],f[1])))
 }
 for(const l of C.lifts){
  const [x0,z0,x1,z1]=l.shaft,cx=(x0+x1)/2,g=streetY('takanawa',cx,(z0+z1)/2)
  const at=(face:string,y:number,wallSouth:number)=>face==='south'?strip([cx,wallSouth],[0,1],.3,.6,.6,y):strip([cx,z0],[0,-1],.3,.6,.6,y)
  at(l.door2f,0,C.landingN);at(l.doorGround,g,z1)
 }
 {const e=escPlan(),f=[esc.top[0]+e.u[0]*(e.L+1.05),esc.top[1]+e.u[1]*(e.L+1.05)]
  strip(esc.top,e.u,-.8,-.5,.55,0)
  strip(esc.top,e.u,e.L+.9,e.L+1.2,.55,Math.max(esc.rise,streetY('konan',f[0],f[1])))}
 // Bus stop poles at the kerb (outside the walk).
 for(const side of ['takanawa','konan'] as Side[])for(const b of C.bus[side]){const [x,z]=b.at;out.push({kind:'pole',x,z,w:.09,d:.09,yaw:0,y0:streetY(side,x,z),y1:streetY(side,x,z)+2.75})}
 void v
 return out
}
/** Two-faced wayfinding boards, JR East manner (yellow exit / black line boards), by the links they sign. */
export type EndsBoard=BoardSpec&{post?:number[];posts?:number[][];postBase?:number}
export function endsBoards(v:EndsView):EndsBoard[]{
 const out:EndsBoard[]=[],f=(ja:string,en:string,sub?:string):Face=>({ja,en,...sub?{sub}:{}})
 const hung=(x:number,z:number,n:readonly number[],front:Face,back:Face,style:BoardSpec['style']='jr-exit')=>out.push({x,y:4.2-.62,z,yaw:yaw(n),width:3.4,style,front,back,hang:4.2})
 // 高輪口 2F (roofed): at the arm entrance, the west landing, the east branch; and the escalator top in the passage.
 hung(-118,-44,[0,-1],f('↓ 高輪口　国道15号（第一京浜）','Takanawa Exit · Route 15 · buses / taxis','階段・エレベーター　1F'),f('↑ JR線　中央改札・港南口','JR Central Gate · Konan Exit','2F 東西自由通路'))
 hung(-120.5,16.2,[1,0],f('← 階段　1F 国道15号（第一京浜）','Stairs down · Route 15 · bus stops','エレベーター　1F'),f('↑ JR線・京急線　2F 自由通路','2F free passage · JR / Keikyu','東西自由通路・中央改札'))
 hung(-108,-22,[-1,0],f('→ 京急線側　階段・エレベーター','Keikyu side · stairs and lift to 1F','高輪口 バスのりば・タクシー'),f('↑ JR線　中央改札・港南口','JR Central Gate · Konan Exit','2F 東西自由通路'))
 hung(-89,-6,[0,-1],f('↓ 階段　1F 高輪口 バスのりば・タクシー','Stairs down · Takanawa buses / taxis','京急線側　国道15号方面'),f('↑ JR線・京急線　2F 自由通路','2F free passage · JR / Keikyu','中央改札・港南口'))
 hung(140.6,-67.3,[1,0],f('↑ JR線　中央改札・高輪口','JR Central Gate · Takanawa Exit','東西自由通路'),f('エスカレーター　1F→2F（上り専用）','Escalator up from 1F only','1F へは港南口デッキの階段'),'jr-gate')
 // 港南口 deck (open air): blade boards on a parapet post, reaching in over the edge lane. `from` is a deck point;
 // the post stands 0.35 m outside the deck edge found along the board's axis.
 const blade=(from:readonly number[],n:readonly number[],front:Face,back:Face)=>{
  const yw=yaw(n),ax=Math.cos(yw),az=-Math.sin(yw),w=3.0;let d=0
  while(d<40&&inPoly(from[0]+ax*d,from[1]+az*d,C.deck))d+=.05
  const e=[from[0]+ax*d,from[1]+az*d],k=.35-w/2-.1
  out.push({x:e[0]+ax*k,y:2.75,z:e[1]+az*k,yaw:yw,width:w,style:'jr-exit',front,back,post:[e[0]+ax*.35,e[1]+az*.35,0]})
 }
 blade([164,-58],[-1,0],f('↓ 1F 港南口　バスのりば・タクシー','Konan Exit · 1F bus stops / taxis','階段・NTTデータ品川ビル・品川インターシティ方面'),f('↑ JR線　東西自由通路・高輪口','JR gates · East–West Free Passage · Takanawa Exit'))
 blade([178,-58],[-1,0],f('↓ 階段　1F 港南口 駅前広場','Stairs down · Konan station plaza','バスのりば・タクシーのりば'),f('↑ JR線　中央改札・北改札','JR Central / North Gates','東西自由通路・新幹線'))
 blade([186,-86],[0,1],f('↑ NTTデータ品川ビル 別館','NTT DATA Shinagawa Building · annex 2F','港南口デッキ'),f('↓ JR線　港南口・東西自由通路','JR Konan Exit · free passage'))
 blade([183,-36],[0,-1],f('↓ 品川イーストワンタワー','Shinagawa East One Tower · Intercity side','スカイウェイ（2F デッキ）'),f('↑ JR線　港南口・東西自由通路','JR Konan Exit · free passage'))
 // Street: a portal frame over each stair foot and over the escalator's foot landing (posts beside the band).
 const portal=(top:readonly number[],u:readonly number[],d:number,floor:number,band:number,front:Face,back:Face,style:BoardSpec['style']='jr-exit')=>{
  const w=Math.max(3,Math.min(3.4,band*2+.2)),h=w*.25,y=floor+2.15+h/2,x=top[0]+u[0]*d,z=top[1]+u[1]*d,a=[-u[1],u[0]]
  out.push({x,y,z,yaw:yaw(u),width:w,style,front,back,posts:[[x+a[0]*(band+.15),z+a[1]*(band+.15)],[x-a[0]*(band+.15),z-a[1]*(band+.15)]],postBase:floor-.4})
 }
 for(const s of C.stairs){
  const p=stairPlan(s),side=sideOf(s.top[0]),d=p.L-.6
  const up=side==='takanawa'?f('↑ 品川駅　高輪口（2F 自由通路）','Shinagawa Sta. · Takanawa Exit · 2F passage','JR線・京急線'):f('↑ 2F 港南口デッキ・JR線','2F Konan deck · JR gates','東西自由通路・中央改札・新幹線')
  const away=side==='takanawa'?f('国道15号（第一京浜）　バスのりば','Route 15 (Daiichi-Keihin) · bus stops','高輪口 駅前'):f('港南口　バスのりば・タクシー','Konan Exit · bus stops / taxis','駅前広場')
  portal(s.top,p.u,d,Math.max(p.y(d),p.y(d-.3)),s.width/2,up,away)
 }
 {const e=escPlan();portal(esc.top,e.u,e.L+.6,esc.rise,.95,f('↑ エスカレーター　2F 自由通路（上り専用）','Escalator up · 2F passage / JR gates','JR線 中央改札・北改札・新幹線'),f('港南口　バスのりば・タクシー','Konan Exit · bus stops / taxis'),'jr-gate')}
 void v
 return out
}
const signed=(r:Ring)=>r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2
type Bucket={pos:number[];nor:number[]}
function prism(b:Bucket,top:Bucket|null,bottom:Bucket|null,poly:Poly,y0:number,y1:number,walls:boolean,skip?:(x:number,z:number)=>boolean){
 const rings=poly.map((r,i)=>{const c=r.slice(0,-1).map(p=>[p[0],p[1]]);return (signed(c)>0)===(i===0)?c:c.reverse()})
 const v2=rings.map(r=>r.map(p=>new T.Vector2(p[0],p[1]))),flat=rings.flat()
 for(const [i,j,k] of T.ShapeUtils.triangulateShape(v2[0],v2.slice(1))){
  let [p,q,r]=[flat[i],flat[j],flat[k]]
  if((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])>0)[q,r]=[r,q]
  if(top){top.pos.push(p[0],y1,p[1],q[0],y1,q[1],r[0],y1,r[1]);top.nor.push(0,1,0,0,1,0,0,1,0)}
  if(bottom){bottom.pos.push(p[0],y0,p[1],r[0],y0,r[1],q[0],y0,q[1]);bottom.nor.push(0,-1,0,0,-1,0,0,-1,0)}
 }
 if(walls)for(const r of rings)for(let i=0;i<r.length;i++){
  const a=r[i],c=r[(i+1)%r.length],dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz);if(l<.01)continue
  const n=skip?Math.max(1,Math.ceil(l/1.5)):1
  for(let k=0;k<n;k++){
   const p=[a[0]+dx*k/n,a[1]+dz*k/n],q=[a[0]+dx*(k+1)/n,a[1]+dz*(k+1)/n]
   if(skip?.((p[0]+q[0])/2,(p[1]+q[1])/2))continue
   const nx=dz/l,nz=-dx/l
   b.pos.push(p[0],y0,p[1],p[0],y1,p[1],q[0],y1,q[1],p[0],y0,p[1],q[0],y1,q[1],q[0],y0,q[1])
   for(let m=0;m<6;m++)b.nor.push(nx,0,nz)
  }
 }
}
const LOOK:Record<string,{color:number;finish?:PassageFinish;glass?:boolean;rough?:number}>={
 osm:{color:0xe2d6c9,finish:'facade'},'osm-roof':{color:0x8f8e8a},station:{color:0xcfd2d0,finish:'facade'},'station-roof':{color:0x9a9c99},
 deck:{color:0xbdbab1,finish:'stair'},'deck-top':{color:0xb8b2a6,finish:'paving'},
 'paving-takanawa':{color:0xb7b4ad,finish:'paver'},'paving-konan':{color:0xc7b9a6,finish:'paver'},
 road:{color:0xffffff,finish:'asphalt'},ground:{color:0xc9c6be,finish:'paving'},zebra:{color:0xeeeeea},
 upstand:{color:0xb3b0a7,finish:'stair'},glass:{color:0xa8c3c8,glass:true},handrail:{color:0xc9cdcd,rough:.35},
 pier:{color:0xb1ada3,finish:'stair'},tread:{color:0x8f8c86,finish:'stair'},nosing:{color:0xd9b21c,rough:.5},tactile:{color:0xe4b417,rough:.72},
 'esc-step':{color:0x5d6468,rough:.45},'esc-truss':{color:0x9da3a4,rough:.5},'esc-rail':{color:0x1f2324,rough:.3},well:{color:0xd3d1ca,finish:'wall-panel'},
 lift:{color:0x9fb6bd,glass:true},frame:{color:0x6d7676,rough:.4},door:{color:0xb9bfc1,rough:.25},pole:{color:0x7b8282,rough:.4},
 'lift-surround':{color:0x363a40,rough:.42},'lift-frame':{color:0xa8afb4,rough:.28},'lift-gap':{color:0x15181c,rough:.85},
}
/** Procedural Shinagawa Takanawa brushed-stainless elevator door leaf texture (no userData.finish so Venue keeps it). */
function liftLeafTexture(side:'L'|'R'):T.CanvasTexture{
 const c=document.createElement('canvas');c.width=256;c.height=512
 const t=c.getContext?.('2d')
 if(t){
  // Brushed warm-champagne stainless steel base
  const grad=t.createLinearGradient(0,0,256,0)
  if(grad){grad.addColorStop(0,'#adb3b8');grad.addColorStop(.5,'#cfd4d8');grad.addColorStop(1,'#a2a8ae');t.fillStyle=grad}
  else t.fillStyle='#bcc2c7'
  t.fillRect(0,0,256,512)
  // Fine vertical hairline brush grain
  for(let x=0;x<256;x+=2){t.fillStyle=x%4===0?'rgba(255,255,255,0.09)':'rgba(40,46,52,0.06)';t.fillRect(x,0,1,512)}
  // Subtle horizontal panel seam & lower kickplate
  t.fillStyle='#8c9399';t.fillRect(0,432,256,80)
  t.fillStyle='rgba(30,34,38,0.35)';t.fillRect(0,430,256,3)
  // Recessed narrow safety sight-glass window showing warm-lit cab interior
  const wx=side==='L'?148:44
  t.fillStyle='#2a2e33';t.fillRect(wx-6,68,70,224)
  const wg=t.createLinearGradient(wx,74,wx,286)
  if(wg){wg.addColorStop(0,'#50483c');wg.addColorStop(.45,'#c9b28a');wg.addColorStop(1,'#6b5e4c');t.fillStyle=wg}
  else t.fillStyle='#a89472'
  t.fillRect(wx,74,58,212)
  t.fillStyle='rgba(255,255,255,0.22)';t.fillRect(wx+5,80,10,198)
  // Dark rubber safety meeting edge on the center-split side + specular bevel
  const edgeX=side==='L'?242:0,bevelX=side==='L'?236:14
  t.fillStyle='#1d2024';t.fillRect(edgeX,0,14,512)
  t.fillStyle='rgba(255,255,255,0.45)';t.fillRect(bevelX,0,5,512)
  // Outer jamb shadow line
  t.fillStyle='rgba(20,24,28,0.32)';t.fillRect(side==='L'?0:248,0,8,512)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
}
/** Illuminated dark-glass floor & direction transom display above each 高輪口 lift door. */
function liftIndicatorTexture(floor:'2f'|'1f'):T.CanvasTexture{
 const c=document.createElement('canvas');c.width=512;c.height=128
 const t=c.getContext?.('2d')
 if(t){
  t.fillStyle='#181c20';t.fillRect(0,0,512,128)
  t.strokeStyle='#8e969d';t.lineWidth=6;t.strokeRect(4,4,504,120)
  t.fillStyle='#0d1115';t.fillRect(14,14,484,100)
  // Floor indicator LED text
  t.textBaseline='middle';t.textAlign='center'
  t.fillStyle='#ffd27d';t.font='700 66px sans-serif';t.fillText(floor==='2f'?'2F':'1F',156,66)
  // Active direction arrow (down to 1F from 2F; up to 2F from 1F)
  t.fillStyle=floor==='2f'?'#ff9e44':'#5ae68a'
  t.beginPath()
  if(floor==='2f'){t.moveTo(272,38);t.lineTo(316,38);t.lineTo(294,90)}
  else{t.moveTo(294,38);t.lineTo(316,90);t.lineTo(272,90)}
  t.closePath();t.fill()
  // Elevator cabin pictogram
  t.strokeStyle='#e2e8ed';t.lineWidth=4;t.strokeRect(374,28,76,72)
  t.fillStyle='#e2e8ed';t.beginPath();t.arc(400,48,6,0,Math.PI*2);t.arc(424,48,6,0,Math.PI*2);t.fill()
  t.fillRect(393,57,14,28);t.fillRect(417,57,14,28)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
}
/** Brushed stainless hall call button panel on the lift jamb. */
function liftCallPanelTexture(floor:'2f'|'1f'):T.CanvasTexture{
 const c=document.createElement('canvas');c.width=128;c.height=256
 const t=c.getContext?.('2d')
 if(t){
  t.fillStyle='#b8bec4';t.fillRect(0,0,128,256)
  t.strokeStyle='#3c4248';t.lineWidth=8;t.strokeRect(4,4,120,248)
  t.fillStyle='#24282d';t.fillRect(18,22,92,152)
  // Up & down illuminated call buttons
  const drawBtn=(cy:number,up:boolean,active:boolean)=>{
   t.fillStyle=active?'#ffb84d':'#464e56';t.beginPath();t.arc(64,cy,22,0,Math.PI*2);t.fill()
   t.fillStyle='#191c20';t.beginPath();t.arc(64,cy,17,0,Math.PI*2);t.fill()
   t.fillStyle=active?'#ffe3a3':'#c8cfd6';t.beginPath()
   if(up){t.moveTo(64,cy-9);t.lineTo(74,cy+7);t.lineTo(54,cy+7)}
   else{t.moveTo(54,cy-7);t.lineTo(74,cy-7);t.lineTo(64,cy+9)}
   t.closePath();t.fill()
  }
  drawBtn(64,true,floor==='1f');drawBtn(132,false,floor==='2f')
  // Lower accessibility/braille badge
  t.fillStyle='#1e4c8a';t.fillRect(34,192,60,42)
  t.fillStyle='#ffffff';t.font='700 22px sans-serif';t.textAlign='center';t.textBaseline='middle';t.fillText('EV',64,214)
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex
}
const OSM_TINTS=[0xedeef1,0xcac1b5,0xe2d6c9,0xbcb8aa,0xbac2c5]
export function drawShinagawaEnds(scene:T.Scene,v:EndsView){
 const group=new T.Group();group.name='shinagawa-ends';scene.add(group)
 if(v.view!=='2f'){scene.background=new T.Color(0xb8cbd4);scene.fog=new T.FogExp2(0xc6d2d6,.0042)}
 else{scene.background=new T.Color(0xbac9cf);scene.fog=new T.FogExp2(0xc0c8c8,.0062)}
 const buckets=new Map<string,Bucket>(),geos:T.BufferGeometry[]=[],mats:T.Material[]=[],texs:T.Texture[]=[]
 const bucket=(k:string)=>{let b=buckets.get(k);if(!b){b={pos:[],nor:[]};buckets.set(k,b)}return b}
 for(const s of endsSolids(v))s.polys.forEach((poly,i)=>{
  const k=s.kind==='osm'?'osm'+((i+Math.round(Math.abs(poly[0][0][0]*7+poly[0][0][1]*3)))%OSM_TINTS.length):s.kind
  const topKey=s.kind==='osm'?'osm-roof':s.kind==='station'?'station-roof':s.kind==='deck'||s.kind==='deck-rim'?'deck-top':k
  prism(bucket(k),s.top?bucket(topKey):null,s.bottom?bucket(k):null,poly,s.y0,s.y1,s.walls,s.skip)
 })
 // Streets: carriageways (OSM centre lines and estimated widths) on each side's ground, and the crossing's zebra.
 const road=bucket('road')
 for(const [w,line] of C.roads as unknown as [number,number[][]][])for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.05)continue
  const nx=-(b[1]-a[1])/l*w/2,nz=(b[0]-a[0])/l*w/2,side=sideOf((a[0]+b[0])/2),y=(p:number[])=>streetY(side,p[0],p[1])-.06
  const q=[[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]]
  for(const [p0,p1,p2] of [[q[0],q[2],q[1]],[q[0],q[3],q[2]]]){road.pos.push(p0[0],y(p0),p0[1],p1[0],y(p1),p1[1],p2[0],y(p2),p2[1]);road.nor.push(0,1,0,0,1,0,0,1,0)}
 }
 // Street paving of the walks that are not the view's own floor, on the street plane.
 for(const side of ['takanawa','konan'] as Side[])if(!(v.view==='street'&&v.side===side)){
  const poly=walks[side],b=bucket('paving-'+side),r=poly.map(ring=>ring.slice(0,-1).map(p=>new T.Vector2(p[0],p[1]))),flat=r.flat()
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(r[0],r.slice(1))){let [p,q,w]=[flat[i],flat[j],flat[k]]
   if((q.x-p.x)*(w.y-p.y)-(q.y-p.y)*(w.x-p.x)>0)[q,w]=[w,q]
   for(const c of [p,q,w]){b.pos.push(c.x,streetY(side,c.x,c.y)+.01,c.y);b.nor.push(0,1,0)}}
 }
 const ground=bucket('ground')
 for(const side of ['takanawa','konan'] as Side[]){
  const [x0,x1]=side==='takanawa'?[-420,20]:[20,460],q=[[x0,-420],[x1,-420],[x1,420],[x0,420]],y=(p:number[])=>streetY(side,p[0],p[1])-.1
  for(const [p0,p1,p2] of [[q[0],q[2],q[1]],[q[0],q[3],q[2]]]){ground.pos.push(p0[0],y(p0),p0[1],p1[0],y(p1),p1[1],p2[0],y(p2),p2[1]);ground.nor.push(0,1,0,0,1,0,0,1,0)}
 }
 const unit=new T.BoxGeometry();geos.push(unit)
 const blocks=new Map<string,T.Matrix4[]>(),o=new T.Object3D()
 for(const b of endsBlocks(v)){o.position.set(b.x,(b.y0+b.y1)/2,b.z);o.scale.set(b.w,Math.max(.002,b.y1-b.y0),b.d);o.rotation.set(0,b.yaw,0);o.updateMatrix()
  if(!blocks.has(b.kind))blocks.set(b.kind,[]);blocks.get(b.kind)!.push(o.matrix.clone())}
 for(const c of C.crossings as unknown as number[][][]){const xs=c.map(p=>p[0]),z0=Math.min(...c.map(p=>p[1])),z1=Math.max(...c.map(p=>p[1]))
  for(let x=Math.min(...xs)+.5;x<Math.max(...xs)-.3;x+=.9){o.position.set(x,streetY('konan',x,(z0+z1)/2)-.045,(z0+z1)/2);o.scale.set(.45,.01,z1-z0-.3);o.rotation.set(0,0,0);o.updateMatrix()
   if(!blocks.has('zebra'))blocks.set('zebra',[]);blocks.get('zebra')!.push(o.matrix.clone())}}
 const material=(k:string)=>{
  const tinted=k.startsWith('osm')&&k!=='osm-roof',look=LOOK[tinted?'osm':k]??{color:0xbbbbbb}
  const color=tinted?OSM_TINTS[+k.slice(3)%OSM_TINTS.length]:look.color
  const m=look.glass?new T.MeshStandardMaterial({color,roughness:.08,metalness:.1,transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide})
   :new T.MeshStandardMaterial({color,roughness:look.rough??.78,side:k==='station'?T.DoubleSide:T.FrontSide})
  if(look.finish){const t=finishTexture(look.finish);texs.push(t);m.map=t}
  // Paving slabs and roads never win over a walkable floor drawn in the same plane.
  if(k.startsWith('paving')||k==='road'||k==='ground'||k==='deck-top'){m.polygonOffset=true;m.polygonOffsetFactor=2;m.polygonOffsetUnits=4}
  mats.push(m);return {m,metres:look.finish?finishMetres[look.finish]:0}
 }
 for(const [k,b] of buckets){if(!b.pos.length)continue
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.nor,3))
  const {m,metres}=material(k);if(m.map?.userData.finish==='facade')skinWalls(g,k);else if(metres)worldUV(g,metres);g.computeBoundingSphere();geos.push(g)
  const mesh=new T.Mesh(g,m);mesh.name='shinagawa-'+k;if((m as T.MeshStandardMaterial).transparent)mesh.renderOrder=2;group.add(mesh)}
 for(const [k,ms] of blocks){if(k==='door')continue
  const {m}=material(k),im=new T.InstancedMesh(unit,m,ms.length);ms.forEach((mm,i)=>im.setMatrixAt(i,mm));im.computeBoundingSphere();im.name='shinagawa-'+k
  if((m as T.MeshStandardMaterial).transparent)im.renderOrder=2;group.add(im)}
 // Bespoke textured lift door leaves, illuminated floor/direction transom displays, and hall call panels (#15).
 const leafTexL=liftLeafTexture('L'),leafTexR=liftLeafTexture('R')
 const indTex2f=liftIndicatorTexture('2f'),indTex1f=liftIndicatorTexture('1f')
 const callTex2f=liftCallPanelTexture('2f'),callTex1f=liftCallPanelTexture('1f')
 texs.push(leafTexL,leafTexR,indTex2f,indTex1f,callTex2f,callTex1f)
 const leafMat=(tex:T.CanvasTexture)=>{const m=new T.MeshStandardMaterial({map:tex,metalness:.52,roughness:.30});mats.push(m);return m}
 const leafMatL=leafMat(leafTexL),leafMatR=leafMat(leafTexR)
 const indMat=(tex:T.CanvasTexture)=>{const m=new T.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.85,roughness:.22,metalness:.15});mats.push(m);return m}
 const callMat=(tex:T.CanvasTexture)=>{const m=new T.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.55,roughness:.32,metalness:.45});mats.push(m);return m}
 const indMat2f=indMat(indTex2f),indMat1f=indMat(indTex1f),callMat2f=callMat(callTex2f),callMat1f=callMat(callTex1f)
 const leafGeo=new T.PlaneGeometry(.89,2.08),indGeo=new T.PlaneGeometry(1.18,.28),callGeo=new T.PlaneGeometry(.16,.34)
 geos.push(leafGeo,indGeo,callGeo)
 for(const d of liftDoorSpecs()){
  const yawFace=d.outZ>0?0:Math.PI
  // Left & right leaves oriented as viewed from the passage facing the door.
  for(const side of [-1,1] as const){
   const isLeft=(d.outZ>0?side<0:side>0)
   const mesh=new T.Mesh(leafGeo,isLeft?leafMatL:leafMatR)
   mesh.name=`shinagawa-lift-door-${d.id}-${d.floor}-${isLeft?'L':'R'}`
   mesh.position.set(d.cx+side*.465,d.y+1.06,d.faceZ-d.outZ*.022)
   mesh.rotation.y=yawFace
   mesh.userData.liftDoor={id:d.id,floor:d.floor,outZ:d.outZ}
   group.add(mesh)
  }
  const ind=new T.Mesh(indGeo,d.floor==='2f'?indMat2f:indMat1f)
  ind.name=`shinagawa-lift-indicator-${d.id}-${d.floor}`
  ind.position.set(d.cx,d.y+2.33,d.faceZ+d.outZ*.044)
  ind.rotation.y=yawFace
  group.add(ind)
  const call=new T.Mesh(callGeo,d.floor==='2f'?callMat2f:callMat1f)
  call.name=`shinagawa-lift-call-${d.id}-${d.floor}`
  call.position.set(d.cx+d.outZ*1.16,d.y+1.05,d.faceZ+d.outZ*.044)
  call.rotation.y=yawFace
  group.add(call)
 }
 // Boards straight into the scene (Boards: the walk clearance audit sees them); lift and bus plates too.
 const boards=new Boards(scene)
 for(const s of endsBoards(v)){boards.board(s)
  const top=s.y+s.width*.125+.08
  if(s.post)boards.box(0x5b6264,s.post[0],top/2,s.post[1],.12,top,.12)                                   // parapet post
  for(const q of s.posts??[])boards.box(0x5b6264,q[0],(s.postBase!+top)/2,q[1],.1,top-s.postBase!,.1)   // portal legs
  if(s.post||s.posts)boards.box(0x5b6264,s.x,top-.03,s.z,s.posts?Math.hypot(s.posts[0][0]-s.posts[1][0],s.posts[0][1]-s.posts[1][1])+.1:s.width+.5,.06,.06,s.yaw)}
 for(const d of liftDoorSpecs()){
  boards.face(d.cx,d.y+2.85,d.faceZ+d.outZ*.046,d.outZ>0?0:Math.PI,1.6,'jr-gate',d.label,'lift-plate')
 }
 for(const side of ['takanawa','konan'] as Side[])for(const b of C.bus[side]){const [x,z]=b.at,y=streetY(side,x,z)
  boards.board({x:x+b.face[0]*.06,y:y+2.35,z:z+b.face[1]*.06,yaw:yaw([-b.face[1],b.face[0]]),width:1.1,style:'notice',front:{ja:b.name,en:'Bus stop',sub:b.routes??'都営バス'},back:{ja:b.name,en:'Bus stop',sub:b.routes??'都営バス'},name:'bus-stop'})}
 boards.finish()
 return ()=>{boards.dispose();scene.remove(group);for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of texs)t.dispose();group.traverse(q=>{if((q as T.InstancedMesh).isInstancedMesh)(q as T.InstancedMesh).dispose()})}
}
