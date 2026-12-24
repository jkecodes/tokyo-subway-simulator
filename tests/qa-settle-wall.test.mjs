import test from 'node:test'
import assert from 'node:assert/strict'

// DEV-ONLY QA spawn runner (src/dev/qa-runner.ts, src/dev/qa-settle.ts), p57 / issue #14: real-time QA under
// SwiftShader ended data-settled=timeout on ginza-gate-props (one hitch in the window, t-settled 43 s) and
// ikebukuro-exit-14 (35 frames in 87 s of walking, t-settled 50.5 s). The p56 rule needed 90 calm frames in a row within
// 30 s, i.e. a sustained 3 fps. Now calm is measured in wall time too, loads in flight hold it, and the tag says why it
// ended (data-settled-reason, data-settle-*). The clock here runs like a real browser's (one performance.now() clock,
// the game's own frame loop beside the runner with its 2 s hitch pause and the dev hook). No browser runs; no pixels.
const elements=new Map()
globalThis.document??={}
document.createElement=()=>({dataset:{},style:{},setAttribute(){},textContent:''})
document.getElementById=id=>elements.get(id)??null
document.body={append(el){elements.set(el.id,el)}}
console.info=()=>{}
let clock=1000,queue=[]
Object.defineProperty(performance,'now',{value:()=>clock,configurable:true,writable:true})
globalThis.requestAnimationFrame=cb=>{queue.push(cb);return queue.length}
const flush=()=>new Promise(r=>setImmediate(r))
async function frame(ms){clock+=ms;const cbs=queue;queue=[];for(const cb of cbs){cb(clock);await flush()}}
const {runQaSpawn,QA_SETTLE}=await import('../src/dev/qa-runner.ts')
const {SettleMeter}=await import('../src/dev/qa-settle.ts')
const spawn={id:'settle-wall',title:'',shows:'',entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},steps:[]}

/** Game.frame's dt check, its hitch pause, the dev hook (the runner's hitch guard), resume, the player's pause. */
function makeGame(world={inArea:false}){
  const g={stage:'on',hitchPaused:false,last:clock,qaHitch:undefined,resumed:0,
    loop(t){requestAnimationFrame(t=>g.loop(t));const dt=(t-g.last)/1000;g.last=Math.max(t,g.last);if(g.stage!=='on')return
      if(dt>2){g.stage='pause';g.hitchPaused=true;g.qaHitch?.();return}},
    resume(){g.hitchPaused=false;g.stage='on';g.last=clock;g.resumed++},
    playerPause(){g.hitchPaused=false;g.stage='pause'}}
  g.host={world,alive:()=>true,running:()=>g.stage==='on',view(){},
    resumeAfterHitch:()=>{if(g.stage!=='pause'||!g.hitchPaused)return false;g.resume();return true},onHitch:l=>{g.qaHitch=l}}
  return g
}
const tag=()=>elements.get('qa-spawn-tag').dataset
/** Run a spawn with no steps (ready at once, so only the settle window runs) under frames whose gap (ms) `gap(t)` gives
 * for t ms after ready; `each(t)` runs before every frame. Ends when the window ends (or at `limit` s of clock). */
async function settle(gap,{world,each,limit=QA_SETTLE.seconds+40}={}){
  elements.clear();queue=[]
  const g=makeGame(world);requestAnimationFrame(t=>g.loop(t))
  let done=false
  const p=runQaSpawn(spawn,g.host).then(()=>{done=true})
  await flush()
  const start=clock
  while(!done&&clock<start+limit*1000){each?.(clock-start,g);await frame(gap(clock-start))}
  if(done)await p // else the window is still open at `limit` (its frames are dropped with the queue by the next run)
  return {g,ms:clock-start,d:tag()}
}

test('60 fps: settled by the frame count, as before (about 1.5 s)',async()=>{
  const {ms,d}=await settle(()=>17)
  assert.equal(d.settled,'settled');assert.ok(ms<=17*(QA_SETTLE.frames+2),ms+' ms')
  assert.match(d.settledReason,/^calm: 90 frames over 1\.5 s, no hitch, nothing loading$/)
  assert.equal(d.settleHitches,'0');assert.equal(d.settlePending,'none');assert.equal(d.settleHitchAgeMs,'none')
})

test('2 fps (SwiftShader-like): settled after 3 s of calm wall time; the p56 rule needed 45 s and timed out at 30 s',async()=>{
  const {ms,d}=await settle(()=>500)
  assert.equal(d.settled,'settled');assert.equal(ms,3000)
  assert.equal(d.settledReason,'calm: 6 frames over 3.0 s, no hitch, nothing loading')
  assert.ok(QA_SETTLE.frames*500>30000,'90 frames at 2 fps outlast the old 30 s window')
})

test('1 fps with 2.5 s hitches early on: settled 3 s after the last hitch; every hitch pause resumed',async()=>{
  // Stalls at 1, 4.5 and 8 s after ready (shader compiles of a scene seen the first time, a harness screenshot).
  const stalls=[1000,4500,8000]
  const {g,ms,d}=await settle(t=>{if(stalls.length&&t>=stalls[0]){stalls.shift();return 2500}return 1000})
  assert.equal(d.settled,'settled');assert.equal(g.stage,'on');assert.equal(g.resumed,3,'the guard resumed each hitch pause')
  assert.equal(d.settleHitches,'3');assert.equal(d.hitches,'3')
  assert.match(d.settledReason,/^calm: 3 frames over 3\.0 s/)
  assert.equal(ms,8000+2500+3000,'3 frames of 1 s after the frame that ended the last stall')
})

