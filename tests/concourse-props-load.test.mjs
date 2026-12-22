import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// Prop models that fail to load (src/scene/station-models.ts loadStationAsset, src/station-access/concourse-props.ts
// drawProps). p48 QA, ?qa-spawn=ginza-gate-props: "no concourse-aed on this walk", a small green sign further on and
// no AED cabinet; the cabinet model's fetch had failed once (it runs with a 4.5 s timeout while a station loads) and
// the failure was kept for the whole session, while the sign was still hung on the bare wall. Headless: fetch is
// served from public/ with chosen failures; nothing here is a claim about rendered pixels.
let fail=new Map()
globalThis.fetch=async p=>{
  const file=String(p).split('/').pop(),n=fail.get(file)??0
  if(n>0){fail.set(file,n-1);return new Response('',{status:503})}
  try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}
}
const ctx=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='createLinearGradient')return ()=>({addColorStop(){}});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document={createElement:()=>({width:0,height:0,style:{},getContext:ctx})}
const {loadStationAsset}=await import('../src/scene/station-models.ts')
const {drawProps,propSize,PROP_TRIES}=await import('../src/station-access/concourse-props.ts')

const wall=(name,z,extra={})=>({name,x:2.2-propSize[name][2]/2-.01,y:-4+({'concourse-poster':1.5,'concourse-display':2,'concourse-aed':1.25,'concourse-hydrant':.65})[name],z,yaw:-Math.PI/2,...extra})
const places=[wall('concourse-poster',4),wall('concourse-poster',10),wall('concourse-display',16,{reader:0}),wall('concourse-aed',20,{reader:0})]
const info={station:'銀座',gates:[{station:'銀座',line:'銀座線',code:'G',color:'#f39700',dirs:['渋谷','浅草']}]}
const named=(g,name)=>{const out=[];g.traverse(o=>{if(o.name===name)out.push(o)});return out}

test('a model whose fetch fails is fetched again later, not left out for the session',async()=>{
  fail=new Map([['concourse-hydrant-low.glb',1]])
  assert.equal(await loadStationAsset('concourse-hydrant-low'),undefined,'the failed fetch')
  assert.ok(await loadStationAsset('concourse-hydrant-low'),'fetched again and loaded')
  assert.equal(await loadStationAsset('concourse-hydrant-low'),await loadStationAsset('concourse-hydrant-low'),'then kept')
})
test('drawProps retries a failed prop model: the AED cabinet is drawn with its sign (p55: after three failures too)',async()=>{
  fail=new Map([['concourse-aed.glb',3]])
  const g=new T.Group(),d=await drawProps(g,places,false,info)
  assert.ok(named(g,'prop:concourse-aed').length>0,'the cabinet model')
  assert.equal(named(g,'prop-face:aed-sign').length,1,'its sign')
  assert.equal(named(g,'prop-face:poster').length,2);assert.equal(named(g,'prop-face:display').length,1)
  for(const x of d)x.dispose()
})
test('a prop model that never loads leaves the prop out with its face: no sign or artwork on a bare wall',async()=>{
  // Every try fails (PROP_TRIES: four).
  assert.equal(PROP_TRIES.length,4)
  fail=new Map([['concourse-aed-low.glb',4],['concourse-poster-low.glb',4]])
  const g=new T.Group(),d=await drawProps(g,places,true,info)
  assert.equal(named(g,'prop:concourse-aed').length,0)
  assert.equal(named(g,'prop-face:aed-sign').length,0,'no AED sign without its cabinet')
  assert.equal(named(g,'prop-face:poster').length,0,'no poster artwork without its frame')
  // The others are drawn as usual.
  assert.ok(named(g,'prop:concourse-display').length>0);assert.equal(named(g,'prop-face:display').length,1)
  for(const x of d)x.dispose()
})
