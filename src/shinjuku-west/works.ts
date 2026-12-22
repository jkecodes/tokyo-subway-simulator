import * as T from 'three'
import {westPlaza as W} from '../shinjuku-commerce/west-footprint.ts'
import {Boards,type BoardSpec} from '../station-passages/boards.ts'
/** 2026-12-19 works in the Shinjuku west underground plaza (scripts/shinjuku-commerce/west-plaza.py):
 * the JR-side block is closed and the way from the Marunouchi / Oedo side to the plaza centre is the
 * temporary passage just west of it. The closed block is not floor (the walker cannot enter it); what
 * this file adds is what a passer-by sees there, built like Tokyo works sites underground:
 *  - white temporary hoarding panels (仮囲い) on steel posts, with a grey kick plate, on every part of
 *    the plaza wall that faces the closed block;
 *  - 工事中 boards on the hoarding facing each approach, and printed works notices along it;
 *  - two-faced hanging 仮設通路 boards over the temporary route, each face naming where it leads for
 *    the walker who reads it, and a temporary yellow tactile strip along the route.
 * Positions come from the generated footprint (closed block, temporary centre line, plaza paths);
 * the words are generic works wording, not a copy of the operators' notices. */
type P=[number,number]
export interface HoardingPiece{a:P;b:P;n:P}
export interface WorksSign extends BoardSpec{kind:'works'|'detour';seenFrom:P[]}
export const CEILING=3.1
/** The hoarding's steel posts at each panel joint: centre off the wall line, and depth (decorateWorks). */
export const POST={offset:.105,depth:.06}
/** Boards on the hoarding stand off the wall on brackets, just clear of the posts' front faces, so no
 * post at a joint behind a board stands in front of its words (Gemini QA, p52). */
export const ON_HOARDING=POST.offset+POST.depth/2+.015+.006
const closedRings=W.closed as P[][]
function segDist(p:P,a:P,b:P){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)}
function inRing(x:number,z:number,ring:P[]){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
const floorRing=W.floor[0][0] as P[]
export const onFloor=(x:number,z:number)=>inRing(x,z,floorRing)
export const inClosed=(x:number,z:number)=>closedRings.some(r=>inRing(x,z,r))
/** Distance from a point outside the closed block to its edge. */
export const toClosed=(p:P)=>Math.min(...closedRings.flatMap(r=>r.slice(1).map((b,i)=>segDist(p,r[i],b))))
/** Hoarding pieces (≤ 1.8 m panels) along every floor edge that faces the closed block within 0.6 m.
 * `n` points from the wall into the walkable floor. */
export function hoarding():HoardingPiece[]{
 const out:HoardingPiece[]=[]
 for(let i=1;i<floorRing.length;i++){
  const a=floorRing[i-1],b=floorRing[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.3)continue
  let n:P=[-dz/len,dx/len];const m:P=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(!onFloor(m[0]+n[0]*.3,m[1]+n[1]*.3))n=[-n[0],-n[1]]
  const k=Math.ceil(len/1.8)
  for(let j=0;j<k;j++){
   const p:P=[a[0]+dx*j/k,a[1]+dz*j/k],q:P=[a[0]+dx*(j+1)/k,a[1]+dz*(j+1)/k],c:P=[(p[0]+q[0])/2,(p[1]+q[1])/2]
   if(toClosed(c)<=.6)out.push({a:p,b:q,n})
  }
 }
 return out
}
const mid=(path:number[][],i:number):P=>[path[i][0],path[i][1]]
const T0=W.temporary as P[]
/** yaw of a face whose front normal is n */
const yawOf=(n:P)=>Math.atan2(n[0],n[1])
const along=(a:P,b:P):P=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/l,(b[1]-a[1])/l]}
/** The boards. Each face's `seenFrom` points are places on the walking routes (W.paths) from which a
 * walker heading for that face reads it; the tests check those points face it, see it and are close
 * enough for its letter height. */
