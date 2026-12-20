import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=process.env.CAPTURE_DIR||'outputs/light/after'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--enable-gpu']})
try{
  const errors=[]
  const results={chrome:browser.version()}
  for(const q of process.argv.slice(2).length?process.argv.slice(2):['high','auto','low']){
    const page=await browser.newPage({viewport:{width:1120,height:700}})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
    await page.route('**/__lighting__',r=>r.fulfill({contentType:'text/html',body:'<body style="margin:0">'}))
    await page.goto('http://127.0.0.1:'+(process.env.PORT||5287)+'/__lighting__')
    const {gpu,keys}=await page.evaluate(async quality=>{
      const {fixture}=await import('/scripts/stations/lighting-fixture.ts')
      window.inspect=await fixture(quality)
      return {gpu:window.inspect.gpu,keys:window.inspect.keys}
    },q)
    results.gpu=gpu;console.log(gpu)
    const n=Number(process.env.SAMPLES||40)
    results[q]={}
    for(const k of keys){
      const data=await page.evaluate(([key,n])=>window.inspect.measure(key,n),[k,n])
      const sorted=data.ms.slice().sort((a,b)=>a-b)
      const median=sorted[Math.floor(n/2)],p95=sorted[Math.ceil(n*.95)-1]
      console.log(q,k,median.toFixed(2),p95.toFixed(2),data.calls,data.triangles)
      results[q][k]={...data,median,p95}
      await page.screenshot({path:dir+'/'+q+'-'+k+'.png'})
    }
    await page.close()
    assert.deepEqual(errors,[])
    await writeFile(dir+'/results.json',JSON.stringify(results,null,2))
  }
}finally{await browser.close()}
