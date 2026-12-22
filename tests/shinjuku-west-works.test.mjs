// 2026-12-19 works in the Shinjuku west underground plaza (p46): the closed JR-side block cannot be entered
// from any side with the game's own walker, the temporary passage walks end to end both ways across its
// whole width, and the 仮設通路 / 工事中 boards face their approaches, are big enough to read from there,
// are in sight from there, and are never a double-sided or mirrored text plane. Headless: canvases stubbed.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
const ctx2d=()=>new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return s=>({width:String(s).length*10});return ()=>{}},set(t,k,v){t[k]=v;return true}})
globalThis.document??={createElement:()=>({width:256,height:256,style:{},getContext:ctx2d,toDataURL:()=>''}),documentElement:{lang:'ja'},fonts:{check:()=>true}}
const {westSite}=await import('../src/shinjuku-commerce/west.ts')
const {westPlaza:W}=await import('../src/shinjuku-commerce/west-footprint.ts')
const {CommerceWalk,canStand,within}=await import('../src/commerce/walk.ts')
const {CommerceView}=await import('../src/commerce/view.ts')
const {hoarding,worksSigns,inClosed,toClosed,CEILING,POST}=await import('../src/shinjuku-west/works.ts')
const {boardHeight,mainTextHeight}=await import('../src/station-passages/boards.ts')

const byCode=c=>westSite.ends.find(e=>e.code===c)
const walker=()=>new CommerceWalk(westSite,byCode('E01'))
const goTo=(w,p)=>{w.look=Math.atan2(w.x-p[0],w.z-p[1]);w.move(w.dist(p),0)}
const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)}
const toPath=(p,path)=>Math.min(...path.slice(1).map((b,i)=>segDist(p,path[i],b)))

test('the closed block is no floor: no standing point anywhere inside it',()=>{
 const [ring]=W.closed,xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
 let inside=0
 for(let x=Math.min(...xs);x<=Math.max(...xs);x+=.25)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=.25)if(inClosed(x,z)){inside++;assert(!within(westSite,x,z),`${x},${z} is floor`)}
 assert(inside>50000)
})

