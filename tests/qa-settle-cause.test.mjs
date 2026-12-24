import test from 'node:test'
import assert from 'node:assert/strict'

// DEV-ONLY QA spawn runner (src/dev/qa-runner.ts, src/dev/qa-settle.ts), p58 / issue #14: the two p57 real-time
// SwiftShader timeouts, replayed frame by frame through the real runner with a browser-like clock (one performance.now(),
// the game's own frame loop beside the runner with its 2 s hitch pause and the dev hitch guard). Asserts the cause the
// tag now gives (data-settle-cause, data-settled-reason). No browser runs; no pixels; nothing here claims a look.
//   ginza-gate-props:  t-settled 67614 ms, frames 7, slow 5, hitches 5, calmFrames 0, medianMs 9089, pending none
//   ikebukuro-exit-14: t-settled 60443 ms, frames 7, slow 3, hitches 3, calmFrames 0, medianMs 282, pending none
const elements=new Map()
globalThis.document??={}
document.createElement=()=>({dataset:{},style:{},setAttribute(){},textContent:''})
document.getElementById=id=>elements.get(id)??null
document.body={append(el){elements.set(el.id,el)}}
console.info=()=>{}
let clock=1000,queue=[],fired=0
Object.defineProperty(performance,'now',{value:()=>clock,configurable:true,writable:true})
globalThis.requestAnimationFrame=cb=>{queue.push(cb);return queue.length}
const flush=()=>new Promise(r=>setImmediate(r))
/** One page frame `ms` after the last: every rAF callback queued so far runs (the runner's and the game's). */
async function frame(ms){clock+=ms;fired++;const cbs=queue;queue=[];for(const cb of cbs){cb(clock);await flush()}}
const {runQaSpawn,QA_SETTLE}=await import('../src/dev/qa-runner.ts')
const {SettleMeter}=await import('../src/dev/qa-settle.ts')
const spawn={id:'settle-cause',title:'',shows:'',entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},steps:[]}

function makeGame(world={inArea:false}){
  const g={stage:'on',hitchPaused:false,last:clock,qaHitch:undefined,resumed:0,
    loop(t){requestAnimationFrame(t=>g.loop(t));const dt=(t-g.last)/1000;g.last=Math.max(t,g.last);if(g.stage!=='on')return
      if(dt>2){g.stage='pause';g.hitchPaused=true;g.qaHitch?.();return}},
    resume(){g.hitchPaused=false;g.stage='on';g.last=clock;g.resumed++}}
  g.host={world,alive:()=>true,running:()=>g.stage==='on',view(){},
    resumeAfterHitch:()=>{if(g.stage!=='pause'||!g.hitchPaused)return false;g.resume();return true},onHitch:l=>{g.qaHitch=l}}
  return g
}
const tag=()=>elements.get('qa-spawn-tag').dataset
/** Ready at once (no steps), then page frames with the gaps `gaps` (ms) in order, then 100 ms frames; `each(i)` runs
 * before frame i. Returns the tag, the window's length and how many page frames fired in it. */
async function replay(gaps,{world,each,limit=QA_SETTLE.seconds+40}={}){
  elements.clear();queue=[]
  const g=makeGame(world);requestAnimationFrame(t=>g.loop(t))
  let done=false
  const p=runQaSpawn(spawn,g.host).then(()=>{done=true})
  await flush()
  const start=clock,f0=fired
  for(let i=0;!done&&clock<start+limit*1000;i++){each?.(i,clock-start);await frame(gaps[i]??100)}
  if(done)await p
  return {g,d:tag(),ms:clock-start,frames:fired-f0}
}
// The p57 counters, as gap sequences that give them exactly (sum = t-settled; sorted, the 4th of 7 is the median).
const gateProps=[9089,300,12000,900,5000,15000,25325]
const ikebukuro=[270,18000,200,250,20000,282,21441]

test('the p57 distributions are what QA measured',()=>{
  const sum=a=>a.reduce((x,y)=>x+y,0),med=a=>[...a].sort((x,y)=>x-y)[a.length>>1],slow=a=>a.filter(x=>x>2000).length
  assert.deepEqual([sum(gateProps),med(gateProps),slow(gateProps)],[67614,9089,5])
  assert.deepEqual([sum(ikebukuro),med(ikebukuro),slow(ikebukuro)],[60443,282,3])
})

test('ginza-gate-props (p57): cause "slow", the environment too slow to be representative',async()=>{
  const {d,ms,g}=await replay(gateProps)
  assert.equal(ms,67614);assert.equal(d.settled,'timeout');assert.equal(d.settleCause,'slow')
  assert.deepEqual([d.settleFrames,d.settleSlowFrames,d.settleHitches,d.settleCalmFrames,d.settleMedianMs,d.settlePending],['7','5','5','0','9089','none'])
  assert.equal(d.settledReason,'timeout: environment too slow to be representative: median frame gap 9.1 s ≥ 2 s (5 of 7 frames over 2 s, 7 frames in 67.6 s); no long-frame timing in this browser')
  assert.equal(d.settleStallMs,String(9089+12000+5000+15000+25325));assert.equal(d.settleMaxGapMs,'25325');assert.equal(g.resumed,5,'every hitch pause resumed')
})

