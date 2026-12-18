// Production ride entry and keyboard handling; deterministic frame cadence under a software GPU.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {basename,resolve} from 'node:path'
import {boardTestStation} from '../board-test-station.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--js-flags=--max-old-space-size=768']})
try{
  const page=await browser.newPage({viewport:{width:600,height:400},locale:'en-US'}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await page.addInitScript(()=>{localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','en')})
  if(process.env.WALK_TEXTURE_DIR)await page.route('**/materials/*.jpg',r=>r.fulfill({path:resolve(process.env.WALK_TEXTURE_DIR,basename(new URL(r.request().url()).pathname)),contentType:'image/jpeg'}))
  if(process.env.FLAT_STATION)await page.route(/\/src\/scene\/post\.ts(\?|$)/,async r=>{const a=await r.fetch();await r.fulfill({response:a,body:await a.text()+'\nconst flat=new T.MeshBasicMaterial({color:0x89a4b1});Film.prototype.prepare=async()=>{};Film.prototype.render=function(scene,camera){const orig=scene.overrideMaterial;scene.overrideMaterial=flat;try{this.renderer.setRenderTarget(null);this.renderer.render(scene,camera)}finally{scene.overrideMaterial=orig}}'})})
  await page.route(/\/src\/game\.ts(\?|$)/,async r=>{const a=await r.fetch();await r.fulfill({response:a,body:await a.text()+`
    const start=Game.prototype.begin;Game.prototype.begin=function(){const tick=this.frame,g=this;this.frame=()=>{};start.call(this);
      const w=g.world,draw=w.render.bind(w);
      window.probe={g,w,draw,frame:(dt)=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;
        w.render=now=>w.locate(now);try{tick(g.last+1000*dt)}finally{w.render=draw;window.requestAnimationFrame=raf}}}
    };
  `})})
  const left=process.argv.includes('--left')
  await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5364)+'/?photo=0',{waitUntil:'domcontentloaded'})
  const act=v=>page.locator('[data-do="'+v+'"]:visible').first().click()
  await page.waitForSelector('#card');await act('search');await page.locator('#query').fill(left?'Shimbashi':'Ginza')
  await boardTestStation(page,'G',left?7:8);await act('ride');await page.waitForFunction(()=>!!window.probe,null,{timeout:180000})
  assert(await page.locator('#view').evaluate(el=>!!el.getContext('webgl2')?.drawingBufferWidth))
  const run=async dir=>{const key=dir>0?'KeyD':'KeyA';await page.keyboard.down(key);const sample=await page.evaluate(()=>{const {g,w,frame,draw}=window.probe;const p=w.camera.position,q=w.camera.quaternion;
    let jump=0,angle=0,crossed=false,mode=w.mode;
    for(let i=0;i<180;i++){const a=p.clone(),b=q.clone();frame(1/60);
      if(w.mode!==mode){jump=p.distanceTo(a);angle=q.angleTo(b);crossed=true;break;}}
    draw(g.last);return {mode:w.mode,jump,angle,crossed}});await page.keyboard.up(key);return sample}
  const side=await page.evaluate(()=>{const {w,frame}=window.probe;w.rot.y=.30;frame(1/60);return w.sim.current.side})
  const out=await run(side);await page.evaluate(()=>{for(let i=0;i<40;i++)window.probe.frame(1/60)});const back=await run(-side)
  assert(out.crossed&&back.crossed)
  const stop=await page.evaluate(()=>{const {w,g,frame,draw}=window.probe,s=w.sim;let last;const berth=s.target.d
    for(let i=0;i<24000;i++){const p=s.position,v=s.speed,acc=s.accel;frame(1/60);if(s.phase==='stopped'){last={speedBefore:v,accelBefore:acc,delta:s.position-p,berthError:s.position-berth};break}}
    draw(g.last);return last})
  console.log(JSON.stringify({side,out,back,stop,errors}));assert.deepEqual(errors,[]);assert(stop)
  if(!process.argv.includes('--baseline')){for(const pass of [out,back]){assert(pass.jump<.065,JSON.stringify(pass));assert(pass.angle<.025)}assert(stop.speedBefore<.002);assert(Math.abs(stop.berthError)<1e-7)}
}finally{await browser.close()}
