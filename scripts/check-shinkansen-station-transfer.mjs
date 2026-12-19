import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
// Real UI and real WebGL. Only the game clock/frame cadence is deterministic. No free coupons, scripted transfers or position writes.
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--renderer-process-limit=2']})
try{
 const p=await b.newPage({viewport:{width:850,height:510},locale:'en-US'}),errors=[]
 p.setDefaultTimeout(35000);p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true,light:'day'}));localStorage.setItem('ts:language:v1','en')})
 await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 await p.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
 const oldBegin=Game.prototype.begin;Game.prototype.begin=function(){const g=this,frame=g.frame;g.frame=()=>{};oldBegin.call(g);window.__ride=g;
 window.__step=(sec)=>{const raf=window.requestAnimationFrame,draw=g.world.render;try{window.requestAnimationFrame=()=>0;g.world.render=()=>{};for(let n=0;n<Math.ceil(sec*30);n++)frame(g.last+1000/30)}finally{window.requestAnimationFrame=raf;g.world.render=draw}}}`})})
 await p.goto('http://127.0.0.1:'+(process.env.PORT||5681)+'/?photo=0',{waitUntil:'domcontentloaded'})
 await p.locator('#choose-line').click();await p.locator('dialog button[data-family="BX"]').click()
 await p.locator('[data-do=shink-hall]:visible').first().click()
 const ready=(line)=>p.waitForFunction(line=>window.__ride?.stage==='on'&&window.__ride.world.course.line.code===line,line,{timeout:195000})
 await ready('J');const step=s=>p.evaluate(s=>window.__step(s),s)
 const move=async(key,t)=>{if(t<.014)return;await p.keyboard.down(key);await step(t);await p.keyboard.up(key)}
 const state=()=>p.evaluate(()=>{const k=window.__ride.world,w=k.walker,s=k.sim,a=k.shinkView?.walk,st=k.footStation??s.current;
  return {st:st.stop.code,track:st.platform,mode:k.mode,paid:w?.paid,d:w?.d,x:w?.x,u:w?.u,stair:w?.stair,top:w?.top,gate:a?.gate,at:a?.position,zone:a?.zone,edge:st.edge,side:st.side,denied:a?.denied,done:a?.reached,length:a?.length,phase:s.phase,doors:s.doors,clock:k.clockNow,run:k.timedRun,upcoming:k.upcoming?.id,rot:k.rot.x,car:k.train.carNumber(k.car),assigned:k.sitAt?.id,nearest:k.ticketBank?.nearest?.kind,admission:k.highSpeedAccess}})
 const screen=async(name)=>{const image=await p.evaluate(()=>{const k=window.__ride.world;k.render(performance.now());const c=document.createElement('canvas');c.width=80;c.height=48;const x=c.getContext('2d');x.drawImage(k.canvas,0,0,80,48);const raw=x.getImageData(0,0,80,48).data,palette=new Set;for(let i=0;i<raw.length;i+=4)palette.add(raw[i]>>3|((raw[i+1]>>3)<<5)|((raw[i+2]>>3)<<10));if(palette.size<12)throw Error('Empty frame');return k.canvas.toDataURL().split(',')[1]});if(process.env.CAPTURE_DIR){await mkdir(process.env.CAPTURE_DIR,{recursive:true});await writeFile(process.env.CAPTURE_DIR+'/'+name+'.png',Buffer.from(image,'base64'))}}
 await step(.2);let q=await state();console.log('unpaid Tokyo',JSON.stringify(q));assert.equal(q.paid,false)
 const go=async(d,x)=>{let w=await state(),rev=Math.cos(w.rot)<0;if(x!=null)await move((x>w.x)!==rev?'KeyD':'KeyA',Math.abs(x-w.x)/2.35);w=await state();if(d!=null)await move((d>w.d)!==rev?'KeyW':'KeyS',Math.abs(d-w.d)/2.35)}
 const run='2026-12-19:BX:21A:1'
 const openWalk=async()=>{await p.locator('[name=shink-route]').selectOption(run);await p.locator('[name=shink-equipment]').selectOption('stairs');await p.locator('[data-act=shink-start]').click();await step(.16)}
 await openWalk();await move('KeyW',13);q=await state();assert(q.at<q.gate&&q.gate-q.at<.12)
 await p.keyboard.press('KeyE');await move('KeyW',1);q=await state();assert.equal(q.zone,'public');assert(q.denied);console.log('ordinary IC refused at Yaesu public gate')
 await move('KeyS',14);await p.keyboard.press('KeyF');await step(.2);q=await state();assert.equal(q.paid,false)
 await go(q.top+9.02);q=await state();console.log('at machine',q.nearest);assert.equal(q.nearest,'reserved');await p.locator('[data-act=ticket-machine]').click()
 const press=a=>p.locator('dialog[open] [data-action="'+a+'"]').click()
 for(const a of ['purchase','o:shink/'+run+'/BX01/BX02','p:reserved','s:4:4A','commit'])await press(a)
 assert.match(await p.locator('dialog[open]').innerText(),/Completed|完了|已完成/);await p.locator('dialog[open]>button').first().click()
 await go(q.top+7.1);await openWalk();await move('KeyW',13);await screen('tokyo-public-gate');await p.keyboard.press('KeyE');await move('KeyW',35);q=await state();assert(q.done&&q.zone==='shinkansen');await screen('tokyo-platform-approach')
 await p.keyboard.press('KeyF');await ready('BX');await step(.2);q=await state();console.log('actual platform',JSON.stringify(q));assert.equal(q.admission,'paid');assert.equal(Number(q.track),16)
 // Pick a real car 4 door. Walk longitudinally through the open platform edge lane rather than cutting through a stair.
 await go(null,q.side*(q.edge+.25));const door=await p.evaluate(()=>{const k=window.__ride.world,t=k.train,w=k.walker,st=k.footStation,i=t.cars.findIndex((_,i)=>t.carNumber(i)===4);
   return t.doorPositions(i).map(z=>st.d+k.course.halfTrain-t.length*(i+.5)-z).filter(d=>d>w.apron.minD+.25&&d<w.apron.maxD-.25).sort((a,b)=>Math.abs(a-w.d)-Math.abs(b-w.d))[0]})
 assert(Number.isFinite(door));await go(door);q=await state();assert(Math.abs(q.d-door)<.11,'did not reach car 4 door '+q.d+' vs '+door)
 const towards=(q.side>0)!==(Math.cos(q.rot)<0)?'KeyA':'KeyD';await move(towards,.2);assert.equal((await state()).mode,'platform')
 await p.keyboard.press('KeyJ');await step(.2);q=await state();console.log('waiting for',q.run?.id,q.upcoming,q.phase);assert.equal(q.run?.id,run)
 await step(q.run.arr-q.clock+2.5);q=await state();assert.equal(q.doors,1);await screen('tokyo-real-train');await move(towards,.65)
 q=await state();assert.equal(q.mode,'passenger');assert.equal(q.car,4)
 const seats=await p.evaluate(()=>{const k=window.__ride.world;return [k.tryShinkansenSeat('4:4B'),k.tryShinkansenSeat('4:4A'),k.sitAt?.id]});assert.deepEqual(seats,[false,true,'4:4A'])
 await screen('paid-car4-seat4a');await step(Math.max(0,q.run.dep-q.clock)+2);assert.equal((await state()).phase,'driving')
 assert.deepEqual(errors,[]);console.log('PASS: unpaid Tokyo → buy real dated Nozomi → Yaesu gate → platform 16 → physical car 4 → reserved 4A, not 4B → depart')
}finally{await b.close()}
