import {bindModelAO} from './station-lighting.ts'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

export const fixtures=['vending','bin','ticket','gate','bench','column','sign-stand','platform-door',
  'mast','signal','switch-box','noise-wall'] as const
export type Fixture=typeof fixtures[number]
const houses=['open-stair','glazed-canopy','concrete-box','station-gate','facade-portal']
export const stationAssets=[...fixtures,...houses.flatMap(h=>[h+'-1',h+'-2'])]
type Parts=Map<string,T.BufferGeometry>
const cache=new Map<string,Promise<Parts|undefined>>()
let active=new Map<string,Parts>()
const loader=new GLTFLoader()

// Fit individual parts, not whole buildings. The scene still owns all dimensions,
// including surveyed footprints, floor levels, door margins and moving leaves.
export async function decodeStationAsset(bytes:ArrayBuffer,name:string){
  const gltf=await loader.parseAsync(bytes,'')
  const parts:Parts=new Map()
  gltf.scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const g:T.BufferGeometry=o.geometry
    if(!g.getAttribute('color')||!g.getAttribute('normal')||!g.index)throw Error('Invalid station mesh')
    g.computeBoundingBox()
    const size=g.boundingBox!.getSize(new T.Vector3())
    if(!size.toArray().every(x=>Number.isFinite(x)&&x>0))throw Error('Invalid station bounds')
    g.center().scale(1/size.x,1/size.y,1/size.z)
    // Batch.slide reads the instance's local Z as the rail direction.
    // Turn the leaf geometry here so its instance axes stay aligned with the glass.
    if(name==='platform-door'||name==='platform-door-low')g.rotateY(Math.PI/2)
    g.name=name+'/'+o.name
    bindModelAO(g)
    parts.set(o.name,g)
    o.material.dispose()
  })
  if(!parts.has('body'))throw Error('Missing station mesh')
  return parts
}

async function readAsset(file:string,timeout=4500){
  try{
    const r=await fetch('/models/'+file+'.glb',{signal:AbortSignal.timeout(timeout)})
    if(!r.ok) return
    return await decodeStationAsset(await r.arrayBuffer(),file)
  }catch{ /* Missing, malformed or timed out: leave the original builder in charge. */ }
}

export async function prepareStationModels(low:boolean){
  const next=new Map<string,Parts>()
  await Promise.all(stationAssets.map(async name=>{
    const file=name+(low?'-low':'')
    let job=cache.get(file)
    if(!job){job=readAsset(file);cache.set(file,job)}
    const parts=await job
    if(parts)next.set(name,parts)
    else cache.delete(file)
  }))
  active=next
}

export function stationMesh(name:string,part='body'){return active.get(name)?.get(part)}

/** One model by file name (no '.glb'), loaded once; undefined when missing, malformed or timed out (`timeout` ms, for
 * the fetch and its body). A failed load is
 * not kept: the next call fetches it again (p52: one fetch that ran past its 4.5 s timeout while a station loaded left
 * that model, the AED cabinet, out of every later view of the session). */
export function loadStationAsset(file:string,timeout=4500){
  let job=cache.get(file)
  if(!job){
    const next=readAsset(file,timeout);job=next;cache.set(file,next)
    void next.then(parts=>{if(!parts&&cache.get(file)===next)cache.delete(file)})
  }
  return job
}
