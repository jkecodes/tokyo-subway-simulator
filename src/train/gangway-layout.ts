type Box = [number,number,number]
/** The bellows are four walls, never a box filling the passage. Shared rail-level
 * opening for all LODs; the safety door/end-wall mesh is separate and stays shut. */
export function eachBellowsPanel(z:number,sign:number,floor:number,distant:boolean,box:(rib:boolean,color:number,pos:Box,size:Box)=>void){
  const sleeve=(rib:boolean,color:number,w:number,h:number,edge:number,depth:number,dz:number)=>{
    const cz=z+sign*dz,mid=floor+.96
    for(const s of [-1,1])box(rib,color,[s*(w-edge)/2,mid,cz],[edge,h,depth])
    for(const s of [-1,1])box(rib,color,[0,mid+s*(h-edge)/2,cz],[w-2*edge,edge,depth])
  }
  sleeve(false,0x25292c,1.303,2.04,.083,.29,.139)
  const count=distant?1:4
  for(let i=0;i<count;i++)sleeve(true,0x42484c,1.321,2.087,.090,.023,.033+i*.049)
}
