// Usage: PORT=5781 npm run dev; TICKET_TEST_URL=http://127.0.0.1:5781 node scripts/test-ticket-machine-ui.mjs
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
const output=process.env.TICKET_ARTIFACT_DIR
if(output)await mkdir(output,{recursive:true})
try{
 const page=await browser.newPage({viewport:{width:1152,height:780}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const shot=async n=>{if(output)await page.screenshot({path:output+'/'+n+'.png',fullPage:true})}
 const show=async name=>{await page.getByRole('heading',{name,exact:true}).waitFor()}
 const action=id=>page.locator('.tm-cards button, .tm-nav button').filter({visible:true}).evaluateAll((els,id)=>els.some(e=>e.dataset.action===id),id)
 const tap=id=>page.locator('.ticket-machine-dialog button[data-action="'+id+'"]').click()
 await page.goto((process.env.TICKET_TEST_URL||'http://127.0.0.1:5287')+'/preview/ticket-machine/');await show('ご用件をお選びください');await page.evaluate(()=>document.fonts.ready)
 await shot('01-local-ja')
 // Project a point inside the physical mesh's first button. pointerup (not presenter.activate) starts checkout.
 const point=await page.evaluate(()=>window.projectTicketScreen(0.22,1-270/620))
 await page.mouse.click(point.x,point.y);await show('行先・列車を選択');await tap('o:local');await tap('p:basic');await show('内容の確認');await tap('commit');await show('完了')
 await page.selectOption('#locale','zh-Hant');await show('請選擇服務')
 const topup=page.getByRole('button',{name:'IC 卡加值',exact:true});await topup.focus();await page.keyboard.press('Enter');await show('選擇加值金額');await tap('a:1000');await shot('02-top-up-zh');await tap('commit');await show('已完成')
 await page.selectOption('#kind','reserved');await show('請選擇服務');await shot('03-reserved-zh');await tap('purchase');assert.equal(await action('o:local'),false);assert.equal(await action('o:shinkansen'),false)
 await tap('o:limited');await tap('p:reserved');await show('選擇指定座位');assert.equal(await page.locator('button[data-action="s:2B"]').isDisabled(),true);await tap('next');await tap('s:3A');await show('確認內容')
 assert.match(await page.locator('.tm-hint').textContent(),/3A/);await tap('commit');await show('已完成')
 await page.selectOption('#kind','counter');await page.selectOption('#locale','en');await show('How can we help?');await shot('04-counter-en')
 await tap('change');await tap('t:demo');await tap('o:limited');await tap('p:reserved');await tap('s:2C');await tap('commit');await show('Completed')
 await tap('home');await tap('refund');await tap('t:demo');await tap('commit');await show('Completed')
 await page.setViewportSize({width:390,height:844});await page.selectOption('#locale','zh-Hant');await show('請選擇服務')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);await shot('05-mobile')
 assert.deepEqual(errors,[]);console.log('PASS 3D mesh raycast, keyboard, localized top-up, paged available seat selection, staffed change/refund, mobile layout; no page errors. Preview issues no tickets.')
}finally{await browser.close()}
