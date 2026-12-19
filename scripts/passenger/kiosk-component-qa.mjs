// Isolated production TicketBank + the real JR Tokyo fare adapter / wallet and native pointer lock.
// This test does not replace the actual geometry/walking/mesh end-to-end test in walk-browser.
import { chromium } from 'playwright'
import {verifyKioskControls} from './kiosk-controls-qa.mjs'
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#1d2530;color:#e8f1fa;font:16px system-ui}header{padding:10px 14px}#view{width:98vw;height:65vh;background:#32465a}button{padding:10px}</style><main id="test-bank"><header>JR Tokyo · TicketBank interaction fixture</header><canvas id="view" width="64" height="48"></canvas><button data-act="ticket-machine">Use machine [Y]</button></main><script type="module" src="/@qa-kiosk-fixture.js"></script>'
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage','--disable-gpu','--disable-software-rasterizer','--renderer-process-limit=2']})
 for(const touch of process.argv.includes('--touch-only')?[true]:process.argv.includes('--mouse-only')?[false]:[false,true]){
   const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:960,height:720},locale:'en-US'})
   page.setDefaultTimeout(10000);page.on('pageerror',e=>console.error(e));page.on('crash',()=>console.error('component browser target crashed'))
   await page.route('**/kiosk-qa-fixture',r=>r.fulfill({contentType:'text/html',body:html.replace('/@qa-kiosk-fixture.js','/scripts/passenger/kiosk-component-fixture.mjs')}))
   await page.goto('http://127.0.0.1:'+Number(process.env.PORT||5394)+'/kiosk-qa-fixture')
   await page.waitForSelector('html[data-ready="yes"]',{timeout:45000})
   await verifyKioskControls({page,go:d=>page.evaluate(n=>window.qaMoveTo(n),d),snap:()=>page.evaluate(()=>window.qaSnapshot()),tick:async()=>{},touch,dir:process.env.KIOSK_OUT||'qa/kiosk-component',fullGame:false})
   await page.close()
 }
}finally{await browser?.close()}
