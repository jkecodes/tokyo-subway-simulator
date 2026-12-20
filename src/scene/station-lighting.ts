import * as T from 'three'
import type {Surfaces} from './materials.ts'

export type LightingQuality='low'|'auto'|'high'
export const lightingProfiles={
  low:{strength:0,sun:0,lamp:0,roughness:.47,metalness:.1},
  auto:{strength:.72,sun:1024,lamp:512,roughness:.39,metalness:.145},
  high:{strength:1,sun:2048,lamp:1024,roughness:.33,metalness:.18},
}
export const reflectionStrength={value:0}
type Bake=Map<string,Uint8Array>
let bake:Bake|undefined
let pending:Promise<void>|undefined
const bindings=new Set<()=>void>()

async function load(){
  const res=await fetch('/models/station-ao.bin',{signal:AbortSignal.timeout(4500)})
  if(!res.ok||!res.body)throw Error('No station lighting')
  const data=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
  const maps:Bake=new Map()
  for(const [name,encoded] of Object.entries(data)){
    if(typeof encoded!=='string')throw Error('Invalid bake')
    maps.set(name,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)))
  }
  for(const key of ['island','side'])if(maps.get(key)?.length!==65*32)throw Error('Invalid floor bake')
  if(maps.get('contact')?.length!==65)throw Error('Invalid contact strip')
  bake=maps
  if(reflectionStrength.value)for(const update of bindings)update()
}

// The bake can arrive before or after the models. Low never initiates a download.
// Keep original colours to make high → low → high reversible during a ride.
export function prepareLighting(quality:LightingQuality){
  const strength=lightingProfiles[quality].strength
  if(reflectionStrength.value!==strength){
    reflectionStrength.value=strength
    for(const update of bindings)update()
  }
  if(strength&&!bake){
    pending??=load().catch(()=>{pending=undefined})
    return pending
  }
}

function bind(g:T.BufferGeometry,sample:(maps:Bake,index:number)=>number){
  const color=g.getAttribute('color')
  let source:ReturnType<typeof color.clone>|undefined
  function update(){
    const amount=reflectionStrength.value
    if(!bake||(!amount&&!source))return
    source??=color.clone()
    for(let i=0;i<color.count;i++){
      const k=amount?1+amount*(sample(bake,i)-1):1
      color.setXYZ(i,source.getX(i)*k,source.getY(i)*k,source.getZ(i)*k)
    }
    color.needsUpdate=true
  }
  bindings.add(update)
  g.addEventListener('dispose',()=>bindings.delete(update))
  update()
}

export function bindModelAO(g:T.BufferGeometry){
  const count=g.getAttribute('color').count
  bind(g,(maps,i)=>{
    const ao=maps.get(g.name)
    return ao?.length===count?1-.91*ao[i]/255:1
  })
}

// One-dimensional visibility baked at 1/32 m intervals away from a solid wall.
// Sample in the stair's local frame so rotating an exit cannot rotate the shade off it.
export function bindWell(g:T.BufferGeometry,exit:{x:number;z:number},well:{ux:number;uz:number;width:number;length:number},treads:boolean){
  const p=g.getAttribute('position')
  const distances=new Uint8Array(p.count)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)-exit.x,z=p.getZ(i)-exit.z
    const along=x*well.ux+z*well.uz
    const across=Math.abs(z*well.ux-x*well.uz)
    const end=Math.max(0,along-well.length)
    const wall=Math.hypot(Math.max(0,-along,end),Math.max(0,Math.abs(across-well.width/2)-.18))
    const back=Math.hypot(along-well.length,Math.max(0,across-well.width/2))
    distances[i]=Math.min(64,Math.round(Math.min(wall,back)*32))
  }
  g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(p.count*3).fill(1),3))
  bind(g,(maps,i)=>(treads?.79:1)*(1-.95*maps.get('contact')![distances[i]]/255))
}

export interface Apron{left:number;right:number;wall:'left'|'right'|'island';origin:number;pitch:number}
export function floorIndex(a:Apron,d:number,x:number){
  const u=T.MathUtils.clamp((x-a.left)/(a.right-a.left),0,1)
  const row=Math.round(64*(a.wall==='right'?1-u:u))
  const col=Math.round(32*(d-a.origin)/a.pitch)&31
  return row*32+col+(a.wall==='island'?2080:0)
}
export function bindApron(g:T.BufferGeometry,indices:number[]){
  const uv=new Uint16Array(indices)
  bind(g,(maps,i)=>{
    const index=uv[i]
    const tile=maps.get(index>=2080?'island':'side')!
    return 1.2*tile[index%2080]/255
  })
}

// Reuse the scene's existing filtered HDR environment and PCF passes.
export function configureLighting(quality:LightingQuality,kit:Surfaces,renderer:T.WebGLRenderer,
  sun:T.DirectionalLight,lamp?:T.SpotLight){
  const profile=lightingProfiles[quality]
  renderer.shadowMap.enabled=quality!=='low'
  for(const [light,side,radius] of [[sun,profile.sun,2.3],[lamp,profile.lamp,1.65]] as const){
    if(!light)continue
    const shadow=light.shadow
    if(!side&&shadow.map){shadow.map.dispose();shadow.map=null}
    if(side)shadow.mapSize.set(side,side)
    shadow.radius=radius*(quality==='auto'?.65:1)
    shadow.needsUpdate=true
  }
  if(kit.has('granite')){
    const floor=kit.material('granite',true)
    if(floor instanceof T.MeshStandardMaterial){
      floor.roughness=profile.roughness
      floor.metalness=profile.metalness
    }
  }
  if(kit.has('shadow'))kit.material('shadow').opacity=.72-.17*profile.strength
}
