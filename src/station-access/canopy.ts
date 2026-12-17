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
