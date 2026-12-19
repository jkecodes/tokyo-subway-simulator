import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Course} from '../src/course.ts'
import {networkFrom} from '../src/lines.ts'
import {hasStationNumber,markSvg} from '../src/identity.ts'
import {badge} from '../src/ui.ts'

// Records which wayfinding frames (drawMark plates) each sign texture draws. No DOM: stub canvas/Path2D.
const plates=[],tiles=[]
globalThis.Path2D=class{constructor(d){this.d=d}}
const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?s=>({width:String(s).length*10}):k==='fill'?p=>{if(p&&/^M3 91V43|^M3 15H24|^M17 3H98|^M3 29Q3/.test(p.d))plates.push(p.d);if(p&&p.d.startsWith('M20 2H80Q98'))tiles.push(p.d)}:()=>{},set:(t,k,v)=>(t[k]=v,true)})
globalThis.document={createElement:()=>({width:1,height:1,getContext:()=>ctx,style:{}})}
const {signs}=await import('../src/scene/signs.ts')

const json=f=>JSON.parse(readFileSync(new URL('../public/data/'+f+'.json',import.meta.url),'utf8'))
const net=networkFrom(json('rail')),tracks=json('courses')
function framesOn(code,name){
  const c=new Course(net[code],1,tracks),st=c.stations.find(s=>s.stop.name===name)
  assert.ok(st,name)
  const seen={},tile={}
  const kit={has:()=>false,sign:(key)=>{const k=key.split('_').at(-1);seen[k]=plates.length-(seen.mark||0);seen.mark=plates.length;tile[k]=tiles.length-(tile.mark||0);tile.mark=tiles.length;return key},
    material:()=>({map:{image:{getContext:()=>ctx}}}),remove:()=>{}}
  const before=plates.length;plates.length=0;tiles.length=0;seen.mark=0;tile.mark=0
  signs(kit,c,st,net,undefined)
  return {seen,tile,stop:st.stop}
}
test('station name board, pole and direction board draw no symbol frame at a station without a number',()=>{
  for(const [code,name] of [['JX','勝浦'],['JZ','保田'],['JY','毛呂'],['JU','東大宮'],['JW','八街'],['JP','上尾']]){
    const {seen,stop}=framesOn(code,name)
    if(!hasStationNumber(stop.code))for(const k of ['name','column','platform'])assert.equal(seen[k]??0,0,`${code} ${name} ${k}`)
  }
})
test('a numbered station keeps its frames',()=>{
  const {seen,stop}=framesOn('JB','千葉')
  assert.ok(hasStationNumber(stop.code))
  for(const k of ['name','column','platform'])assert.ok(seen[k]>0,k)
})
test('maps and menus still carry the route symbol for these stations',()=>{
  const l=net.JX,stop=l.stops.at(-1)
  assert.ok(!hasStationNumber(stop.code))
  assert.match(markSvg(stop.code,l.color),/<path d="M/)
  assert.match(badge(l,stop.code),/wayfinding-mark/)
})

test('the operator mark fills the free place on the name board, pole and direction board of unnumbered stations',()=>{
  for(const [code,name] of [['JX','勝浦'],['JZ','保田'],['JY','毛呂']]){
    const {tile}=framesOn(code,name)
    for(const k of ['name','column','platform'])assert.ok(tile[k]>=1,`${code} ${name} ${k} has its operator mark`)
  }
  // a numbered station keeps the operator mark where it was: once on the name board, none on the pole or direction board
  const {tile}=framesOn('JB','千葉')
  assert.equal(tile.name,1);assert.equal(tile.column??0,0);assert.equal(tile.platform??0,0)
})
