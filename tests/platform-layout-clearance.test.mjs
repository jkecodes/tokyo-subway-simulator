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
const network=networkFrom(JSON.parse(read('/data/rail.json'))),tracks=await loadTracks()
globalThis.fetch=realFetch

function kit(){
  const made=new Map()
  return new Proxy({tile:1,material(key){let m=made.get(key);if(!m){m=new T.MeshBasicMaterial();m.name=key;made.set(key,m)}return m},ownSign(){},releaseSign(){}},
    {get(t,k){return k in t?t[k]:()=>{}}})
}
const at=(code,dir,stop)=>{const c=new Course(network[code],dir,tracks);return {c,st:c.stations.find(s=>s.stop.code===stop)}}
function build(c,st){
  const scene=new T.Scene()
  new Station(c,kit(),st,network,scene)
  for(let a=Math.floor((st.d-st.half-60)/25)*25;a<st.d+st.half+60;a+=25)scene.add(trackSection(c,kit(),a,a+25).group)
  return scene
}
const hitsAt=(c,st)=>envelopeHits(c,st,build(c,st)).map(h=>`${h.track} ${h.label} d${h.d.map(v=>v.toFixed(1))} x${h.x.map(v=>v.toFixed(2))} y${h.y.map(v=>v.toFixed(2))}`).slice(0,5)

// 方向別に別階 (docs/stations/platform-layouts.md): each direction's own level, no opposite track or car.
const stacked=['G:G05','M:M13','C:C14','C:C17','T:T05','Y:Y15','I:I04','E:E23','DT:DT05','ZD:DT05','CJ:C16','IM:I04']
for(const key of stacked)test(`stacked platform ${key} stays out of the ridden envelope and hides the other level`,()=>{
  const [code,stop]=key.split(':')
  for(const dir of [1,-1]){
    const {c,st}=at(code,dir,stop)
    assert.equal(st.layout,'stacked',`${key} ${dir}`)
    assert.deepEqual(hitsAt(c,st),[],`${key} ${dir}`)
    const car=c.line.train.length
    for(const d of [st.d,st.d-st.half,st.d+st.half+5])assert.equal(opposingBodyClear(c,st,d,car),false,`no opposite car beside ${key} ${dir} at ${d-st.d}`)
  }
})
// Platform forms the survey changed: side↔island, a directional pair, through-route reverse fixes.
const changed=['H:H05','M:M15','Y:Y06','F:F06','J:J21','JK:JK15','TQ:TQ02','DT:DT04','IK:IK01','FT:F02','TB:T22','CJ:C01','J:J17','JB:JB10']
for(const key of changed)test(`relaid platform ${key} stays out of both train envelopes`,()=>{
  const [code,stop]=key.split(':')
  for(const dir of [1,-1]){const {c,st}=at(code,dir,stop);assert.deepEqual(hitsAt(c,st),[],`${key} ${dir} side ${st.side}`)}
})
test('an ordinary open station still shows the opposite car beside the platform',()=>{
  const {c,st}=at('J',1,'J21')
  assert.equal(opposingBodyClear(c,st,st.d,c.line.train.length),true)
})
