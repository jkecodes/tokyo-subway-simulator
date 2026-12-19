// A station's render jobs first reserve the spaces which must remain readable / usable.
// d = metres along track; x = signed cross-track metres. These are GAME design clearances,
// not surveyed locations or published Japanese accessibility dimensions.
export type Bounds={d0:number;d1:number;x0:number;x1:number}
type Kind='name'|'column'|'map'|'stair'|'bench'|'concourse'|'vendor'|'edge'
export type Keep=Bounds & {kind:Kind}
export function boxAt(d:number,x:number,hd:number,hx:number):Bounds{return {d0:d-hd,d1:d+hd,x0:x-hx,x1:x+hx}}
export const intersects=(a:Bounds,b:Bounds)=>a.d0<b.d1&&b.d0<a.d1&&a.x0<b.x1&&b.x0<a.x1
/** Viewer wedge is conservatively bounded from the sign to a normal reading position.
 * Include oblique angles and the full printed width, not just the centre pixel. */
export function readingBay(d:number,x:number,width:number,yaw:number,depth=3.6):Bounds{
 const sx=Math.sin(yaw),sd=-Math.cos(yaw),hx=Math.abs(sd)*(width/2+.50),hd=Math.abs(sx)*(width/2+.50)
 return {d0:Math.min(d,d+sd*depth)-hd-.12,d1:Math.max(d,d+sd*depth)+hd+.12,
  x0:Math.min(x,x+sx*depth)-hx-.12,x1:Math.max(x,x+sx*depth)+hx+.12}
}
export const vendingBody=(d:number,x:number)=>boxAt(d,x,.64,.49)
/** Physical floor-standing objects as drawn (not the larger keep-out reservations): what the
 * clearance audit (docs/stations/clearance-audit.md) checks against stairs, edges, walls and paths. */
export type SolidKind='column'|'bench'|'vending'|'map-stand'|'sign-stand'|'stop-marker'|'end-post'
export type Solid=Bounds & {kind:SolidKind}
export class StationFurniture{
 readonly reserved:Keep[]=[]
 readonly solids:Solid[]=[]
 readonly placed:{d:number;x:number;s:number}[]=[]
 readonly requests:{d:number;x:number;s:number}[]=[]
 reserve(kind:Kind,b:Bounds){this.reserved.push({kind,...b})}
 solid(kind:SolidKind,b:Bounds){this.solids.push({kind,...b})}
 sign(kind:'name'|'map'|'column',d:number,x:number,width:number,yaw:number,depth?:number){
  this.reserve(kind,readingBay(d,x,width,yaw,depth))
  if(kind==='map'){
    // A long bench can sit physically under a standing directory while its centre is
    // behind the printed face. Protect its supports / wheelchair standing apron on BOTH sides.
    const normal=Math.abs(Math.sin(yaw)),tangent=Math.abs(Math.cos(yaw))
    this.reserve('map',boxAt(d,x,normal*(width/2+.30)+tangent*.85,tangent*(width/2+.30)+normal*.85))
  }
 }
 site(d:number,x:number,hd:number,hx:number,start:number,end:number){
   for(const n of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8,-8,9,-9,10,-10]){
     const z=d+n*.55,b=boxAt(z,x,hd,hx)
     if(b.d0>start+1.4&&b.d1<end-1.4&&!this.reserved.some(r=>intersects(r,b)))return z
   }
 }
 fit(start:number,end:number){
  for(const {d,x,s} of this.requests){
   // Same side of the deck, at most one structural bay away. Omit if no safe place;
   // a station label, accessible path or stair always takes precedence over furniture.
   for(const n of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8,-8,9,-9,10,-10]){
    const z=d+n*.55,b=vendingBody(z,x)
    if(b.d0<start+1.4||b.d1>end-1.4||this.reserved.some(r=>intersects(r,b)))continue
    this.placed.push({d:z,x,s});this.reserve('vendor',boxAt(z,x,1.17,.63));break
   }
  }
  return this.placed
 }
}
