import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {course,kit,network,tracks,parts} from './trackside-env.mjs'
const {tracksideSection,tracksidePlan,formationAt,mastSpacing,overhead,tracksideLevel,detailReach,Trackside,SECTION,lineside,mastAllowed}=await import('../src/scene/trackside.ts')

const {mappedFormation}=await import('../src/infrastructure/ground.ts')
const mappedFormationOf=(c,d)=>mappedFormation(c.track.infra,d)
const openKm=c=>{let n=0;for(let d=0;d<c.length;d+=10)if(!c.tunnel(d))n+=.01;return n}
const snapshot=b=>{
  const out=[]
  b?.group.traverse(o=>{
    if(o.isInstancedMesh)out.push(o.material.name+':'+o.count+':'+Array.from(o.instanceMatrix.array,v=>v.toFixed(4)).join(','))
    else if(o.isMesh)out.push(o.material.name+':'+Array.from(o.geometry.attributes.position.array,v=>v.toFixed(4)).join(','))
  })
  return out.sort()
}
const count=(b,key)=>{let n=0;b?.group.traverse(o=>{if(o.isMesh&&(!key||o.material.name===key))n+=o.isInstancedMesh?o.count:1});return n}

test('catenary only on overhead-wire lines: none for Ginza, Marunouchi and the Hōnanchō branch',async()=>{
  for(const code of Object.keys(tracks)){
    if(!network[code])continue
    const c=await course(code,1),plan=tracksidePlan(c)
    assert.equal(overhead(c),c.line.train.wire>0,code)
    if(!overhead(c))assert.equal(plan.masts.length,0,code+' third rail line got masts')
    else if(openKm(c)>3)assert.ok(plan.masts.length>0,code+' overhead line with open track got no masts')
  }
  for(const code of ['G','M','Mb'])for(const dir of [1,-1]){
    const c=await course(code,dir)
    for(let a=-240;a<c.length+240;a+=SECTION){
      if(c.tunnel(a)&&c.tunnel(a+SECTION/2)&&c.tunnel(a+SECTION-1))continue
      const {main,detail}=tracksideSection(c,kit(),a,a+SECTION,2)
      // No masts, insulators, hangers or neighbour wires: nothing reaches 4.3 m above the rail.
      for(const p of parts(c,main.group,a,a+SECTION))assert.ok(p.y1<4.3,`${code} ${p.label} at ${p.y1.toFixed(2)} m`)
      main.dispose();detail?.dispose()
    }
  }
})

test('overhead lines: masts every 25–50 m along open runs, closer on curves, none in tunnels or platforms',async()=>{
  assert.equal(mastSpacing(0),50);assert.equal(mastSpacing(1/1000),50);assert.equal(mastSpacing(1/400),35);assert.equal(mastSpacing(1/80),27)
  for(const code of ['T','J','JW','JC','DT','TB','IN']){
    const c=await course(code,1),{masts}=tracksidePlan(c),km=openKm(c)
    const perKm=masts.length/km
    assert.ok(perKm>12&&perKm<45,`${code}: ${perKm.toFixed(1)} masts per open km`)
    for(let i=1;i<masts.length;i++){
      const gap=masts[i].d-masts[i-1].d
      assert.ok(gap>9.9,`${code} masts ${gap.toFixed(1)} m apart at ${masts[i].d.toFixed(0)}`)
      // Within a continuous run the span follows the spacing rule at its first mast.
      // (A mapped multi-track frame that finds no room is left out; those spans are longer.)
      let open=true;for(let d=masts[i-1].d;d<masts[i].d;d+=2)if(!mastAllowed(c,d)||c.track.infra&&mappedFormationOf(c,d))open=false
      if(open)assert.ok(gap<=mastSpacing(c.curvature(masts[i-1].d))+.01,`${code} span ${gap.toFixed(1)} m at ${masts[i].d.toFixed(0)}`)
    }
    for(const m of masts){
      assert.ok(!c.tunnel(m.d),code+' mast in a tunnel')
      const st=c.nearest(m.d);assert.ok(Math.abs(st.d-m.d)>=st.half+6,code+' mast on a platform')
    }
  }
})

