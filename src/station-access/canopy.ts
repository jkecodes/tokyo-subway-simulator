import type {ProfilePoint} from '../scene/geometry.ts'
type Opening={a:number;z:number;left:number;right:number}
function clip(points:ProfilePoint[],x:number,left:boolean){
  const out:ProfilePoint[][]=[]
  let current:ProfilePoint[]=[]
  const inside=(p:ProfilePoint)=>left?p[0]<=x:p[0]>=x
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],ia=inside(a),ib=inside(b)
    if(ia&&!current.length)current.push(a)
    if(ia!==ib){
      const t=(x-a[0])/(b[0]-a[0])
      current.push([x,a[1]+(b[1]-a[1])*t,(a[2]??1)+((b[2]??1)-(a[2]??1))*t])
    }
    if(ib)current.push(b)
    else if(current.length){if(current.length>1)out.push(current);current=[]}
  }
  if(current.length>1)out.push(current)
  return out
}
/** Split only intersecting roof strips. Ordinary platform roofs stay closed either side
 * of the stair and before/after the opening. Works with e.g. the curved M-shaped canopy. */
export function coveredRoof(a:number,z:number,pts:ProfilePoint[],o:Opening):[number,number,ProfilePoint[]][]{
  if(z<=o.a||a>=o.z||pts.every(p=>p[0]<=o.left)||pts.every(p=>p[0]>=o.right))return [[a,z,pts]]
  const pieces:[number,number,ProfilePoint[]][]=[]
  if(a<o.a)pieces.push([a,o.a,pts])
  for(const part of [...clip(pts,o.left,true),...clip(pts,o.right,false)])
    pieces.push([Math.max(a,o.a),Math.min(z,o.z),part])
  if(z>o.z)pieces.push([o.z,z,pts])
  return pieces
}

/** Rail-relative box: d along the course, x track-right, y above railhead (centre), w lateral,
 * h height, l length along d; pitch tilts the long axis upward toward +d. */
export type RailBox={role:'wall'|'lid'|'soffit'|'header'|'end';d:number;x:number;y:number;w:number;h:number;l:number;pitch?:number}
type Flight={d:number;x:number;width:number;floor:number;rise:number;run:number}
/** Close the hole that coveredRoof leaves above an ascending platform stair. Without it, a
 * passenger climbing the flight looks straight past the slab edge into the unlit void above
 * the station box and sees the outside of the tunnel and roof structure. Side walls stand
 * outside the opening; the ceiling follows the stair 2.6 m above the nosing line, never
 * lower than just above the platform ceiling, and meets the concourse ceiling at the top.
 * Visual only: it adds nothing to the walkable stair or its bounds. */
export function stairwellCover(s:Flight,o:Opening,ceiling:number,concourse:number):RailBox[]{
  if(s.rise<=0||s.run<=0)return []
  const top=s.d+s.run,lineAt=(d:number)=>s.floor+s.rise*Math.min(1,Math.max(0,(d-s.d)/s.run))
  const low=ceiling+.3,soffit=(d:number)=>Math.max(low,lineAt(d)+2.6),roof=concourse+2.86
  const x=(o.left+o.right)/2,w=o.right-o.left+.24,start=o.a-.12
  const bend=Math.min(top,Math.max(start,s.d+s.run*(low-2.6-s.floor)/s.rise))
  const out:RailBox[]=[]
  for(const side of [o.left-.06,o.right+.06])out.push({role:'wall',d:(start+top)/2,x:side,y:(ceiling-.1+roof)/2,w:.12,h:roof-ceiling+.1,l:top-start})
  out.push({role:'end',d:start+.06,x,y:(ceiling-.1+low+.12)/2,w,h:low+.12-ceiling+.1,l:.12})
  if(bend>start)out.push({role:'lid',d:(start+bend)/2,x,y:low+.06,w,h:.12,l:bend-start+.02})
  const y0=soffit(bend),y1=soffit(top),pitch=Math.atan2(y1-y0,top-bend)
  if(top-bend>.01)out.push({role:'soffit',d:(bend+top)/2-Math.sin(pitch)*.06,x,y:(y0+y1)/2+Math.cos(pitch)*.06,w,h:.12,l:Math.hypot(top-bend,y1-y0)+.04,pitch})
  out.push({role:'header',d:top-.06,x,y:(y1+roof)/2,w,h:roof-y1,l:.12})
  return out
}
