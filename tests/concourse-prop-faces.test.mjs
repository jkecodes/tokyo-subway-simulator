import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// Faces of the concourse props (src/station-access/prop-art.ts, drawn by concourse-props.ts drawProps): p43 QA
// saw only blank beige posters up close. Headless: a face is a list of drawing operations, painted here onto a
// recording 2D context; nothing in this file is a claim about rendered pixels.
globalThis.location??={search:'',href:'http://localhost/'}
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
/** A 2D context that records what is drawn on it. */
function recorder(){
  const calls=[],fills=new Set(),texts=[]
  const ctx=new Proxy({},{get(t,k){
    if(k in t)return t[k]
    if(k==='createLinearGradient')return ()=>({addColorStop(){}})
    if(k==='fillText')return s=>{calls.push('fillText');texts.push(String(s))}
    if(k==='fill'||k==='fillRect'||k==='stroke')return ()=>{calls.push(k);if(k!=='stroke')fills.add(String(t.fillStyle))}
    return ()=>{}
  },set(t,k,v){t[k]=v;return true}})
  return {ctx,calls,fills,texts}
}
const canvases=[]
globalThis.document={createElement:()=>{const r=recorder(),c={width:0,height:0,style:{},getContext:()=>r.ctx,rec:r};canvases.push(c);return c}}
const art=await import('../src/station-access/prop-art.ts')
const {drawProps,liveFaces,propInfo,FACE,propSize,AED_SIGN}=await import('../src/station-access/concourse-props.ts')
const {posterArt,posterDesigns,posterDesignCount,displayArt,aedArt,paint}=art
/** The beige of the poster model's blank panel (vertex colour 0.79, 0.74, 0.61). */
const BLANK='#c9bd9b'

