// p58 (QA p56: 新宿 山手線 HUD 14番線, the hanging board 「2」): a platform's direction board carries the real 番線 the
// HUD shows wherever they are surveyed, and keeps the course's own number elsewhere.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
// Records what the board's painter writes.
let words=[]
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='fillText')return (s,x,y)=>words.push([s,x,y]);if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.Path2D??=class{}
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {networkFrom}=await import('../src/lines.ts')
const {Course}=await import('../src/course.ts')
const {signs}=await import('../src/scene/signs.ts')
const {boardTracks,trackCells,tracksFor}=await import('../src/station-access/tracks.ts')
const net=networkFrom(JSON.parse(readFileSync(new URL('../public/data/rail.json',import.meta.url))))
const courses=JSON.parse(readFileSync(new URL('../public/data/courses.json',import.meta.url)))
/** The numbers painted in the left-hand square of this platform's direction board. */
function painted(c,st){
 const queue=[],have=new Set(),kit={has:k=>have.has(k),sign:k=>{have.add(k);return k},material:()=>({}),remove(){}}
 const s=signs(kit,c,st,net,queue)
 for(const q of queue){words=[];if(q()===s.platform)return words.filter(([w,x])=>x>20&&x<174&&/^\d+$/.test(w)).map(w=>w[0])}
 assert.fail('no direction board')
}
const board=(code,name,next)=>{for(const dir of [1,-1]){const l=net[code],n=l.stops.length,c=new Course(l,dir,courses)
 for(const st of c.stations)if(st.stop.name===name&&(l.stops[st.i+dir]??l.stops[(st.i+dir*2+n)%n])?.name===next)return painted(c,st)}
 assert.fail(code+' '+name+' → '+next)}

test('新宿 山手線 boards read 14 and 15, as the HUD does',()=>{
 assert.deepEqual(board('J','新宿','代々木'),['14']);assert.deepEqual(board('J','新宿','新大久保'),['15'])
})
test('神田 and 中目黒 keep the numbers of their own surveys; an unsurveyed stop keeps 1 / 2',()=>{
 assert.deepEqual(boardTracks(['6','7'],'7','1'),['7']);assert.deepEqual(boardTracks(['5'],'3','1'),['5']);assert.deepEqual(boardTracks([],'3','1'),['3'])
 assert.deepEqual(board('H','中目黒','恵比寿'),['3'])
 for(const dir of [1,-1]){const c=new Course(net.J,dir,courses),st=c.stations.find(s=>s.stop.name==='神田');assert.deepEqual(painted(c,st),[st.platform])}
 assert.deepEqual(boardTracks([],undefined,'2'),['2'])
})
test('every surveyed platform of every route: the board shows only tracks the HUD names',()=>{
 let seen=0
 for(const code of Object.keys(net))for(const dir of [1,-1]){const c=new Course(net[code],dir,courses)
  for(const st of c.stations){const t=tracksFor(net[code],st.i,dir);if(!t.length)continue
   const p=painted(c,st);seen++;assert.ok(p.length&&p.every(n=>t.includes(n)),`${code} ${st.stop.name} ${dir}: ${p} of ${t}`)}}
 assert.ok(seen>250,'platforms '+seen)
})
test('several numbers are laid out apart, inside the square',()=>{
 for(const list of [['5'],['14'],['5','6'],['11','12'],['1','2','3'],['19','20','21','22']]){
  const cells=trackCells(list);assert.deepEqual(cells.map(c=>c.text),list)
  for(const [i,a] of cells.entries()){
   assert.ok(a.x-a.w/2>=0&&a.x+a.w/2<=1&&a.y-a.size/2>=0&&a.y+a.size/2<=1,list+' inside')
   for(const b of cells.slice(i+1))assert.ok(Math.abs(a.y-b.y)>=(a.size+b.size)/2*.9||Math.abs(a.x-b.x)>=(a.w+b.w)/2,list+' apart')}}
})
