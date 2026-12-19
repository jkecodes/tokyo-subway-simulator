import {kandaFace} from '../station-realism/kanda.ts'
import type {Course,Platform} from '../course.ts'
import {clamp} from '../lines.ts'
import {gapAt,proportions} from '../scene/way.ts'

const gaps=new WeakMap<Platform,{min:number;max:number}>()
/** Narrowest and widest spacing of the opposite track along the platform. */
export function gapRange(c:Course,st:Platform){
  let g=gaps.get(st)
  if(!g){
    g={min:gapAt(c,st.d),max:gapAt(c,st.d)}
    for(let d=st.d-st.half;d<=st.d+st.half;d+=1){const v=gapAt(c,d);g.min=Math.min(g.min,v);g.max=Math.max(g.max,v)}
    gaps.set(st,g)
  }
  return g
}
/** Track spacing the platform is laid out for. Where the opposite track's spacing changes along
 * the platform (quadruple track at 二子玉川, 溝の口, 御茶ノ水 …), an island is drawn only as wide as the
 * narrowest spacing and the opposite side platform starts beyond the widest, so neither deck
 * reaches into the opposite train's path anywhere along the platform (docs/stations/clearance-audit.md). */
export function platformGap(c:Course,st:Platform){
  if(st.layout==='stacked')return gapAt(c,st.d)
  const g=gapRange(c,st)
  return st.side>0?g.min:g.max
}
export const isLuxuryStation=(name:string)=>['銀座','表参道','日本橋','三越前','日比谷','大手町','新宿三丁目','東京','六本木'].includes(name)
export function stationCeiling(c:Course,st:Platform){
  return proportions(c).roof+(isLuxuryStation(st.stop.name)?.46:.18)+(st.stop.code==='G01'?1.25:0)
}
/** Physical contract for the original procedural access flight. Does NOT identify a real street exit.
 * d and run increase along this directional course, x is signed track-right, height above railhead. */
export const isMusashiKosugiEastJR=(stop:{name:string;code:string})=>stop.name==='武蔵小杉'&&['JS15','JO15'].includes(stop.code)

export function stationStairSpec(c:Course,st:Platform){
  const floor=c.line.train.floor-.026,stepRise=.157,stepRun=.292
  if(kandaFace(st.stop.code,c.dir)?.jr || isMusashiKosugiEastJR(st.stop)){
    // 2F -> 1F. Absolute roof/floor heights are gameplay approximations, not survey values.
    const drop=clamp(c.frame(st.d).y+floor-c.surfaceLevel(st.d),3.3,9),count=Math.ceil(drop/stepRise)
    const width=st.side>0?platformGap(c,st)-st.edge*2:clamp(st.width||5.3,4.1,7.7)
    return {d:st.d-9.5,x:st.side*(st.edge+width/2),width:Math.min(2.08,width-.9),floor,count,stepRise:-drop/count,stepRun,rise:-drop,run:count*stepRun}
  }
  const count=Math.ceil((stationCeiling(c,st)-floor)/stepRise)
  const x=st.side>0?platformGap(c,st)/2:-st.edge-clamp(st.width||5.3,4.1,7.7)+1.26
  return {d:st.d-9.5,x,width:st.side>0?2.14:1.64,floor,count,stepRise,stepRun,rise:count*stepRise,run:count*stepRun}
}

/** Reserved volume through the overhead slab incl. headroom at the landing.
 * The geometry remains procedural, consistent with the playable approach. */
export function stairOpening(s:ReturnType<typeof stationStairSpec>){
  return {a:s.d-.35,z:s.d+s.run+1.1,left:s.x-s.width/2-.22,right:s.x+s.width/2+.22}
}
