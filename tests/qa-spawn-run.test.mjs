import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'

// DEV-ONLY QA spawn (docs/qa/dev-spawn.md), run end to end without a browser: every id in the table is
// driven by the real runner (src/dev/qa-runner.ts runQaSpawn) and its step drivers (qa-walk.ts) against
// a headless stand-in for RailWorld. The stand-in builds what the game builds for those steps — the
// platform Walker with the station's own fitting footprints (the clearance-audit capture of Station),
// the real ComplexControl (complex, exit orientation, street model and shops from public/data), the
// ShibuyaTrip with the Shibuya street pack, CommerceWalk and the public links — and mirrors the RailWorld
// methods the runner calls (getOff, walkPlatform, beginComplex, beginShibuya, beginCommerce,
// usePublicLink, crossGate with the two fare wallets). Not modelled: the train simulation (the train
// is taken as berthed at the stop with its doors open) and drawing. Nothing here claims a look.
// p43 QA found shibuya-exit-a6b STOPPED ("toStreet refused") only in the browser; this runs each spawn to
// its final state so that class of bug fails here first.
const H=await import('./qa-world.mjs')
const {L,pub,elements,qaSpawns,qaStart,runQaSpawn,terrain,Walker,doorAt,passageStart,flight,stationStairSpec,platformGap,clamp,baseCode,endAt,publicEnd,atEntrance,entrance,entranceOffset,isSiteOpen,sites,CommerceWalk,canStand,publicChoices,publicLinks,ComplexControl,groundOf,stationSurvey,shibuyaFaceAt,shibuyaLanding,shibuyaTargets,ShibuyaTrip,unzip,FareWallet,destination,icFare,FareLedger,fareStop,tracksidePlan,StationArea,AREA,handBuilt,boardingState,doorLine,areaTapIn,areaPath,floorAhead,openYaw,yawAlong,OPEN_AHEAD,descend,laneTo,platformTo,net,sign,World,run,setCurrent}=H
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
/** The camera yaw of a guided or street view looks at `p` from `eye` (within `tol` rad). */
function faces(view,eye,delta,p,tol=.05){
  const d=view.walk.distance,a=view.walk.sample(d-delta),b=view.walk.sample(d+delta)
  return angle(Math.atan2(a.x-b.x,a.z-b.z)+view.look,Math.atan2(eye.x-p.x,eye.z-p.z))<tol
}
const covered=[]
/** Every instance of the meshes named `name`: world position and yaw (deduplicated over a model's parts). */
function instances(scene,name){
  const out=[],m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),k=new T.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{if(!o.isInstancedMesh||o.name!==name)return
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld).decompose(p,q,k)
      if(!out.some(v=>Math.hypot(v.x-p.x,v.z-p.z)<.05&&Math.abs(v.y-p.y)<.05))out.push({x:p.x,y:p.y,z:p.z,yaw:new T.Euler().setFromQuaternion(q,'YXZ').y})}})
  return out
}

