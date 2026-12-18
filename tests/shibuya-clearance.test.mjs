import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// Station and track batches are built headless: no renderer, so no canvas pixels are read.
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
const read=s=>readFileSync(new URL('../public'+s,import.meta.url))
const realFetch=globalThis.fetch
globalThis.fetch=async p=>new Response(read(p))
const {networkFrom}=await import('../src/lines.ts')
const {Course,loadTracks}=await import('../src/course.ts')
const {Station}=await import('../src/scene/station.ts')
const {trackSection,gapAt,oppositeEnvelope}=await import('../src/scene/way.ts')
const {envelopeHits}=await import('../src/scene/envelope-audit.ts')
const {opposingBodyClear}=await import('../src/scene/clearance.ts')
const {SHIBUYA_RAIL}=await import('../src/shibuya/levels.ts')
const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch

function kit(){
  const made=new Map()
  return new Proxy({tile:1,material(key){let m=made.get(key);if(!m){m=new T.MeshBasicMaterial();m.name=key;made.set(key,m)}return m},ownSign(){},releaseSign(){}},
    {get(t,k){return k in t?t[k]:()=>{}}})
}
const shibuya=(code,dir)=>{const c=new Course(network[code],dir,tracks);return {c,st:c.stations.find(s=>s.stop.name==='渋谷')}}
function build(c,st){
  const scene=new T.Scene()
  new Station(c,kit(),st,network,scene)
  for(let a=Math.floor((st.d-st.half-60)/25)*25;a<st.d+st.half+60;a+=25)scene.add(trackSection(c,kit(),a,a+25).group)
  return scene
}

test('the envelope audit reports a wall standing in the opposite tube mouth',()=>{
  const {c,st}=shibuya('Z',1),scene=new T.Scene()
  // The pre-fix station-end liner: centred on the opposite track, as wide as the gap.
  const d=st.d+st.half,p=c.place(d,gapAt(c,d)),box=new T.Mesh(new T.BoxGeometry(gapAt(c,d),3,.45),new T.MeshBasicMaterial())
  box.position.set(p.x,p.y+1.5,p.z);box.rotation.y=p.yaw;scene.add(box)
  const hits=envelopeHits(c,st,scene)
  assert.ok(hits.some(h=>h.track==='opposite'),'a box across the opposite track must be reported')
})

for(const code of ['G','Z','F','FT','DT','TQ','ZD'])test(`no Shibuya station or tunnel part enters a train envelope (${code})`,()=>{
  for(const dir of [1,-1]){
    const {c,st}=shibuya(code,dir)
    const hits=envelopeHits(c,st,build(c,st))
    assert.deepEqual(hits.map(h=>`${h.track} ${h.label} d${h.d.map(v=>v.toFixed(1))} x${h.x.map(v=>v.toFixed(2))} y${h.y.map(v=>v.toFixed(2))}`).slice(0,5),[],`${code} ${dir} ${st.stop.code}`)
  }
})

test('opposite cars are hidden wherever their body would pass through a single tube lining',()=>{
  const {c,st}=shibuya('F',1),car=c.line.train.length
  assert.equal(gapAt(c,st.d+st.half+20)<oppositeEnvelope(c)+2.88,true,'F16 is a side-platform tube station')
  assert.equal(opposingBodyClear(c,st,st.d,car),true,'a car alongside the platform is shown')
  assert.equal(opposingBodyClear(c,st,st.d+st.half+2,car),false,'a car overhanging the platform end into the tube is not')
  const island=shibuya('Z',1)
  assert.equal(opposingBodyClear(island.c,island.st,island.st.d+island.st.half+2,car),true,'the wide Z01 island keeps both tubes apart')
})

test('Shibuya shared islands are one level for every operator that stops there',()=>{
  const rail=(code,dir)=>{const {c,st}=shibuya(code,dir);return c.frame(st.d).y}
  for(const dir of [1,-1]){
    for(const code of ['Z','DT','ZD'])assert.ok(Math.abs(rail(code,dir)-SHIBUYA_RAIL.B3)<.02,`${code} ${dir} on the B3 island`)
    for(const code of ['F','FT','TQ'])assert.ok(Math.abs(rail(code,dir)-SHIBUYA_RAIL.B5)<.02,`${code} ${dir} on the B5 islands`)
  }
  // Out of Shibuya the shared-level tunnel stays under the street on its way to the next station.
  for(const [code,next] of [['DT','DT02'],['ZD','DT02'],['TQ','TQ02'],['FT','TQ02']])for(const dir of [1,-1]){
    const {c,st}=shibuya(code,dir),k=c.stations.indexOf(st)
    const n=[c.stations[k-1],c.stations[k+1]].find(s=>s?.stop.code===next)
    for(let d=Math.min(st.d,n.d);d<=Math.max(st.d,n.d);d+=10)if(c.tunnel(d))assert.ok(c.surfaceLevel(d)-c.frame(d).y>3,`${code} ${dir} tunnel under ground at ${(d-st.d).toFixed(0)}`)
  }
})
