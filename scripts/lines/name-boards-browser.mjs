/** Browser check for p18: ride to stations added by physical-stops.mjs, stand on the platform and capture the view (the 駅名標 are drawn along it).
 * Needs a Vite dev server on PORT and CHROME set; software WebGL. Usage: node scripts/lines/name-boards-browser.mjs  (CAPTURE_DIR for the PNGs). */
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {writeFile} from 'node:fs/promises'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.cwd(),req=createRequire(resolve(root,'package.json')),{chromium}=req('playwright')
const {boardTestStation}=await import(pathToFileURL(resolve(root,'scripts/board-test-station.mjs')))
const dir=resolve(process.env.CAPTURE_DIR||'station-map-game');await mkdir(dir,{recursive:true})

const stops=[['JL',4,'kita-matsudo'],['JB',31,'higashi-funabashi'],['JU',7,'toro'],['JX',1,'hon-chiba'],['JE',11,'shin-narashino'],['JY',9,'moro'],['JJ',11,'tennodai'],['JJ',5,'mikawashima'],['JJ',6,'minami-senju'],['JX',20,'katsuura'],['JJ',4,'nippori'],['JU',9,'higashi-omiya']].filter(s=>!process.env.ONLY||process.env.ONLY.split(',').includes(s[2]))
for(const [code,index,label] of stops){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']})
  const p=await browser.newPage({locale:'ja-JP',viewport:{width:1100,height:700},deviceScaleFactor:1});p.setDefaultTimeout(120000)
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  try{
    await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-18T10:15:00+09:00');localStorage.setItem('ts:prefs:v1',JSON.stringify({quality:'low',muted:true}));localStorage.setItem('ts:language:v1','ja')})
    await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
    await p.route(/\/src\/game\.ts(\?|$)/,async r=>{const res=await r.fetch();await r.fulfill({response:res,body:await res.text()+`
  const open=Game.prototype.begin;Game.prototype.begin=function(){const g=this,update=g.frame;g.frame=()=>{};open.call(g);window.__g=g;window.__tick=(sec)=>{const draw=g.world.render,raf=window.requestAnimationFrame;try{window.requestAnimationFrame=()=>0;g.world.render=()=>{};for(let i=0;i<Math.ceil(sec*30);i++)update.call(g,g.last+1000/30)}finally{g.world.render=draw;window.requestAnimationFrame=raf}draw.call(g.world,performance.now())}}`})})
    const tick=s=>p.evaluate(s=>window.__tick(s),s)
    const move=async(key,s)=>{await p.keyboard.down(key);try{await tick(Math.max(.035,s))}finally{await p.keyboard.up(key)}}
    await p.goto('http://127.0.0.1:'+process.env.PORT+'/?photo=0',{waitUntil:'domcontentloaded'});await p.waitForSelector('#card');await p.locator('[data-do="search"]:visible').first().click()
    await boardTestStation(p,code,index,1);await p.locator('[data-do="ride"]:visible').first().click()
    await p.waitForFunction(()=>window.__g?.stage==='on',null,{timeout:180000})
    const here=await p.evaluate(()=>{const s=window.__g.world.sim.current;return s.stop.name+' '+s.stop.code})
    const ini=await p.evaluate(()=>window.__g.world.sim?.current?.side??1)
    await move(ini>0?'KeyD':'KeyA',1.95)
    const mode=await p.evaluate(()=>window.__g.world.mode)
    assert.equal(mode,'platform')
    await tick(.5)
    if(process.env.FACE){ // aim at the nearest 駅名標 (name board texture 1536x320) so the board itself is in frame
      const found=await p.evaluate(()=>{const w=window.__g.world,boards=[];w.scene.updateMatrixWorld(true)
        w.scene.traverse(o=>{const img=o.material?.map?.image;if(o.isMesh&&img&&img.width===1536&&img.height===320)boards.push(o)})
        const cam=w.camera.getWorldPosition(new w.camera.position.constructor());let best,bd=1e9
        for(const o of boards){const q=o.getWorldPosition(new w.camera.position.constructor()),d=q.distanceTo(cam);if(d<bd){bd=d;best=q}}
        if(!best)return null
        w.rot={x:Math.atan2(-(best.x-cam.x),-(best.z-cam.z)),y:Math.atan2(best.y-cam.y,Math.hypot(best.x-cam.x,best.z-cam.z))};return {n:boards.length,dist:bd}})
      console.log('name boards',found);await tick(.3)
    }
    await p.screenshot({path:resolve(dir,label+'.png')})
    console.log(code,index,here,'platform view captured',label,errors.length?errors:'')
    assert.deepEqual(errors,[])
  }catch(e){console.error(label,e.stack||e);process.exitCode=1}
  finally{await browser.close()}
}