for(const spawn of qaSpawns){
  test('runs to ready: '+spawn.id,{timeout:240000},async t=>{
    const {ok,world,state}=await run(spawn)
    t.diagnostic(state+' · '+world.frames+' frames')
    assert.ok(ok,spawn.id+': '+state)
    assert.match(state,/^ready/,spawn.id)
    // p56: the tag's timing attributes (docs/qa/dev-spawn.md, "Timing attributes"): whole ms and a frame count (0 for a
    // commerce spawn that only stands: it waits for no frame).
    {const ds=elements.get('qa-spawn-tag').dataset
      for(const k of ['tLoad','tReady','tSettled','tPaused','frames'])assert.match(String(ds[k]),/^\d+$/,'data-'+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+' = '+ds[k])
      assert.equal(ds.settled,'settled')
      t.diagnostic(`t-load ${ds.tLoad} ms · t-ready ${ds.tReady} ms · t-settled ${ds.tSettled} ms · ${ds.frames} frames`)}
    // p57: data-t-walk, the wall ms inside the step drivers: whole ms, within t-ready (0 when no step walks).
    {const ds=elements.get('qa-spawn-tag').dataset;assert.match(String(ds.tWalk),/^\d+$/,'data-t-walk = '+ds.tWalk);assert.ok(+ds.tWalk<=+ds.tReady,'t-walk within t-ready')}
    assert.equal(world.boarded,false,'never steps back onto the train')
    const last=spawn.steps.at(-1),w=world.walker
    // No spawn writes a fare: the IC balances are the game's starting ones, whatever the gates did.
    assert.equal(world.fares.ic,0);assert.equal(world.fares.cash,2000)
    switch(last.do){
      case 'stand':{
        const c=world.commerce.walk
        assert.equal(c.site.id,last.site);assert.deepEqual([c.x,c.z],[...last.at]);assert.ok(canStand(c.site,c.x,c.z))
        assert.equal(w.paid,false,'a commerce spawn stays outside the gates')
        if(last.offers){
          // p52: standing in the link's F zone, facing through it (the HUD button reads its label).
          const l=publicLinks.find(q=>q.id===last.offers.split(':')[0]),t=last.offers.endsWith(':out')?l.from:l.to
          assert.ok(world.commercialChoices.some(q=>q.key===last.offers),spawn.id+' offers '+last.offers)
          assert.ok(-Math.sin(c.look)*(t.at[0]-c.x)-Math.cos(c.look)*(t.at[1]-c.z)>0,spawn.id+' faces the threshold')
        }
        break
      }
      case 'stair-landing':
        assert.ok(w.upper&&w.paid&&Math.abs(w.u-last.u)<.1&&w.permit===0&&world.crossings.length===0,spawn.id)
        assert.equal(world.rot,Math.PI);break
      case 'area-enter':{
        // The free-walk station area (p50): handed over at the stair top; the camera faces what the spawn names.
        assert.ok(world.inArea,'in the station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
        const yaw=a.view.yaw,fwd={x:-Math.sin(yaw),z:-Math.cos(yaw)}
        if(last.toward==='concourse'){
          assert.ok(aw.paid&&world.crossings.length===0,'inside the gates, no gate crossed');assert.equal(aw.permit,0)
          const t=a.plan.stairTops[world.complexes.face];assert.ok(Math.hypot(aw.x-t.x,aw.z-t.z)<1,'on the stair-top landing')
          // p53: along the way in as far as the landing sees it (ginza-free-paid faced a wall 1.3 m off, straight at K).
          const face=world.complexes.face,path=areaPath(a.plan,'L:S:'+face,'K:'+line,['paid'])??areaPath(a.plan,'S:'+face,'K:'+line,['paid'])
          const along=yawAlong(a,path);assert.ok(along!==undefined,'a point of the way in is in sight')
          assert.ok(angle(yaw,openYaw(a,along))<1e-9,'facing along the way into the paid concourse')
          // (Not simply toward K: at 銀座 the 銀座線 landing reaches its paid concourse through a doorway pair, K is 130 m off.)
          const t2=a.plan.stairTops[face];assert.ok(fwd.x*-t2.ux+fwd.z*-t2.uz>-.2,'not back down the platform stair')
        }else if(last.toward==='gate'){
          // p53: the line's own gate, 2.3 m ahead in a lane, from the paid side, not tapped (through any doorway pair).
          const g=a.plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
          assert.ok(aw.paid&&aw.permit===0&&world.crossings.length===0,'inside the gates, no gate crossed, no tap')
          const along=(aw.x-g.x)*g.ux+(aw.z-g.z)*g.uz,lat=(aw.x-g.x)*px+(aw.z-g.z)*pz
          assert.ok(Math.abs(along+2.3)<.2&&Math.abs(lat-lane)<.2,`${along.toFixed(2)} m along, ${lat.toFixed(2)} m across the ${line} gate`)
          assert.ok(Math.abs(aw.y-g.y)<.3,'on the gate floor');assert.ok(fwd.x*g.ux+fwd.z*g.uz>.95,'facing through the gate')
          assert.equal(aw.atReader,undefined,'short of its reader: X there taps, W walks up to the gate line')
          // p55 (ginza-free-m QA: exit B4's stair rising through the passage doorway's wall at 1 o'clock, 11 m off): no
          // stair treads (flightBoxes, colour 0xb9b6ad) hit by a fan of rays from the eye within 20 m. Geometry only.
          {const sc=a.view.scene,ray=new T.Raycaster(),o=new T.Vector3(aw.x,aw.y+1.64,aw.z),seen=[];ray.far=20;sc.updateMatrixWorld(true)
            for(let d=-60;d<=60;d+=3)for(let p=-24;p<=33;p+=3){const t=yaw-d*Math.PI/180,q=p*Math.PI/180
              ray.set(o,new T.Vector3(-Math.sin(t)*Math.cos(q),Math.sin(q),-Math.cos(t)*Math.cos(q)))
              const h=ray.intersectObjects(sc.children,true).find(h=>h.object.isMesh&&h.object.visible);if(h?.object.userData.color===0xb9b6ad)seen.push(d+'° '+h.distance.toFixed(1)+' m')}
            assert.deepEqual(seen,[],'stair treads in sight from the gate pose')}
        }else if(last.toward==='mezzanine'){
          // p53: the line's own paid mezzanine below the gate floor, short of its doorway up, facing it.
          const g=a.plan.gates.find(q=>q.line===line),top=a.plan.stairTops[world.complexes.face]
          assert.ok(aw.paid&&world.crossings.length===0,'inside the gates');assert.ok(Math.abs(aw.y-top.y)<.3&&g.y-aw.y>=2,`on the mezzanine (${aw.floor}), below the gate floor`)
          const d=a.plan.portals.filter(p=>p.zone==='paid'&&Math.abs(p.y-aw.y)<.3).sort((p,q)=>Math.hypot(p.x-aw.x,p.z-aw.z)-Math.hypot(q.x-aw.x,q.z-aw.z))[0]
          assert.ok(d&&Math.hypot(d.x-aw.x,d.z-aw.z)<6,'its doorway up is a few metres ahead');assert.ok(fwd.x*(d.x-aw.x)+fwd.z*(d.z-aw.z)>0,'facing it')
        }else{
          assert.ok(!aw.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once')
          const U=a.plan.nodes['U:'+line],K=a.plan.nodes['K:'+line];assert.ok(Math.hypot(aw.x-U.x,aw.z-U.z)<.3,'at the unpaid concourse node')
          assert.ok(angle(yaw,openYaw(a,Math.atan2(-(U.x-K.x),-(U.z-K.z))))<1e-9,'facing away from the gate')
        }
        break
      }
      case 'exit-walk':{
        if(world.inArea){
          // The free-walk station area (p50): the walker went out through its gate once and along the area's corridors.
          const a=world.area,c=a.complex,e=c.plan.exits.find(x=>x.label===last.label),aw=a.walker,t=a.plan.exitTops[e.key]
          assert.ok(e,'exit '+last.label);assert.deepEqual(world.crossings,[false],'tapped out once at the platform gate')
          if(last.until==='street'){
            assert.ok(a.onStreet,'out on the street');assert.equal(a.street.exit,e.key)
            if(last.face==='shops'){
              const {scenePoints}=await import('../src/dev/qa-runner.ts')
              const st=a.street.view,eye=st.eye(),signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
              assert.ok(signs.length>0,'shopfronts drawn at this exit')
              const p=signs.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
              assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<40,'a shop sign within 40 m');assert.ok(faces(st,eye,1.2,p),'facing it')
              assert.ok(st.walk.distance<st.walk.length,'still on the street walk, short of the far exit')
            }
            break
          }
          assert.equal(aw.paid,false)
          if(last.until==='top'){
            assert.ok(Math.hypot(aw.x-t.x,aw.z-t.z)<AREA.stairHalf+.3&&Math.abs(aw.y-t.y)<1,'just below the exit top')
            // Walking on goes out once the street model is in.
            const t0=performance.now();for(;!a.onStreet&&performance.now()-t0<60000;){world.walkPlatform(.05,0);await new Promise(r=>setTimeout(r,20))}
            assert.ok(a.onStreet,spawn.id+': out onto the street from the top')
          }
          if(last.until==='stair-foot'){
            const F=a.plan.nodes['F:'+e.key],E=a.plan.nodes['E:'+e.key],d=Math.hypot(aw.x-F.x,aw.z-F.z)
            assert.ok(d>.9&&d<1.6,`${d.toFixed(2)} m from the stair foot`)
            const yaw=a.view.yaw,fwd={x:-Math.sin(yaw),z:-Math.cos(yaw)},l=Math.hypot(E.x-F.x,E.z-F.z)
            assert.ok((fwd.x*(E.x-F.x)+fwd.z*(E.z-F.z))/l>.99,'facing up the stair');assert.ok(E.y>F.y+1,'the exit stair rises from here')
          }
          if(last.until==='prop'){
            const {scenePoints}=await import('../src/dev/qa-runner.ts')
            const ps=scenePoints(a.view.scene,n=>n==='prop:'+last.prop),eye={x:aw.x,z:aw.z}
            const p=ps.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
            assert.ok(p,'the prop is drawn');assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<4.5,'standing in front of it')
            const yaw=a.view.yaw;assert.ok(angle(yaw,Math.atan2(-(p.x-eye.x),-(p.z-eye.z)))<.05,'facing the '+last.prop)
            if(last.prop==='concourse-aed'){
              // p48 QA (ginza-gate-props): ready in front of the AED cabinet by the gates, the cabinet's front toward the
              // walker (on the corridor wall, not behind it), and the gate it serves with its departure displays.
              const q=instances(a.view.scene,'prop:'+last.prop).sort((u,v)=>Math.hypot(u.x-eye.x,u.z-eye.z)-Math.hypot(v.x-eye.x,v.z-eye.z))[0]
              const d=Math.hypot(q.x-eye.x,q.z-eye.z);assert.ok(d<=3.4,`${d.toFixed(2)} m from the AED`)
              assert.ok((Math.sin(q.yaw)*(eye.x-q.x)+Math.cos(q.yaw)*(eye.z-q.z))/d>.3,'the AED faces the walker')
              assert.ok(Math.abs(q.y-1.25-aw.y)<.05,'the cabinet at its height over this floor (not floating)')
              const g=a.plan.gates.find(x=>x.line===world.complexes.originFace.line),{GATE_REACH}=await import('../src/station-access/concourse-props.ts')
              assert.ok(Math.hypot(q.x-g.x,q.z-g.z)<=GATE_REACH,'the AED within reach of the gate the walker came out through')
              const ds=instances(a.view.scene,'prop:concourse-display').filter(v=>Math.hypot(v.x-g.x,v.z-g.z)<=GATE_REACH)
              for(const side of [-1,1])assert.ok(ds.some(v=>((v.x-g.x)*g.ux+(v.z-g.z)*g.uz)*side>=1),'a departure display '+(side<0?'before':'past')+' the gate')
            }
          }
          if(last.until==='corridor')assert.ok(aw.travel>5,'part-way along the corridor')
          break
        }
        const trip=world.complexTrip,e=trip.exit
        assert.equal(e.label,last.label);assert.equal(world.crossings.filter(x=>!x).length,1,'tapped out once at the platform gate')
        const walk=trip.inside.walk
        assert.equal(walk.paid,false)
        if(last.until==='corridor')assert.ok(Math.abs(walk.distance-walk.length*.45)<.07)
        if(last.until==='stair-foot'){
          const i=walk.path.indexOf('F:'+e.key),foot=walk.metres[i]
          assert.ok(Math.abs(walk.distance-Math.max(0,foot-1.2))<.07,`${walk.distance} vs foot ${foot}`)
          // Ahead of the spawn the walk climbs the exit stair to the street.
          assert.ok(walk.sample(walk.length).y>walk.sample(foot).y+1,'the exit stair rises from here')
          assert.equal(trip.inside.look,0,'facing along the walk, up the stair')
        }
        if(last.until==='top'){
          assert.ok(walk.end&&trip.phase==='inside'&&!trip.sealed)
          // F at the top would go out: once the street model is in, toStreet() accepts.
          const t0=performance.now();while(!trip.streetReady&&performance.now()-t0<60000)await new Promise(r=>setTimeout(r,20))
          assert.ok(trip.toStreet(),spawn.id+': toStreet from the top')
        }
        if(last.until==='prop'){
          const {scenePoints}=await import('../src/dev/qa-runner.ts')
          const v=trip.inside,eye=walk.sample(),ps=scenePoints(v.scene,n=>n==='prop:'+last.prop)
          const p=ps.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
          assert.ok(p,'the prop is drawn');assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<4.5,'standing in front of it')
          assert.ok(faces(v,eye,.55,p),'facing the '+last.prop)
        }
        if(last.until==='street'){
          assert.equal(trip.phase,'street')
          if(last.face==='shops'){
            const {scenePoints}=await import('../src/dev/qa-runner.ts')
            const st=trip.street,eye=st.eye(),signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
            assert.ok(signs.length>0,'shopfronts drawn at this exit')
            const p=signs.sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0]
            assert.ok(Math.hypot(p.x-eye.x,p.z-eye.z)<40,'a shop sign within 40 m (A10: the nearest drawn sign is about 27 m from the street walk)');assert.ok(faces(st,eye,1.2,p),'facing it')
            assert.ok(st.walk.distance<st.walk.length,'still on the street walk, short of the far exit')
          }
        }
        break
      }
      case 'shibuya-exit':
        assert.equal(world.shibuya.phase,'street');assert.equal(world.shibuya.inside.walk.paid,false);break
      case 'platform-end':{
        const st=world.footStation,c=world.course
        assert.ok(!w.upper&&w.paid,'on the platform, inside the gates')
        assert.ok(Math.abs(w.d-(last.end>0?w.apron.maxD:w.apron.minD))<.12&&Math.abs(w.x-st.side*(st.edge+last.lane))<.07,`${w.d} ${w.x}`)
        assert.equal(world.rot,last.end>0?0:Math.PI)
        if(spawn.id==='speed-board'){
          // The board (trackside.ts: on the left of the ridden track, 0.46 m face at 1.95 m, facing an approaching
          // train) stands ahead, readable from here, and no part of the station stands between.
          const b=tracksidePlan(c).boards.filter(q=>(q.d-w.d)*last.end>0).sort((p,q)=>Math.abs(p.d-w.d)-Math.abs(q.d-w.d))[0]
          assert.ok(b&&Math.abs(b.d-w.d)<20,`board ${b&&Math.abs(b.d-w.d).toFixed(1)} m ahead`)
          assert.equal(last.end,1,'the board face looks toward −d (toward an approaching train): read from lower d')
          const eye={d:w.d,x:w.x,y:stationStairSpec(c,st).floor+1.6},to={d:b.d-.05,x:-2.35,y:1.95}
          const m=L.capture(c,st)
          const hit=m.prims.find(p=>{let t0=0,t1=1
            for(const [k,lo,hi] of [['d',p.d0,p.d1],['x',p.x0,p.x1],['y',p.y0,p.y1]]){
              const o=eye[k],v=to[k]-eye[k]
              if(Math.abs(v)<1e-9){if(o<lo||o>hi)return false;continue}
              let a=(lo-o)/v,z=(hi-o)/v;if(a>z)[a,z]=[z,a];t0=Math.max(t0,a);t1=Math.min(t1,z);if(t0>t1)return false
            }
            return true})
          assert.equal(hit,undefined,`sight line blocked by ${hit?.tag} ${hit?.key}`)
        }
        break
      }
      case 'reader':{
        const st=world.footStation
        if(world.inArea){const aw=world.area.walker;assert.ok(!aw.paid&&aw.atReader&&aw.permit===0,'at the reader, outside the gate, not tapped')}
        else{assert.ok(w.upper&&!w.paid&&w.atReader&&w.permit===0,'at the reader, outside the gate, not tapped');assert.equal(world.rot,Math.PI)}
        // The practice machine (panel.ts `fare-machine`) is offered here: destination of this stop and direction.
        assert.equal(destination(st.stop.code,world.course.dir),'G08')
        assert.equal(world.ledger.ic,1000,'fare ledger IC as the game starts it')
        break
      }
      case 'stair-foot':{
        // p56: on the platform inside the gates (no gate crossed), 1.2 m short of the stair foot in line with it, facing
        // up it (the stair climbs toward +d, rot 0): W from here climbs it.
        assert.ok(!w.upper&&w.paid&&world.crossings.length===0&&w.permit===0,'on the platform, inside the gates, not tapped')
        assert.equal(world.skips,0,'the spawn never skips time');assert.equal(w.positionName,'platform')
        assert.ok(Math.abs(w.d-(w.stair.d-1.2))<.07&&Math.abs(w.x-w.stair.x)<.07,'1.2 m short of the stair foot, in line with it')
        assert.equal(world.rot,0,'facing up the stair');assert.ok(w.top>w.stair.d)
        break
      }
      case 'board-door':{
        // On the platform inside the gates (never through a gate), in front of a door within reach, facing the track:
        // the boarding test says G boards here (the stand-in's train is berthed with its doors open).
        const st=world.footStation
        assert.ok(!w.upper&&w.paid&&world.crossings.length===0,'on the platform, inside the gates')
        assert.equal(world.skips,0,'the spawn never skips time')
        const b=world.boarding;assert.equal(b.why,'ok',JSON.stringify(b));assert.ok(b.inFront&&b.toEdge===0)
        assert.ok(Math.abs(w.x-st.side*(st.edge+last.lane))<.07,'at the boarding lane')
        assert.equal(world.rot,st.side*Math.PI/2,'facing the track')
        break
      }
      case 'face-prop':{
        // p56: straight in front of the gate-area prop, facing its centre, out through the gate once (the map ride's
        // admission), and the face it shows drawn from art that is not blank (painted again on a recording context).
        assert.ok(world.inArea&&!world.area.onStreet,'in the station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
        assert.ok(!aw.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once at the platform gate')
        const {propLabel}=await import('../src/dev/qa-runner.ts'),{propInfo,FACE,propSize,GATE_REACH}=await import('../src/station-access/concourse-props.ts')
        const p=a.view.propPlaces.filter(q=>q.name===last.prop).sort((u,v)=>Math.hypot(u.x-aw.x,u.z-aw.z)-Math.hypot(v.x-aw.x,v.z-aw.z))[0]
        const d=Math.hypot(p.x-aw.x,p.z-aw.z),fx=Math.sin(p.yaw),fz=Math.cos(p.yaw)
        assert.ok(Math.abs(d-last.at)<=.25&&d>=1.15&&d<=1.65,`${d.toFixed(2)} m from the ${last.prop} (asked ${last.at})`)
        assert.ok((fx*(aw.x-p.x)+fz*(aw.z-p.z))/d>.97,'straight in front of its face')
        assert.ok(angle(a.view.yaw,Math.atan2(-(p.x-aw.x),-(p.z-aw.z)))<.02,'facing it')
        assert.ok(Math.abs(a.view.pitch-Math.atan2(p.y-(aw.y+1.64),d))<.01,'looking at its centre')
        assert.ok(Math.abs(aw.y-a.plan.gates.find(g=>g.line===line).y)<.3,'on the gate floor')
        assert.ok(instances(a.view.scene,'prop:'+last.prop).some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.05&&Math.abs(q.y-p.y)<.05),'its model is drawn there')
        const g=a.plan.gates.find(q=>q.line===line);assert.ok(Math.hypot(p.x-g.x,p.z-g.z)<=(last.exit?15:GATE_REACH),'by the '+line+' gate')
        const station=a.complex.plan.station,info=propInfo({path:a.plan.gates.map(q=>q.node),complex:a.complex}),label=propLabel(a.view.propPlaces,p,station,info)
        assert.ok(state.includes(label.text),'the ready note names what it faces: '+label.text)
        const art=await import('../src/station-access/prop-art.ts')
        const rec={texts:[],fills:new Set()},ctx=new Proxy({},{get(t,k){
          if(k in t)return t[k]
          if(k==='fillText')return s=>{rec.texts.push(String(s));rec.fills.add(String(t.fillStyle))}
          if(k==='fill'||k==='fillRect')return ()=>{rec.fills.add(String(t.fillStyle))}
          if(k==='stroke')return ()=>{rec.fills.add(String(t.strokeStyle))}
          if(k==='createLinearGradient')return ()=>({addColorStop(){}})
          return ()=>{}
        },set(t,k,v){t[k]=v;return true}})
        if(last.prop==='concourse-aed'){
          const sign=[];a.view.scene.traverse(o=>{if(o.name==='prop-face:aed-sign'&&Math.hypot(o.position.x-p.x,o.position.z-p.z)<.2&&o.position.y>p.y)sign.push(o)})
          assert.equal(sign.length,1,'its AED sign hangs above it');art.paint(ctx,art.aedArt());assert.ok(rec.texts.includes('AED'))
        }else{
          const kind=last.prop==='concourse-poster'?'poster':'display',[w,h,dep]=propSize[last.prop],[,,fzz]=FACE[last.prop],out=fzz*dep+.0015
          const faces=[];a.view.scene.traverse(o=>{if(o.name==='prop-face:'+kind&&Math.hypot(o.position.x-(p.x+fx*out),o.position.z-(p.z+fz*out))<.02&&Math.abs(o.position.y-p.y)<.02)faces.push(o)})
          assert.equal(faces.length,1,'its face is drawn on it');const key=faces[0].material.map.name
          let a2
          if(kind==='poster'){assert.equal(key,`poster:${station}:${label.design}`);a2=art.posterArt(label.design,station)}
          else{const b=info.gates[p.reader??0];assert.ok(key.startsWith(`display:${station}:${b.line}:`),key);a2=art.displayArt(b,Number(key.split(':').at(-1)))
            assert.match(label.text,new RegExp(b.line+'　発車案内'))}
          art.paint(ctx,a2)
          assert.ok(rec.texts.some(t=>t.trim())&&rec.fills.size>=2,'the face is not blank: '+JSON.stringify({texts:rec.texts.length,fills:rec.fills.size}))
          if(kind==='poster')for(const s of label.text.slice(label.text.indexOf('「')+1,-1).split(' '))assert.ok(rec.texts.includes(s),'title line painted: '+s)
          else assert.ok(rec.texts.some(t=>t.startsWith(station+'駅')),'the display names the station')
          t.diagnostic(key+' · '+rec.texts.slice(0,4).join(' / '))
        }
        break
      }
      case 'face-exit-board':{
        // p58: on the unpaid side, `at` m straight in front of the exit board naming the exit, facing its centre, out
        // through the gate once (the map ride's admission), never through a doorway on the way, and nothing else in the
        // way: the whole board within the view, no opaque part of the scene between the eye and its middle (centre, and
        // 0.6 of its half width to either side at 0.9 of its half height), and no other hanging board across it on the
        // view (nearer it, or up to 6 m beyond it). p62: and the rays to its four corners (0.95 / 0.9 in) are clear too
        // (p58 to p61 they were only reported: at 銀座 the right end of 「出口 B10 →」 stood into, then against, the side
        // wall at the corner with the 丸ノ内線 corridors; area/view.ts now keeps exit boards EXIT_BOARD_WALL_GAP clear of
        // solids, docs/qa/dev-spawn.md).
        assert.ok(world.inArea&&!world.area.onStreet,'in the station area');const a=world.area,aw=a.walker
        assert.ok(!aw.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once at the platform gate')
        const {isPlaque,hungOf}=await import('../src/station-access/area/view.ts')
        const own=a.view.scene.children.filter(isPlaque),nums=m=>String(m.userData.sign?.ja??'').replace(/^出口 /,'').replace(/ →$/,'').split('・')
        const m=own.filter(q=>q.name==='area-exit-board'&&nums(q).includes(last.exit)).sort((p,q)=>Math.hypot(p.position.x-aw.x,p.position.z-aw.z)-Math.hypot(q.position.x-aw.x,q.position.z-aw.z))[0]
        assert.ok(m,'an exit board names exit '+last.exit);const b=hungOf(m),d=Math.hypot(b.x-aw.x,b.z-aw.z),fx=Math.sin(b.yaw),fz=Math.cos(b.yaw)
        assert.ok(Math.abs(d-last.at)<=.25,`${d.toFixed(2)} m from the board (asked ${last.at})`)
        assert.ok((fx*(aw.x-b.x)+fz*(aw.z-b.z))/d>.97,'straight in front of its face')
        assert.ok(angle(a.view.yaw,Math.atan2(-(b.x-aw.x),-(b.z-aw.z)))<.02,'facing it')
        assert.ok(Math.abs(a.view.pitch-Math.atan2(b.y-(aw.y+1.64),d))<.01,'looking at its centre')
        assert.ok(b.y-aw.y>2.3&&b.y-aw.y<2.8,'hung over the walker\'s floor: '+(b.y-aw.y).toFixed(2))
        assert.ok(state.includes('「'+m.userData.sign.ja+'」'),'the ready note gives its text: '+m.userData.sign.ja)
        const cam=new T.PerspectiveCamera(66,16/9,.05,420),eye=new T.Vector3(aw.x,aw.y+1.64,aw.z)
        cam.position.copy(eye);cam.rotation.set(a.view.pitch,a.view.yaw,0,'YXZ');cam.updateMatrixWorld();a.view.scene.updateMatrixWorld(true)
        const ux=Math.cos(b.yaw),uz=-Math.sin(b.yaw),at=([s,k])=>new T.Vector3(b.x+ux*s*b.w/2,b.y+k*b.h/2,b.z+uz*s*b.w/2)
        const middle=[[0,0],[-.6,-.9],[.6,-.9],[.6,.9],[-.6,.9]].map(at),corners=[[-.95,-.9],[.95,-.9],[.95,.9],[-.95,.9]].map(at)
        for(const p of [...middle,...corners]){const n=p.clone().project(cam);assert.ok(Math.abs(n.x)<1&&Math.abs(n.y)<1&&n.z<1,'within the view (16:9)')}
        const meshes=[];a.view.scene.traverse(o=>{if(o.isMesh&&o!==m)meshes.push(o)})
        // (Only names and distances go into a message: a hit holds the whole scene.)
        const cut=p=>{const rc=new T.Raycaster(eye,p.clone().sub(eye).normalize(),.05,eye.distanceTo(p)-.02),h=rc.intersectObjects(meshes,true).find(q=>!q.object.material?.transparent)
          return h?`${h.object.name||h.object.type} at ${h.distance.toFixed(2)} m (board ${eye.distanceTo(p).toFixed(2)} m)`:''}
        for(const p of middle){const c=cut(p);assert.ok(!c,'the line to the board\'s middle is cut by '+c)}
        t.diagnostic('corner rays: '+corners.map(p=>cut(p)||'clear').join(' | '))
        for(const p of corners){const c=cut(p);assert.ok(!c,'the line to a corner of the board is cut by '+c)}
        const fwd=[-Math.sin(a.view.yaw),-Math.cos(a.view.yaw)],seen=q=>{const qx=Math.cos(q.yaw),qz=-Math.sin(q.yaw),r={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,d:Infinity}
          for(const [s,k] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const vx=q.x+qx*s*q.w/2-eye.x,vz=q.z+qz*s*q.w/2-eye.z,vy=q.y+k*q.h/2-eye.y,dd=vx*fwd[0]+vz*fwd[1]
            if(dd<.3)return undefined;const sx=(vx*fwd[1]-vz*fwd[0])/dd,sy=vy/dd;r.x0=Math.min(r.x0,sx);r.x1=Math.max(r.x1,sx);r.y0=Math.min(r.y0,sy);r.y1=Math.max(r.y1,sy);r.d=Math.min(r.d,dd)}
          return r}
        const sb=seen(b),across=[]
        for(const q of own){if(q===m)continue;const v=seen(hungOf(q));if(!v||v.d>sb.d+6)continue
          if(v.x0<sb.x1+.004&&v.x1>sb.x0-.004&&v.y0<sb.y1+.004&&v.y1>sb.y0-.004)across.push(q.userData.sign?.ja??q.name)}
        assert.deepEqual(across,[],'other boards across it on the view')
        t.diagnostic(`${m.userData.sign.ja} at (${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)}) yaw ${(b.yaw*180/Math.PI).toFixed(0)}°, walker (${aw.x.toFixed(2)}, ${aw.y.toFixed(2)}, ${aw.z.toFixed(2)}) view yaw ${(a.view.yaw*180/Math.PI).toFixed(1)}° pitch ${(a.view.pitch*180/Math.PI).toFixed(1)}°`)
        break
      }
      case 'face-machine':{
        // p65 (issue #17): in front of the ticket machine by the line's gate, outside the gates, within its reach (the HUD's
        // 券売機 button and Y open it), out through the gate once (the map ride's admission); no fare is touched.
        assert.ok(world.inArea&&!world.area.onStreet,'in the station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
        assert.ok(!aw.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once at the platform gate')
        const {machineFront}=await import('../src/station-access/area/machines.ts'),m=a.machine
        assert.ok(m&&m.place.line===line,'at a '+line+' ticket machine (its button is offered)')
        const f=machineFront(m.place),d=Math.hypot(f.x-aw.x,f.z-aw.z),fx=Math.sin(m.place.yaw),fz=Math.cos(m.place.yaw)
        assert.ok(Math.abs(d-last.at)<=.25,`${d.toFixed(2)} m from its front (asked ${last.at})`)
        assert.ok((fx*(aw.x-f.x)+fz*(aw.z-f.z))/d>.97,'straight in front of it')
        assert.ok(angle(a.view.yaw,Math.atan2(-(f.x-aw.x),-(f.z-aw.z)))<.02,'facing it')
        assert.deepEqual([world.ledger.cash,world.ledger.ic],[5000,1000],'the ledger as the game starts it')
        assert.ok(state.includes('券売機・ICチャージ'),'the ready note names it')
        break
      }
      case 'area-door':{
        // p68/p69: 新宿's free-walk area has a doorway off each commerce line's unpaid concourse into the site that line's
        // gate opens on (whichever line arrives); the spawn stands before the arriving line's (or `line`'s), or goes through.
        const own=last.line??world.complexes.originFace.line,{shopEntrance}=await import('../src/station-access/complex-control.ts')
        const site=shopEntrance(net,world.complexes.complex,own).site
        if(last.through){assert.ok(!world.inArea&&world.commerce,'through the doorway into the site');assert.equal(world.commerce.walk.site.id,site.id);break}
        assert.ok(world.inArea&&!world.area.onStreet,'in the station area');const a=world.area,aw=a.walker,d=a.plan.portals.find(p=>p.to<0&&p.toLine==='shop:'+own)
        assert.ok(!aw.paid,'outside the gates');assert.ok(d,'the '+own+' doorway into '+site.title)
        const along=(d.x-aw.x)*d.ux+(d.z-aw.z)*d.uz;assert.ok(Math.abs(along-last.at)<=.3,`${along.toFixed(2)} m before its door line (asked ${last.at})`)
        assert.ok(angle(a.view.yaw,Math.atan2(-(d.x-aw.x),-(d.z-aw.z)))<.05,'facing it')
        break
      }
      default:assert.fail(last.do)
    }
    // p53: a spawn left in the station area faces at least 1.5 m of floor (not a wall at arm's length), except one that
    // faces a wall prop on purpose (it stands 2.5 m from it), or a ticket machine (p65: 1 m from it).
    if(world.inArea&&!world.area.onStreet&&!(last.do==='exit-walk'&&last.until==='prop')&&last.do!=='face-prop'&&last.do!=='face-machine'){
      const ahead=floorAhead(world.area,world.area.view.yaw,OPEN_AHEAD);t.diagnostic('floor ahead '+ahead.toFixed(1)+' m')
      assert.ok(ahead>=OPEN_AHEAD-1e-9,`${spawn.id}: a wall ${ahead.toFixed(1)} m ahead`)
    }
    covered.push(spawn.id)
  })
}

// p52: from each of the four Shinagawa vertical-move spawns, what the player then does — F at the threshold,
// (for a stair or the escalator) W along the flight to its far end, F again — lands one storey away.
const shinagawaMoves={
  'shinagawa-takanawa-stair-top':{then:'shinagawa-takanawa-stair-west-foot:out',site:'shinagawa-takanawa-street',down:true},
  'shinagawa-takanawa-lift':{site:'shinagawa-takanawa-street',down:true},
  'shinagawa-konan-stair-top':{then:'shinagawa-konan-stair-foot:out',site:'shinagawa-konan-street',down:true},
  'shinagawa-konan-escalator':{then:'shinagawa-konan-escalator-top:out',site:'shinagawa-east-west-2f',down:false},
}
for(const [id,m] of Object.entries(shinagawaMoves))test('p52 '+id+': F (and W along the flight, F) lands on the expected level',async()=>{
  const spawn=qaSpawns.find(s=>s.id===id),{ok,world,state}=await run(spawn);assert.ok(ok,state)
  const key=spawn.steps.at(-1).offers,start=world.commerce.walk.elevation
  assert.ok(world.usePublicLink(key),key)
  const lift=world.commerceLift
  if(lift){assert.ok(lift.liftSeconds>0);world.clockNow+=lift.liftSeconds;world.tickPublicLift()}
  if(m.then){
    const l=publicLinks.find(q=>q.id===m.then.split(':')[0]),goal=l.from.at
    let w=world.commerce.walk;assert.equal(w.site.id,l.from.site,'on the flight')
    for(let i=0;i<300&&!world.commercialChoices.some(c=>c.key===m.then);i++){w.look=Math.atan2(w.x-goal[0],w.z-goal[1]);world.walkPlatform(.2,0)}
    assert.ok(world.commercialChoices.some(c=>c.key===m.then),'walked to the far end: '+m.then+' offered')
    assert.ok(world.usePublicLink(m.then),m.then)
  }
  const end=world.commerce.walk
  assert.equal(end.site.id,m.site);assert.ok(canStand(end.site,end.x,end.z))
  const dy=end.elevation-start
  if(m.down)assert.ok(dy<-5.5,id+' one storey down: '+dy.toFixed(2));else assert.ok(dy>5.5&&Math.abs(end.elevation)<.05,id+' up on the 2F floor: '+dy.toFixed(2))
  assert.equal(world.walker.paid,false,'still outside the gates');assert.equal(world.fares.ic,0)
})

// p52: at 銀座 (one paid area, each line's own surveyed 中央改札 gate), a player who comes up any platform stair of any line
// into the free-walk area walks to that line's gate, is stopped at the gate line until they tap at its reader, and with
// the tap walks out onto the unpaid side: once through, past that line's own gate, with the fare check of that line.
for(const [line,stop] of [['G','G09'],['M','M16'],['H','H09']])for(const dir of [1,-1])test(`銀座 free-walk area: up the ${line} (${dir>0?'+':'−'}) stair, the ${line} gate stops the walker until a tap, then lets it out`,{timeout:240000},async()=>{
  const {areaPath,follow,walkTo}=await import('../src/dev/qa-area.ts')
  const {world,state}=await run({id:'ginza-tap-'+line+dir,title:'',shows:'',entry:{kind:'ride',line,stop,dir},steps:[{do:'alight',near:'stair'},{do:'area-enter',toward:'concourse'}]})
  assert.match(state,/^ready/);assert.ok(world.inArea,'in the station area')
  const codes=[],cross=world.crossGate.bind(world);world.crossGate=(enter,code,name)=>{codes.push(code);return cross(enter,code,name)}
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const m={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  const a=world.area,plan=a.plan,face=world.complexes.face,g=plan.gates.find(q=>q.line===line)
  assert.equal(plan.stairTops[face].line,line)
  const path=areaPath(plan,'L:S:'+face,'K:'+line,['paid'])
  assert.ok(path,'a way inside the gates from the stair top to the '+line+' concourse')
  assert.ok(drive(walkTo(m,path[0].x,path[0].z,.3))&&drive(follow(m,path)),'walked to the '+line+' paid concourse');assert.ok(world.area.walker.paid)
  const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux,at=k=>[g.x+g.ux*k+px*lane,g.z+g.uz*k+pz*lane]
  assert.ok(drive(walkTo(m,...at(-2.3))),'up to the gate lane')
  // No tap: the gate line holds.
  drive(walkTo(m,...at(2.3)));const w=world.area.walker
  assert.ok(w.paid,'still inside the gates');assert.equal(w.notice,'tap');assert.deepEqual(world.crossings,[],'no gate crossed')
  assert.equal(w.atReader?.line,line,'at the '+line+' reader');assert.ok(w.tap(),'tap')
  assert.ok(drive(walkTo(m,...at(2.3))),'through the gate');assert.equal(world.area.walker,w)
  assert.ok(!w.paid,'outside the gates');assert.deepEqual(world.crossings,[false],'tapped out once');assert.deepEqual(codes,[line],'through the '+line+' gate')
  const U=plan.nodes['U:'+line];assert.ok(drive(walkTo(m,U.x,U.z,.2)),'on to the '+line+' unpaid concourse')
})

test('every spawn id was run to its final state headless',()=>{
  assert.deepEqual([...covered].sort(),qaSpawns.map(s=>s.id).sort())
})

test('ginza-fare-g09-g08 then plays the IC fare: top-up ¥1,000, tap in, ride to 新橋, tap out → ¥822',async()=>{
  // After the spawn, what the player does (each call is what a button or key does), to prove the
  // check QA makes is reachable from this spawn point without any written wallet state.
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const area=world.inArea,w=area?world.area.walker:world.walker,g=area?world.area.plan.gates.find(q=>q.line===world.complexes.originFace.line):undefined
  assert.ok(world.fares.topUp(),'ticket machine top-up');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)area?w.move(-g.ux*.12,-g.uz*.12):w.move(-.12,0)
  assert.equal(w.paid,true,'tapped in');assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false})
  // Off at 新橋 G08 (same direction), through its gate.
  const g08=world.course.stations.find(s=>s.stop.code==='G08');world.footStation=g08
  assert.ok(world.crossGate(false));assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822)
})

