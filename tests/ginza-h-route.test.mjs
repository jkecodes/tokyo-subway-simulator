import test from 'node:test'
import assert from 'node:assert/strict'

// p56: the whole 日比谷線 way up at 銀座 (H09), walked as a player walks it, for both 日比谷線 platforms (北千住方面,
// dir +1, face H+; 中目黒方面, dir −1, face H−): from the QA spawn just off the train at the platform stair's foot
// (ginza-h-platform / ginza-h-platform-nakameguro), W up the platform stair until the free-walk station area takes over
// on the 日比谷線 paid mezzanine (B2, schematic), along it with the mouse and W to its doorway, W into the doorway (it
// arrives on B1, the 中央改札 paid concourse), on to the 日比谷線 gate, X at its reader and W through. Only the moves a
// key makes (RailWorld.walkPlatformAxis / walkPlatform, the camera's yaw, AreaWalker.tap): no position is set, nothing
// is teleported, the gate line and the fare check are the game's own (the map ride's admission, the fare ledger).
// The headless stand-in for RailWorld is tests/qa-world.mjs (see qa-spawn-run.test.mjs). Nothing here claims a look.
const H=await import('./qa-world.mjs')
const {qaSpawns,run,areaPath,AREA}=H
const {walkTo,follow}=await import('../src/dev/qa-area.ts')
const {flood,reached}=await import('../src/station-access/area/reach.ts')
const {stairArrival}=await import('../src/station-access/area/walker.ts')
const {displayLine}=await import('../src/identity.ts')

const CASES=[['ginza-h-platform',1,'H+','北千住'],['ginza-h-platform-nakameguro',-1,'H-','中目黒']]
for(const [id,dir,face,towards] of CASES){
  test(`銀座 日比谷線 ${towards}方面: platform → stair (W) → B2 mezzanine → doorway (W) → B1 → H gate, X, W (keys only)`,{timeout:240000},async()=>{
    const spawn=qaSpawns.find(s=>s.id===id);assert.ok(spawn,id);assert.equal(spawn.entry.dir,dir)
    const {ok,world,state}=await run(spawn);assert.ok(ok,state);assert.match(state,/^ready/)
    const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<40000,'driver runs away')}return r.value}
    const w=world.walker,st=world.footStation
    assert.equal(st.stop.code,'H09');assert.equal(world.course.dir,dir)
    assert.equal(w.positionName,'platform');assert.ok(w.paid&&!w.upper,'on the platform floor inside the gates')
    assert.equal(world.rot,0,'facing up the stair (toward the train\'s front)')
    assert.ok(Math.abs(w.d-(w.stair.d-1.2))<.07&&Math.abs(w.x-w.stair.x)<.07,'1.2 m short of the stair foot, in line with it')
    // The stair is behind the platform's centre and climbs toward the train's front (station-access/geometry.ts).
    assert.ok(w.stair.d<st.d&&w.top>w.stair.d,'stair foot behind the centre, top toward the front')
    assert.equal(world.complexes.face,face)

    // W up the stair: the platform scene names it 「ホーム階段」, then the area takes over at the top.
    const zones=new Set(),d0=w.d
    for(let i=0;i<400&&!world.inArea;i++){world.walkPlatformAxis(.12,0);if(!world.inArea)zones.add(w.positionName)}
    assert.ok(world.inArea,'the station area took over at the stair top');assert.deepEqual([...zones],['platform','platform-stairs'])
    const climbed=w.d-d0;assert.ok(climbed>9&&climbed<12,`${climbed.toFixed(1)} m of W from the spawn to the area`)
    const a=world.area,plan=a.plan,line=world.complexes.originFace.line;assert.equal(line,'H')
    const g=plan.gates.find(q=>q.line==='H'),top=plan.stairTops[face]
    assert.ok(a.walker.paid,'inside the gates');assert.equal(a.walker.floor,'B2');assert.ok(g.y-a.walker.y>=3.9,'one floor below the gate')
    assert.equal(a.placeName().ja,'銀座駅 B2 改札内（H）')

    // Along the mezzanine to its doorway, through it (W), up to the gate: the plan's own way, walked with yaw + W.
    const path=areaPath(plan,'L:S:'+face,'K:H',['paid']);assert.ok(path,'a paid way from the stair top to the gate')
    const j=path.findIndex(p=>p.jump);assert.ok(j>=1&&path.filter(p=>p.jump).length===1,'one doorway pair on the way')
    assert.ok(Math.abs(plan.nodes[path[j-1].node].y-top.y)<.01&&Math.abs(plan.nodes[path[j].node].y-g.y)<.01,'the doorway joins B2 to the gate floor')
    const places=[],walkers=[a.walker]
    const m={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)
      const A=world.area;if(!A)return;if(A.walker!==walkers.at(-1))walkers.push(A.walker)
      const p=A.placeName().ja;if(places.at(-1)!==p)places.push(p)}}
    assert.ok(drive(walkTo(m,path[0].x,path[0].z,.3))&&drive(follow(m,path)),'walked to K:H')
    const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
    assert.ok(drive(walkTo(m,g.x-g.ux*2.3+px*lane,g.z-g.uz*2.3+pz*lane)),'2.3 m before the H gate, in a lane')
    assert.ok(world.inArea,'never left the area (no platform stair walked down)');assert.equal(world.pendingTransfer,undefined,'no other platform taken')
    assert.equal(walkers.length,2,'through the doorway once (it arrives at its other end)')
    const [b2,b1]=walkers
    assert.ok(b2.travel>8&&b2.travel<20,`${b2.travel.toFixed(1)} m along the B2 mezzanine`)
    assert.ok(b1.travel>3&&b1.travel<12,`${b1.travel.toFixed(1)} m on B1 to 2.3 m before the gate`)
    assert.equal(b1.floor,'B1');assert.ok(Math.abs(b1.y-g.y)<.3,'on the gate floor')
    assert.deepEqual(places,['銀座駅 B2 改札内（H）','銀座駅 B1 改札内（H）'],'HUD place names on the way')
    assert.ok(b1.paid&&b1.permit===0,'still inside the gates, nothing tapped');assert.deepEqual(world.crossings,[],'no gate crossed')

    // W up to the reader, X, W through: out onto the 日比谷線 unpaid concourse.
    assert.ok(drive(walkTo(m,g.x-g.ux*.5+px*lane,g.z-g.uz*.5+pz*lane)),'W up to the reader');assert.equal(b1.atReader,g)
    assert.ok(b1.tap(),'X taps');assert.ok(drive(walkTo(m,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)),'W through')
    assert.equal(b1.paid,false,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once, at the H gate')
    assert.equal(world.area.placeName().ja,'銀座駅 B1 改札外')

    // Both 日比谷線 stair tops of this area reach the H gate inside the gates with no tap (the same collision, flooded).
    for(const f of Object.keys(plan.stairTops).filter(k=>plan.stairTops[k].line==='H')){
      const r=flood(a.index,stairArrival(plan,f,.3),true,{taps:false,portals:true})
      assert.ok(reached(r,{x:g.x-g.ux*2.3+px*lane,z:g.z-g.uz*2.3+pz*lane,y:g.y},1.2,true),f+' reaches the H gate approach')
    }
    // On screen the HUD names the line by the game's own (fictional) display name, not the stand-in's code.
    assert.equal(displayLine('H').name,'恵比寿線')
  })
}
