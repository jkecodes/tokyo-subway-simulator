import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {ShibuyaWalk,shibuyaRoute,shibuyaFaces,shibuyaTargets,shibuyaNet,shibuyaFaceAt,shibuyaExits} from '../src/shibuya/plan.ts'
import {shibuyaStreet,exitWell,ShibuyaStreetView,exitXY} from '../src/shibuya/street.ts'
import {Ground} from '../src/infrastructure/ground.ts'

const pub=p=>readFileSync(new URL('../public/data/'+p,import.meta.url))
const cells=JSON.parse(gunzipSync(pub('urban/-3_1.bin')))
const dem=(()=>{const b=gunzipSync(pub('infrastructure/ground.bin'));return new Ground(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))})()
const atlas=JSON.parse(pub('stations/passenger-atlas.json'))
const edge=(a,b)=>shibuyaNet.edges.find(([x,y,,one])=>(String(x)===a&&String(y)===b)||(!one&&String(x)===b&&String(y)===a))
const walkAll=w=>{let taps=0;for(let i=0;i<20&&!w.end;i++){w.move(9999);if(!w.end&&w.atReader!==undefined){assert.equal(w.tap(),true);taps++}}return taps}

test('every route from a Shibuya platform follows mapped edges, one-way escalators and the gate count',()=>{
  for(const f of shibuyaFaces)for(const t of shibuyaTargets(f.id)){
    const to=t.kind==='face'?t.face:shibuyaNet.exits[t.exit],w=new ShibuyaWalk(f.id,to)
    for(let i=1;i<w.path.length;i++)assert.ok(edge(w.path[i-1],w.path[i]),`${w.path[i-1]}→${w.path[i]}`)
    const crossed=[];w.onCross=e=>crossed.push(e)
    assert.equal(w.paid,true)
    const taps=walkAll(w)
    assert.ok(w.end,f.id+'→'+to)
    if(t.kind==='face'){
      assert.equal(taps,0);assert.equal(w.paid,true);assert.ok(w.path.includes('b4'),'B3↔B5 uses the B4 connecting passage')
    }else{
      assert.equal(taps,1);assert.equal(w.paid,false);assert.deepEqual(crossed,[false])
      assert.ok(w.path.includes(shibuyaNet.gateFor[t.exit]))
    }
  }
})
test('a gate stops the walk until IC is tapped, and one tap passes once',()=>{
  const w=new ShibuyaWalk('B3W','A8'),gate=w.readers[0]
  w.move(9999);assert.ok(Math.abs(w.distance-gate)<.1);assert.equal(w.paid,true)
  w.move(5);assert.ok(w.distance<gate,'no tap, no passage')
  assert.equal(w.tap(),true);w.move(3);assert.equal(w.paid,false)
  w.move(-6);assert.equal(w.paid,false,'walking back needs another tap')
})
test('platform to Hachiko gate is the up escalator; going back down uses the stair',()=>{
  const out=new ShibuyaWalk('B3E','A8');assert.equal(out.path[out.path.indexOf('b3mid')+1],'hkIn')
  const i=out.path.indexOf('hkIn'),back=out.metres[i]
  out.move(9999);out.tap();out.move(9999);out.move(-(out.length-back)-5);assert.ok(out.distance>=back-.01,'cannot walk down the up escalator')
  const home=new ShibuyaWalk('A8','B3E');assert.ok(home.path.includes('hkIn2')&&!home.path.includes('b3mid')||home.path.indexOf('b3mid2')<home.path.indexOf('b3mid'))
  assert.equal(home.paid,false);const crossed=[];home.onCross=e=>crossed.push(e)
  assert.equal(walkAll(home),1);assert.ok(home.end&&home.paid);assert.deepEqual(crossed,[true])
})
test('each Shibuya course direction lands on a mapped platform face; departures are offered only where trains leave',()=>{
  for(const [code,dir] of [['Z',1],['Z',-1],['DT',1],['DT',-1],['ZD',1],['ZD',-1],['F',1],['F',-1],['FT',1],['FT',-1],['TQ',1],['TQ',-1]])assert.ok(shibuyaFaceAt('渋谷',code,dir),code+dir)
  assert.equal(shibuyaFaceAt('表参道','Z',1),undefined)
  const offered=new Set(shibuyaFaces.flatMap(f=>f.departs.map(s=>s.join())))
  for(const s of ['Z,-1','DT,-1','F,1','TQ,-1'])assert.ok(!offered.has(s),s+' terminates at Shibuya')
  // Face and exit positions are the mapped OSM features.
  const ex=Object.fromEntries(atlas.stations['渋谷'].exits.map(n=>[atlas.exits[n].ref,atlas.exits[n].xy]))
  for(const e of shibuyaExits)assert.deepEqual(exitXY(e.id),ex[e.id])
  const inside=(x,z,ring)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
  const ring=ref=>Object.values(atlas.platforms).find(p=>p.ref===ref&&atlas.stations['渋谷'].platforms.includes(p.way)).ring
  for(const [face,refs] of [['B3E',['1']],['B3W',['2']],['B5S',['3','4']],['B5N',['5','6']]]){
    const [x,z]=shibuyaNet.nodes[face];assert.ok(refs.some(r=>inside(x,z,ring(r))),face+' stands on its mapped platform')
  }
})
test('A8 → A6b street walk follows mapped footways on DEM terrain, clear of buildings and exit wells',()=>{
  const m=shibuyaStreet(cells,'A8','A6b')
  assert.ok(m.length>90&&m.length<160,String(m.length));assert.ok(m.gaps.every(g=>g<1))
  const inside=(x,z,ring)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
  const wells=[exitWell('A8',m.buildings),exitWell('A6b',m.buildings)]
  for(let i=1;i<m.path.length;i++){
    const [a,b]=[m.path[i-1],m.path[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1])
    for(let s=0;s<=l;s+=.5){
      const x=a[0]+(b[0]-a[0])*s/l,z=a[1]+(b[1]-a[1])*s/l
      assert.notEqual(dem.at(x,z),null,'terrain under the path')
      assert.ok(!m.buildings.some(b=>inside(x,z,b.ring)),'path inside a building at '+x.toFixed(1)+','+z.toFixed(1))
      for(const w of wells){const u=(x-w.x)*w.ux+(z-w.z)*w.uz;assert.ok(!w.contains(x,z,.3)||u<.35,'path falls into an exit well')}
    }
  }
  // Each well lies inside its mapped headhouse outline and clear of every other building.
  for(const w of wells){
    assert.ok(w.length>4&&w.width>=1.8,'room for a stair: '+w.length.toFixed(1)+' × '+w.width.toFixed(1))
    for(const u of [.9,w.length/2,w.length-.1])for(const v of [-w.width/2+.05,0,w.width/2-.05]){
      const x=w.x+w.ux*u-w.uz*v,z=w.z+w.uz*u+w.ux*v
      assert.ok(inside(x,z,w.shelter.ring),'well inside the headhouse')
      assert.ok(!m.buildings.some(b=>b!==w.shelter&&inside(x,z,b.ring)),'well clear of other buildings')
    }
  }
})
test('street view: terrain mesh under every step, open only over the exit wells',async()=>{
  globalThis.document??={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{}})})}
  const m=shibuyaStreet(cells,'A8','A6b'),v=new ShibuyaStreetView(m,'A8','A6b',(x,z)=>dem.at(x,z),{A8:{ja:'a',en:'a'},A6b:{ja:'b',en:'b'}})
  const mesh=v.scene.children.find(o=>o.isMesh&&o.geometry.index&&!o.isInstancedMesh)
  const pos=mesh.geometry.attributes.position,idx=mesh.geometry.index,tri=[]
  for(let i=0;i<idx.count;i+=3)tri.push([idx.getX(i),idx.getX(i+1),idx.getX(i+2)].map(k=>[pos.getX(k),pos.getY(k),pos.getZ(k)]))
  const covered=(x,z)=>tri.some(t=>{const [a,b,c]=t,s=(p,q,r)=>(p[0]-r[0])*(q[2]-r[2])-(q[0]-r[0])*(p[2]-r[2]);const d1=s([x,0,z],a,b),d2=s([x,0,z],b,c),d3=s([x,0,z],c,a);return !((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0))})
  // At the two mouths the walker stands on the paved collar laid over the cut terrain cells.
  const apron=(x,z)=>[exitWell('A8',m.buildings),exitWell('A6b',m.buildings)].some(w=>{const u=(x-w.x)*w.ux+(z-w.z)*w.uz,s=(x-w.x)*-w.uz+(z-w.z)*w.ux;return u>-1.64&&u<=.36&&Math.abs(s)<w.width/2+1.64})
  for(let d=0;d<=v.walk.length;d+=.5){const p=v.walk.sample(d);assert.ok(covered(p.x,p.z)||apron(p.x,p.z),'terrain at '+d.toFixed(1)+' m')}
  const w=exitWell('A8',m.buildings);assert.equal(covered(w.x+w.ux*w.length/2,w.z+w.uz*w.length/2),false,'the A8 well is open')
  // Eye height stays above the local terrain the whole way.
  for(let d=0;d<=v.walk.length;d+=2){v.walk.distance=d;const p=v.walk.sample();assert.ok(Math.abs(v.ground(p.x,p.z)-dem.at(p.x,p.z))<.01)}
  v.dispose()
})
test('a whole excursion: platform → Hachiko gate → A8 → street → A6b → Dogenzaka gate → same platform',async()=>{
  globalThis.document??={createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:()=>()=>{}})})}
  const {ShibuyaTrip}=await import('../src/shibuya/trip.ts')
  const platforms=atlas.stations['渋谷'].platforms.map(w=>atlas.platforms[w]),crossed=[]
  const sign={ja:'x',en:'x',accent:'#888888'}
  const trip=new ShibuyaTrip('B3W',{kind:'exit',exit:'A8'},{platforms,cells:undefined,ground:(x,z)=>dem.at(x,z),onCross:e=>crossed.push(e),label:()=>sign,exitLabel:()=>({ja:'x',en:'x'})})
  for(let i=0;i<10&&!trip.inside.walk.end;i++){trip.move(9999);trip.tap()}
  assert.ok(trip.inside.walk.end&&!trip.inside.walk.paid)
  assert.equal(trip.toStreet(),false,'street data not loaded yet');trip.cells=cells
  assert.equal(trip.toStreet(),true);assert.equal(trip.phase,'street')
  assert.equal(trip.reenter(),false,'must walk the street first');trip.move(9999)
  assert.equal(trip.reenter(),true);assert.equal(trip.phase,'return');assert.equal(trip.back.walk.path[0],'A6b')
  assert.equal(trip.home,false);for(let i=0;i<10&&!trip.back.walk.end;i++){trip.move(9999);trip.tap()}
  assert.ok(trip.home);assert.deepEqual(crossed,[false,true])
  trip.dispose()
})