test('signals, km posts and speed boards: sane counts per open km, legal values, open track only',async()=>{
  for(const code of ['T','J','JW','JC','DT','TB','IN','M']){
    const c=await course(code,1),p=tracksidePlan(c),km=openKm(c)
    if(km<3)continue
    assert.ok(p.signals.length/km>.4&&p.signals.length/km<6,`${code}: ${(p.signals.length/km).toFixed(2)} signals/km`)
    assert.ok(p.posts.length/km>4&&p.posts.length/km<=11,`${code}: ${(p.posts.length/km).toFixed(2)} km posts/km`)
    assert.ok(p.boards.length/km<8,`${code}: ${(p.boards.length/km).toFixed(2)} boards/km`)
    for(const s of p.signals)assert.ok(lineside(c,s.d)&&['G','Y'].includes(s.aspect),code)
    for(let i=1;i<p.signals.length;i++)assert.ok(p.signals[i].d-p.signals[i-1].d>=60,code+' signals closer than 60 m')
    for(const b of p.boards){
      assert.ok(lineside(c,b.d),code)
      assert.ok(b.kmh>=25&&b.kmh<=c.line.max&&b.kmh%5===0,code+' board '+b.kmh)
    }
    for(const k of p.posts)assert.ok(lineside(c,k.d)&&Number.isInteger(k.km),code)
    for(let i=1;i<p.posts.length;i++)assert.ok(p.posts[i].km!==p.posts[i-1].km,code+' duplicate km post')
  }
})

test('placement is deterministic: same course and distance give identical batches',async()=>{
  for(const [code,d] of [['JW',12000],['T',20500],['JC',2400],['DT',9500]]){
    const a=await course(code,1),b=await course(code,1)
    const x=tracksideSection(a,kit(),d,d+SECTION,2),y=tracksideSection(b,kit(),d,d+SECTION,2)
    const z=tracksideSection(a,kit(),d,d+SECTION,2)
    assert.ok(count(x.main)+count(x.detail)>0,code+' empty sample')
    assert.deepEqual(snapshot(x.main),snapshot(y.main),code)
    assert.deepEqual(snapshot(x.detail),snapshot(y.detail),code)
    assert.deepEqual(snapshot(x.main),snapshot(z.main),code)
    for(const s of [x,y,z]){s.main.dispose();s.detail?.dispose()}
  }
})

test('quality levels: low draws structure only, high at least as much detail as auto',async()=>{
  assert.equal(tracksideLevel('low'),0);assert.equal(tracksideLevel('auto'),1);assert.equal(tracksideLevel('high'),2)
  assert.ok(detailReach(2)>detailReach(1)&&detailReach(0)===0)
  const c=await course('JW',1)
  let low=0,auto=0,high=0,lowDetail=0
  for(let a=10000;a<16000;a+=SECTION){
    const l=tracksideSection(c,kit(),a,a+SECTION,0),m=tracksideSection(c,kit(),a,a+SECTION,1),h=tracksideSection(c,kit(),a,a+SECTION,2)
    low+=count(l.main);lowDetail+=l.detail?1:0;auto+=count(m.main)+count(m.detail);high+=count(h.main)+count(h.detail)
    // Same structure at every level: masts, fences, signals are not a quality option.
    assert.deepEqual(snapshot(l.main),snapshot(m.main))
    for(const s of [l,m,h]){s.main.dispose();s.detail?.dispose()}
  }
  assert.equal(lowDetail,0);assert.ok(auto>low&&high>=auto,`${low} ${auto} ${high}`)
})

test('the streamer keeps the same window as the track batches, hides far detail and rebuilds on a quality change',async()=>{
  const c=await course('JW',1),scene=new T.Scene(),side=new Trackside(),k=kit()
  side.update(c,k,scene,12000,'auto')
  const groups=()=>scene.children.filter(g=>g.name.startsWith('Trackside'))
  const mains=()=>groups().filter(g=>!g.name.includes('detail'))
  const n=mains().length
  const back=Math.ceil((c.halfTrain+105)/SECTION),front=Math.ceil((c.halfTrain+330)/SECTION)
  assert.equal(n,back+front+1)
  for(const g of groups().filter(g=>g.name.includes('detail'))){
    const a=Number(g.name.split(' ').at(-1))
    assert.equal(g.visible,Math.abs(a+SECTION/2-12000)<detailReach(1)+SECTION/2)
  }
  side.update(c,k,scene,12600,'auto')
  assert.equal(mains().length,n)
  assert.ok(mains().every(g=>{const a=Number(g.name.split(' ').at(-1));return a>=(Math.floor(12600/SECTION)-back)*SECTION&&a<=(Math.floor(12600/SECTION)+front)*SECTION}))
  side.update(c,k,scene,12600,'low')
  assert.equal(groups().filter(g=>g.name.includes('detail')).length,0)
  side.dispose()
  assert.equal(groups().length,0)
})