test('a pause the game makes after a frame hitch does not hold a spawn; a player pause is waited out and shown',{timeout:120000},async()=>{
  // Game.frame pauses itself when a frame takes over 2 s (SwiftShader, while a big scene is built). The runner
  // waited through every pause, so a spawn could sit at "exit-walk …" for ever (p48 QA: ikebukuro-exit-14 at 12 m).
  const spawn=qaSpawns.find(s=>s.id==='ikebukuro-exit-14')
  let fired=false,stage='on',resumed=0
  const hitch={running:()=>{if(!fired&&H.current.frames>=10){fired=true;stage='pause'}return stage==='on'},
    resumeAfterHitch:()=>{if(stage!=='pause')return false;stage='on';resumed++;return true}}
  const a=await run(spawn,hitch)
  assert.ok(fired,'the hitch happened during the spawn');assert.ok(a.ok,a.state);assert.match(a.state,/^ready/)
  assert.equal(resumed,1,'resumed once, after the hitch');assert.deepEqual(a.world.crossings,[false],'still tapped out once at the gate')
  // The player's own pause (Esc) is not resumed by the runner: the tag says the game is paused; after it the spawn goes on.
  let seen='',left=false
  const own={running:()=>{const f=H.current.frames,p=f>=8&&f<108;if(p&&f>8)seen||=elements.get('qa-spawn-tag')?.textContent??'';if(f>=108)left=true;return !p},resumeAfterHitch:()=>false}
  const b=await run(spawn,own)
  assert.ok(left,'the pause was waited out');assert.ok(b.ok,b.state);assert.match(b.state,/^ready/)
  assert.match(seen,/game paused: resume to go on/)
  // While walking, the tag shows how far the walk has come (so a slow walk reads as moving).
  assert.equal(typeof elements.get('qa-spawn-tag').dataset.progress,'string')
  // p53: a hitch pause on the frame right after ready (the built scene's first frames) is resumed too, then the runner
  // settles (src/dev/qa-runner.ts QA_SETTLE); the spawn's end state is untouched.
  let late=false,lateResumed=0,lateStage='on'
  const after={running:()=>{if(!late&&/^ready/.test(elements.get('qa-spawn-tag')?.dataset.state??'')){late=true;lateStage='pause'}return lateStage==='on'},
    resumeAfterHitch:()=>{if(lateStage!=='pause')return false;lateStage='on';lateResumed++;return true}}
  const c=await run(qaSpawns.find(s=>s.id==='ginza-board-door'),after)
  assert.ok(late,'the hitch came after ready');assert.ok(c.ok,c.state);assert.match(c.state,/^ready/)
  assert.equal(lateResumed,1,'resumed after ready');assert.equal(lateStage,'on');assert.equal(elements.get('qa-spawn-tag').dataset.settled,'settled')
})

