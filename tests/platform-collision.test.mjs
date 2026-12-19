import test from 'node:test'
import assert from 'node:assert/strict'

// Platform furniture stops the walker (docs/platform-fixes.md). Headless: every platform face is
// built with its drawn footprints (StationFurniture.solids, as the clearance audit records them);
// the walker's own collision decides. No renderer and nothing here claims a look.
const L=await import('../scripts/stations/clearance-lib.mjs')
const {Walker,blockedBy,BODY_RADIUS,flight,endOfExit}=await import('../src/station-access/walker.ts')
const {stationStairSpec,platformGap}=await import('../src/station-access/geometry.ts')
const {clamp}=await import('../src/lines.ts')

/** The walker RailWorld.getOff makes for a face, with that face's solids. */
function walkerFor(c,st,solids){
  const near=st.side*(st.edge+.21),far=st.side<0?-st.edge-clamp(st.width||5.3,4.1,7.7)+.21:platformGap(c,st)-st.edge-.21
  const w=new Walker(st.d,near,{minD:st.d-st.half+.4,maxD:st.d+st.half-.4,minX:Math.min(near,far),maxX:Math.max(near,far)},stationStairSpec(c,st))
  w.solids=solids;return {w,near,far}
}
const G=.1
/** Grid of the platform floor the walker's centre may occupy: inside its apron, off the stair
 * flight and clear of every footprint grown by the body radius. Breadth-first from `from`. */
function reach(w,from){
  const a=w.apron,s=w.stair,nd=Math.ceil((a.maxD-a.minD)/G)+1,nx=Math.ceil((a.maxX-a.minX)/G)+1
  const D=i=>Math.min(a.maxD,a.minD+i*G),X=j=>Math.min(a.maxX,a.minX+j*G)
  const I=d=>Math.round((d-a.minD)/G),J=x=>Math.round((x-a.minX)/G)
  // Blocked cells: each footprint grown by the body radius (checked exactly at the cell centre),
  // and the stair flight's side walls.
  const blocked=new Uint8Array(nd*nx)
  const mark=(d0,d1,x0,x1,test)=>{
    for(let i=Math.max(0,I(d0)-1);i<=Math.min(nd-1,I(d1)+1);i++)for(let j=Math.max(0,J(x0)-1);j<=Math.min(nx-1,J(x1)+1);j++)if(test(D(i),X(j)))blocked[i*nx+j]=1
  }
  const r=BODY_RADIUS
  for(const b of w.solids)mark(b.d0-r,b.d1+r,b.x0-r,b.x1+r,(d,x)=>blockedBy([b],d,x))
  mark(s.d-.05,w.top+.15,s.x-s.width/2-.17,s.x+s.width/2+.17,(d,x)=>d>=s.d-.05&&d<=w.top+.15&&Math.abs(x-s.x)<s.width/2+.17)
  const seen=new Uint8Array(nd*nx),prev=new Int32Array(nd*nx).fill(-1),q=[]
  const k0=I(from.d)*nx+J(from.x)
  if(blocked[k0])return {ok:false}
  seen[k0]=1;q.push(k0)
  for(let h=0;h<q.length;h++){
    const k=q[h],i=Math.floor(k/nx),j=k%nx
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=nd||jj>=nx)continue
      const kk=ii*nx+jj;if(seen[kk]||blocked[kk])continue
      seen[kk]=1;prev[kk]=k;q.push(kk)
    }
  }
  const at=(d,x)=>{const i=I(d),j=J(x);return i>=0&&j>=0&&i<nd&&j<nx?i*nx+j:-1}
  const path=(d,x)=>{let k=at(d,x);if(k<0||!seen[k])return;const out=[];for(;k>=0;k=prev[k])out.push({d:D(Math.floor(k/nx)),x:X(k%nx)});out.reverse();out.push({d,x});return out}
  return {ok:true,reached:(d,x)=>{const k=at(d,x);return k>=0&&!!seen[k]},path}
}
/** Drive a real walker along a grid path (positions, not teleporting). */
function drive(w,path){for(const p of path)w.move(p.d-w.d,p.x-w.x)}

test('every platform face: from the foot of the stair the walker reaches the whole edge where doors open',()=>{
  let faces=0,solids=0
  const bad=[]
  for(const c of L.courses)for(const st of c.stations){
    const m=L.capture(c,st),{w,near}=walkerFor(c,st,m.solids)
    faces++;solids+=m.solids.length
    const s=w.stair,r=reach(w,{d:s.d-.3,x:s.x})
    if(!r.ok){bad.push(`${st.stop.name} ${st.stop.code} ${c.line.code}${c.dir}: stair landing blocked`);continue}
    // Doors stand within the train, which berths at st.d; the boarding line is the apron's near edge.
    const lo=Math.max(w.apron.minD,st.d-c.halfTrain),hi=Math.min(w.apron.maxD,st.d+c.halfTrain)
    for(let d=lo;d<=hi;d+=.5)if(!r.reached(d,near)){bad.push(`${st.stop.name} ${st.stop.code} ${c.line.code}${c.dir}: edge at ${(d-st.d).toFixed(1)} m unreachable`);break}
  }
  assert.deepEqual(bad.slice(0,10),[])
  assert(faces>2000&&solids>faces*5,`${faces} faces, ${solids} solids`)
})