function contentOf(a){
  const fills=new Set(a.ops.flatMap(o=>[o.fill,o.stroke,o.from,o.to]).filter(Boolean)),texts=a.ops.filter(o=>o.k==='text').map(o=>o.s)
  const nums=a.ops.flatMap(o=>Object.values(o).filter(v=>typeof v==='number').concat(o.pts??[]))
  return {fills,texts,nums}
}
test('every poster design has artwork: a full background, several colours, Japanese text, no stray numbers',()=>{
  assert.ok(posterDesignCount>=200,posterDesignCount+' designs')
  for(const station of ['銀座','']){
    for(let d=0;d<posterDesignCount;d++){
      const a=posterArt(d,station),{fills,texts,nums}=contentOf(a)
      assert.equal(a.w,art.POSTER_W);assert.equal(a.h,art.POSTER_H)
      const bg=a.ops[0];assert.ok((bg.k==='rect'||bg.k==='grad')&&bg.x===0&&bg.y===0&&bg.w===a.w&&bg.h===a.h,'background covers the face: '+d)
      assert.ok(fills.size>=3,`design ${d}: ${fills.size} colours`)
      assert.ok(texts.length>=3&&texts.every(s=>s.trim().length),`design ${d}: text`)
      assert.ok(texts.some(s=>/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)),`design ${d}: Japanese text`)
      assert.ok(nums.every(Number.isFinite),`design ${d}: finite coordinates`)
      assert.ok(!fills.has(BLANK))
    }
  }
})
test('posters differ within a walk and between stations',()=>{
  const places=Array.from({length:90},(_,i)=>({x:3.5+i*6.2,z:(i%2)*4}))
  const g=posterDesigns('銀座',places),s=posterDesigns('新宿',places)
  assert.equal(new Set(g).size,g.length,'all different within the walk')
  assert.equal(new Set(g.map(d=>posterArt(d,'銀座').key)).size,g.length)
  // Same corridor shape at another station: other designs in most places, and different keys everywhere.
  assert.ok(g.filter((d,i)=>d!==s[i]).length>=g.length*.8,'other designs at 新宿')
  assert.ok(g.every((d,i)=>posterArt(d,'銀座').key!==posterArt(s[i],'新宿').key))
  // Seeded by place: the same walk gets the same posters again.
  assert.deepEqual(posterDesigns('銀座',places),g)
  // The station-named templates carry the station's name.
  const named=Array.from({length:posterDesignCount},(_,d)=>posterArt(d,'大手町')).filter(a=>a.ops.some(o=>o.k==='text'&&o.s.includes('大手町')))
  assert.ok(named.length>=20,named.length+' designs name the station')
})
test('departure board: line colour header, three departures toward the line\'s directions, station and time',()=>{
  const b={station:'銀座',line:'オレンジ線',code:'G',color:'#f39700',dirs:['浅草','渋谷']}
  const a=displayArt(b,10*60+2),{texts}=contentOf(a)
  assert.equal(a.ops[1].fill,'#f39700')
  assert.ok(texts.includes('オレンジ線　発車案内'))
  assert.equal(texts.filter(s=>s==='浅草').length+texts.filter(s=>s==='渋谷').length,3)
  const times=texts.filter(s=>/^\d+:\d\d$/.test(s)).slice(0,3).map(s=>{const [h,m]=s.split(':');return +h*60+ +m})
  assert.equal(times.length,3);for(let i=1;i<3;i++)assert.ok(times[i]>=times[i-1]&&times[i]-times[0]<=12,'next trains, a few minutes apart')
  assert.ok(times[0]>10*60+2,'after now')
  assert.ok(texts.some(s=>s.startsWith('銀座駅')))
  // No directions known (a hand-built walk): the line and a generic row, still not blank.
  const g=contentOf(displayArt({station:'',line:'グリーン線',color:'#00a040',dirs:[]},0))
  assert.ok(g.texts.includes('まもなく電車がまいります')&&g.texts.includes('グリーン線　発車案内'))
  // Per station: the same line at two stations is not the same board.
  assert.notEqual(displayArt({...b,station:'新橋'},602).key,a.key)
})
test('AED sign: green field, white heart and bolt, the letters AED',()=>{
  const a=aedArt(),{fills,texts}=contentOf(a)
  assert.ok(texts.includes('AED'));assert.ok(fills.has('#0a8f4f')&&fills.has('#ffffff'))
  assert.ok(a.ops.filter(o=>o.k==='circle').length>=2&&a.ops.filter(o=>o.k==='poly').length>=2,'heart and bolt')
})
test('paint draws every operation of a face',()=>{
  for(const a of [posterArt(5,'上野'),displayArt({station:'上野',line:'x',color:'#123456',dirs:['a']},0),aedArt()]){
    const r=recorder();paint(r.ctx,a)
    assert.equal(r.texts.length,a.ops.filter(o=>o.k==='text').length)
    assert.ok(r.calls.filter(c=>c!=='fillText').length>=a.ops.filter(o=>o.k!=='text').length)
    assert.ok(r.fills.size>=2)
  }
})

const wall=(name,x,z,extra={})=>({name,x:x+(2.2-propSize[name][2]/2-.01),y:-4+({'concourse-poster':1.5,'concourse-display':2,'concourse-aed':1.25,'concourse-hydrant':.65})[name],z,yaw:-Math.PI/2,...extra})
const places=[wall('concourse-poster',0,4),wall('concourse-poster',0,10),wall('concourse-poster',0,16),wall('concourse-display',0,22,{reader:0}),wall('concourse-aed',0,26,{reader:0}),wall('concourse-hydrant',0,30)]
const info={station:'池袋',gates:[{station:'池袋',line:'レッド線',code:'M',color:'#e60012',dirs:['荻窪']}]}
const facesOf=g=>{const out=[];g.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.name.startsWith('prop-face:'))out.push(o)});return out}
const mapOf=o=>[o.material].flat().find(m=>m.map)?.map

