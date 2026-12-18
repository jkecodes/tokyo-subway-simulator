import type {StreetTile} from '../streets/geometry.ts'
export type XY=[number,number]
export type Way={width:number;path:XY[]}
export type Footprint={height:number;ring:XY[]}
/** Unpack street cells ("i,j" → 256 m cell, 0.1 m units) into metre coordinates. */
export function unpackCells(cells:Record<string,StreetTile>,keys:string[]){
  const ways:Way[]=[],buildings:Footprint[]=[]
  for(const k of keys){
    const cell=cells[k];if(!cell)continue
    const [i,j]=k.split(',').map(Number),ox=i*256,oz=j*256
    const pts=(flat:number[])=>{const out:XY[]=[];for(let n=0;n+1<flat.length;n+=2)out.push([ox+flat[n]*.1,oz+flat[n+1]*.1]);return out}
    for(const [width,flat] of cell.r)ways.push({width,path:pts(flat)})
    for(const [height,ring] of cell.b)buildings.push({height,ring:pts(ring)})
  }
  return {ways,buildings}
}
const dist=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function cross(p:XY,q:XY,r:XY,s:XY){
  const d=(q[0]-p[0])*(s[1]-r[1])-(q[1]-p[1])*(s[0]-r[0])
  if(Math.abs(d)<1e-9)return
  const t=((r[0]-p[0])*(s[1]-r[1])-(r[1]-p[1])*(s[0]-r[0]))/d,u=((r[0]-p[0])*(q[1]-p[1])-(r[1]-p[1])*(q[0]-p[0]))/d
  if(t>-1e-6&&t<1+1e-6&&u>-1e-6&&u<1+1e-6)return [t,u] as const
}
function project(p:XY,a:XY,b:XY){
  const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l))
  return {t,d:dist(p,[a[0]+t*dx,a[1]+t*dz])}
}
/** Pedestrian network from the map's line work. Vector-tile lines share no vertices at junctions,
 * so segments are split where they cross, and a dangling end within `snap` metres of another
 * segment is joined to it (the only gap that is bridged; nothing is stitched to a nearest node). */
export function footwayGraph(ways:Way[],maxWidth=2,snap=1.6){
  type Seg={a:XY;b:XY;cuts:number[]}
  const segs:Seg[]=[]
  for(const w of ways)if(w.width<=maxWidth)for(let i=1;i<w.path.length;i++)if(dist(w.path[i-1],w.path[i])>.05)segs.push({a:w.path[i-1],b:w.path[i],cuts:[0,1]})
  const base=segs.length
  for(const w of ways)if(w.width<=maxWidth)for(const p of [w.path[0],w.path.at(-1)!]){
    let best:{d:number;i:number;t:number}|undefined
    for(let i=0;i<base;i++){
      const s=segs[i];if(s.a===p||s.b===p)continue
      const {t,d}=project(p,s.a,s.b)
      if(d<snap&&d>1e-3&&(!best||d<best.d))best={d,i,t}
    }
    if(best){const s=segs[best.i];s.cuts.push(best.t);segs.push({a:p,b:[s.a[0]+(s.b[0]-s.a[0])*best.t,s.a[1]+(s.b[1]-s.a[1])*best.t],cuts:[0,1]})}
  }
  for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
    const r=cross(segs[i].a,segs[i].b,segs[j].a,segs[j].b);if(r){segs[i].cuts.push(r[0]);segs[j].cuts.push(r[1])}
  }
  const nodes=new Map<string,XY>(),adj=new Map<string,{to:string;length:number}[]>()
  const key=(p:XY)=>Math.round(p[0]/.5)+','+Math.round(p[1]/.5)
  const link=(u:string,v:string,length:number)=>{const l=adj.get(u)??[];l.push({to:v,length});adj.set(u,l)}
  for(const s of segs){
    const cuts=[...new Set(s.cuts.map(c=>Math.round(c*1e6)/1e6))].sort((a,b)=>a-b)
    const pts=cuts.map(t=>[s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t] as XY)
    for(let i=1;i<pts.length;i++){
      const u=key(pts[i-1]),v=key(pts[i]);if(u===v)continue
      if(!nodes.has(u))nodes.set(u,pts[i-1]);if(!nodes.has(v))nodes.set(v,pts[i])
      const l=dist(pts[i-1],pts[i]);link(u,v,l);link(v,u,l)
    }
  }
  return {nodes,adj}
}
/** Shortest footway route between the network nodes nearest to two points. */
export function footwayPath(g:ReturnType<typeof footwayGraph>,from:XY,to:XY){
  const near=(p:XY)=>{let best='',d=Infinity;for(const [k,q] of g.nodes){const e=dist(p,q);if(e<d){d=e;best=k}}return {key:best,gap:d}}
  const s=near(from),t=near(to),D=new Map([[s.key,0]]),prev=new Map<string,string>(),done=new Set<string>()
  const queue=[s.key]
  while(queue.length){
    queue.sort((a,b)=>D.get(b)!-D.get(a)!);const u=queue.pop()!
    if(done.has(u))continue;done.add(u)
    if(u===t.key)break
    for(const e of g.adj.get(u)??[]){const d=D.get(u)!+e.length;if(d<(D.get(e.to)??Infinity)){D.set(e.to,d);prev.set(e.to,u);queue.push(e.to)}}
  }
  if(!D.has(t.key))return
  const keys=[t.key];while(keys.at(-1)!==s.key)keys.push(prev.get(keys.at(-1)!)!)
  return {path:keys.reverse().map(k=>g.nodes.get(k)!),length:D.get(t.key)!,gaps:[s.gap,t.gap]}
}