test('ikebukuro-exit-14 (p57): cause "frozen", 3 stalls hold 98 % of the window; not hitches between normal frames',async()=>{
  const {d,ms,frames}=await replay(ikebukuro)
  assert.equal(ms,60443);assert.equal(d.settled,'timeout');assert.equal(d.settleCause,'frozen')
  assert.deepEqual([d.settleFrames,d.settleSlowFrames,d.settleHitches,d.settleCalmFrames,d.settleMedianMs,d.settlePending],['7','3','3','0','282','none'])
  assert.equal(frames,7,'7 page frames fired in the window')
  assert.equal(d.settleStallPct,'98');assert.equal(d.settleStallMs,'59441')
  assert.equal(d.settledReason,'timeout: page frozen most of the window: 3 stalls over 2 s took 59.4 s of 60.4 s (98 %, longest 21.4 s); only 7 frames drawn, median gap 0.3 s (at that median the page would have drawn about 214); no long-frame timing in this browser')
})

test('one sample per page frame: data-settle-frames equals the rAF frames that fired in the window, whatever the gaps',async()=>{
  // Mixed: bursts of 16 ms frames between 2.5 s and 20 s stalls, a 4 s stall last. The runner awaits nothing but rAF.
  const gaps=[];for(let k=0;k<6;k++){for(let i=0;i<40;i++)gaps.push(16);gaps.push(k%2?20000:2500)}
  const {d,frames}=await replay(gaps,{limit:QA_SETTLE.seconds+30})
  assert.equal(Number(d.settleFrames),frames)
})

test('hitches between normal frames under 80 % of the window: cause "hitches"; at 80 % or more: "frozen"',()=>{
  // 2.1 s stall, then 2.9 s of 0.1 s frames, over and over: 42 % stall.
  const m=new SettleMeter(0);let t=0
  while(!m.how){t+=2100;m.frame(t);for(let i=0;i<29&&!m.how;i++){t+=100;m.frame(t)}}
  assert.equal(m.how,'timeout');assert.equal(m.cause,'hitches');assert.ok(m.stallShare>.4&&m.stallShare<.45,String(m.stallShare))
  // 10 s stalls with 0.5 s of frames between: 95 %.
  const f=new SettleMeter(0);t=0
  while(!f.how){t+=10000;f.frame(t);for(let i=0;i<2&&!f.how;i++){t+=250;f.frame(t)}}
  assert.equal(f.cause,'frozen');assert.match(f.reason,/^timeout: page frozen most of the window: /)
  // The median exactly at the hitch limit (2 s gaps are calm, 2.1 s ones are hitches): "slow" wins, before frozen.
  const s=new SettleMeter(0);t=0
  for(let i=0;!s.how;i++)s.frame(t+=i%2?2000:2100)
  assert.equal(s.cause,'slow')
})

/** A fake Chromium long-animation-frame timing (PerformanceObserver with takeRecords). */
function fakeLongFrames(){
  const recorded=[];const was=globalThis.PerformanceObserver
  class PO{static supportedEntryTypes=['long-animation-frame','longtask'];constructor(cb){this.cb=cb}observe(){}takeRecords(){return recorded.splice(0)}disconnect(){}}
  globalThis.PerformanceObserver=PO
  return {add:(startTime,duration,scripts)=>recorded.push({entryType:'long-animation-frame',startTime,duration,scripts}),restore:()=>{globalThis.PerformanceObserver=was}}
}

test('with long-frame timing: busy main thread names the longest frame and its script',async()=>{
  const lf=fakeLongFrames()
  try{
    // Each stall is a long animation frame spent in Game.frame (the area render), as a shader compile would be.
    const {d}=await replay(ikebukuro,{each:(i)=>{if(ikebukuro[i]>2000)lf.add(clock,ikebukuro[i],[{duration:ikebukuro[i]-40,invoker:'FrameRequestCallback',sourceURL:'http://localhost:5173/src/game.ts?t=1'}])}})
    assert.equal(d.settleCause,'frozen');assert.equal(d.settleBusyMs,'59441')
    assert.match(d.settledReason,/; main thread busy 59\.4 s of 60\.4 s \(longest 21\.4 s: FrameRequestCallback · game\.ts 21\.4 s\)$/)
  }finally{lf.restore()}
})

test('with long-frame timing: an idle main thread during the stalls says the browser drew few frames',async()=>{
  const lf=fakeLongFrames()
  try{
    const {d}=await replay(ikebukuro,{each:(i)=>{if(i===1)lf.add(clock,300,[])}})
    assert.equal(d.settleBusyMs,'300')
    assert.match(d.settledReason,/; main thread busy only 0\.3 s of 60\.4 s \(longest 0\.3 s: style, layout, paint or a GPU wait \(no script took most of it\)\): the browser drew few frames while the page was idle/)
  }finally{lf.restore()}
})

test('the area\'s exit streets fetched ahead are a pending load: calm counts only once they are in',async()=>{
  const world={inArea:true,complexes:{settled:true},area:{view:{propsDrawn:true},notice:'',streetsLoading:2},streetState:'idle'}
  const {d,ms}=await replay([],{world,each:(i,t)=>{if(t>=4000)world.area.streetsLoading=1;if(t>=8000)world.area.streetsLoading=0}})
  assert.equal(d.settled,'settled');assert.ok(ms>=11000&&ms<11200,ms+' ms (3 s of calm after the last street came in at 8 s)')
  world.area.streetsLoading=1
  const r=await replay([],{world,limit:3})
  assert.equal(r.d.settlePending,'exit-streets')
})

test('StationArea counts the exit streets in flight, and back to 0 when each comes in or fails',async()=>{
  const {readFileSync}=await import('node:fs')
  const src=readFileSync(new URL('../src/station-access/area/control.ts',import.meta.url),'utf8')
  assert.match(src,/this\.streetsLoading\+\+\s*\n\s*p=this\.host\.street\(e\)\.finally\(\(\)=>\{this\.streetsLoading--\}\)/)
})
