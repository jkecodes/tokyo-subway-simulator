import {kandaFace} from '../station-realism/kanda.ts'
import type {Course,Platform} from '../course.ts'
import {clamp} from '../lines.ts'
import {gapAt,proportions} from '../scene/way.ts'

export const isLuxuryStation=(name:string)=>['銀座','表参道','日本橋','三越前','日比谷','大手町','新宿三丁目','東京','六本木'].includes(name)
export function stationCeiling(c:Course,st:Platform){
  return proportions(c).roof+(isLuxuryStation(st.stop.name)?.46:.18)+(st.stop.code==='G01'?1.25:0)
}
/** Physical contract for the original procedural access flight. Does NOT identify a real street exit.
 * d and run increase along this directional course, x is signed track-right, height above railhead. */
export function stationStairSpec(c:Course,st:Platform){
  const floor=c.line.train.floor-.026,stepRise=.157,stepRun=.292
  if(kandaFace(st.stop.code,c.dir)?.jr||st.stop.code==='J29'){
    // 2F -> 1F. Absolute roof/floor heights are gameplay approximations, not survey values.
    const drop=st.stop.code==='J29'?7.8:clamp(c.frame(st.d).y+floor-c.surfaceLevel(st.d),3.3,9),count=Math.ceil(drop/stepRise)
    const width=st.side>0?gapAt(c,st.d)-st.edge*2:clamp(st.width||5.3,4.1,7.7)
    return {d:st.d-9.5,x:st.side*(st.edge+width/2),width:Math.min(2.08,width-.9),floor,count,stepRise:-drop/count,stepRun,rise:-drop,run:count*stepRun}
  }
  const count=Math.ceil((stationCeiling(c,st)-floor)/stepRise)
  const x=st.side>0?gapAt(c,st.d)/2:-st.edge-clamp(st.width||5.3,4.1,7.7)+1.26
  return {d:st.d-9.5,x,width:st.side>0?2.14:1.64,floor,count,stepRise,stepRun,rise:count*stepRise,run:count*stepRun}
}

/** Reserved volume through the overhead slab incl. headroom at the landing.
 * The geometry remains procedural, consistent with the playable approach. */
export function stairOpening(s:ReturnType<typeof stationStairSpec>){
  return {a:s.d-.35,z:s.d+s.run+1.1,left:s.x-s.width/2-.22,right:s.x+s.width/2+.22}
}