export function worksSigns():WorksSign[]{
 const plaza=mid(W.paths['e01:plaza'],9),e01=W.anchors.e01 as P,junction=mid(W.paths['e01:plaza'],1)
 const wallY=2.0,hangY=2.58,out:WorksSign[]=[]
 // On the hoarding, facing the plaza centre (south face of the closed block, at the 工事中 mark).
 out.push({kind:'works',x:-30,y:wallY,z:-16+ON_HOARDING,yaw:0,width:3.6,style:'works',
  front:{ja:'工事中・通行止め',en:'Works · the JR-side passage is closed from 19 Dec',sub:'← 丸ノ内線・大江戸線へは仮設通路をご利用ください'},
  seenFrom:[plaza,[-31.1,5.4],[-20,-2.4]]})
 // On the hoarding across the Oedo E01 corridor where it used to run on into the plaza (north face).
 out.push({kind:'works',x:e01[0],y:wallY,z:-101-ON_HOARDING,yaw:Math.PI,width:3.6,style:'works',
  front:{ja:'工事中・通行止め',en:'Works · no way through to the West Plaza from 19 Dec',sub:'西口地下広場・JR線へは → 仮設通路'},
  seenFrom:[junction,[e01[0],-120],[e01[0],-112]]})
 // On the hoarding along the temporary route (west face), halfway.
 out.push({kind:'works',x:-60.8-ON_HOARDING,y:wallY,z:-56,yaw:-Math.PI/2,width:3.2,style:'works',
  front:{ja:'工事中',en:'Works area · keep to the temporary passage',sub:'ご迷惑をおかけしております'},
  seenFrom:[[-64,-56],[-66,-52],[-66,-60]]})
 // Projecting from the hoarding at the north end of that face, across the walkers' line of sight.
 out.push({kind:'works',x:-60.8-.085-.86,y:2.45,z:-90,yaw:Math.PI,width:1.6,style:'works',hang:CEILING,
  front:{ja:'工事中',en:'Works · closed area on your left'},back:{ja:'工事中',en:'Works · closed area on your right'},
  seenFrom:[[-63.3,-105],[-64,-75],[-63.6,-82]]})
 // Hanging over the promenade, between the E01 / Marunouchi corridors and the temporary passage.
 {const a:P=[-2.1,-104.3],b:P=[-63.1,-114.2],u=along(a,b),c:P=[-30,-108.9]
  out.push({kind:'detour',x:c[0],y:hangY,z:c[1],yaw:yawOf([-u[0],-u[1]]),width:3.4,style:'detour',hang:CEILING,
   front:{ja:'↑ 仮設通路',en:'Temporary passage → West Plaza · JR · Odakyu · Keio',sub:'西口地下広場・JR線・小田急線・京王線方面'},
   back:{ja:'↑ 丸ノ内線・大江戸線',en:'Marunouchi Line · Oedo Line (E01)',sub:'メトロプロムナード・新宿西口駅方面'},
   seenFrom:[junction,[-12,-106],[-50,-112]]})}
 // Over the north mouth of the temporary passage (front read walking south, back walking north).
 {const u=along(T0[0],T0[1]),c:P=[T0[0][0]+u[0]*10,T0[0][1]+u[1]*10]
  out.push({kind:'detour',x:c[0],y:hangY,z:c[1],yaw:yawOf([-u[0],-u[1]]),width:3.4,style:'detour',hang:CEILING,
   front:{ja:'↑ 仮設通路',en:'Temporary passage (from 19 Dec) → West Plaza',sub:'西口地下広場・JR線・小田急線・京王線方面'},
   back:{ja:'↑ 丸ノ内線・大江戸線',en:'Marunouchi Line · Oedo Line · Metro Promenade',sub:'仮設通路（12月19日から）'},
   seenFrom:[[T0[0][0],T0[0][1]],[-63.6,-80]]})}
 // At the 仮設通路 mark, where the temporary route bends into the plaza.
 {const u=along(T0[1],T0[2]),c=T0[2]
  out.push({kind:'detour',x:c[0],y:hangY,z:c[1],yaw:yawOf([-u[0],-u[1]]),width:3.4,style:'detour',hang:CEILING,
   front:{ja:'↑ 西口地下広場',en:'West Plaza · JR · Odakyu · Keio · Keio New Line',sub:'仮設通路（12月19日から）'},
   back:{ja:'↑ 仮設通路',en:'Temporary passage → Marunouchi / Oedo lines',sub:'丸ノ内線・大江戸線方面（12月19日から）'},
   seenFrom:[[-64,-52],[-66.1,-13.7],[-66.5,-18]]})}
 // Facing the plaza centre at the plaza end of the temporary route.
 {const u=along(T0[5],T0[4]),c=T0[4]
  out.push({kind:'detour',x:c[0],y:hangY,z:c[1],yaw:yawOf([-u[0],-u[1]]),width:3.4,style:'detour',hang:CEILING,
   front:{ja:'↑ 仮設通路',en:'Temporary passage → Marunouchi / Oedo lines',sub:'丸ノ内線・大江戸線方面（12月19日から）'},
   back:{ja:'↑ 西口地下広場',en:'West Plaza centre · JR West gates',sub:'JR線・小田急線・京王線方面'},
   seenFrom:[plaza,[-31.1,5.4],[-66.1,-13.7]]})}
 return out
}
/** Builds the works into a commerce scene; returns its cleanup. */
export function decorateWorks(scene:T.Scene){
 const b=new Boards(scene)
 for(const {a,b:q,n} of hoarding()){
  const dx=q[0]-a[0],dz=q[1]-a[1],len=Math.hypot(dx,dz),yaw=-Math.atan2(dz,dx),o=.085
  const cx=(a[0]+q[0])/2+n[0]*o,cz=(a[1]+q[1])/2+n[1]*o
  b.box(0xeeeeea,cx,1.5,cz,len-.05,2.9,.035,yaw)                                   // panel
  b.box(0x8c9194,cx+n[0]*.01,.08,cz+n[1]*.01,len,.16,.05,yaw)                       // kick plate
  b.box(0xb3b8ba,a[0]+n[0]*POST.offset,1.5,a[1]+n[1]*POST.offset,POST.depth,2.96,POST.depth,yaw)  // post at the joint
  b.box(0x2f7a55,cx+n[0]*.01,2.8,cz+n[1]*.01,len-.05,.08,.04,yaw)                   // printed top band
 }
 // Printed A2 works notices along the hoarding, at eye height, every ~9 m (one face, on the panel).
 const pieces=hoarding();let since=4
 for(let i=0;i<pieces.length;i++){const {a,b:q,n}=pieces[i],len=Math.hypot(q[0]-a[0],q[1]-a[1]);since+=len;if(since<9)continue;since=0
  const c:[number,number]=[(a[0]+q[0])/2+n[0]*.112,(a[1]+q[1])/2+n[1]*.112]
  if(worksSigns().some(s=>s.kind==='works'&&Math.hypot(s.x-c[0],s.z-c[1])<3))continue
  b.face(c[0],1.45,c[1],yawOf(n),1.2,'notice',{ja:'工事のお知らせ',en:'Notice of works · this area is closed to the public',sub:'ご不便をおかけします。仮設通路をご利用ください'},'notice')
 }
 for(const s of worksSigns())b.board(s)
 // Temporary tactile guide strip (yellow) along the route from the E01 corridor to the plaza centre.
 const route:P[]=[mid(W.paths['e01:plaza'],1),...T0]
 for(let i=1;i<route.length;i++){const a=route[i-1],q=route[i],len=Math.hypot(q[0]-a[0],q[1]-a[1]),yaw=-Math.atan2(q[1]-a[1],q[0]-a[0])
  b.box(0xe2b51a,(a[0]+q[0])/2,.004,(a[1]+q[1])/2,len+.3,.008,.3,yaw)}
 b.finish()
 return ()=>b.dispose()
}
