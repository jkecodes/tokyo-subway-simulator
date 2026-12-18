/** Metre coordinates, local to a 256 m source tile. Dimensions are rendered
 * approximations unless the source provides heights. No generated street layout. */
export type StreetTile={r:[number,number[]][],b:[number,number[],...number[][]][]}
export type StreetIndex={version:number,tileSize:number,tiles:string[]}
export type XY=[number,number]
type Sample=(x:number,z:number)=>number|null
export function sampleTriangle(fx:number,fz:number,a:number,b:number,c:number,d:number){
  return fx+fz<=1 ? a+(b-a)*fx+(c-a)*fz : d+(c-d)*(1-fx)+(b-d)*(1-fz)
}
// Split every road quad exactly on the coarse model's terrain triangle edges.
// A 2D billboard or a fixed-Z asphalt strip would run underground on grades.
function split(p:XY[],axis:(v:XY)=>number,n:number):XY[][]{
  const a:XY[]=[],b:XY[]=[]
  for(let i=0;i<p.length;i++){
    const u=p[i],v=p[(i+1)%p.length],f=axis(u)-n,g=axis(v)-n
    if(f<=0)a.push(u)
    if(f>=0)b.push(u)
    if(f*g<0){const t=f/(f-g),q:XY=[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t];a.push(q);b.push(q)}
  }
  return [a,b].filter(q=>q.length>=3)
}
export function drape(p:XY[],sample:Sample,step=64){
  let chunks:XY[][]=[p]
  for(const axis of [(a:XY)=>a[0],(a:XY)=>a[1],(a:XY)=>a[0]+a[1]]){
    const ns=p.map(axis),lo=Math.min(...ns),hi=Math.max(...ns)
    for(let n=(Math.floor(lo/step)+1)*step;n<hi-1e-6;n+=step){
      chunks=chunks.flatMap(q=>q.some(v=>axis(v)<n)&&q.some(v=>axis(v)>n)?split(q,axis,n):[q])
    }
  }
  const vertices:number[]=[]
  for(const q of chunks){
    const h=q.map(([x,z])=>sample(x,z))
    if(h.some(v=>v===null))continue
    for(let i=1;i<q.length-1;i++){
      const area=(q[i][0]-q[0][0])*(q[i+1][1]-q[0][1])-(q[i][1]-q[0][1])*(q[i+1][0]-q[0][0])
      if(Math.abs(area)<.000005)continue
      for(const j of area<0?[0,i,i+1]:[0,i+1,i])vertices.push(q[j][0],h[j]!+.065,q[j][1])
    }
  }
  return vertices
}
/** Bounded miters shared between contiguous segments (no alternating cracks). */
export function roadEdges(list:number[],width:number,x0:number,z0:number){
  const src:XY[]=[]
  for(let i=0;i+1<list.length;i+=2){
    const x=list[i]+x0,z=list[i+1]+z0,p=src.at(-1)
    if(!p||Math.hypot(x-p[0],z-p[1])>.025)src.push([x,z])
  }
  if(src.length<2||!(width>0&&width<65))return []
  const r=width/2,n=src.length,normal:XY[]=[]
  for(let i=1;i<n;i++){const dx=src[i][0]-src[i-1][0],dz=src[i][1]-src[i-1][1],l=Math.hypot(dx,dz);normal.push([-dz/l,dx/l])}
  const edges=src.map(([x,z],i)=>{
    const a=normal[Math.max(0,i-1)],b=normal[Math.min(normal.length-1,i)],mx=a[0]+b[0],mz=a[1]+b[1],l=Math.hypot(mx,mz)
    const nx=l>.15?mx/l:b[0],nz=l>.15?mz/l:b[1],s=r/Math.max(.5,nx*b[0]+nz*b[1])
    return [[x+nx*s,z+nz*s],[x-nx*s,z-nz*s]] as [XY,XY]
  })
  return edges
}
/** Small pieces let only intersecting portions yield to existing railway/crossing decks. */
export function roadPatches(edges:[XY,XY][],omit:(x:number,z:number)=>boolean){
  const patches:XY[][]=[]
  for(let i=1;i<edges.length;i++){
    const [a,b]=edges[i-1],[c,d]=edges[i],n=Math.max(1,Math.ceil(Math.hypot(a[0]-c[0],a[1]-c[1])/8))
    for(let j=0;j<n;j++){
      const mix=(p:XY,q:XY,t:number):XY=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
      const q=[mix(a,c,j/n),mix(b,d,j/n),mix(b,d,(j+1)/n),mix(a,c,(j+1)/n)]
      const x=q.reduce((s,p)=>s+p[0],0)/4,z=q.reduce((s,p)=>s+p[1],0)/4
      if(!omit(x,z))patches.push(q)
    }
  }
  return patches
}

/** Each terrain triangle is planar. Its minimum along a straight wall is at
 * a wall endpoint or where the wall crosses a grid/diagonal edge. Inspecting
 * only footprint corners leaves daylight under long walls over concave ground.
 * Pedestrian courtyards have real walls too. Never replace absent DEM with 0. */
export function footprintLevels(rings:ReadonlyArray<ReadonlyArray<{x:number;y:number}>>,sample:Sample,step=64){
 if(!rings[0]?.length||!(step>0))return null
 let minimum=Infinity,sum=0,count=0
 for(const [r,points] of rings.entries()){
  for(let i=0;i<points.length;i++){
   const p=points[i],q=points[(i+1)%points.length],h=sample(p.x,p.y)
   if(h===null||!Number.isFinite(h))return null
   minimum=Math.min(minimum,h)
   if(r===0){sum+=h;count++}
   const dx=q.x-p.x,dz=q.y-p.y
   for(const [a,b] of [[p.x,q.x],[p.y,q.y],[p.x+p.y,q.x+q.y]]){
    const from=Math.min(a,b),to=Math.max(a,b)
    for(let cut=(Math.floor(from/step)+1)*step;cut<to-1e-7;cut+=step){
     const t=(cut-a)/(b-a),v=sample(p.x+t*dx,p.y+t*dz)
     if(v===null||!Number.isFinite(v))return null
     minimum=Math.min(minimum,v)
    }
   }
  }
 }
 return {bottom:minimum-.35,base:sum/count}
}
