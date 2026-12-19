// Shared headless setup for the trackside tests (not a test file itself).
import {readFileSync} from 'node:fs'
import * as T from 'three'
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.navigator??={languages:['ja'],language:'ja'}
globalThis.Path2D??=class{moveTo(){}lineTo(){}closePath(){}}
const context=()=>new Proxy({},{get(t,k){
  if(k in t)return t[k]
  if(k==='measureText')return s=>({width:String(s).length*10,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2})
  if(k==='getImageData')return (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h})
  if(k==='createLinearGradient'||k==='createRadialGradient'||k==='createPattern')return ()=>({addColorStop(){}})
  if(k==='canvas')return {width:256,height:256}
  return ()=>{}
},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:context,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
globalThis.window??={matchMedia:()=>({matches:false,addEventListener(){}}),devicePixelRatio:1}
globalThis.localStorage??={getItem:()=>null,setItem(){}}
export const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(read(p))
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {resolveSites,installSites}=await import('../src/crossings.ts')
const {gapAt}=await import('../src/scene/way.ts')
export const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch
export const crossingDB=JSON.parse(read('/data/crossing-sites.json'))
export {Course,resolveSites}
/** Install the level-crossing sites as the game does (they bound fences and masts). */
export async function course(code,dir){
  const c=new Course(network[code],dir,tracks),f=globalThis.fetch
  globalThis.fetch=async p=>new Response(read(p))
  try{await installSites(c,gapAt)}finally{globalThis.fetch=f}
  return c
}
/** A material kit that accepts any key (headless: no textures are uploaded). */
export function kit(){
  const made=new Map()
  return new Proxy({tile:1,material(key){let m=made.get(key);if(!m){m=new T.MeshBasicMaterial();m.name=key;made.set(key,m)}return m},has:()=>true,ownSign(){},releaseSign(){},dropSign(){}},
    {get(t,k){return k in t?t[k]:()=>{}}})
}
/** Track-local coordinates (d along, x right, y above the rail head). */
export function localizer(c,a,z){
  const frames=[];for(let d=a;d<=z;d+=2)frames.push([d,c.frame(d)])
  return v=>{
    let best=Infinity,bd=a
    for(const [d,p] of frames){const r=(v.x-p.x)**2+(v.z-p.z)**2;if(r<best){best=r;bd=d}}
    for(let k=0;k<3;k++){const p=c.frame(bd);bd+=(v.x-p.x)*p.dx+(v.z-p.z)*p.dz}
    const p=c.frame(bd)
    return {d:bd,x:(v.x-p.x)*-p.dz+(v.z-p.z)*p.dx,y:v.y-p.y}
  }
}
/** Track-local bounds of every instance (box corners) and every merged-mesh triangle of `root`. */
export function parts(c,root,a,z){
  const local=localizer(c,a-40,z+40),out=[],m=new T.Matrix4(),v=new T.Vector3()
  root.updateMatrixWorld(true)
  const bounds=(pts,label)=>{
    const l=pts.map(p=>local(p)),lo=l.reduce((a,b)=>b.d<a.d?b:a),hi=l.reduce((a,b)=>b.d>a.d?b:a)
    out.push({label,ends:[lo,hi],d0:Math.min(...l.map(q=>q.d)),d1:Math.max(...l.map(q=>q.d)),x0:Math.min(...l.map(q=>q.x)),x1:Math.max(...l.map(q=>q.x)),y0:Math.min(...l.map(q=>q.y)),y1:Math.max(...l.map(q=>q.y))})
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry,name=o.material.name
    if(o.isInstancedMesh){
      g.computeBoundingBox();const b=g.boundingBox
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
        const pts=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const zz of [b.min.z,b.max.z])pts.push(v.set(x,y,zz).applyMatrix4(m).clone())
        bounds(pts,name)
      }
      return
    }
    const pos=g.attributes.position,idx=g.index,n=(idx?idx.count:pos.count)/3
    for(let i=0;i<n;i++)bounds([0,1,2].map(j=>new T.Vector3().fromBufferAttribute(pos,idx?idx.getX(i*3+j):i*3+j).applyMatrix4(o.matrixWorld)),name)
  })
  return out
}
