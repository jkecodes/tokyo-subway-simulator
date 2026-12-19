import {followFares,checkFares} from '../commerce/fare-probe.mjs'
import {boardTestStation} from '../board-test-station.mjs'
// Actual map → Ride → Game.key/frame → RailWorld/WebGL. Use deterministic frame time in software
// Chromium so slow shader compilation cannot consume the 5-second starting dwell before input.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {basename,resolve} from 'node:path'
const [code,target]=process.argv.slice(2);const allowed=['AP:JK','JK:AP','JK:IK','IK:JK','IK:TM','TM:IK'];assert(allowed.includes(code+':'+target))
const rail=JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../../public/data/rail.json',import.meta.url),'utf8'))
const terminal=code==='IK'&&target==='TM'
const base='http://127.0.0.1:'+Number(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2','--js-flags=--max-old-space-size=640']})
try{
  const page=await browser.newPage({viewport:{width:640,height:400},locale:'en-US'}),errors=[]
  await followFares(page);page.setDefaultTimeout(120000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('503'))console.log('console',m.text().slice(0,150))})
  // Optional constrained CI: only reduce inherited material JPEG resolution. No station/corridor
  // geometry, input, fare logic, street artwork or application JavaScript is replaced.
  if(process.env.STREET_TEST_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.STREET_TEST_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{
    const resp=await r.fetch(),body=await resp.text()
    await r.fulfill({response:resp,body:body+`
    const __originalBegin=Game.prototype.begin
    Game.prototype.begin=function(){
      window.__ride=this;const tick=this.frame,game=this
      this.frame=()=>{} // tester owns frame cadence, not game state
      __originalBegin.call(this)
      window.__tick=(seconds)=>{
        const draw=game.world.render, raf=window.requestAnimationFrame;
        try{
          window.requestAnimationFrame=()=>0;game.world.render=()=>{}
          for(let i=0;i<Math.ceil(seconds*30);i++)tick(game.last+1000/30)
        } finally{game.world.render=draw;window.requestAnimationFrame=raf}
        draw.call(game.world,performance.now())
      }
    };`})
  })
  await page.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:17:00+09:00')})
  await page.goto(base+'/?photo=0',{waitUntil:'domcontentloaded'})
  const act=v=>page.locator('[data-do="'+v+'"]:visible').first().click()

  await page.waitForSelector('#card');await act('search');console.log('normal map search',code,target)
  const idx=rail[code].stops.findIndex(s=>s.name===(code==='AP'?'京急蒲田':'蒲田'))
  await boardTestStation(page,code,terminal?idx-1:idx,1);await act('ride')
  await page.waitForFunction(()=>window.__ride?.stage==='on',null,{timeout:300000})
  console.log('ride loaded',code,target);assert(await page.locator('#view').evaluate(el=>el.getContext('webgl2')?.drawingBufferWidth>0))
  const snap=()=>page.evaluate(()=>{const {sim:s,world:k}=window.__ride,w=k.walker,t=k.kamata?.walk
    return {mode:k.mode,phase:s.phase,side:s.current.side,zone:w?.positionName,d:w?.d,x:w?.x,face:k.kamataFace,remaining:k.kamataOffset,
      trip:t&&{distance:t.distance,length:t.length,paid:t.paid,readers:t.readers,need:t.liftReady,cabin:t.lifting},station:k.footStation?.stop.code}
  })
  const tick=s=>page.evaluate(n=>window.__tick(n),s)
  const move=async(code,s)=>{await page.keyboard.down(code);await tick(s);await page.keyboard.up(code)}
  const capture=async(name)=>{if(process.env.CAPTURE_DIR&&['arrival','street-midpoint','lift-moving','reader-0','reader-approach'].includes(name)){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.CAPTURE_DIR+'/'+code+'-'+target+'-'+name+'.png',timeout:150000})}}
  if(terminal){for(let i=0;i<36;i++){if((await snap()).phase==='end')break;await tick(10)}assert.equal((await snap()).phase,'end');assert.equal(await page.evaluate(()=>window.__ride.stage),'on','Ride passenger must walk out at terminal without finish overlay')}
  let w=await snap();console.log('on train',w);await move(w.side>0?'KeyD':'KeyA',2);w=await snap();assert.equal(w.zone,'platform',JSON.stringify(w))
  // Start at the existing transfer entrance, never within the stair footprint.
  // Walk on the trackside band of the paid platform, avoiding the generic station stairs.
  await move(w.remaining>0?'KeyW':'KeyS',Math.abs(w.remaining)/2.35);await tick(.1)
  w=await snap();assert(Math.abs(w.remaining)<2.1,JSON.stringify(w))
  await page.selectOption('[name=kamata-platform]',target);await tick(.15)
  if(code==='AP')await page.selectOption('[name=kamata-way]','lift')
  await page.click('[data-act=kamata-start]');await tick(.08)
  w=await snap();assert(w.trip);console.log('entered mapped route',w)
  const walkTo=async(target)=>{
    for(let step=0;step<4;step++){
      const t=(await snap()).trip;await move('KeyW',Math.max(.08,(target-t.distance)/2.35));const after=(await snap()).trip
      if(!after.need)return
      await capture('lift-call');await page.keyboard.press('KeyE');await tick(3);assert((await snap()).trip.cabin);await capture('lift-moving');await tick(3.5)
    }
    throw Error('Unexpected sequence of lift legs')
  }
  // Record the actual public street mid-walk, still outside both gates, not its station arrival.
  for(let i=0;i<w.trip.readers.length;i++){
    if(i===1&&[code,target].includes('AP')){const streetMid=await page.evaluate(()=>{const v=window.__ride.world.kamata.walk,i=v.pts.findIndex(n=>n.id==='s30');return v.metres[i]});await walkTo(streetMid);assert.equal((await snap()).trip.paid,false);await capture('street-midpoint')}
    const t=(await snap()).trip
    if(i===0&&process.env.CAPTURE_DIR){await walkTo(t.readers[i]-4);await capture('reader-approach')}
    await walkTo(t.readers[i]+2);w=await snap()
    assert(Math.abs(w.trip.distance-t.readers[i])<.07,'cannot cross untapped reader');assert.equal(w.trip.paid,i===0)
    await page.keyboard.press('KeyG');assert.equal((await snap()).mode,'platform')
    await capture('reader-'+i);await page.keyboard.press('KeyE');await move('KeyW',.9)
    assert.equal((await snap()).trip.paid,i!==0)
  }
  if(['AP', 'JK'].includes(code)&&['AP','JK'].includes(target)){const walk=await page.evaluate(()=>window.__ride.world.kamata.walk);assert(walk.pts.filter(p=>p.out).length>=59);assert(!walk.trip)}
  await walkTo((await snap()).trip.length+1)
  w=await snap();assert(w.trip.paid&&w.trip.length-w.trip.distance<.01)
  await page.keyboard.press('KeyF')
  await page.waitForFunction(target=>window.__ride?.stage==='on'&&window.__ride.world.kamataFace===target&&!window.__ride.world.kamata,target,{timeout:300000})
  w=await snap();assert.equal(w.zone,'platform');assert(Math.abs(w.remaining)<.5)
  // begin()'s first frame belongs to the deterministic driver. Actually paint the
  // new platform before capturing, instead of leaving the previous loading frame.
  await tick(.8);assert.equal((await snap()).zone,'platform');await capture('arrival')
  // No spawned-on-train transfer. Find and walk to a real berth while waiting on the new platform.
  const berth=await page.evaluate(()=>{const k=window.__ride.world,st=k.footStation,w=k.walker
    const ds=k.train.cars.flatMap((_,i)=>k.train.doorPositions(i).map(z=>st.d+k.course.halfTrain-(i+.5)*k.train.length-z)).filter(d=>d>w.apron.minD&&d<w.apron.maxD)
    return {side:st.side,x:st.side*(st.edge+.46),d:ds.reduce((a,b)=>Math.abs(a-w.d)<Math.abs(b-w.d)?a:b)}
  })
  if(Math.abs(w.x-berth.x)>.04)await move(w.x>berth.x?'KeyA':'KeyD',Math.abs(w.x-berth.x)/2.35)
  w=await snap();if(Math.abs(w.d-berth.d)>.04)await move(w.d>berth.d?'KeyS':'KeyW',Math.abs(w.d-berth.d)/2.35)
  assert.equal((await snap()).zone,'platform')
  await page.keyboard.press('KeyG');assert.equal((await snap()).mode,'platform','no boarding absent or closed train')
  let reached=false
  for(let attempt=0;attempt<3&&!reached;attempt++){
    await page.keyboard.press('KeyJ');await tick(.15)
    const q=await page.evaluate(()=>{const k=window.__ride.world,r=k.timedRun||k.upcoming;return r?{until:r.arr+2.1-k.clockNow,dep:r.dep-k.clockNow}:null})
    assert(q);if(q.until>0)await tick(q.until)
    w=await snap();if(w.phase==='open'){await move(berth.side>0?'KeyA':'KeyD',.7);reached=(await snap()).mode==='passenger'}
    console.log('reboard attempt',attempt,w.phase,reached);if(!reached)await tick(Math.max(1,q.dep-q.until+2))
  }
  assert(reached,'destination train must be physically boardable');assert.deepEqual(errors,[])
  console.log('PASS',code,'→',target,'walked real centerline, paid gates as required, waited on the new platform and boarded through an open doorway.')
 await checkFares(page,(['IK','TM'].includes(code)&&['IK','TM'].includes(target)?[]:[code,target].map((e,i)=>[!!i,e,e==='AP'?'京急蒲田':'蒲田'])))
}finally{await browser.close()}
