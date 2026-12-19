import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const dir=process.env.CAPTURE_DIR||'docs/qa/p10-controls'
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-gpu','--disable-dev-shm-usage']})
try{
 const p=await browser.newPage({viewport:{width:760,height:550}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
 // Park the real game strictly before it can create its RailWorld.
 let held;const arrived=new Promise(resolve=>{held=resolve})
 await p.route('**/data/courses.json',r=>{held();return new Promise(()=>{})})
 await p.goto('http://127.0.0.1:'+(process.env.PORT||5243)+'/?lang=en&photo=0')
 await p.locator('[data-do=ride]:visible').first().click();await arrived
 await p.keyboard.press('F1');await p.locator('#keyboard-shortcuts[open]').waitFor()
 await mkdir(dir,{recursive:true});await p.screenshot({path:dir+'/keyboard-loading-help.jpg',type:'jpeg',quality:76})
 await p.keyboard.press('Escape');await p.keyboard.press('F2')
 await p.locator('#keyboard-shortcuts[open]').waitFor();assert.equal(await p.locator('#keyboard-shortcuts li').count(),1)
 await p.keyboard.type('1');await p.keyboard.press('Enter')
 await p.locator('#hub:visible').waitFor();assert.deepEqual(errors,[])
 console.log('PASS F1 and F2 while real RailWorld not yet allocated; canceled loading by shortcut number')
}finally{await browser.close()}
