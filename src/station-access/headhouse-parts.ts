import type {XY} from '../shibuya/footways.ts'
import type {Ground,Headhouse} from './exit-street.ts'
import type {HouseStyle,Slot} from './headhouse-style.ts'

/** Plan geometry of one exit's headhouse, shared by the street scene (seen from outside) and the
 * guided walk's exit top (seen from inside), so both draw the same structure in the same place.
 * Pure data, no three.js. Absolute metres: x east, z south, y up (GSI DEM heights).
 *
 * `where`: 'outside' parts only make sense from the street (a doorway panel on a facade);
 * 'inside' parts only from the stair (a lobby inside a mapped building that the street scene draws
 * as a solid block). Everything else is drawn in both. */
export interface Part{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number;slot:Slot;where?:'outside'|'inside'}
export interface Roof{ring:XY[];y:number;depth:number;slot:Slot}
export interface HouseGeometry{
  parts:Part[];roofs:Roof[]
  /** Floor of the structure (highest ground under it + 2 cm) and its lowest wall foot. */
  floor:number;base:number
  /** Where daylight (or the street light at night) enters the stair: the doorway, at head height. */
  light:{x:number;y:number;z:number}
  /** Sign position and facing (unit vector out of the doorway). */
  sign?:{x:number;y:number;z:number;w:number;h:number;nx:number;nz:number}
  /** Plan outline every part stays within (ring of the structure, or the portal/well box). */
  footprint:XY[]
}
const rectRing=(at:(u:number,v:number)=>XY,u0:number,u1:number,v0:number,v1:number):XY[]=>[at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1)]
export function headhouseGeometry(exit:{x:number;z:number},h:Headhouse,style:HouseStyle,ground:Ground):HouseGeometry{
  const ux=h.ux,uz=h.uz,yaw=Math.atan2(ux,uz),at=(u:number,v:number):XY=>[exit.x+ux*u-uz*v,exit.z+uz*u+ux*v]
  const parts:Part[]=[],roofs:Roof[]=[]
  const H=style.height
  // Footprint: the structure's ring; a portal on a mapped facade or a bare well gets its own box.
  const portal=style.archetype==='facade-portal'
  const footprint:XY[]=portal?rectRing(at,-1.05,8,-2.4,2.4):h.ring.length?h.ring:h.length?rectRing(at,-.15,h.length+.35,-(h.width/2+.25),h.width/2+.25):[]
  const hs=(footprint.length?footprint:[[exit.x,exit.z] as XY]).map(([x,z])=>ground(x,z))
  const floor=portal?ground(exit.x,exit.z)+.02:Math.max(...hs)+.02,base=Math.min(...hs)-.3
  const L=(u:number,v:number,y:number,w:number,hh:number,d:number,slot:Slot,where?:Part['where'])=>{const [x,z]=at(u,v);parts.push({x,y:floor+y,z,w,h:hh,d,yaw,slot,...(where?{where}:{})})}
  /** Box from the wall foot (below the lowest ground under it) up to `top` above the floor. */
  const Lfoot=(u:number,v:number,top:number,w:number,d:number,slot:Slot)=>{const [x,z]=at(u,v),foot=Math.min(ground(x,z),floor)-.3,hh=floor+top-foot;parts.push({x,y:foot+hh/2,z,w,h:hh,d,yaw,slot})}
  const out:HouseGeometry={parts,roofs,floor,base,footprint,light:(()=>{const [x,z]=at(.6,0);return {x,y:floor+Math.min(H,3)-.4,z}})()}
  if(!footprint.length)return out
  const doorW=(h.width||2.6)+1
  /** Ring edges, with the doorway edge split around the door. */
  const edges=()=>{
    const r=h.ring,list:{a:XY;ex:number;ez:number;l:number;s1:number;s2:number;door:boolean}[]=[]
    for(let i=0;i<r.length;i++){
      const a=r[i],b=r[(i+1)%r.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.2)continue
      const ex=(b[0]-a[0])/l,ez=(b[1]-a[1])/l,s0=(exit.x-a[0])*ex+(exit.z-a[1])*ez
      const facing=Math.abs((exit.x-a[0])*-ez+(exit.z-a[1])*ex)<.7&&s0>-.5&&s0<l+.5
      if(facing){if(s0-doorW/2>.1)list.push({a,ex,ez,l,s1:0,s2:s0-doorW/2,door:false});if(l-s0-doorW/2>.1)list.push({a,ex,ez,l,s1:s0+doorW/2,s2:l,door:false});list.push({a,ex,ez,l,s1:Math.max(0,s0-doorW/2),s2:Math.min(l,s0+doorW/2),door:true})}
      else list.push({a,ex,ez,l,s1:0,s2:l,door:false})
    }
    return list
  }
  /** A box along an edge from s1 to s2, `off` metres out of the ring (sign by winding). */
  const sign=(()=>{let s=0;const r=h.ring;for(let i=0;i<r.length;i++){const q=r[(i+1)%r.length];s+=r[i][0]*q[1]-q[0]*r[i][1]}return s>0?1:-1})()
  const E=(e:ReturnType<typeof edges>[number],s1:number,s2:number,off:number,y:number,thick:number,hh:number,slot:Slot,fromFoot=false)=>{
    if(s2-s1<.05)return
    const m=(s1+s2)/2,nx=e.ez*sign,nz=-e.ex*sign,x=e.a[0]+e.ex*m+nx*off,z=e.a[1]+e.ez*m+nz*off
    if(fromFoot){const foot=Math.min(ground(x,z),floor)-.3,top=floor+y+hh/2;parts.push({x,y:(foot+top)/2,z,w:thick,h:top-foot,d:s2-s1,yaw:Math.atan2(e.ex,e.ez),slot});return}
    parts.push({x,y:floor+y,z,w:thick,h:hh,d:s2-s1,yaw:Math.atan2(e.ex,e.ez),slot})
  }
  const signAt=(u:number,y:number,w:number,hgt:number)=>{const [x,z]=at(u,0);out.sign={x,y:floor+y,z,w,h:hgt,nx:-ux,nz:-uz}}
  switch(style.archetype){
  case 'glazed-canopy':{
    const spacing=[1.5,1.8,2.1,1.8][style.variant]
    for(const e of edges()){
      if(e.door){E(e,e.s1,e.s2,-.08,H-.32,.14,.4,'accent');continue}
      E(e,e.s1,e.s2,-.09,.18,.16,.36,'frame',true)
      E(e,e.s1,e.s2,-.05,.36+(H-.62)/2,.035,H-.62,'glass')
      E(e,e.s1,e.s2,-.07,H-.17,.12,.3,'accent')
      for(let s=e.s1;s<=e.s2+.01;s+=Math.max(.6,(e.s2-e.s1)/Math.max(1,Math.round((e.s2-e.s1)/spacing)))){const m=Math.max(e.s1+.06,Math.min(e.s2-.06,s));E(e,m-.06,m+.06,-.07,H/2,.12,H,'frame')}
    }
    roofs.push({ring:h.ring,y:floor+H,depth:.1,slot:'roof'})
    signAt(-.02,H-.32,Math.min(doorW,2.6),.36)
    break}
  case 'concrete-box':{
    for(const e of edges()){
      if(e.door){E(e,e.s1,e.s2,-.16,H-.3,.3,.6,'frame');continue}
      E(e,e.s1,e.s2,-.17,(H-.15)/2,.26,H+.15,'wall',true)
      E(e,e.s1,e.s2,-.025,2.05,.04,.2,'accent')
      if(e.s2-e.s1>2.6&&style.variant!==3)E(e,e.s1+.5,e.s2-.5,-.025,H-.75,.04,.42,'glass')
    }
    roofs.push({ring:h.ring,y:floor+H,depth:.34,slot:'roof'})
    signAt(-.12,H-.3,Math.min(doorW,2.4),.42)
    break}
  case 'open-stair':{
    const w2=h.width/2+.12
    for(const v of [-w2,w2]){Lfoot(h.length/2+.06,v,1,.24,h.length+.12,'wall');L(h.length/2+.06,v,1.06,.07,.06,h.length+.2,'rail')}
    Lfoot(h.length+.12,0,1,h.width+.48,.24,'wall');L(h.length+.12,0,1.06,h.width+.5,.06,.07,'rail')
    for(const v of [-w2,w2])for(let u=.1;u<h.length;u+=1.1)L(u,v,.95+.08,.05,.18,.05,'rail')
    // Sign pole at the head of the stair, beside the opening.
    L(-.05,w2+.05,1.25,.1,2.5,.1,'frame');L(-.05,w2+.05,2.55,.12,.5,.9,'lamp')
    out.sign={...(()=>{const [x,z]=at(-.05,w2+.05);return {x,z}})(),y:floor+2.55,w:.86,h:.46,nx:-ux,nz:-uz}
    break}
  case 'facade-portal':{
    // A doorway in a mapped building's front: jambs, lintel, a short canopy and a lit sign
    // outside; inside, the stair hall up to the door (walls and ceiling of the lobby).
    const hw=1.75
    for(const v of [-hw-.2,hw+.2])L(0,v,H/2,.4,H,.5,'frame')
    L(0,0,H-.25,2*hw+.8,.5,.5,'frame')
    L(-.5,0,H-.02,2*hw+1.2,.14,1.1,'roof');L(-1.03,0,H-.1,2*hw+1.2,.2,.05,'accent')
    L(.05,0,(H-.5)/2,2*hw,H-.5,.04,'glass','outside')
    for(const v of [-hw-.05,hw+.05])L(4,v,H/2,.1,H,8,'wall','inside')
    L(4,0,H+.05,2*hw+.2,.1,8,'roof','inside');L(8,0,H/2,2*hw+.2,H,.1,'wall','inside')
    for(let u=1;u<8;u+=2.2)L(u,0,H-.04,.3,.04,1.4,'lamp','inside')
    signAt(-.28,H-.25,2*hw-.2,.4)
    break}
  case 'station-gate':{
    const d=Math.max(1.8,h.length||1.8),hw=Math.min(1.7,(Math.hypot(footprint[1][0]-footprint[2][0],footprint[1][1]-footprint[2][1])||3.5)/2-.05)
    for(const v of [-hw+.18,hw-.18])L(d/2,v,H/2,.36,H,d,'wall')
    L(.2,0,H-.45,2*hw,.9,.4,'frame');L(.0,0,H-.45,2*hw-.1,.36,.04,'accent')
    L(d-.15,0,2.75+(H-3.35)/2,2*hw-.7,H-3.35,.05,'glass')
    roofs.push({ring:footprint,y:floor+H,depth:.3,slot:'roof'})
    for(const u of [.6,d-.5])L(u,0,H-.95,1.6,.05,.25,'lamp')
    // The gate hall behind the portal, seen walking out.
    for(const v of [-hw+.05,hw-.05])L(d+3,v,H/2,.1,H,6,'wall','inside')
    L(d+3,0,H-.9,2*hw,.1,6,'frame','inside')
    for(let u=d+.8;u<d+6;u+=2)L(u,0,H-.96,.3,.04,1.3,'lamp','inside')
    signAt(-.03,H-.45,2*hw-.3,.32)
    break}
  }
  // Every part standing on the floor is founded below the lowest ground at its corners, so no
  // post, jamb or wall floats over a slope (the floor is the highest ground under the outline).
  for(const p of parts){
    if(p.y-p.h/2>floor+.05)continue
    const foot=Math.min(...partCorners(p).map(([x,z])=>ground(x,z)))-.1,top=p.y+p.h/2
    if(foot<p.y-p.h/2){p.h=top-foot;p.y=(top+foot)/2}
  }
  return out
}
/** Plan corners of a part's box. */
export function partCorners(p:Pick<Part,'x'|'z'|'w'|'d'|'yaw'>):XY[]{
  const s=Math.sin(p.yaw),c=Math.cos(p.yaw),ax=c*p.w/2,az=-s*p.w/2,bx=s*p.d/2,bz=c*p.d/2
  return [[p.x+ax+bx,p.z+az+bz],[p.x-ax+bx,p.z-az+bz],[p.x-ax-bx,p.z-az-bz],[p.x+ax-bx,p.z+az-bz]]
}