test('the G09 → G08 fare journey in node: top-up, tap in, down to a door, G boards, 新橋: up its stair to the reader (keys only), tap out → IC ¥822',async()=>{
  // From ginza-fare-g09-g08's end (at the reader outside the gates), each call is what a button or key does: the
  // 券売機 IC チャージ button, then X at the reader and W through the gate (the same area drivers the spawns use), down
  // the platform stair, along to a door at the boarding lane, G (getOn, the real boarding test on a berthed train),
  // and off at 新橋 (G08) through its gate. The fare is the practice wallet's own (fares.ts); nothing is written.
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const platform={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),tap:()=>!!world.walker?.tap()}
  const areaMover={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  assert.ok(world.fares.topUp(),'券売機 → IC チャージ');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
  if(world.inArea)assert.ok(drive(areaTapIn(areaMover,world.complexes.originFace.line,world.complexes.face)),'tap in and down the stair')
  else{const w=world.walker;assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)world.walkPlatformAxis(-.12,0)}
  assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false},'tapped in on the practice IC')
  assert.ok(drive(descend(platform)),'down onto the platform');assert.ok(!world.walker.upper&&world.walker.paid)
  // To the door nearest the stair foot, 0.4 m from the edge (where the HUD hint says 「ここで乗車できます（G）」).
  const c=world.course,st=world.footStation,t=world.train,stair=stationStairSpec(c,st)
  const doorsAt=(p)=>doorLine({halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth},p.d)
    .filter(q=>Math.abs(q.d-p.d)<=p.half-.3&&q.d<stationStairSpec(c,p).d-.6).sort((a,b)=>Math.abs(a.d-stair.d)-Math.abs(b.d-stair.d))
  const door=doorsAt(st)[0]
  assert.ok(drive(platformTo(platform,door.d,world.walker.x)));assert.ok(drive(laneTo(platform,door.d,st.side*(st.edge+.4))))
  assert.equal(world.boarding.why,'ok');assert.equal(world.boarded,false)
  assert.ok(world.getOn(),'G boards');assert.ok(world.riding&&!world.walker)
  // 新橋 (the next stop this way), off at a door short of its stair, out through its gate.
  const g08=c.stations.find(s=>s.stop.code==='G08');assert.equal(g08.index,st.index+1);world.sim={current:g08,position:g08.d}
  const off=doorsAt(g08)[0];world.passengerChoice(off.car);assert.ok(world.getOff(off.z),'off at 新橋')
  // p56: the plain player route to the 新橋 reader (docs/controls.md, docs/qa/dev-spawn.md), keys only, no 0 key: along the
  // platform by the lane at the track edge, across to the stair's foot (the HUD's 「階段入口」 point), W up the stair until
  // the station area takes over at its top, on with the mouse and W to the 銀座線 gate, W to its reader, X, W through.
  const {stairFoot}=await import('../src/dev/qa-walk.ts'),{walkTo,follow}=await import('../src/dev/qa-area.ts')
  const fw=world.walker,g08st=world.footStation;assert.equal(g08st.stop.code,'G08');assert.equal(fw.positionName,'platform')
  assert.ok(fw.stair.d<g08st.d&&fw.top>fw.stair.d,'the 新橋 stair: foot behind the platform centre, climbing toward the train\'s front')
  for(let i=0;i<4000&&!(world.complexes.settled&&world.complexes.face);i++)await new Promise(r=>setTimeout(r,25))
  assert.ok(world.complexes.settled&&world.areaReady,'新橋 is a free-walk station area')
  assert.ok(drive(stairFoot(platform,g08st.side*(g08st.edge+.6))),'along the platform to the stair foot');assert.ok(!fw.upper&&fw.paid)
  const zones=new Set();for(let i=0;i<400&&!world.inArea;i++){world.walkPlatformAxis(.12,0);if(!world.inArea)zones.add(fw.positionName)}
  assert.ok(world.inArea,'W up the stair: the area takes over at its top');assert.deepEqual([...zones],['platform','platform-stairs'])
  const a=world.area,ap=a.plan,face=world.complexes.face,gl=world.complexes.originFace.line
  assert.equal(ap.station,'新橋');assert.equal(gl,'G');assert.equal(a.walker.floor,'B1');assert.equal(a.placeName().ja,'新橋駅 B1 改札内（G）')
  const g=ap.gates.find(q=>q.line==='G'),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
  const top=ap.stairTops[face];assert.ok(Math.hypot(g.x-top.x,g.z-top.z)<14,'the gate about 10 m from the stair top');assert.ok(Math.abs(g.y-top.y)<.3,'on the same floor (B1)')
  const am={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}},aw=a.walker
  const path=areaPath(ap,'L:S:'+face,'K:G',['paid'])??areaPath(ap,'S:'+face,'K:G',['paid']);assert.ok(path&&!path.some(q=>q.jump),'no doorway on the way')
  assert.ok(drive(walkTo(am,path[0].x,path[0].z,.3))&&drive(follow(am,path)),'on to the gate')
  assert.ok(drive(walkTo(am,g.x-g.ux*.5+px*lane,g.z-g.uz*.5+pz*lane)),'W up to the reader');assert.equal(aw.atReader,g)
  assert.ok(aw.travel<16,`${aw.travel.toFixed(1)} m from the stair top to the reader`)
  assert.ok(aw.paid&&aw.permit===0);assert.deepEqual(world.fares.riding,{from:'G09',to:'G08',paper:false},'still held: nothing tapped on the way')
  const crossed=world.crossings.length
  assert.ok(aw.tap(),'X taps');assert.ok(drive(walkTo(am,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)),'W through');assert.ok(!aw.paid,'outside the gates')
  assert.deepEqual(world.crossings.slice(crossed),[false],'tapped out once, at the 新橋 銀座線 gate');assert.equal(a.placeName().ja,'新橋駅 B1 改札外')
  assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822);assert.equal(world.fares.cash,1000);assert.equal(world.fares.riding,undefined)
})