test('hitches that never stop: timeout after the window, and the reason names the last hitch and the calm run',async()=>{
  // p58: every 5 s of clock a 2.1 s stall, then frames of 0.1 s: 2.9 s of calm, never 3 s (and never 90 frames). The
  // stalls are about 42 % of the window (under QA_SETTLE.frozen), the median 0.1 s: cause "hitches".
  const {g,ms,d}=await settle(t=>(t%5000)<100?2100:100)
  assert.equal(d.settled,'timeout');assert.ok(ms>=QA_SETTLE.seconds*1000&&ms<QA_SETTLE.seconds*1000+2200,ms+' ms')
  assert.equal(d.settleCause,'hitches')
  assert.match(d.settledReason,/^timeout: hitches keep coming back between normal frames: last hitch \d+\.\d s ago, \d+ hitches in 6\d\.\d s \(stalls 4\d % of the window, median gap 0\.1 s\); only \d+ calm frames over \d\.\d s \(needs 90, or 3 over 3 s\); no long-frame timing in this browser$/)
  assert.ok(Number(d.settleHitches)>=11);assert.notEqual(d.settleHitchAgeMs,'none');assert.equal(g.stage,'on')
})

test('every frame over 2 s (0.4 fps): timeout, and the reason says the environment is too slow to be representative',async()=>{
  const {d}=await settle(()=>2500)
  assert.equal(d.settled,'timeout');assert.equal(d.settleCause,'slow')
  assert.match(d.settledReason,/^timeout: environment too slow to be representative: median frame gap 2\.5 s ≥ 2 s \((\d+) of \1 frames over 2 s, \1 frames in 6\d\.\d s\); no long-frame timing in this browser$/)
  assert.equal(d.settleMedianMs,'2500');assert.equal(d.settleCalmFrames,'0');assert.equal(d.settleFrames,d.settleSlowFrames)
  assert.equal(d.settleStallPct,'100')
})

/** A free-walk station area as the runner reads it: the complex settled, the prop models drawn, an exit street loading. */
const area=(props=false,notice='')=>({inArea:true,complexes:{settled:true},area:{view:{propsDrawn:props},notice},streetState:'idle'})

test('a load that never finishes: timeout "waiting for props" with how long it has waited, at 60 fps',async()=>{
  const {d}=await settle(()=>17,{world:area(false)})
  assert.equal(d.settled,'timeout');assert.match(d.settledReason,/^timeout: waiting for props \(6\d\.\d s of 6\d\.\d s\)$/)
  assert.equal(d.settlePending,'props');assert.ok(Number(d.settlePendingMs)>=(QA_SETTLE.seconds-1)*1000)
})

test('props drawn and the street loaded part-way: calm counts only from then',async()=>{
  const world=area(false,'loading')
  const {ms,d}=await settle(()=>500,{world,each:t=>{if(t>=4000)world.area.view.propsDrawn=true;if(t>=6000)world.area.notice=''}})
  assert.equal(d.settled,'settled');assert.equal(ms,9000,'3 s of calm after the street came in at 6 s')
  assert.equal(d.settlePending,'none')
  world.complexes.settled=false;world.area.notice=''
  const r=await settle(()=>17,{world,limit:5})
  assert.equal(r.d.settled,undefined,'still waiting on the complex at 5 s');assert.equal(r.d.settlePending,'complex')
})

test('the player\'s pause and a hidden tab end the window with their own reasons',async()=>{
  let r=await settle(()=>17,{each:(t,g)=>{if(t>=100&&g.stage==='on'&&!g.hitchPaused&&g.resumed===0&&!g.played){g.played=true;g.playerPause()}}})
  assert.equal(r.d.settled,'paused');assert.equal(r.d.settledReason,'paused: player');assert.equal(r.d.pause,'not-hitch')
  r=await settle(()=>17,{each:(t,g)=>{if(t>=100&&!g.hid){g.hid=true;document.hidden=true;g.playerPause()}}})
  delete document.hidden
  assert.equal(r.d.settled,'paused');assert.equal(r.d.settledReason,'paused: tab-hidden');assert.equal(r.d.pause,'tab-hidden')
})

test('SettleMeter alone: the rule in numbers',()=>{
  const m=new SettleMeter(0)
  assert.equal(m.frame(1000),undefined);assert.equal(m.frame(2000),undefined);assert.equal(m.frame(3000),'settled')
  const h=new SettleMeter(0);h.frame(1000);h.frame(2000,{hitch:true});h.frame(3000);h.frame(4000)
  assert.equal(h.how,undefined,'a resumed hitch pause restarts the calm span');assert.equal(h.frame(5000),'settled')
  const p=new SettleMeter(0);for(let t=17;t<QA_SETTLE.seconds*1000;t+=17)assert.equal(p.frame(t,{pending:['street']}),undefined)
  assert.equal(p.frame(QA_SETTLE.seconds*1000,{pending:['street']}),'timeout');assert.match(p.reason,/^timeout: waiting for street/)
  // A frame of exactly the hitch limit is still calm (Game.frame pauses only over 2 s).
  const e=new SettleMeter(0);e.frame(2000);e.frame(4000);assert.equal(e.frame(6000),'settled')
})

test('the settle judge is dev-only: imported only by the runner, which Game imports under import.meta.env.DEV',async()=>{
  const {readFileSync,readdirSync}=await import('node:fs')
  const files=(dir)=>readdirSync(new URL(dir,import.meta.url),{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(dir+e.name+'/'):e.name.endsWith('.ts')?[dir+e.name]:[])
  const users=files('../src/').filter(f=>/qa-settle/.test(readFileSync(new URL(f,import.meta.url),'utf8'))&&!f.endsWith('qa-settle.ts'))
  assert.deepEqual(users,['../src/dev/qa-runner.ts'])
})
