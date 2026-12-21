import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const {placeProps,propSize}=await import('../src/station-access/concourse-props.ts')
const run={a:{x:0,y:-6,z:0},b:{x:0,y:-6,z:60},width:4.4}

test('props sit on the corridor walls, facing the centre, at the heights of docs/stations/concourse-props.md',()=>{
 const p=placeProps([run],[{x:0,y:-6,z:50}],()=>false)
 const posters=p.filter(q=>q.name==='concourse-poster')
 assert.ok(posters.length>=8,`${posters.length} posters on 60 m`)
 for(const q of p){
  const [,h,d]=propSize[q.name]
  assert.ok(Math.abs(Math.abs(q.x)-(2.2-d/2-.01))<1e-9,'against the wall: '+q.x)
  assert.ok(Math.abs(Math.sin(q.yaw)+Math.sign(q.x))<1e-9,'faces the corridor centre')
  if(q.name==='concourse-hydrant')assert.ok(Math.abs(q.y-(-6+h/2))<1e-9,'stands on the floor')
 }
 for(const q of posters)assert.equal(q.y,-6+1.5)
 // Posters on one wall are at least 2.4 m apart (centre to centre).
 for(const s of [1,-1]){const z=posters.filter(q=>Math.sign(q.x)===s).map(q=>q.z).sort((a,b)=>a-b);for(let i=1;i<z.length;i++)assert.ok(z[i]-z[i-1]>=2.4)}
 assert.equal(p.filter(q=>q.name==='concourse-aed').length,1)
 assert.equal(p.filter(q=>q.name==='concourse-hydrant').length,1)
 const disp=p.filter(q=>q.name==='concourse-display');assert.equal(disp.length,1);assert.ok(Math.abs(disp[0].z-47)<1e-9&&disp[0].y===-4)
})
test('nothing where the walk passes or the wall is cut; narrow-corridor rules leave benches, columns and kiosks out',()=>{
 assert.deepEqual(placeProps([run],[],()=>true),[])
 assert.deepEqual(placeProps([{...run,b:{x:0,y:-6,z:5}}],[],()=>false),[],'runs under 6 m get nothing')
 const names=new Set(placeProps([run],[],()=>false).map(q=>q.name))
 for(const n of names)assert.ok(['concourse-poster','concourse-hydrant','concourse-aed','concourse-display'].includes(n))
 // Sizes match Codex's manifest.
 const m=JSON.parse(readFileSync(new URL('../public/models/concourse-props.json',import.meta.url),'utf8'))
 for(const [n,s] of Object.entries(propSize))assert.deepEqual(m.assets.find(a=>a.name===n).size,s,n)
})

const {GATE_REACH,PROP_GAP,propSpan,solidTest}=await import('../src/station-access/concourse-props.ts')
const T=await import('three')
const overlaps=p=>{const o=[];for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){const a=p[i],b=p[j],[aw]=propSize[a.name],[bw]=propSize[b.name],[al,ah]=propSpan(a.name),[bl,bh]=propSpan(b.name)
  if(Math.hypot(a.x-b.x,a.z-b.z)<(aw+bw)/2+PROP_GAP-1e-9&&a.y-al<b.y+bh&&b.y-bl<a.y+ah)o.push(a.name+'/'+b.name)}return o}
