import {followFares,checkFares} from '../commerce/fare-probe.mjs'
/** Public map picker -> production ride -> both gated walking transfers -> wait and board.
 * Deterministic ordinary keyframes avoid missing an open door during software GPU compilation.
 * Sampling reads the game graph to steer, never sets player/door/train/gate positions. */
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
const orig=process.argv.includes('--reverse')?'H06':'G07',dest=orig==='G07'?'H06':'G07',dir=orig==='G07'?1:-1
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const page=await browser.newPage({viewport:{width:680,height:480},locale:'en-US'}),errors=[]
 await followFares(page);page.setDefaultTimeout(160000);page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)})
 page.on('crash',()=>console.log('page crash'));page.on('requestfailed',r=>{if(!r.url().includes('/api/'))console.warn('request failed',r.url(),r.failure()?.errorText)})
 await page.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
 await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 await page.route(/\/src\/game\.ts(\?|$)/,async r=>{const response=await r.fetch();await r.fulfill({response,body:await response.text()+`
  const begin=Game.prototype.begin;Game.prototype.begin=function(){const game=this,native=this.frame;window.__ride=this;this.frame=()=>{};begin.call(this)
   window.tick=secs=>{const render=game.world.render,raf=requestAnimationFrame;try{game.world.render=()=>{};window.requestAnimationFrame=()=>0;let remaining=secs;while(remaining>1e-9){const t=Math.min(1/15,remaining);native(game.last+1000*t);remaining-=t}}finally{game.world.render=render;window.requestAnimationFrame=raf}}}
 `})})
 await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5287)+'/',{waitUntil:'domcontentloaded'})
 await page.locator('[data-do=search]:visible').first().click();await page.locator('#query').fill(orig);await page.locator('#matches button[data-board-stop]').first().click()
 console.log('map opened',orig);const map=page.locator('[data-tora-map]');await map.locator('summary').click();assert.match(await map.innerText(),/450/);assert.match(await map.innerText(),/B2/);const peer=page.locator('#modal button[data-walk=exit-gates]');assert.equal(await peer.count(),1)
 await peer.click();assert(await page.locator('#modal button[data-board-line='+dest[0]+']').isVisible());await page.locator('#modal button[data-walk=exit-gates]').click()
 await page.locator('#modal button[data-board-line='+orig[0]+']').click();await page.locator('#modal button[data-board-route='+orig[0]+'][data-board-dir="1"][data-board-service=local]').click();await page.locator('[data-do=ride]:visible').first().click()
 console.log('ride selected',orig);await page.waitForFunction(()=>window.__ride?.stage==='on',null,{timeout:240000});console.log('initial ride',orig)
 const tick=n=>page.evaluate(v=>window.tick(v),n),key=n=>page.keyboard.press(n)
 const move=async(k,d)=>{if(d<.001)return;await page.keyboard.down(k);await tick(d/2.35);await page.keyboard.up(k)}
 const snap=()=>page.evaluate(()=>{const {sim:s,world:k}=window.__ride,w=k.walker,t=k.toranomon?.walk,st=k.footStation??s.current
 const near=st.side*(st.edge+.21),doors=[];if(w){for(let i=0;i<k.train.cars.length;i++)for(const p of k.train.doorPositions(i)){const d=st.d+k.course.halfTrain-k.train.length*(i+.5)-p;if(d>w.apron.minD+.1&&d<w.apron.maxD-.1)doors.push(d)}}
 return {mode:k.mode,side:st.side,near,d:w?.d,x:w?.x,aim:doors.sort((a,b)=>Math.abs(a-w.d)-Math.abs(b-w.d))[0],delta:k.toraOffset,t:t&&{d:t.d,b:t.branch,s:t.offset,paid:t.paid,reader:t.reader,near:t.nearby,platform:t.platform},at:st.stop.code,up:w?.upper,paid:w?.paid,phase:s.phase,doors:s.doors,run:k.timedRun?.id??null,dep:k.timedRun?.dep,upcoming:k.upcoming&&{id:k.upcoming.id,arr:k.upcoming.arr},now:k.clockNow}})
 const cap=async(name)=>{if(!process.env.CAPTURE_DIR)return;await mkdir(process.env.CAPTURE_DIR,{recursive:true});const raw=await page.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());return k.canvas.toDataURL('image/png').split(',')[1]});await writeFile(process.env.CAPTURE_DIR+'/'+orig+'-'+name+'.png',Buffer.from(raw,'base64'))}
 const walkTo=async target=>{const s=await snap();await move((target-s.t.d)*dir>=0?'KeyW':'KeyS',Math.abs(target-s.t.d))}
 let s=await snap();assert.equal(s.at,orig);const toward=s.side>0?'KeyD':'KeyA',wrong=s.side>0?'KeyA':'KeyD'
 await move(wrong,1);assert.equal((await snap()).mode,'passenger')
 await move(toward,5.3);s=await snap();assert.equal(s.mode,'platform');await cap('origin-platform')
 await move(s.delta>=0?'KeyW':'KeyS',Math.abs(s.delta));assert(Math.abs((await snap()).delta)<.1,'reach transfer entrance on platform')
 await key('KeyF');await tick(.1);s=await snap();assert.equal(s.t.platform,orig);assert(s.t.paid)
 await move('KeyW',34);s=await snap();assert(s.t.paid&&s.t.reader);await cap('origin-gate')
 await key('KeyX');await move('KeyW',7);assert(!(await snap()).t.paid)
 await key('KeyG');assert.equal((await snap()).mode,'platform')
 for(const [b,d] of (dir===1?[['business',279],['atrium',455]]:[['atrium',455],['business',279]])){
   await walkTo(d);await key('KeyF');s=await snap();assert.equal(s.t.b,b)
   await move('KeyW',28);s=await snap();assert(s.t.s>=15);await cap(b);await key('KeyF');assert.equal((await snap()).t.b,b)
   await move('KeyS',28);await key('KeyF');assert.equal((await snap()).t.b,undefined)
 }
 await move('KeyW',600);s=await snap();assert(!s.t.paid&&s.t.reader);await cap('destination-gate')
 await key('KeyX');await move('KeyW',32);await tick(.1);s=await snap();assert.equal(s.t.platform,dest);assert(s.t.paid)
 await page.selectOption('[name=tora-direction]',dir===1?'1':'-1');await key('KeyF');await page.waitForFunction(to=>window.__ride?.stage==='on'&&window.__ride.world.footStation?.stop.code===to,dest,{timeout:240000})
 await tick(.2);s=await snap();console.log('destination platform',s);assert(s.paid&&!s.up&&!s.t);assert.equal(s.mode,'platform')
 // A real timetable may already have a train at the destination. Let a berthed train
 // leave without boarding before testing the next service; never assume it must be absent.
 if(s.run){await tick(Math.max(0,s.dep+30-s.now));s=await snap();assert.equal(s.mode,'platform');assert.equal(s.run,null)}
 // Stand at a real berth door; closed, approaching, and wrong-side cars must remain inaccessible.
 await move(s.x<s.near?'KeyD':'KeyA',Math.abs(s.near-s.x));s=await snap();await move(s.aim>s.d?'KeyW':'KeyS',Math.abs(s.aim-s.d));await key('KeyG');assert.equal((await snap()).mode,'platform')
 s=await snap();assert(s.upcoming,'next scheduled train');const run=s.upcoming
 await key('KeyJ');await tick(.1);s=await snap();assert.equal(s.run,run.id);await key('KeyG');assert.equal((await snap()).mode,'platform')
 await tick(Math.max(0,run.arr-s.now)+2.5);s=await snap();assert.equal(s.doors,1);assert.equal(s.phase,'open');assert.equal(s.run,run.id)
 await move(s.side>0?'KeyA':'KeyD',1);s=await snap();assert.equal(s.mode,'passenger');await cap('reboarded');assert.deepEqual(errors,[]);console.log('PASS',orig,'→',dest,'two taps; both side branches, map, next train',run.id)
 await checkFares(page,[orig,dest].map((e,i)=>[!!i,e[0],e==='G07'?'虎ノ門':'虎ノ門ヒルズ']))
}finally{await browser.close()}
