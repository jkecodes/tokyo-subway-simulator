// Against npm run dev; does not need live schedules, external tiles, or WebGL.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.PORT||5287),before=process.argv.includes('--before')
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-dev-shm-usage']})
try{
 for(const [lang,q1,q2] of [['ja','和光市駅','多摩川駅'],['en','Wakōshi Station','Tamagawa Station'],['zh-Hant','和光市站','多摩川站']]){
  const p=await browser.newPage({locale:lang,viewport:{width:1180,height:800}})
  await p.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort())
  await p.route('**/api/live*',r=>r.fulfill({status:503,body:'{}'}))
  await p.goto(base+'/?lang='+lang);await p.locator('#search').waitFor()
  for(const [q,lines] of [[q1,['F','Y']],[q2,['MG','TM','TQ']]]){
   for(const code of (before?[lines[0]]:lines)){
    await p.locator('#search').click();await p.locator('#query').fill(q)
    const rows=p.locator('#matches [data-board-stop]');assert.equal(await rows.count(),before?lines.length:1)
    if(before){console.log(lang,q,await rows.count());await p.locator('#modal [data-do=dismiss]').first().click();continue}
    await rows.click()
    assert.deepEqual((await p.locator('[data-board-line]').evaluateAll(es=>es.map(e=>e.dataset.boardLine))).sort(),lines)
    await p.locator('[data-board-line="'+code+'"]').click()
    const variants=[...new Set(await p.locator('[data-board-route]').evaluateAll(es=>es.map(e=>e.dataset.boardRoute)))].sort()
    assert.deepEqual(variants,({F:['F','FT'],Y:['Y'],MG:['IM','MG','NM'],TM:['TM'],TQ:['FT','TQ']})[code])
    await p.locator('[data-board-route="'+code+'"][data-board-service="local"]').first().click()
    // Re-open the selected common pin from the map. It must still present ALL lines.
    await p.locator('#selected-marker button').click()
    assert.deepEqual((await p.locator('[data-board-line]').evaluateAll(es=>es.map(e=>e.dataset.boardLine))).sort(),lines)
    await p.locator('#modal [data-do=dismiss]').first().click()
    console.log(lang,q,code,variants.join('/'))
   }
  }
  await p.close()
 }
}finally{await browser.close()}
