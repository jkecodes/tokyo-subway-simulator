import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFile,mkdir} from 'node:fs/promises'
export async function compareFacades(page,chooseView,sample){
 await page.evaluate(async()=>{
  const w=window.streetWorld,st=w.corridorStreet
  const {StreetCorridor}=await import('/src/streets/qa-previous-corridor.ts')
  const prev=new StreetCorridor(w.scene,st.course,st.landscape,st.skyline),ref=[]
  for(const k of st.sectors.keys()){
   const old=st.base.has(k)?await (await fetch('/data/streets/'+k.replace(',','_')+'.json')).json():{r:[],b:[]}
   const more=await st.packs.read(k,new AbortController().signal)
   const e=prev.make(k,{r:old.r.concat(more.r),b:old.b.concat(more.b)},w.day)
   e.group.visible=false;ref.push(e)
  }
  window.faceRef={ref,prev}
 })
 for(const mode of ['day','night']){
  await page.evaluate(async(mode)=>{
   const w=window.streetWorld,{prefs}=await import('/src/ui.ts')
   prefs.light=mode;w.updateSettings();w.corridorStreet.update(w.sim.position,'low',mode)
   for(const e of window.faceRef.ref)if(e.walls)e.walls.material=w.corridorStreet.skyline.wallMaterial(mode)
  },mode)
  for(const view of ['window','exterior']){
   await chooseView(view)
   const result=await page.evaluate(()=>{
    const w=window.streetWorld,st=w.corridorStreet,ref=window.faceRef.ref
    const old=ref.map(e=>e.group),fresh=[...st.sectors.values()].map(e=>e.group)
    const show=(a,b)=>{old.forEach(o=>o.visible=a);fresh.forEach(o=>o.visible=b)}
    window.streetRender.call(w)
    const r=w.renderer,ctx=r.getContext(),width=ctx.drawingBufferWidth,height=ctx.drawingBufferHeight
    const capture=()=>{
     w.film.render(w.scene,w.camera)
     const pixels=new Uint8Array(width*height*4);ctx.readPixels(0,0,width,height,ctx.RGBA,ctx.UNSIGNED_BYTE,pixels)
     return {pixels,url:r.domElement.toDataURL(),calls:r.info.render.calls,triangles:r.info.render.triangles}
    }
    show(true,false);const before=capture();show(false,true);const after=capture()
    let changed=0
    for(let i=0;i<before.pixels.length;i+=4){
     if(Math.abs(before.pixels[i]-after.pixels[i])+Math.abs(before.pixels[i+1]-after.pixels[i+1])+Math.abs(before.pixels[i+2]-after.pixels[i+2])>21)changed++
    }
    const motifs=new Set(),variants=new Set();let newMeshes=0,oldMeshes=0,vertexBytes=0
    for(const g of fresh)g.traverse(o=>{
     if(o.isMesh){newMeshes++;for(const a of Object.values(o.geometry.attributes))vertexBytes+=a.array.byteLength}
     if(o.parent?.name==='Surveyed buildings'){
      const keys=o.geometry.attributes.skinKey.array
      for(const v of keys)if(v%16<6){motifs.add(v%16);variants.add(v)}
     }
    })
    let oldBytes=0
    for(const g of old)g.traverse(o=>{if(o.isMesh){oldMeshes++;for(const a of Object.values(o.geometry.attributes))oldBytes+=a.array.byteLength}})
    return {width,height,changed,motifs:[...motifs].sort(),variants:variants.size,newMeshes,oldMeshes,vertexBytes,oldBytes,
     calls:[before.calls,after.calls],triangles:[before.triangles,after.triangles],before:before.url,after:after.url}
   })
   console.log('FACADE',JSON.stringify({code:sample.code,mode,view,...result,before:undefined,after:undefined}))
   assert.ok(result.changed>=150,'player must see a meaningful difference')
   assert.ok(result.motifs.length>=3);assert.equal(result.newMeshes,result.oldMeshes)
   if(process.env.EVIDENCE){await mkdir(process.env.EVIDENCE,{recursive:true})
    for(const side of ['before','after'])await writeFile(join(process.env.EVIDENCE,[sample.code,mode,view,side].join('-')+'.png'),Buffer.from(result[side].split(',')[1],'base64'))
   }
  }
 }
 await page.evaluate(async()=>{
  const w=window.streetWorld,{ref,prev}=window.faceRef
  for(const e of ref)prev.drop(e);prev.dispose();delete window.faceRef
  const {prefs}=await import('/src/ui.ts');prefs.light='day';w.updateSettings();w.corridorStreet.update(w.sim.position,'low','day')
 })
 await chooseView('window')
}
