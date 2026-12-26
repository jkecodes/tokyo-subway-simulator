import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// p58 (p57 QA, 銀座: 「出口 B10 →」 was in none of five views from `?qa-spawn=ginza-free-h`, so QA could not confirm the
// board was still there and clear of the 日比谷線 gate sign it had stood across in p56). Headless, as tests/area-sign-boards
// builds the area: in the area built from each line's train (G09, M16, H09) the exit board naming B10 exists once, on the 日比谷線 unpaid concourse's way to exit B10, facing back toward that concourse, hung over its floor;
// and the board over the foot of the exit B10 stair is there too. Geometry only: how it looks in a browser is 未實測.
// What QA sees from where: docs/qa/dev-spawn.md, "銀座 「出口 B10 →」 board (p58)"; the spawn standing in front of it,
// ginza-b10-board, runs in tests/qa-spawn-run.test.mjs. p62: and it keeps clear of the corridor's walls (EXIT_BOARD_WALL_GAP).
const L=await import('../scripts/stations/clearance-lib.mjs')
globalThis.fetch=async p=>{try{return new Response(readFileSync(new URL('../public'+p,import.meta.url)))}catch{return new Response('',{status:404})}}
const {ComplexControl}=await import('../src/station-access/complex-control.ts')
const {buildArea}=await import('../src/station-access/area/plan.ts')
const {AreaView,isPlaque,hungOf,EXIT_BOARD_WALL_GAP}=await import('../src/station-access/area/view.ts')
const T=await import('three')
const net=L.network
async function area(code){
  const line=Object.values(net).find(l=>l.stops.some(s=>s.code===code))
  const course=L.courses.find(q=>q.line.code===line.code&&q.dir===1),st=course.stations.find(q=>q.stop.code===code)
  const ctl=new ComplexControl();await ctl.prepare(net,course,st)
  for(let i=0;i<1600&&!ctl.settled;i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(ctl.settled,code+' settled')
  const c=ctl.complex,plan=buildArea(c,{passage:ctl.originFace.line})
  return {c,plan,view:new AreaView(plan,c,{...ComplexControl.areaSigns(net,c),code:()=>'G'})}
}
const numbers=m=>String(m.userData.sign?.ja??'').replace(/^出口 /,'').replace(/ →$/,'').split('・')
const seen=[]
for(const code of ['G09','M16','H09'])test(`銀座 (${code} build): the 「出口 B10 →」 board hangs on the 日比谷線 concourse's way to exit B10, facing back toward it`,{timeout:300000},async t=>{
  const {c,plan,view}=await area(code)
  try{
    const own=view.scene.children.filter(isPlaque),boards=own.filter(m=>m.name==='area-exit-board'&&numbers(m).includes('B10'))
    assert.equal(boards.length,1,'one exit board names B10');const m=boards[0],b=hungOf(m)
    assert.equal(m.userData.sign.ja,'出口 B10 →');assert.equal(m.userData.sign.en,'Exit B10 →')
    const e=c.plan.exits.find(x=>x.label==='B10');assert.ok(e,'exit B10')
    const r=plan.runs.find(q=>q.kind==='corridor'&&q.from==='U:H'&&q.role&&'exit' in q.role&&q.role.exit===e.key)
    assert.ok(r,'the exit B10 corridor leaves the 日比谷線 unpaid concourse')
    const U=plan.nodes['U:H'],ax=r.b.x-r.a.x,az=r.b.z-r.a.z,l=Math.hypot(ax,az),s=((b.x-U.x)*ax+(b.z-U.z)*az)/l,off=((b.x-U.x)*az-(b.z-U.z)*ax)/l
    assert.ok(s>3&&s<16&&Math.abs(off)<r.half,`along that corridor: ${s.toFixed(1)} m out, ${off.toFixed(2)} m off its axis`)
    assert.ok((U.x-b.x)*Math.sin(b.yaw)+(U.z-b.z)*Math.cos(b.yaw)>0,'its face looks back toward the concourse')
    const floor=view.sight.floor(b.x,b.z,b.y-2.6);assert.ok(floor!==undefined&&Math.abs(floor-U.y)<.05,'over the concourse floor')
    assert.ok(b.y-floor>2.4&&b.y-floor<2.7,'hung '+(b.y-floor).toFixed(2)+' m over the floor')
    assert.ok(own.some(q=>q.userData.sign?.ja==='出口 B10'),'the board over the exit B10 stair foot')
    // p62 (QA p60, ginza-b10-board-01-front.png: face whole, arrow not hidden, but its right end against the wall corner;
    // p60 headless: its right end 0.14 m in plan from the exit B10 corridor's right side wall, by its corner with the
    // 丸ノ内線 corridors, in the G09 / H09 builds; in the M16 build the box of the wall ending at that corner stood
    // 0.26 m in front of its right end, hiding it from in front). Worked out here on its own, in the scene as drawn
    // (every opaque mesh but the sign plaques: walls, door walls, props): level rays from 14 points along the board
    // (0.2 m apart), in 24 directions, 0.01 m in from its top and bottom edges, meet nothing within EXIT_BOARD_WALL_GAP
    // (0.3 m); it is still 2.6 m wide (not narrowed to get there), its text still 「出口 B10 →」; and read from in front
    // of it (3 and 5 m out on its face's normal, eyes 1.64 m over the floor) nothing stands before either end (0.03 m in).
    assert.ok(Math.abs(b.w-2.6)<1e-6,'drawn 2.6 m wide, '+b.w.toFixed(2))
    assert.ok(!view.boardsAtWall.some(l=>l.includes('B10')),'not named in boardsAtWall')
    view.scene.updateMatrixWorld(true)
    const solids=[];view.scene.traverse(o=>{if(o.isMesh&&!isPlaque(o)){const mt=o.material;if(!(mt?.transparent&&mt.opacity<.5))solids.push(o)}})
    const rc=new T.Raycaster(),ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw),nx=Math.sin(b.yaw),nz=Math.cos(b.yaw)
    let gap=Infinity,what='',endGap=[Infinity,Infinity]
    for(let i=0;i<=13;i++)for(const dy of [-.25,.25])for(let k=0;k<24;k++){
      const u=(i/13-.5)*b.w,a=k*Math.PI/12
      rc.set(new T.Vector3(b.x+ux*u,b.y+dy,b.z+uz*u),new T.Vector3(Math.cos(a),0,Math.sin(a)));rc.far=1
      const hit=rc.intersectObjects(solids,false)[0];if(!hit)continue
      if(hit.distance<gap){gap=hit.distance;what=hit.object.name}
      if(i===0||i===13)endGap[i?1:0]=Math.min(endGap[i?1:0],hit.distance)
    }
    const say=`${gap<Infinity?gap.toFixed(2):'> 1'} m from the nearest thing drawn (${what||'none'}; left / right end ${endGap.map(v=>v<Infinity?v.toFixed(2):'> 1').join(' / ')} m)`
    assert.ok(gap>=EXIT_BOARD_WALL_GAP-.01,say)
    const hidden=[]
    for(const d of [3,5])for(const sgn of [1,-1])for(const dy of [-.23,0,.23]){
      const eye=new T.Vector3(b.x+nx*d,floor+1.64,b.z+nz*d),p=new T.Vector3(b.x+ux*sgn*(b.w/2-.03),b.y+dy,b.z+uz*sgn*(b.w/2-.03)),dir=p.clone().sub(eye),l=dir.length()
      rc.set(eye,dir.normalize());rc.far=l-.01
      const hit=rc.intersectObjects(solids,false)[0];if(hit)hidden.push(`${d} m, ${sgn>0?'right':'left'} end, ${dy}: ${hit.object.name} at ${hit.distance.toFixed(2)} m`)
    }
    assert.deepEqual(hidden,[],'both ends seen from in front')
    seen.push(b)
    t.diagnostic(`(${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)}) yaw ${(b.yaw*180/Math.PI).toFixed(0)}° ${b.w.toFixed(2)} × ${b.h} m, ${s.toFixed(1)} m out from U:H, ${off.toFixed(2)} m off the corridor axis, ${(b.y-floor).toFixed(2)} m over the floor; ${say}`)
  }finally{view.dispose()}
})
// (p59: how far along it depends on the doorways and boards of the line arrived by, 7.8 or 11.3 m out.)
test('銀座: the B10 board hangs on the same stretch of that way, facing the same way, whichever line the area was built from',()=>{
  assert.equal(seen.length,3)
  for(const b of seen.slice(1))assert.ok(Math.hypot(b.x-seen[0].x,b.z-seen[0].z)<4&&Math.abs(b.y-seen[0].y)<.01&&Math.abs(b.yaw-seen[0].yaw)<1e-6)
})