test('every gate line gets an AED and a departure display each side, within reach, on the runs the walk takes',()=>{
  // p43 QA: no departure display in any walk (the gate sat at a corner, between runs too short for the old rule).
  // Platform stair → 5 m paid corridor → gate → 4 m → 30 m corridor to the exit: the gate is at a run end.
  const runs=[{a:{x:0,y:-4,z:0},b:{x:0,y:-4,z:5},width:4.4,d0:10},{a:{x:0,y:-4,z:5},b:{x:4,y:-4,z:5},width:4.4,d0:15},{a:{x:4,y:-4,z:5},b:{x:4,y:-4,z:35},width:4.4,d0:19}]
  const p=placeProps(runs,[{x:0,y:-4,z:5,d:15}],()=>false)
  const disp=p.filter(q=>q.name==='concourse-display'),aed=p.filter(q=>q.name==='concourse-aed')
  assert.equal(disp.length,2,'one before and one beyond the gates')
  assert.equal(aed.length,1,'one AED at the gate area')
  const dist=q=>{for(const r of runs){const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,l=Math.hypot(dx,dz),u=((q.x-r.a.x)*dx+(q.z-r.a.z)*dz)/l,v=Math.abs((q.x-r.a.x)*dz-(q.z-r.a.z)*dx)/l;if(u>=0&&u<=l&&Math.abs(v-(2.2-propSize[q.name][2]/2-.01))<1e-6)return r.d0+u}}
  const d=[...disp,...aed].map(dist)
  assert.ok(d.every(x=>x!==undefined&&Math.abs(x-15)<=GATE_REACH),'within reach: '+d)
  assert.ok(d[0]<15&&d[1]>15,'both sides of the gate line')
  for(const q of [...disp,...aed])assert.equal(q.reader,0)
  assert.deepEqual(overlaps(p),[])
  // A walk with no gate keeps its one AED near its start.
  assert.equal(placeProps([run],[],()=>false).filter(q=>q.name==='concourse-aed').length,1)
})
test('props never overlap one another (posters, hydrants, the AED with its sign, displays)',()=>{
  // Every run length from 6 to 80 m, a gate at different places along it.
  for(let l=6;l<=80;l+=1.3)for(const f of [.2,.5,.8]){
    const r={a:{x:0,y:0,z:0},b:{x:l,y:0,z:0},width:4.4,d0:0},p=placeProps([r],[{x:l*f,y:0,z:0,d:l*f}],()=>false)
    assert.deepEqual(overlaps(p),[],`run ${l.toFixed(1)} m, gate at ${f}`)
  }
})
test('scenery inside a prop, or no wall behind its edges or middle, keeps it off (solidTest over the view\'s boxes)',()=>{
  const wallAt=(x)=>new T.Matrix4().compose(new T.Vector3(x,-6+1.5,30),new T.Quaternion(),new T.Vector3(.13,3,60.12))
  const walls=[wallAt(2.27),wallAt(-2.27)]
  const all=placeProps([run],[{x:0,y:-6,z:50}],()=>false,solidTest(walls))
  assert.ok(all.length>=8,'walls on both sides: '+all.length)
  // No walls at all: nothing hangs in the air.
  assert.deepEqual(placeProps([run],[],()=>false,solidTest([])),[])
  // A stair slab crossing the corridor at 2 m over the floor between z 20 and 26: nothing meets it.
  const slab=new T.Matrix4().compose(new T.Vector3(0,-6+2.1,23),new T.Quaternion(),new T.Vector3(6,.2,6))
  const p=placeProps([run],[],()=>false,solidTest([...walls,slab]))
  assert.ok(p.length>=6)
  const hit=solidTest([slab])
  for(const q of p)assert.ok(!hit(q.x,q.y,q.z,...propSize[q.name].map(v=>v-.004),q.yaw),q.name+' at z '+q.z.toFixed(2))
  // The wall cut by a side corridor (z 10–14 missing on +x): no prop spans the gap.
  const cut=[new T.Matrix4().compose(new T.Vector3(2.27,-4.5,5),new T.Quaternion(),new T.Vector3(.13,3,10)),new T.Matrix4().compose(new T.Vector3(2.27,-4.5,37),new T.Quaternion(),new T.Vector3(.13,3,46)),wallAt(-2.27)]
  const side=placeProps([run],[],()=>false,solidTest(cut)).filter(q=>q.x>0);assert.ok(side.length>=3)
  for(const q of side){
    const w=propSize[q.name][0];assert.ok(q.z+w/2<=10||q.z-w/2>=14,q.name+' over the side corridor at z '+q.z.toFixed(2))
  }
})