test('the walker cannot enter the closed block from any side, straight on or at an angle, in one long move or in steps',()=>{
 const pieces=hoarding();let tries=0
 for(const {a,b,n} of pieces){
  const c=[(a[0]+b[0])/2+n[0]*.6,(a[1]+b[1])/2+n[1]*.6];if(!canStand(westSite,...c))continue
  for(const turn of [0,-.8,.8,-1.4,1.4])for(const steps of [1,60]){
   const w=walker();[w.x,w.z]=c;w.look=Math.atan2(n[0],n[1])+turn     // facing into the block: forward is -(sin,cos)
   for(let i=0;i<steps;i++){w.move(40/steps,0);assert(!inClosed(w.x,w.z),`entered at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)}
   assert(toClosed([w.x,w.z])>=.15||!inClosed(w.x,w.z));tries++
  }
 }
 assert(tries>400,String(tries))
 // Strafing along the hoarding with a sideways push into it does not slip through a joint either.
 for(const {a,b,n} of pieces.filter((_,i)=>i%7===0)){const w=walker();[w.x,w.z]=[(a[0]+b[0])/2+n[0]*.4,(a[1]+b[1])/2+n[1]*.4];if(!canStand(westSite,w.x,w.z))continue
  w.look=Math.atan2(-(b[0]-a[0]),-(b[1]-a[1]));for(let i=0;i<50;i++){w.move(.3,n[0]*Math.cos(w.look)-n[1]*Math.sin(w.look)>0?-.3:.3);assert(!inClosed(w.x,w.z))}}
})

test('the temporary passage walks end to end in both directions, on its centre line and near both walls',()=>{
 for(const k of ['e01:plaza','m8w:plaza'])for(const seq of [W.paths[k],[...W.paths[k]].reverse()]){
  const w=walker();[w.x,w.z]=seq[0]
  for(const p of seq.slice(1)){goTo(w,p);assert(w.dist(p)<.05,`${k}: stuck before ${p} at ${w.x.toFixed(2)},${w.z.toFixed(2)}`)}
  assert(w.travel>150)
 }
 // The narrow part (promenade → plaza edge) is 4.9 m wide: walk it 2 m off the centre line on each side.
 const [a,b]=W.temporary,l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],v=[-u[1],u[0]]
 for(const off of [-1.95,0,1.95]){
  const p=[a[0]+u[0]*4+v[0]*off,a[1]+u[1]*4+v[1]*off],q=[b[0]+v[0]*off,b[1]+v[1]*off]
  for(const [s,e] of [[p,q],[q,p]]){const w=walker();[w.x,w.z]=s;assert(canStand(westSite,...s),String(s));goTo(w,e);assert(w.dist(e)<.05,`offset ${off}`)}
 }
})

test('hoarding lines every part of the plaza wall that faces the closed block',()=>{
 const pieces=hoarding(),r=W.floor[0][0]
 let len=0;for(const {a,b} of pieces)len+=Math.hypot(b[0]-a[0],b[1]-a[1])
 assert(len>150,'hoarding length '+len.toFixed(1))
 for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])
  for(let t=.5;t<l-.5;t+=.5){const p=[a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l]
   if(toClosed(p)<.3)assert(pieces.some(h=>segDist(p,h.a,h.b)<.05),`bare wall facing the works at ${p.map(v=>v.toFixed(1))}`)}}
 for(const {a,b,n} of pieces){const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];assert(within(westSite,m[0]+n[0]*.3,m[1]+n[1]*.3),'panels face the walkway')}
})

const signs=worksSigns()
const faceNormal=(s,back)=>{const y=s.yaw+(back?Math.PI:0);return [Math.sin(y),Math.cos(y)]}
test('every 仮設通路 / 工事中 board faces its approaches, is in sight there and big enough to read from there',()=>{
 assert(signs.some(s=>s.kind==='works'&&/工事中/.test(s.front.ja)));assert(signs.filter(s=>s.kind==='detour').length>=3)
 assert(signs.some(s=>[s.front,s.back].some(f=>f&&/仮設通路/.test(f.ja))))
 const routes=Object.values(W.paths)
 for(const s of signs){
  const h=boardHeight(s.width),text=mainTextHeight(s.width)
  assert(text>=.15,s.front.ja+': letters '+text.toFixed(2)+' m')
  assert(within(westSite,s.x,s.z),s.front.ja+' stands over the walkway side')
  if(s.hang!==undefined){assert(s.y-h/2>=2.1,'head room under '+s.front.ja);assert(s.y+h/2<=CEILING-.05)}
  else assert(s.y-h/2>=1.4&&s.y+h/2<=CEILING-.1)
  const seen=new Set()
  for(const p of s.seenFrom){
   assert(canStand(westSite,...p),s.front.ja+' from '+p)
   assert(routes.some(r=>toPath(p,r)<3.2),s.front.ja+': '+p+' is on a walking route')
   const dx=p[0]-s.x,dz=p[1]-s.z,d=Math.hypot(dx,dz)
   const back=s.back&&faceNormal(s,false)[0]*dx+faceNormal(s,false)[1]*dz<0
   const n=faceNormal(s,back),cos=(n[0]*dx+n[1]*dz)/d
   assert(cos>=Math.cos(50*Math.PI/180),`${(back?s.back:s.front).ja} seen from ${p}: ${(Math.acos(cos)*180/Math.PI).toFixed(0)}° off its face`)
   // Readable distance: 120 × letter height (a 0.2 m kanji line reads at ~24 m).
   assert(d<=text*120,`${s.front.ja} from ${p}: ${d.toFixed(1)} m for ${text.toFixed(2)} m letters`)
   for(let t=0;t<=.97;t+=.01)assert(within(westSite,p[0]-dx*t,p[1]-dz*t),`${s.front.ja}: wall between ${p} and the board`)
   seen.add(back?'back':'front')
  }
  assert(seen.has('front'),s.front.ja);if(s.back)assert(seen.has('back'),s.back.ja+' (back) has an approach')
 }
})

test('in the drawn plaza every text plane is single-sided and reads the right way round; two-faced boards have both faces',()=>{
 const view=new CommerceView(westSite,byCode('E01')),planes=[]
 view.scene.updateMatrixWorld(true)
 view.scene.traverse(o=>{if(o.isMesh&&o.geometry?.type==='PlaneGeometry'&&o.material?.map){assert.notEqual(o.material.side,T.DoubleSide,o.name);const s=new T.Vector3();o.matrixWorld.decompose(new T.Vector3(),new T.Quaternion(),s);assert(s.x>0&&s.y>0&&s.z>0,'no mirrored scale');if(o.userData.ja)planes.push(o)}})
 const normal=o=>new T.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()))
 for(const s of signs)for(const [f,back] of [[s.front,false],[s.back,true]]){if(!f)continue
  const n=faceNormal(s,back),hit=planes.filter(o=>Math.hypot(o.position.x-s.x,o.position.z-s.z)<.05&&Math.abs(o.position.y-s.y)<.01)
  const facing=hit.filter(o=>{const m=normal(o);return m.x*n[0]+m.z*n[1]>.999})
  assert.equal(facing.length,1,f.ja+': one face toward its readers')
  assert.equal(facing[0].userData.ja,f.ja,'that face carries its own words');assert(Math.abs(facing[0].userData.textHeight-mainTextHeight(s.width))<1e-9)
  assert.equal(hit.length,s.back?2:1,f.ja+': no extra text plane at the board')
 }
 const notices=planes.filter(o=>o.name==='notice')
 assert(notices.length>=10,'works notices along the hoarding: '+notices.length)
 for(const o of notices){const m=normal(o),p=[o.position.x+m.x*.4,o.position.z+m.z*.4];assert(within(westSite,...p),'notice faces the walkway')}
 view.dispose()
})

test('no hoarding post stands in front of a board on the hoarding; the boards stay over the walkway, the hoarding line unmoved',()=>{
 const pieces=hoarding(),postFront=POST.offset+POST.depth/2;let behind=0
 for(const s of worksSigns().filter(s=>s.hang===undefined)){
  const along=[Math.cos(s.yaw),-Math.sin(s.yaw)],face=[Math.sin(s.yaw),Math.cos(s.yaw)]
  const wall=pieces.filter(h=>segDist([s.x,s.z],h.a,h.b)<.3&&h.n[0]*face[0]+h.n[1]*face[1]>.999)
  assert(wall.length,s.front.ja+' is on the hoarding')
  for(const {a,n} of wall){
   const off=(s.x-a[0])*n[0]+(s.z-a[1])*n[1],side=(a[0]-s.x)*along[0]+(a[1]-s.z)*along[1]
   if(Math.abs(side)>s.width/2+.03+POST.depth/2)continue
   behind++
   // The board's backing (0.03 m deep, boards.ts) clears the post at the joint behind it.
   assert(off-.015>postFront,`${s.front.ja}: post at ${a.map(v=>v.toFixed(2))} reaches ${postFront.toFixed(3)} m, board back at ${(off-.015).toFixed(3)} m`)
   assert(off<.3,s.front.ja+' stays on the hoarding, not out in the walkway')
  }
  assert(within(westSite,s.x,s.z)&&!inClosed(s.x,s.z))
 }
 assert(behind>=4,'posts behind boards checked: '+behind)
})