const sample=[['G','G09',1],['G','G01',1],['M','M17',1],['T','T09',-1],['E','E23',1],['J','J03',1],['JC','JC05',1],['DT','DT07',1],['N','N07',1],['I','I22',-1]]
const pick=(code,stop,dir)=>{const c=L.courses.find(c=>c.line.code===code&&c.dir===dir);return {c,st:c.stations.find(s=>s.stop.code===stop)}}

test('sampled platforms: a real walker walks from every sampled door to the stair, climbs it, and back to the door',()=>{
  for(const [code,stop,dir] of sample){
    const {c,st}=pick(code,stop,dir);assert(st,code+stop)
    const m=L.capture(c,st)
    for(const d of [st.d-c.halfTrain+3,st.d-c.halfTrain/2,st.d,st.d+c.halfTrain/2,st.d+c.halfTrain-3]){
      const {w,near}=walkerFor(c,st,m.solids)
      w.d=d;w.x=near
      const s=w.stair,r=reach(w,{d,x:near}),path=r.path(s.d-.3,s.x)
      assert(path,`${stop}: no path from ${(d-st.d).toFixed(0)} m to the stair`)
      drive(w,path)
      assert(Math.abs(w.d-(s.d-.3))<.2&&Math.abs(w.x-s.x)<.2,`${stop}: stopped at ${(w.d-st.d).toFixed(2)},${w.x.toFixed(2)}`)
      w.move(2,0);assert(w.upper,`${stop}: climbs the stair`);assert.equal(w.positionName,'platform-stairs')
      w.move(-3,0);assert(!w.upper)
      const back=reach(w,{d:w.d,x:w.x}).path(d,near);assert(back);drive(w,back)
      assert(Math.abs(w.d-d)<.2&&Math.abs(w.x-near)<.02,`${stop}: back at the door`)
      // Boarding (RailWorld.walkPlatform): a step towards the track at the near edge.
      const x=w.x;w.move(0,-st.side*.3);assert(w.x*st.side<=st.edge+.21+1e-9);assert.equal(w.x,x)
    }
  }
})

test('fittings stop the walker and it slides along them; nothing is passed through',()=>{
  let checked=0
  for(const [code,stop,dir] of sample){
    const {c,st}=pick(code,stop,dir),m=L.capture(c,st)
    for(const b of m.solids.filter(s=>['bench','vending','column','map-stand','sign-stand'].includes(s.kind)).slice(0,6)){
      const {w}=walkerFor(c,st,m.solids)
      const mid=(b.d0+b.d1)/2,cx=(b.x0+b.x1)/2
      // Approach across the platform from each side, and along it from each end.
      for(const [d,x,dd,dx] of [[mid,b.x0-BODY_RADIUS-.6,0,3],[mid,b.x1+BODY_RADIUS+.6,0,-3],[b.d0-BODY_RADIUS-.6,cx,3,0],[b.d1+BODY_RADIUS+.6,cx,-3,0]]){
        if(blockedBy(m.solids,d,x)||d<w.apron.minD||d>w.apron.maxD||x<w.apron.minX||x>w.apron.maxX)continue
        w.upper=false;w.d=d;w.x=x
        const s=w.stair;if(d>=s.d-.5&&d<=w.top+.5)continue
        w.move(dd,dx)
        assert(!(w.d>b.d0-BODY_RADIUS+1e-6&&w.d<b.d1+BODY_RADIUS-1e-6&&w.x>b.x0-BODY_RADIUS+1e-6&&w.x<b.x1+BODY_RADIUS-1e-6),`${stop} ${b.kind}: inside`)
        // Never jumped over it to the far side.
        if(dx)assert(Math.sign(w.x-cx)===Math.sign(x-cx),`${stop} ${b.kind}: passed through`)
        if(dd)assert(Math.sign(w.d-mid)===Math.sign(d-mid),`${stop} ${b.kind}: passed through`)
        checked++
      }
    }
  }
  assert(checked>60,`${checked} approaches`)
  // Sliding: a diagonal push into a long bench keeps the along-track part of the step.
  const {c,st}=pick('G','G09',1),m=L.capture(c,st),b=m.solids.find(s=>s.kind==='bench')
  assert(b)
  const {w}=walkerFor(c,st,m.solids),side=(b.x0+b.x1)/2>w.x?-1:1,x=side<0?b.x0-BODY_RADIUS-.05:b.x1+BODY_RADIUS+.05
  w.d=b.d0+.4;w.x=x;w.move(1,-side*1)
  assert(w.d>b.d0+1.3,'slid along');assert(Math.abs(w.x-x)<.06,'did not enter')
})

test('collision only adds blocking: fare gates still need a tap, stairs, exits and passages are unchanged',()=>{
  const {c,st}=pick('G','G09',1),m=L.capture(c,st),{w}=walkerFor(c,st,m.solids)
  const s=w.stair
  w.d=s.d-.3;w.x=s.x;w.move(2,0);assert(w.upper)
  w.move(w.top+flight.gate+1-w.d,0);assert(w.paid);assert.equal(w.notice,'tap');assert(w.u<flight.gate)
  w.tap();w.move(3,0);assert(!w.paid)
  w.move(300,0);assert.equal(w.positionName,'exit-top');assert(Math.abs(w.u-endOfExit)<1e-6)
  // Upstairs the platform footprints do not apply (they are platform-floor fittings).
  w.solids=[{d0:-1e9,d1:1e9,x0:-1e9,x1:1e9}];const u=w.u;w.move(-1,0);assert(w.u<u)
})
