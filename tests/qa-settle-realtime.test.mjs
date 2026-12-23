import test from 'node:test'
import assert from 'node:assert/strict'

// DEV-ONLY QA spawn runner (src/dev/qa-runner.ts), p56: real-time browser QA on busta-2f (SwiftShader, 57.5 fps once
// running) ended data-settled=timeout with the game paused. Here the clock runs like a real browser's: steady 17 ms
// frames on one performance.now() clock, the game's own frame loop beside the runner (Game.frame: a frame over 2 s
// makes its hitch pause and tells the runner's guard), and stalls of 2.5 s where SwiftShader compiles a scene's
// shaders or a harness takes a screenshot. Under the p53 rule (10 s window, no guard) the stalls of the first 11 s
// kept restarting the 90-frame count until the window closed (timeout), and a later stall left the hitch pause up
// with nothing to resume it. No browser runs here; no pixels are claimed.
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
/** One browser frame `ms` after the last: every callback registered for it runs in order, each followed by its microtasks. */
async function frame(ms){clock+=ms;const cbs=queue;queue=[];for(const cb of cbs){cb(clock);await flush()}}
const {runQaSpawn,QA_SETTLE}=await import('../src/dev/qa-runner.ts')
const spawn={id:'settle-realtime',title:'',shows:'',entry:{kind:'commerce',line:'J',stop:'J17',site:'takashimaya-deck'},steps:[]}

/** Game as it keeps its stage: Game.frame's dt check, its hitch pause and the dev hook, resume, the player's pause. */
function makeGame(){
  const g={stage:'on',hitchPaused:false,last:clock,qaHitch:undefined,resumed:0,
    loop(t){requestAnimationFrame(t=>g.loop(t));const dt=(t-g.last)/1000;g.last=Math.max(t,g.last);if(g.stage!=='on')return
      if(dt>2){g.stage='pause';g.hitchPaused=true;g.qaHitch?.();return}},
    resume(){g.hitchPaused=false;g.stage='on';g.last=clock;g.resumed++},
    playerPause(){g.hitchPaused=false;g.stage='pause'}}
  g.host={world:{inArea:false},alive:()=>true,running:()=>g.stage==='on',view(){},
    resumeAfterHitch:()=>{if(g.stage!=='pause'||!g.hitchPaused)return false;g.resume();return true},onHitch:l=>{g.qaHitch=l}}
  return g
}
/** Frames for `seconds` of the clock: 17 ms each, with a 2.5 s stall at each time (s after start) in `stalls`. */
async function run(seconds,stalls=[],at=clock){
  const left=[...stalls].sort((a,b)=>a-b)
  while(clock<at+seconds*1000){
    if(left.length&&clock>=at+left[0]*1000){left.shift();await frame(2500)}else await frame(17)
  }
}
const tag=()=>elements.get('qa-spawn-tag').dataset

for(const gameFirst of [true,false])
  test(`real-time frames with shader-compile stalls after ready end 'settled' and leave no hitch pause (${gameFirst?'game':'runner'} frame first)`,async()=>{
    elements.clear();queue=[]
    const g=makeGame();let done=false,ok
    if(gameFirst)requestAnimationFrame(t=>g.loop(t))
    const p=runQaSpawn(spawn,g.host).then(r=>{ok=r;done=true})
    await flush()
    if(!gameFirst)requestAnimationFrame(t=>g.loop(t))
    const start=clock
    // A 2.5 s stall, then 1 s of frames (59, short of 90), four times over the first 13.5 s: under the p53 rule the
    // window closed at 10 s without 90 calm frames in a row (timeout).
    const stalls=[.5,4,7.5,11]
    await run(18,stalls,start)
    assert.ok(done,'the settle window ended');await p;assert.equal(ok,true)
    assert.equal(tag().state,'ready');assert.equal(tag().settled,'settled')
    assert.equal(g.stage,'on','the game runs');assert.equal(g.resumed,stalls.length,'every hitch pause resumed')
    // A stall well after `settled` (a screenshot 40 s later): the guard resumes it at once, before the next frame.
    await run(40,[30],clock)
    assert.equal(g.stage,'on','no pause layer over a later screenshot');assert.equal(g.resumed,stalls.length+1)
    assert.equal(tag().hitches,String(stalls.length+1))
  })

test('steady 17 ms frames: settled after 90 frames (about 1.5 s of clock), well inside the window',async()=>{
  elements.clear();queue=[]
  const g=makeGame();requestAnimationFrame(t=>g.loop(t))
  const start=clock;let done=false
  const p=runQaSpawn(spawn,g.host).then(()=>{done=true})
  while(!done&&clock<start+QA_SETTLE.seconds*1000)await frame(17)
  await p
  assert.equal(tag().settled,'settled');assert.ok(clock-start<=17*(QA_SETTLE.frames+3),`${clock-start} ms`);assert.equal(g.resumed,0)
})

test('the guard never resumes the player\'s pause, and ends after QA_SETTLE.guard s (a stall then is a real pause)',async()=>{
  elements.clear();queue=[]
  const g=makeGame();requestAnimationFrame(t=>g.loop(t))
  const start=clock;let done=false
  const p=runQaSpawn(spawn,g.host).then(()=>{done=true})
  while(!done)await frame(17)
  await p;assert.equal(tag().settled,'settled')
  // The player pauses (Esc), a stall comes: Game.frame makes no hitch pause while paused, and nothing resumes Esc.
  g.playerPause();await run(10,[3],clock)
  assert.equal(g.stage,'pause');assert.equal(g.hitchPaused,false);assert.equal(g.resumed,0)
  g.resume();g.resumed=0
  // Past the guard: the hitch pause stays (Game's own rule for a long suspension).
  const end=start+QA_SETTLE.guard*1000
  await run((end-clock)/1000+20,[(end-clock)/1000+5],clock)
  assert.equal(g.stage,'pause');assert.equal(g.hitchPaused,true);assert.equal(g.resumed,0)
  assert.equal(g.qaHitch,undefined,'the guard took itself off')
})

test('a hidden tab (main.ts pauses on visibilitychange) is a real pause: settle ends paused and says why',async()=>{
  elements.clear();queue=[]
  const g=makeGame();requestAnimationFrame(t=>g.loop(t))
  let done=false
  const p=runQaSpawn(spawn,g.host).then(()=>{done=true})
  for(let i=0;i<5;i++)await frame(17)
  document.hidden=true;g.playerPause() // Game.autoPause from visibilitychange: not a hitch pause
  while(!done)await frame(17)
  await p;delete document.hidden
  assert.equal(tag().settled,'paused');assert.equal(tag().pause,'tab-hidden');assert.equal(g.stage,'pause')
})

test('the game\'s side of the guard is dev-only: Game.frame calls the hook only after its own hitch pause',async()=>{
  const {readFileSync}=await import('node:fs')
  const game=readFileSync(new URL('../src/game.ts',import.meta.url),'utf8')
  assert.match(game,/if\(dt>2\)\{this\.autoPause\(\);this\.hitchPaused=true;this\.qaHitch\?\.\(\);return\}/)
  assert.equal((game.match(/onHitch:l=>\{this\.qaHitch=l\}/g)??[]).length,2,'set only by the two dev-only runner hosts')
  for(const m of game.matchAll(/onHitch:l=>/g)){
    const before=game.slice(0,m.index),dev=before.lastIndexOf('if(import.meta.env.DEV){')
    assert.ok(dev>0&&before.slice(dev).split('{').length>before.slice(dev).split('}').length,'inside an import.meta.env.DEV block')
  }
})
