// Run npm run dev on PORT first; optional CHROME points to an installed Chromium.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const codes=process.argv.slice(2);if(!codes.length)codes.push('IN','SW','KA','OT','KM','AP','APV')
const url='http://127.0.0.1:'+(process.env.PORT||5287)
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
try{
 await mkdir('public/art/train-cards',{recursive:true})
 for(const code of codes){
   assert.match(code,/^[A-Z][A-Za-z]{0,3}$/)
   const page=await browser.newPage({viewport:{width:900,height:500}});const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto(url+'/scripts/private-rail/card-studio.html?line='+code,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(()=>window.cardReady!==undefined,undefined,{timeout:90000})
   const image=await page.evaluate(()=>window.cardReady);assert.deepEqual(errors,[])
   assert.equal(image.code,code);assert.match(image.image,/^data:image\/webp;base64,/)
   const data=Buffer.from(image.image.split(',')[1],'base64')
   assert.ok(data.length>7500);await writeFile('public/art/train-cards/'+code+'.webp',data)
   console.log(code,image.series,image.count+' cars',data.length+' bytes');await page.close()
 }
}finally{await browser.close()}
