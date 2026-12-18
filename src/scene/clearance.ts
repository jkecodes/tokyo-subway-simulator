import type {Course} from '../course.ts'
import {gapAt,isTube,oppositeEnvelope,proportions} from './way.ts'
import type {Platform} from '../course.ts'

const size=60
const cell=(a:number,b:number)=>a*4096+b
type Sample={x:number;z:number;roof:number;r:number}

/** The scenery footprint files contain plan rectangles only. Limit the
 * vertical extent of those approximations using the two running clearances.
 * In particular a building over an underground station must end above it.
 * The physical course, elevations and train clearance are read-only here. */
export class Clearance{
  private bins=new Map<number,Sample[]>()
  constructor(c:Course){
    const top=proportions(c).roof+.83
    for(let d=-180;d<c.length+180;d+=3){
      const p=c.frame(d),s=c.nearest(d)
      const gap=gapAt(c,d)
      const station=Math.abs(s.d-d)<s.half+3
      const offsets=station?[0,gap*.5,gap]:[0,gap]
      if(station&&s.side<0)offsets.push(-3.6,gap+3.6)
      for(const dx of offsets){
        const x=p.x-p.dz*dx,z=p.z+p.dx*dx
        const k=cell(Math.floor(x/size),Math.floor(z/size))
        let entries=this.bins.get(k)
        if(!entries)this.bins.set(k,entries=[])
        entries.push({x,z,roof:p.y+top,r:station?3.85:3.27})
      }
    }
  }
  floor(x:number,z:number,w:number,l:number,rotation:number){
    const cs=Math.cos(rotation),sn=Math.sin(rotation)
    const ex=(Math.abs(cs)*w+Math.abs(sn)*l)*.5+4
    const ez=(Math.abs(sn)*w+Math.abs(cs)*l)*.5+4
    let y=-Infinity
    const right=Math.floor((x+ex)/size),last=Math.floor((z+ez)/size)
    for(let a=Math.floor((x-ex)/size);a<=right;a++){
      for(let b=Math.floor((z-ez)/size);b<=last;b++){
        const entries=this.bins.get(cell(a,b))
        if(!entries)continue
        for(const p of entries){
          const dx=p.x-x,dz=p.z-z
          if(Math.abs(dx*cs+dz*sn)>w*.5+p.r||Math.abs(dz*cs-dx*sn)>l*.5+p.r)continue
          if(p.roof>y)y=p.roof
        }
      }
    }
    return y
  }
}

/** Beyond a stacked station's platform ends the levels still differ; the audit's opposite reach. */
export const STACKED_REACH=13
/** In a single-bore (tube) tunnel only the ridden tube is modelled beyond a platform. An
 * opposite car may be drawn only where its swept envelope clears that tube's lining: inside
 * the station box, or where an island has spread the tracks far enough apart. Anywhere else
 * the car would visibly cut through the tunnel wall. */
export function opposingRoom(c:Course,st:Platform,d:number){
  // 方向別に別階 (stacked): the other direction runs on another level, so no opposite car is drawn
  // alongside the platform or its ends; the far wall stands where an opposite car would be.
  if(st.layout==='stacked'&&Math.abs(d-st.d)<=st.half+STACKED_REACH)return false
  if(!(c.tunnel(d)&&isTube(c,d)))return true
  if(Math.abs(d-st.d)<=st.half-.25)return true
  return gapAt(c,d)-oppositeEnvelope(c)>=proportions(c).tubeR+.05
}
export function opposingBodyClear(c:Course,st:Platform,centre:number,length:number){
  return opposingRoom(c,st,centre-length/2)&&opposingRoom(c,st,centre+length/2)
}