test('p54 to-gate (the 0 key) at 新橋: off the G09 → G08 practice ride, up to 2.3 m before the G gate, still paid, nothing tapped; then W, X, W → IC ¥822',{timeout:240000},async()=>{
  // The same journey as above, but off at 新橋 at the door farthest from its stair (Gemini's real-Chrome QA got this far
  // and could not find the way up the 新橋 stair to the reader). Then the helper, then what QA does at the gate.
  const {runQaToGate}=await import('../src/dev/qa-runner.ts')
  const {walkTo,follow}=await import('../src/dev/qa-area.ts')
  const {world}=await run(qaSpawns.find(s=>s.id==='ginza-fare-g09-g08'))
  const drive=g=>{let r=g.next(),n=0;while(!r.done){world.frame();r=g.next();assert.ok(++n<20000,'driver runs away')}return r.value}
  const platform={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),tap:()=>!!world.walker?.tap()}
  const m={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  assert.ok(world.fares.topUp())
  if(world.inArea)assert.ok(drive(areaTapIn(m,world.complexes.originFace.line,world.complexes.face)),'tap in and down the stair')
  else{const w=world.walker;assert.ok(w.tap());for(let i=0;i<40&&!w.paid;i++)world.walkPlatformAxis(-.12,0)}
  assert.ok(drive(descend(platform)))
  const c=world.course,st=world.footStation,t=world.train,stair=stationStairSpec(c,st)
  const doorsAt=p=>doorLine({halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth},p.d)
    .filter(q=>Math.abs(q.d-p.d)<=p.half-.3).sort((a,b)=>Math.abs(a.d-stationStairSpec(c,p).d)-Math.abs(b.d-stationStairSpec(c,p).d))
  const door=doorsAt(st).filter(q=>q.d<stair.d-.6)[0]
  assert.ok(drive(platformTo(platform,door.d,world.walker.x)));assert.ok(drive(laneTo(platform,door.d,st.side*(st.edge+.4))))
  assert.ok(world.getOn(),'G boards at 銀座')
  const g08=c.stations.find(s=>s.stop.code==='G08');world.sim={current:g08,position:g08.d}
  const off=doorsAt(g08).at(-1);world.passengerChoice(off.car);assert.ok(world.getOff(off.z),'off at 新橋, the door farthest from the stair')
  assert.ok(off.d>world.walker.top,'that door is past the stair top: the helper has to walk round the stair')
  const held={from:'G09',to:'G08',paper:false},crossed=[...world.crossings]
  const helper=async()=>{setCurrent(world);try{return await runQaToGate({world,alive:()=>true,running:()=>true,view(){}})}finally{setCurrent(undefined)}}
  const tag=()=>elements.get('qa-spawn-tag').dataset
  const atGate=()=>{
    assert.ok(world.inArea,'in the 新橋 station area');const a=world.area,aw=a.walker,line=world.complexes.originFace.line
    assert.equal(a.plan.station,'新橋');assert.equal(line,'G')
    const g=a.plan.gates.find(q=>q.line===line),lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
    const along=(aw.x-g.x)*g.ux+(aw.z-g.z)*g.uz,lat=(aw.x-g.x)*px+(aw.z-g.z)*pz,yaw=a.view.yaw
    assert.ok(Math.abs(along+2.3)<.2&&Math.abs(lat-lane)<.2,`${along.toFixed(2)} m along, ${lat.toFixed(2)} m across the G gate`)
    assert.ok(Math.abs(aw.y-g.y)<.3,'on the gate floor');assert.ok(-Math.sin(yaw)*g.ux-Math.cos(yaw)*g.uz>.95,'facing through the gate')
    assert.ok(aw.paid,'still inside the gates');assert.equal(aw.permit,0,'not tapped');assert.equal(aw.atReader,undefined,'short of the reader')
    assert.deepEqual(world.fares.riding,held,'IC G09 → G08 still held');assert.equal(world.fares.ic,1000);assert.equal(world.fares.cash,1000)
    assert.deepEqual(world.crossings,crossed,'the helper crossed no gate');assert.equal(world.boarded,false)
    return {a,aw,g,lane,px,pz}
  }
  assert.ok(await helper(),tag().state);assert.equal(tag().qaSpawn,'to-gate');assert.match(tag().state,/^ready \(G gate 2\.3 m ahead/);assert.equal(tag().settled,'settled')
  const {a,g}=atGate()
  // From elsewhere on the paid side (back to the stair-top landing of the G platform stair): the same stop.
  const back=areaPath(a.plan,'L:S:'+world.complexes.face,'K:G',['paid']).reverse()
  assert.ok(drive(walkTo(m,back[0].x,back[0].z,.3))&&drive(follow(m,back)),'back to the stair-top landing');assert.ok(Math.hypot(a.walker.x-g.x,a.walker.z-g.z)>5)
  assert.ok(await helper(),tag().state);assert.match(tag().state,/^ready/)
  const {aw,lane,px,pz}=atGate()
  // What QA does: W up to the reader, X taps, W through. The practice wallet charges the fare at the crossing.
  assert.ok(drive(walkTo(m,g.x-g.ux*.5+px*lane,g.z-g.uz*.5+pz*lane)),'W up to the reader');assert.equal(aw.atReader,g)
  assert.ok(aw.tap(),'X taps');assert.ok(drive(walkTo(m,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)),'W through');assert.ok(!aw.paid,'outside the gates')
  assert.deepEqual(world.crossings,[...crossed,false],'tapped out once, at the 新橋 G gate')
  assert.equal(world.fares.ic,1000-icFare);assert.equal(world.fares.ic,822);assert.equal(world.fares.cash,1000);assert.equal(world.fares.riding,undefined)
  // Outside the gates the helper refuses (it never taps back in).
  assert.equal(await helper(),false);assert.match(tag().state,/^STOPPED at to-gate: outside the gates/);assert.equal(world.fares.ic,822)
})

test('boarding: the walker boards only in front of an open door, within reach of the edge, inside the gates',()=>{
  const c=L.courses.find(q=>q.line.code==='G'&&q.dir===-1),st=c.stations.find(s=>s.stop.code==='G09'),tr=c.line.train
  const train={halfTrain:c.halfTrain,carLength:tr.length,cars:tr.count,doorPositions:()=>tr.doors,doorWidth:tr.doorWidth}
  const sim={currentIndex:st.index,position:st.d,phase:'open',speed:0,doors:1,currentSide:st.side,dwell:15}
  const door=doorLine(train,st.d).sort((a,b)=>Math.abs(a.d-st.d)-Math.abs(b.d-st.d))[0]
  const at=(d,lane,more={})=>boardingState({walker:{d,x:st.side*(st.edge+lane),upper:false,paid:true,...more.walker},platform:st,sim:{...sim,...more.sim},train})
  assert.equal(at(door.d,.4).why,'ok')
  assert.equal(at(door.d,.4).closesIn,15)
  const tol=tr.doorWidth/2-.18
  assert.equal(at(door.d+tol-.01,.4).why,'ok');assert.equal(at(door.d+tol+.05,.4).why,'door')
  assert.ok(Math.abs(at(door.d+1,.4).along+1)<1e-9,'the hint points back to the door')
  assert.equal(at(door.d,.64).why,'ok');assert.equal(at(door.d,.9).why,'edge');assert.ok(Math.abs(at(door.d,.9).toEdge-.25)<1e-9)
  assert.equal(at(door.d,.4,{walker:{paid:false}}).why,'not-paid')
  assert.equal(at(door.d,.4,{walker:{upper:true}}).why,'stairs')
  assert.equal(at(door.d,.4,{sim:{phase:'closing',doors:.6}}).why,'doors-closed')
  assert.equal(at(door.d,.4,{sim:{phase:'opening',doors:.5}}).why,'arriving')
  assert.equal(at(door.d,.4,{sim:{phase:'driving',position:st.d-80,speed:9,doors:0}}).why,'arriving')
  assert.equal(at(door.d,.4,{sim:{currentIndex:st.index+1,position:st.d+300}}).why,'no-train')
  // With no train in, the hint already points at where its door will stop (the platform door marks).
  assert.equal(at(door.d,.4,{sim:{currentIndex:st.index+1,position:st.d+300}}).inFront,true)
})

test('the closed works area of the west plaza cannot be walked into',async()=>{
  const {world}=await run(qaSpawns.find(s=>s.id==='shinjuku-west-closed-edge'))
  const c=world.commerce.walk,{westPlaza}=await import('../src/shinjuku-commerce/west-footprint.ts')
  const edge=Math.min(...westPlaza.closed[0].map(p=>p[0]))
  for(let i=0;i<60;i++)c.move(.3,0)
  assert.ok(c.x<edge,`stopped at x ${c.x.toFixed(2)} before the closed edge ${edge}`)
  assert.ok(!canStand(c.site,edge+3,-60),'inside the closed block is not floor')
})
