// Schematic B1 public route, with a cross lobby off the fare concourse and a longitudinal gallery.
// Distances are local gameplay coordinates, NOT measured dimensions/turn directions of the station.
export const arcade={mouth:1.24,near:1.46,far:10.7,back:-.97,elbow:2.8,margin:.20} as const
const bound=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
export function usesArcade(trail:readonly string[],next?:string){
  return trail[0]==='ginza-unpaid'&&(trail[1]??next)==='hibiya-arcade'
}
/** Cross the mouth only at the actual side opening. Stay on this level: the street stair
 * runs parallel beyond the partition, never underneath the player's feet in the gallery. */
export function arcadeStep(oldX:number,oldZ:number,dx:number,dz:number,limit:number){
 const a=arcade,m=a.margin
 let x=bound(oldX+dx,oldZ>a.elbow-m?a.near+m:oldZ<-.78||oldZ>.78?a.mouth+m:-.99,a.far-m)
 let z=bound(oldZ+dz,a.back+m,x<a.mouth+m?.78:x<a.near+m?a.elbow-m:limit)
 if(x<a.mouth+m)z=bound(z,-.78,.78)
 return {x,z}
}