test('drawProps: each poster, display and AED gets a painted face on its panel, flush and facing the corridor',async()=>{
  const g=new T.Group(),d=await drawProps(g,places,false,info),f=facesOf(g)
  assert.equal(f.filter(o=>o.name==='prop-face:poster').length,3)
  assert.equal(f.filter(o=>o.name==='prop-face:display').length,1)
  assert.equal(f.filter(o=>o.name==='prop-face:aed-sign').length,1)
  const keys=f.filter(o=>o.name==='prop-face:poster').map(o=>mapOf(o).name);assert.equal(new Set(keys).size,3,'posters differ')
  for(const o of f){
    const tex=mapOf(o);assert.ok(tex?.isTexture,'textured');const rec=tex.image.rec
    assert.ok(tex.image.width>0&&tex.image.width<=320&&tex.image.height<=200,'small texture '+tex.image.width)
    assert.ok(rec.texts.length>0&&rec.fills.size>=2,'painted, not blank: '+o.name)
    // Faces the corridor centre (−x here, from the wall at +x) and sits inside the model's footprint.
    const n=new T.Vector3(0,0,1).applyQuaternion(o.quaternion);assert.ok(n.x<-.999,'faces the corridor')
    const p=places.find(p=>Math.abs(p.z-o.position.z)<1e-9)
    const [w,h,dd]=propSize[p.name]
    if(o.name==='prop-face:aed-sign'){
      // On the wall above the cabinet: its back 1 mm off the wall face (x = 2.2 + 0.005), clear of the cabinet's top.
      assert.ok(Math.abs(o.position.x+o.scale.z/2-(2.2+.005-.001))<1e-6,'flush on the wall: '+o.position.x)
      assert.ok(o.position.y-AED_SIGN.h/2>=p.y+h/2+.03)
    }else{
      const [fw,fh,fz]=FACE[p.name],front=p.x-o.position.x
      assert.ok(front>fz*dd&&front<dd/2,'in front of the panel, behind the frame front: '+front)
      assert.ok(o.scale.x<=w&&o.scale.y<=h&&Math.abs(o.scale.x-fw*w)<1e-9&&Math.abs(o.scale.y-fh*h)<1e-9)
      assert.equal(o.position.y,p.y)
    }
  }
  for(const x of d)x.dispose()
})
test('faces are shared while two views show them and disposed with the last one',async()=>{
  const before=liveFaces(),disposed=new Set()
  const a=new T.Group(),b=new T.Group(),da=await drawProps(a,places,false,info),db=await drawProps(b,places,false,info)
  const texA=facesOf(a).map(mapOf),texB=facesOf(b).map(mapOf)
  for(const t of new Set([...texA,...texB]))t.addEventListener('dispose',()=>disposed.add(t))
  // The second view reuses the first one's textures (same station, same places, same minute).
  assert.ok(texB.every(t=>texA.includes(t)),'cached and reused')
  assert.equal(liveFaces(),before+5)
  for(const x of da)x.dispose()
  assert.equal(disposed.size,0,'still shown by the other view');assert.equal(liveFaces(),before+5)
  for(const x of da)x.dispose()
  assert.equal(liveFaces(),before+5,'disposing twice does not release twice')
  for(const x of db)x.dispose()
  assert.equal(disposed.size,new Set(texA).size,'every texture disposed with the last view');assert.equal(liveFaces(),before)
})
test('propInfo: a complex walk names its station and each gate line\'s directions; other walks keep the gate sign',()=>{
  const walk={path:['P:G+','K:G','G:G','U:G','E:x'],complex:{plan:{station:'銀座',faces:[{line:'G',code:'G',towards:'浅草'},{line:'G',code:'G',towards:'渋谷'},{line:'M',code:'M',towards:'荻窪'}]}}}
  const i=propInfo(walk,{ja:'オレンジ線　改札',accent:'#f39700'})
  assert.equal(i.station,'銀座');assert.equal(i.gates.length,1)
  assert.deepEqual(i.gates[0].dirs,['浅草','渋谷']);assert.equal(i.gates[0].color,'#f39700');assert.ok(i.gates[0].line.length)
  const s=propInfo({path:['b3','hkIn','a8']},{ja:'ブラウン線　改札',accent:'#9b7cb6'})
  assert.deepEqual(s,{station:'',gates:[{station:'',line:'ブラウン線',color:'#9b7cb6',dirs:[]}]})
})
