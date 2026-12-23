import test from 'node:test'
import assert from 'node:assert/strict'

// DEV-ONLY QA spawn runner (src/dev/qa-runner.ts), p53: after a spawn prints `ready`, the game's own >2 s hitch
// auto-pause (Game.frame) often came up on the next frame, over the screenshot QA takes, because the runner had stopped
// and nothing resumed it (Gemini QA: ikebukuro-exit-14, shinagawa-*, ginza-*). The runner now keeps resuming only that
// pause for a short settle window; the player's own pause is left as it is. A spawn with no steps is ready at once, so
// only the settle window runs here (the full spawns: tests/qa-spawn-run.test.mjs). No pixels are claimed.
const elements=new Map()
globalThis.document??={}
document.createElement=()=>({dataset:{},style:{},setAttribute(){},textContent:''})
document.getElementById=id=>elements.get(id)??null
document.body={append(el){elements.set(el.id,el)}}
let frames=0,onFrame=()=>{}
globalThis.requestAnimationFrame=cb=>setTimeout(()=>{frames++;onFrame(frames);cb(performance.now())},0)
console.info=()=>{}
const {runQaSpawn,QA_SETTLE}=await import('../src/dev/qa-runner.ts')
const spawn={id:'settle-test',title:'',shows:'',entry:{kind:'ride',line:'G',stop:'G09',dir:1},steps:[]}
const world={inArea:false,complexTrip:undefined,shibuya:undefined}

/** The game's stage as Game keeps it: 'on', the hitch pause (Game.frame's autoPause) or the player's pause (Esc). */
async function run(script){
  elements.clear();frames=0
  let stage='on',resumed=0
  const game={hitch(){if(stage==='on')stage='hitch'},player(){stage='player'},get stage(){return stage}}
  onFrame=f=>script(f,game)
  const ok=await runQaSpawn(spawn,{world,alive:()=>true,running:()=>stage==='on',view(){},
    resumeAfterHitch:()=>{if(stage!=='hitch')return false;stage='on';resumed++;return true}})
  const tag=elements.get('qa-spawn-tag')
  return {ok,resumed,stage,state:tag.dataset.state,settled:tag.dataset.settled,frames}
}

test('a hitch pause in the frames right after ready is resumed, and the settle window ends once frames run calmly',async()=>{
  const r=await run((f,g)=>{if(f===1||f===5)g.hitch()})
  assert.ok(r.ok);assert.equal(r.state,'ready')
  assert.equal(r.resumed,2,'both hitch pauses after ready resumed');assert.equal(r.stage,'on','the game runs')
  assert.equal(r.settled,'settled');assert.ok(r.frames>=5+QA_SETTLE.minFrames,'calm frames ran after the last hitch')
})

test('the player\'s own pause after ready is never resumed: the window ends and the pause stays',async()=>{
  const r=await run((f,g)=>{if(f===3)g.player()})
  assert.ok(r.ok);assert.equal(r.state,'ready')
  assert.equal(r.resumed,0);assert.equal(r.stage,'player','still paused by the player');assert.equal(r.settled,'paused')
  assert.ok(r.frames<10,'stopped at the pause, not run on for the window')
})

test('without hitches the window is a short run of frames; without the hook a pause is left alone',async()=>{
  const r=await run(()=>{})
  assert.equal(r.settled,'settled');assert.ok(r.frames>=QA_SETTLE.minFrames&&r.frames<=QA_SETTLE.frames,`settled in ${r.frames} calm frames`)
  elements.clear();frames=0
  let stage='on'
  onFrame=f=>{if(f===2)stage='hitch'}
  const ok=await runQaSpawn(spawn,{world,alive:()=>true,running:()=>stage==='on',view(){}})
  assert.ok(ok);assert.equal(stage,'hitch','no resumeAfterHitch hook: nothing resumed');assert.equal(elements.get('qa-spawn-tag').dataset.settled,'paused')
})

test('the window is dev-only code: the production entry never reaches it',async()=>{
  const {readFileSync}=await import('node:fs')
  const game=readFileSync(new URL('../src/game.ts',import.meta.url),'utf8')
  assert.match(game,/if\(import\.meta\.env\.DEV\)\{\s*const \{runQaSpawn\}=await import\('\.\/dev\/qa-runner\.ts'\)/,'Game.qaSpawn imports the runner only under import.meta.env.DEV')
  assert.match(game,/resumeAfterHitch:\(\)=>\{if\(this\.stage!=='pause'\|\|!this\.hitchPaused\)return false/,'the hook resumes only the hitch pause')
})

test('slow SwiftShader frame rates (~5 FPS) settle cleanly via calm wall-time without timing out',async()=>{
  const origRaf=globalThis.requestAnimationFrame,origNow=performance.now.bind(performance)
  let fakeNow=1000
  performance.now=()=>fakeNow
  globalThis.requestAnimationFrame=cb=>setTimeout(()=>{frames++;fakeNow+=220;onFrame(frames);cb(fakeNow)},0)
  try{
    const r=await run((f,g)=>{if(f===1)g.hitch()})
    assert.ok(r.ok);assert.equal(r.resumed,1);assert.equal(r.stage,'on')
    assert.equal(r.settled,'settled','settled cleanly at ~4.5 FPS instead of timing out')
    assert.ok(r.frames>=QA_SETTLE.minFrames&&r.frames<QA_SETTLE.frames,`settled in ${r.frames} slow frames`)
  }finally{globalThis.requestAnimationFrame=origRaf;performance.now=origNow}
})
