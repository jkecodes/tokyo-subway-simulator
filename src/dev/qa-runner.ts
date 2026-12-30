/**
 * DEV-ONLY runner for `?qa-spawn=<id>` (docs/qa/dev-spawn.md). Game.qaSpawn imports it only inside
 * `if(import.meta.env.DEV)`. Each step calls the function a player's key or click would call
 * (beginCommerce, usePublicLink, getOff, walkPlatform, Walker.tap, beginComplex, beginShibuya,
 * toStreet), so collision, the gate lanes and the fare wallet all apply unchanged. A refused step
 * stops the spawn where it is and says so; it never sets a paid flag, a permit or a ticket.
 */
import * as T from 'three'
import type {RailWorld} from '../scene/world.ts'
import {canStand} from '../commerce/walk.ts'
import {stationStairSpec} from '../station-access/geometry.ts'
import {flight} from '../station-access/walker.ts'
import {doorLine} from '../station-access/boarding.ts'
import {plateTime} from '../platform-service/dispatch.ts'
import {shibuyaFaceAt,shibuyaLanding} from '../shibuya/plan.ts'
import {linkEnds,lookToward,type QaSpawn,type QaStep} from './qa-spawn.ts'
import {alongTo,backTo,climbTo,drive as driveFrames,guidedTo,laneTo,lookOffset,nearestAlong,nodeDistance,platformTo,stairFoot,tapOut,type GuidedMover,type PlatformMover} from './qa-walk.ts'
import {areaPath,areaTapOut,doorSafePath,follow,openYaw,pathFromHere,pathToPoint,stuck,walkTo,yawAlong,yawToward,type AreaMover} from './qa-area.ts'
import {propInfo,type PropPlace} from '../station-access/concourse-props.ts'
import {posterArt,posterDesigns} from '../station-access/prop-art.ts'
import {AREA} from '../station-access/area/plan.ts'
import {AREA_MACHINE,machineFront} from '../station-access/area/machines.ts'
import {hungOf,isPlaque} from '../station-access/area/view.ts'
import {QA_SETTLE,SettleMeter,longFrames} from './qa-settle.ts'

export interface QaHost{
  world:RailWorld
  /** The game still exists (not disposed). */
  alive:()=>boolean
  /** The game is running (not paused or loading). */
  running:()=>boolean
  /** Refresh the HUD for the camera mode, as Game does after getting off. */
  view:()=>void
  /** If the game paused itself after a frame hitch (not the player's pause), resume it and say true. */
  resumeAfterHitch?:()=>boolean
  /** Have the game call `listener` right after Game.frame makes its hitch pause (undefined: stop). Dev server only. */
  onHitch?:(listener:(()=>void)|undefined)=>void
}
const frame=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()))
/** After `ready`: the runner keeps resuming the game's own hitch pause (never the player's) and judges when the scene has
 * gone quiet (SettleMeter, src/dev/qa-settle.ts). History: p53 added the window (the first frames after a spawn build
 * the area or the street, the hitch pause came up over the screenshot, and nothing resumed it); p56 made it 30 s and
 * added the hitch guard (`QaHost.onHitch`); p57 (issue #14) measures calm in wall time as well as in frames, waits for
 * loads in flight, and writes why it ended (`data-settled-reason`, `data-settle-*`). */
export {QA_SETTLE} from './qa-settle.ts'
/** Wall-time bounds (s) of the free-walk area spawns (p55): the complex settling before the area is built, and the
 * concourse prop models drawing once the area is (placement itself is synchronous: AreaView.propPlaces). */
export const QA_AREA={settle:240,props:120} as const
class Stop extends Error{}
/** Runs started so far: the hitch guard belongs to the newest. */
let runs=0
/** Camera height over the area walker's floor (AreaView.render: camera at y + 1.64). */
const EYE=1.64

/** p56: what a gate-area prop shows, in words for the ready note (a poster's title: its two largest bold lines, in
 * reading order; a departure display's header and directions; the AED's sign). The faces are the ones drawProps paints:
 * the same designs (posterDesigns over the placed posters, in placement order) and the same boards (propInfo). */
export function propLabel(places:readonly PropPlace[],p:PropPlace,station:string,info:ReturnType<typeof propInfo>){
  if(p.name==='concourse-poster'){
    const posters=places.filter(q=>q.name==='concourse-poster'),design=posterDesigns(station,posters)[posters.indexOf(p)]
    const lines=posterArt(design,station).ops.flatMap(o=>o.k==='text'&&o.bold?[o]:[]).sort((a,b)=>b.size-a.size).slice(0,2).sort((a,b)=>a.y-b.y||a.x-b.x)
    return {design,text:'poster 「'+lines.map(o=>o.s).join(' ')+'」'}
  }
  if(p.name==='concourse-display'){
    const b=info.gates[p.reader??0]??info.gates[0]
    return {text:'departure display 「'+(b?b.line+'　発車案内':'発車案内')+'」'+(b?.dirs.length?' ('+b.dirs.join('・')+' 行)':'')}
  }
  if(p.name==='concourse-aed')return {text:'AED cabinet, green 「AED」 sign above it'}
  return {text:'hydrant cabinet'}
}

/** World positions of the instances of every mesh named `name` (a model has one mesh per part: deduplicated). */
export function scenePoints(scene:T.Object3D,match:(name:string)=>boolean){
  const out:{x:number;y:number;z:number}[]=[],m=new T.Matrix4(),v=new T.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(!match(o.name))return
    const add=()=>{if(!out.some(p=>Math.hypot(p.x-v.x,p.z-v.z)<.05&&Math.abs(p.y-v.y)<.05))out.push({x:v.x,y:v.y,z:v.z})}
    const inst=o as T.InstancedMesh
    if(inst.isInstancedMesh)for(let i=0;i<inst.count;i++){inst.getMatrixAt(i,m);v.setFromMatrixPosition(m.premultiply(o.matrixWorld));add()}
    else{o.getWorldPosition(v);add()}
  })
  return out
}

function tag(){
  let el=document.getElementById('qa-spawn-tag')
  if(!el){
    el=document.createElement('div');el.id='qa-spawn-tag'
    el.setAttribute('aria-live','polite')
    Object.assign(el.style,{position:'fixed',left:'8px',bottom:'8px',zIndex:'2147483000',pointerEvents:'none',
      font:'12px/1.4 ui-monospace,Menlo,Consolas,monospace',color:'#fff',background:'rgba(160,20,90,.82)',padding:'3px 7px',borderRadius:'4px'})
    document.body.append(el)
  }
  return el
}

export async function runQaSpawn(spawn:Pick<QaSpawn,'id'|'steps'>,host:QaHost){
  const el=tag(),world=host.world
  // A run after an earlier one (the 0 key's to-gate after a spawn) starts unsettled, with no progress of the last walk.
  delete el.dataset.settled;delete el.dataset.settledReason;delete el.dataset.progress;delete el.dataset.pause;delete el.dataset.hitches
  for(const k of Object.keys(el.dataset))if(k.startsWith('settle'))delete el.dataset[k]
  // A new run takes over the hitch guard of the one before (or there is none until this one is ready).
  const run=++runs;host.onHitch?.(undefined)
  // p56 timing (docs/qa/dev-spawn.md, "Timing attributes"): wall-clock ms, performance.now() (0 = the page's navigation
  // start) when this run starts, then the spans start → ready and ready → settled, and the frames the run waited for.
  const t0=performance.now()
  for(const k of ['tLoad','tReady','tSettled','tPaused','tWalk','frames'])delete el.dataset[k]
  el.dataset.tLoad=String(Math.round(t0))
  let frames=0,pausedMs=0
  // p57: data-t-walk, the wall ms inside the step drivers (qa-walk.ts drive: walking, climbing, tapping, its frames), not the
  // waits for data or the complex (docs/qa/dev-spawn.md, "Timing attributes: exact definitions").
  let walkMs=0
  let state='',extra=''
  const show=()=>{el.textContent='DEV QA spawn: '+spawn.id+' · '+state+(extra?' · '+extra:'')}
  const say=(text:string)=>{state=text;extra='';show();el.dataset.qaSpawn=spawn.id;el.dataset.state=text;console.info('[qa-spawn]',spawn.id,text)}
  /** How far the walk of the step in progress has come, so a long walk under a slow frame rate reads as moving. */
  const progress=()=>{
    if(world.inArea&&world.area){const a=world.area;return a.onStreet?'on the street':a.walker.travel.toFixed(0)+' m walked'}
    const t=world.complexTrip??world.shibuya;if(t)return t.walk.distance.toFixed(0)+'/'+t.walk.length.toFixed(0)+' m'
    return ''
  }
  let hitches=0
  /** One frame, waiting through a pause; throws if the game went away. A pause the game made by itself after a
   * frame hitch over 2 s (Game.frame's autoPause, frequent under SwiftShader when a big scene is built) is resumed:
   * the spawn would otherwise wait at its step for ever. A pause the player made is waited out, and the tag says so. */
  const tick=async()=>{
    let paused=false
    do{
      const f0=performance.now()
      await frame();frames++;if(!host.alive())throw new Stop('game closed')
      if(!host.running()&&host.resumeAfterHitch?.()){hitches++;console.info('[qa-spawn]',spawn.id,'resumed after a frame hitch (auto pause)')}
      if(!host.running())pausedMs+=performance.now()-f0
      if(!host.running()&&!paused){paused=true;extra='game paused: resume to go on';show()}
    }while(!host.running())
    const p=progress();if(paused||p!==extra){extra=p;show()}
    el.dataset.progress=extra
  }
  /** Loads still in flight that would change what the screen shows (p57): the station complex being rebuilt under the
   * area, the area's prop models (posters, AED, displays) not drawn yet, an exit street being fetched. */
  const pending=()=>{
    const p:string[]=[]
    if(world.inArea&&world.area){
      if(world.complexes&&!world.complexes.settled)p.push('complex')
      if(!world.area.view.propsDrawn)p.push('props')
      if(world.area.notice==='loading')p.push('street')
      // p58: the streets of the nearest exits, fetched ahead (StationArea.tick) and built into the area when they come in
      // (AreaView.upgrade: headhouses, buildings, shops). p57 counted none of this, so it ran as hitches with "pending none".
      if(world.area.streetsLoading)p.push('exit-streets')
    }
    if(world.streetState==='loading'&&!p.includes('street'))p.push('street')
    return p
  }
  /** The settle window after `ready` (QA_SETTLE, SettleMeter): resumes only a pause the game made after a frame hitch; a
   * pause the player made (Esc, the map) or a hidden tab ends the window at once and stays. `data-settled` on the tag
   * says how it ended (settled / timeout / paused), `data-settled-reason` why, `data-settle-*` the counters. */
  const settle=async()=>{
    const m=new SettleMeter(performance.now()),long=longFrames(m.start)
    const write=()=>Object.assign(el.dataset,m.data)
    write()
    // p58: one sample per requestAnimationFrame. The loop awaits nothing but the next frame (pending() and write() are
    // synchronous reads), so data-settle-frames is the number of frames the page drew in the window.
    try{for(;;){
      await frame();if(!host.alive()){m.closed();el.dataset.settledReason=m.reason;return}
      let hitch=false
      if(!host.running()){
        if(!host.resumeAfterHitch?.()){
          // Not the hitch pause: the player's (Esc, the map), or the tab was hidden (main.ts pauses on visibilitychange).
          const hidden=typeof document!=='undefined'&&!!document.hidden
          el.dataset.pause=hidden?'tab-hidden':'not-hitch';m.paused(hidden);break
        }
        hitch=true;hitches++;el.dataset.hitches=String(hitches);console.info('[qa-spawn]',spawn.id,'resumed after a frame hitch (auto pause) after ready')
      }
      const how=m.frame(performance.now(),{hitch,pending:pending(),busy:long.take()});write()
      if(how)break
    }}finally{long.stop()}
    write();el.dataset.settled=m.how;el.dataset.settledReason=m.reason
    console.info('[qa-spawn]',spawn.id,'settle: '+m.reason)
  }
  /** The hitch guard (p56): for QA_SETTLE.guard s after `ready`, the hitch pause is resumed the moment Game.frame makes
   * it, so a stall while QA looks or takes a screenshot leaves no pause layer up. Only that pause: a pause the player
   * makes clears Game.hitchPaused, so resumeAfterHitch refuses it. Ends early when another run starts. */
  const guard=()=>{
    if(!host.onHitch)return
    const until=performance.now()+QA_SETTLE.guard*1000
    host.onHitch(()=>{
      if(run!==runs||performance.now()>until||!host.alive()){if(run===runs)host.onHitch?.(undefined);return}
      if(host.resumeAfterHitch?.()){hitches++;el.dataset.hitches=String(hitches);console.info('[qa-spawn]',spawn.id,'resumed after a frame hitch (auto pause), hitch guard')}
    })
  }
  const drive=async(g:Generator<unknown,boolean>)=>{const w0=performance.now();try{return await driveFrames(g,tick)}finally{walkMs+=performance.now()-w0}}
  const until=async(ok:()=>boolean,seconds:number)=>{const end=performance.now()+seconds*1000;while(!ok()){if(performance.now()>end)return false;await tick()}return true}
  const platform:PlatformMover={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),
    tap:()=>!world.surface&&!world.fares.open&&!!world.walker?.tap()}
  const guided=(trip:()=>{walk:GuidedMover['walk'];tap:()=>boolean}|undefined):GuidedMover=>({get walk(){return trip()?.walk},move:m=>{world.walkPlatform(m,0)},tap:()=>trip()?.tap()??false})
  let note=''
  const areaMover:AreaMover={get area(){return world.inArea?world.area:undefined},walk:f=>{world.walkPlatform(f,0)}}
  /** Turn the area camera to `yaw`, or the nearest yaw that sees at least 1.5 m of floor (never a wall at arm's length). */
  const look=(a:NonNullable<RailWorld['area']>,yaw:number)=>{a.view.yaw=openYaw(a,yaw);a.view.pitch=0}
  /** Climb the platform stair until the station area takes over at its top (p50). */
  const climbIntoArea=async()=>{
    const w=world.walker;if(!w)return false
    // Already on the stair (p54 to-gate: back down from the area to just below its top): straight on up.
    if(!w.upper&&!await drive(platformTo(platform,w.stair.d-1.2,w.stair.x)))return false
    for(let i=0;i<400&&!world.inArea;i++){const was=w.d;platform.move(Math.min(.12,Math.max(.02,w.top+.05-w.d)),0);if(w.d===was&&!world.inArea)return false;if(i%10===9)await tick()}
    return world.inArea
  }
  /** Is this stop one where the station area takes over at the platform stair top? (Waits for its complex.) */
  // Waits for the complex to settle (every line in, every exit turned to its street data): ComplexControl rebuilds it as
  // those come in, and a spawn that climbed into the area before then walked a different (provisional) layout from one
  // run to the next (p52: 銀座 spawns passed alone and stopped at the gate after other spawns had run).
  // p55 (ginza-gate-props STOPPED 2 of 4 runs under SwiftShader: "no concourse-aed in the area"): a 40 s bound was too
  // short where the main thread is slow (the exits' street data is fetched and placed one exit after another), so the
  // area could still be built from a provisional complex, a layout with no AED by the gates. Bounded by wall time
  // (QA_AREA.settle s); a frame count would end it early under a slow or bursty frame rate.
  const areaStop=async()=>{await until(()=>!!world.complexes.complex&&!!world.complexes.face&&world.complexes.settled,QA_AREA.settle);return world.areaReady}
  async function step(s:QaStep):Promise<string|true>{
    switch(s.do){
      case 'enter-commerce':return world.beginCommerce()||'beginCommerce refused (not at the entrance, or the site is closed)'
      case 'stand':{
        const w=world.commerce?.walk
        if(!w||w.site.id!==s.site)return 'not in '+s.site
        if(!canStand(w.site,s.at[0],s.at[1]))return 'point is not on the '+s.site+' floor'
        // A public commerce floor: the whole site is outside the gates, so this changes no fare zone.
        ;[w.x,w.z]=s.at;w.look=lookToward(s.at,s.toward);w.pitch=0
        if(s.offers&&!world.commercialChoices.some(c=>c.key===s.offers))return 'the HUD does not offer '+s.offers+' here'
        return true
      }
      case 'link':{
        const ends=linkEnds(s.key),w=world.commerce?.walk
        if(!ends||!w||w.site.id!==ends.from.site||!canStand(w.site,ends.from.at[0],ends.from.at[1]))return 'not at the '+s.key+' threshold site'
        ;[w.x,w.z]=ends.from.at
        if(!world.usePublicLink(s.key))return 'usePublicLink refused'
        return await until(()=>!world.commerceLift&&world.commerce?.walk.site.id===ends.to.site,40)||'lift or link did not arrive'
      }
      case 'alight':{
        if(!world.riding||world.sitting)return 'not standing in the train'
        const t=world.train,c=world.course,st=world.sim.current,stair=stationStairSpec(c,st)
        const face=s.near==='shibuya'?shibuyaFaceAt(st.stop.name,c.line.code,c.dir):undefined
        if(s.near==='shibuya'&&!face)return 'no Shibuya platform face here'
        const goal=face?shibuyaLanding(c,st,face):stair.d-1.2
        let best:{car:number;z:number;d:number}|undefined
        for(let car=0;car<t.cars.length;car++)for(const z of t.doorPositions(car)){
          const d=world.sim.position+c.halfTrain-t.length*(car+.5)-z
          if(Math.abs(d-st.d)>st.half-.3)continue
          // Only doors on the near side of the stair: the walk there never meets the stair box.
          if(d>=stair.d-.6)continue
          if(!best||Math.abs(d-goal)<Math.abs(best.d-goal))best={car,z,d}
        }
        if(!best)return 'no door short of the stair'
        world.passengerChoice(best.car,false)
        if(!world.getOff(best.z))return 'getOff refused (doors closed or train not berthed)'
        host.view();return true
      }
      case 'stair-landing':{
        const w=world.walker;if(!w)return 'not on the platform'
        if(!await drive(platformTo(platform,w.stair.d-1.2,w.stair.x)))return 'could not reach the stair foot'
        if(!await drive(climbTo(platform,s.u)))return 'could not climb the stair'
        world.facePlatform(Math.PI);return true
      }
      case 'area-enter':{
        if(!await areaStop())return 'no free-walk station area at this stop'
        if(!await climbIntoArea())return 'the station area did not take over at the stair top'
        const a=world.area!,face=world.complexes.face!,line=world.complexes.originFace!.line,plan=a.plan
        const inside=areaPath(plan,'L:S:'+face,'K:'+line,['paid'])??areaPath(plan,'S:'+face,'K:'+line,['paid'])
        if(s.toward==='concourse'){
          // Along the way into the paid concourse as far as the floor is seen from the landing (p53: straight at K, the
          // 銀座線 landing at 銀座 faced a wall 1.3 m off).
          const K=plan.nodes['K:'+line];look(a,(inside&&yawAlong(a,inside))??yawToward(a.walker,K));return true
        }
        if(s.toward==='gate'||s.toward==='mezzanine'){
          const g=plan.gates.find(q=>q.line===line);if(!g||!inside)return 'no way to the '+line+' gate inside the gates'
          if(s.toward==='mezzanine'){
            // The line's own paid mezzanine: the stair top's floor, below the gate's, up to its doorway (a jump in the path).
            const top=plan.stairTops[face],j=inside.findIndex(p=>p.jump)
            if(!top||j<1||g.y-top.y<2)return 'the '+line+' platform stairs come up to the gate\'s floor: no mezzanine'
            const door=inside[j-1]
            if(!await drive(walkTo(areaMover,inside[0].x,inside[0].z,.3))||!await drive(follow(areaMover,inside.slice(0,j),2.5)))return 'mezzanine walk stopped at '+stuck.at+' toward '+stuck.toward
            if(Math.abs(world.area!.walker.y-top.y)>.3)return 'not on the mezzanine floor'
            look(a,yawToward(world.area!.walker,door));note='on the '+line+' paid mezzanine ('+world.area!.walker.floor+', schematic), facing its doorway up to the gate floor'
            return true
          }
          const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
          if(!await drive(walkTo(areaMover,inside[0].x,inside[0].z,.3))||!await drive(follow(areaMover,inside)))return 'paid walk to the '+line+' gate stopped at '+stuck.at+' toward '+stuck.toward
          if(!await drive(walkTo(areaMover,g.x-g.ux*2.3+px*lane,g.z-g.uz*2.3+pz*lane)))return 'could not walk up to the '+line+' gate lane'
          const w=world.area!.walker;if(!w.paid)return 'not inside the gates'
          look(world.area!,yawToward(w,{x:g.x+px*lane,z:g.z+pz*lane}));note=line+' gate 2.3 m ahead ('+w.floor+'), not tapped'
          return true
        }
        if(!await drive(areaTapOut(areaMover,line,face)))return 'the gate did not let the walker out (see the HUD fare message)'
        const U=plan.nodes['U:'+line],K=plan.nodes['K:'+line];look(world.area!,yawToward(K,U));return true
      }
      case 'tap-out':{
        if(await areaStop()){
          if(!await climbIntoArea())return 'the station area did not take over at the stair top'
          const out=await drive(areaTapOut(areaMover,world.complexes.originFace!.line,world.complexes.face!));
          return out||'the gate did not let the walker out (see the HUD fare message)'
        }
        const w=world.walker;if(!w)return 'not on the platform'
        if(!await drive(platformTo(platform,w.stair.d-1.2,w.stair.x)))return 'could not reach the stair foot'
        return await drive(tapOut(platform))||'the gate did not let the walker out (see the HUD fare message)'
      }
      case 'exit-walk':{
        if(world.inArea){
          // The free-walk station area: along the area's own corridors from the unpaid concourse to the exit.
          const a=world.area!,c=a.complex,e=c.plan.exits.find(x=>x.label===s.label);if(!e)return 'no exit labelled '+s.label
          if(a.walker.paid)return 'not on the unpaid concourse'
          // From the unpaid concourse node of the line the walker came out through (tap-out ends there).
          const path=areaPath(a.plan,'U:'+world.complexes.originFace!.line,'E:'+e.key,['unpaid']);if(!path)return 'no way to exit '+s.label+' in the area'
          const t=a.plan.exitTops[e.key]
          if(s.until==='corridor'){let len=0;for(let i=1;i<path.length;i++)if(!path[i].jump)len+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);return await drive(follow(areaMover,path,len*.55))||'corridor walk stopped'}
          if(s.until==='stair-foot'){
            const i=path.findIndex(p=>p.node==='F:'+e.key);if(i<0)return 'the way to '+s.label+' has no stair foot'
            if(!await drive(follow(areaMover,path.slice(0,i+1),1.2)))return 'corridor walk stopped short of the stair at '+stuck.at+' toward '+stuck.toward
            look(a,yawToward(path[i],path[i+1]));return true
          }
          if(s.until==='prop'){
            // p55: where the props stand is the area's own placement (AreaView.propPlaces, made with the scene, the same
            // for every build of this complex), not the models drawn so far (they load asynchronously, and under a slow
            // frame rate they were not in after 20 s: "no concourse-aed in the area"). The models are waited for at the end.
            const ps=a.view.propPlaces.filter(p=>p.name===s.prop).map(p=>({x:p.x,y:p.y,z:p.z})),pts=path.slice(0,path.findIndex(p=>p.node==='F:'+e.key)+1)
            if(!ps.length)return 'no '+s.prop+' placed in the area'
            const drawn=async():Promise<true>=>{
              const name='prop:'+s.prop
              if(!await until(()=>world.area===a&&a.view.propsDrawn,QA_AREA.props))note='the '+s.prop+' model is still loading'
              else if(!scenePoints(a.view.scene,n=>n===name).length)note='the '+s.prop+' model did not load (left out with its sign)'
              return true
            }
            // The first prop the way to the exit passes (within 4 m of it), stopping at the first point of the way within
            // 3.3 m of it (2.5 m short of it along a corridor whose wall it hangs on), facing it. Where the prop hangs past
            // a bend, the stop is on the next leg, not short of the bend.
            let best:{p:typeof ps[number];i:number;at:{x:number;z:number};d:number}|undefined
            for(const p of ps){
              let d=0,found:typeof best|undefined
              for(let i=1;i<pts.length&&!found;i++){
                const A=pts[i-1],B=pts[i],l=Math.hypot(B.x-A.x,B.z-A.z)
                for(let t=0;t<=l+1e-9;t+=.1){
                  const at={x:A.x+(B.x-A.x)*(l?t/l:0),z:A.z+(B.z-A.z)*(l?t/l:0)},o=Math.hypot(at.x-p.x,at.z-p.z)
                  if(o<=3.3){found={p,i,at,d:d+t};break}
                }
                d+=l
              }
              if(found&&(!best||found.d<best.d))best=found
            }
            if(best){
              if(!await drive(follow(areaMover,[...pts.slice(0,best.i),{...best.at,node:''}])))return 'corridor walk stopped short of the '+s.prop
              a.view.yaw=yawToward(a.walker,best.p);a.view.pitch=0;return await drawn()
            }
            // Not on the way to the exit (the area hangs gate-area props by the gates, not per walk): the one nearest the
            // line's unpaid concourse, from 2.5 m in front of it across its corridor.
            const U=a.plan.nodes['U:'+world.complexes.originFace!.line],p=ps.sort((q,r)=>Math.hypot(q.x-U.x,q.z-U.z)-Math.hypot(r.x-U.x,r.z-U.z))[0]
            let run:typeof a.plan.runs[number]|undefined,near={x:0,z:0},nd=Infinity
            for(const r of a.plan.runs){if(r.kind!=='corridor'||r.zone!=='unpaid')continue;const l=Math.hypot(r.b.x-r.a.x,r.b.z-r.a.z)||1,f=Math.max(0,Math.min(1,((p.x-r.a.x)*(r.b.x-r.a.x)+(p.z-r.a.z)*(r.b.z-r.a.z))/(l*l))),q={x:r.a.x+(r.b.x-r.a.x)*f,z:r.a.z+(r.b.z-r.a.z)*f},d=Math.hypot(q.x-p.x,q.z-p.z);if(d<nd){nd=d;run=r;near=q}}
            if(!run||nd>4||Math.hypot(p.x-U.x,p.z-U.z)>30)return 'no '+s.prop+' near the gates'
            const k=2.5/(nd||1),stand={x:p.x+(near.x-p.x)*k,z:p.z+(near.z-p.z)*k},way=areaPath(a.plan,'U:'+world.complexes.originFace!.line,run.from,['unpaid'])
            if(!way||!await drive(follow(areaMover,way))||!await drive(walkTo(areaMover,stand.x,stand.z,.15)))return 'could not walk up to the '+s.prop
            a.view.yaw=yawToward(a.walker,p);a.view.pitch=0;return await drawn()
          }
          if(!t)return 'exit '+s.label+' has no top'
          if(!t.street&&!t.below&&s.until!=='top'){note='walk ends inside (exit does not reach the street)'}
          // Up to just below the top: reaching the top itself goes out onto the street.
          const top=path.length-1
          if(!await drive(follow(areaMover,path.slice(0,top),0)))return 'exit walk stopped at '+stuck.at+' toward '+stuck.toward
          if(!await drive(walkTo(areaMover,t.x+t.ux*(AREA.stairHalf),t.z+t.uz*(AREA.stairHalf),.2)))return 'exit stair walk stopped'
          if(s.until==='top'){note='at the exit top (walk on for the street)';return true}
          if(!t.street){note='walk ends inside (exit does not reach the street)';return true}
          // On to the top: the street walk takes over once its map data is in.
          if(!await until(()=>{if(!world.area?.onStreet)world.walkPlatform(.05,0);return !!world.area?.onStreet},40)){note='at the exit top; street data still loading (walk on there)';return true}
          if(s.face==='shops'){
            const st=world.area!.street!.view,signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
            const best=signs.map(p=>({p,...nearestAlong(d=>st.walk.sample(d),st.walk.length,p)})).sort((a,b)=>a.off-b.off||a.d-b.d)[0]
            if(!best){note='no shopfront drawn near this exit';return true}
            const pw=st.walk,street:GuidedMover={walk:{get distance(){return pw.distance},get length(){return pw.length},needsLift:false,atReader:undefined},move:m=>{world.walkPlatform(m,0)},tap:()=>false}
            if(!await drive(guidedTo(street,best.d)))return 'street walk stopped short of the shops'
            const d=pw.distance,eye=st.eye();st.look=lookOffset(eye,pw.sample(d-1.2),pw.sample(d+1.2),best.p);st.pitch=0
            note='facing the nearest shop sign, '+Math.hypot(best.p.x-eye.x,best.p.z-eye.z).toFixed(0)+' m, '+d.toFixed(0)+' m along the street'
          }
          return true
        }
        const cx=world.complexes
        if(!await until(()=>cx.exits().length>0,40))return 'station complex not ready'
        const e=cx.exits().find(x=>x.label===s.label);if(!e)return 'no exit labelled '+s.label
        if(!cx.canExit(world.walker))return 'not on the unpaid concourse'
        if(!world.beginComplex({kind:'exit',exit:e.key}))return 'beginComplex refused'
        const trip=world.complexTrip!,g=guided(()=>world.complexTrip?.phase==='inside'?{walk:world.complexTrip.inside.walk,tap:()=>world.complexTrip!.tap()}:undefined)
        const walk=trip.inside.walk,view=trip.inside
        if(s.until==='corridor')return await drive(guidedTo(g,walk.length*.45))||'corridor walk stopped'
        if(s.until==='stair-foot'){
          const foot=nodeDistance(walk,'F:'+e.key);if(foot===undefined)return 'the walk to '+s.label+' has no stair foot'
          return await drive(guidedTo(g,Math.max(0,foot-1.2)))||'corridor walk stopped short of the stair'
        }
        if(s.until==='prop'){
          const name='prop:'+s.prop
          // The prop models load after the corridor is built (p55: up to four tries, PROP_TRIES; waited for as long).
          if(!await until(()=>scenePoints(view.scene,n=>n===name).length>0,QA_AREA.props))return 'no '+s.prop+' on this walk'
          const hit=scenePoints(view.scene,n=>n===name).map(p=>({p,...nearestAlong(d=>walk.sample(d),walk.length,p)})).filter(q=>q.off<4).sort((a,b)=>a.d-b.d)[0]
          if(!hit)return 'no '+s.prop+' beside the walk'
          if(!await drive(guidedTo(g,Math.max(0,hit.d-2.5))))return 'corridor walk stopped short of the '+s.prop
          const d=walk.distance;view.look=lookOffset(walk.sample(d),walk.sample(d-.55),walk.sample(d+.55),hit.p);view.pitch=0;return true
        }
        if(!await drive(guidedTo(g,Infinity)))return 'exit walk stopped'
        if(trip.sealed){note='walk ends inside (exit does not reach the street)';return true}
        if(s.until==='top'){note='at the exit top (press F for the street)';return true}
        if(!await until(()=>trip.streetReady,40)){note='at the exit top; street data still loading (press F there)';return true}
        if(!trip.toStreet())return 'toStreet refused'
        if(s.face==='shops'){
          // Walk the street path (as W does) to where it passes nearest a drawn shopfront sign, then look at it.
          const st=trip.street!,signs=scenePoints(st.scene,n=>n.startsWith('shop-sign:'))
          const best=signs.map(p=>({p,...nearestAlong(d=>st.walk.sample(d),st.walk.length,p)})).sort((a,b)=>a.off-b.off||a.d-b.d)[0]
          if(!best){note='no shopfront drawn near this exit';return true}
          const pw=st.walk,street:GuidedMover={walk:{get distance(){return pw.distance},get length(){return pw.length},needsLift:false,atReader:undefined},move:m=>{world.walkPlatform(m,0)},tap:()=>false}
          if(!await drive(guidedTo(street,best.d)))return 'street walk stopped short of the shops'
          const d=pw.distance,eye=st.eye();st.look=lookOffset(eye,pw.sample(d-1.2),pw.sample(d+1.2),best.p);st.pitch=0
          note='facing the nearest shop sign, '+Math.hypot(best.p.x-eye.x,best.p.z-eye.z).toFixed(0)+' m, '+d.toFixed(0)+' m along the street'
        }
        return true
      }
      case 'platform-end':{
        const w=world.walker,st=world.sim.current;if(!w||w.upper)return 'not on the platform floor'
        const x=st.side*(st.edge+s.lane),goal=s.end>0?w.apron.maxD-.05:w.apron.minD+.05
        if(!await drive(laneTo(platform,goal,x)))return 'could not walk to the platform end'
        world.facePlatform(s.end>0?0:Math.PI);return true
      }
      case 'reader':{
        if(world.inArea){
          // Back from the unpaid concourse to the gate's lane, stopped by the closed line (never tapping), facing it.
          const a=world.area!,line=world.complexes.originFace!.line,g=a.plan.gates.find(q=>q.line===line)
          if(!g||a.walker.paid)return 'not on the unpaid concourse'
          const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
          if(!await drive(walkTo(areaMover,g.x+g.ux*2.3+px*lane,g.z+g.uz*2.3+pz*lane)))return 'could not walk back to the gate'
          if(!await drive(walkTo(areaMover,g.x+g.ux*.5+px*lane,g.z+g.uz*.5+pz*lane)))return 'could not walk up to the reader'
          if(!a.walker.atReader||a.walker.paid)return 'not at the reader on the unpaid side'
          look(a,yawToward(a.walker,{x:g.x+px*lane,z:g.z+pz*lane}));return true
        }
        const w=world.walker;if(!w||!w.upper||w.paid)return 'not on the unpaid concourse'
        if(!await drive(backTo(platform,flight.gate+1)))return 'could not walk back to the reader'
        if(!w.atReader||w.paid)return 'not at the reader on the unpaid side'
        world.facePlatform(Math.PI);return true
      }
      case 'stair-foot':{
        // p56: in line with the platform stair, 1.2 m short of its foot, facing up it (rot 0: the stair climbs toward +d).
        const w=world.walker;if(!w||w.upper||!w.paid||!world.footStation)return 'not on the platform floor inside the gates'
        // A free-walk area takes over at the stair top: let the station's complex settle first, so W climbs into the
        // layout the game ends with (not a provisional one); a stop without an area is fine too.
        const area=await areaStop()
        if(!await drive(platformTo(platform,w.stair.d-1.2,w.stair.x)))return 'could not walk to the stair foot'
        world.facePlatform(0)
        note='platform stair foot 1.2 m ahead, facing up it: W climbs'+(area?' into the station area':'')
        return true
      }
      case 'board-door':{
        const w=world.walker,st=world.footStation,c=world.course,t=world.train;if(!w||w.upper||!w.paid||!st)return 'not on the platform inside the gates'
        // The door nearest the stair foot, short of it, as this platform's train berths (at the stopping mark).
        const stair=stationStairSpec(c,st),goal=stair.d-1.2
        const doors=doorLine({halfTrain:c.halfTrain,carLength:t.length,cars:t.cars.length,doorPositions:i=>t.doorPositions(i),doorWidth:c.line.train.doorWidth},st.d)
          .filter(q=>Math.abs(q.d-st.d)<=st.half-.3&&q.d<stair.d-.6).sort((a,b)=>Math.abs(a.d-goal)-Math.abs(b.d-goal))
        const door=doors[0];if(!door)return 'no door short of the stair'
        if(!await drive(platformTo(platform,door.d,w.x)))return 'could not walk along to the door'
        if(!await drive(laneTo(platform,door.d,st.side*(st.edge+s.lane))))return 'could not step up to the door'
        world.facePlatform(st.side*Math.PI/2)
        // The spawn never skips time (J is the player's): it reports what the boarding test says here.
        const b=world.boarding;if(!b)return 'no boarding state on this platform'
        if(!b.inFront||b.toEdge>0)return 'not in front of the door within reach ('+b.why+')'
        const next=world.upcoming
        note=b.why==='ok'?'doors open: G boards now'+(b.closesIn!==undefined?', doors close in '+Math.ceil(b.closesIn)+' s':'')
          :'at the door; '+b.why+(next?', next train '+plateTime(next.arr)+': J skips to its approach, G once the doors open':', J for the next train')
        return true
      }
      case 'to-gate':{
        // p54 (the 0 key, Game.qaToGate): from where the player stands inside the gates to 2.3 m before the gate of the
        // line just ridden, in a lane, facing it, not tapped. Only the drivers' own steps (real collision, gate lines);
        // the walker is never moved past anything, nothing taps, and the fare wallet is not touched.
        let entered=false
        if(!world.inArea){
          const w=world.walker,st=world.footStation
          if(!world.onPlatform||!w||!st)return 'not on a platform or in a station area'
          if(!w.paid)return 'outside the gates: tap in first'
          if(w.upper&&w.inPassage)return 'in a public passage, not inside the gates'
          // Round the stair by the lane along this track's edge (clear of benches and pillars), then to its foot.
          const edge=st.side*(st.edge+.6)
          if(!w.upper&&!await drive(stairFoot(platform,edge)))return 'could not reach the stair foot'
          if(!await areaStop()){
            // No free-walk area here: the platform scene's own concourse, up the stair to 2.3 m short of the reader.
            const to=flight.gate-2.3
            if(w.u>to+.03){if(!await drive(backTo(platform,to)))return 'could not step back from the reader'}
            else if(!await drive(climbTo(platform,to)))return 'could not climb the stair'
            if(!w.paid)return 'not inside the gates'
            world.facePlatform(0);note='gate 2.3 m ahead, not tapped: W up to the reader, X taps, W through';return true
          }
          if(!await climbIntoArea())return 'the station area did not take over at the stair top'
          entered=true
        }
        const a=world.area!,plan=a.plan,face=world.complexes.face,line=world.complexes.originFace?.line
        if(a.onStreet)return 'on the street, not inside the gates'
        if(!face||!line)return 'no line for this platform in the area'
        const g=plan.gates.find(q=>q.line===line);if(!g)return 'no '+line+' gate in this area'
        if(!a.walker.paid)return 'outside the gates: tap in first'
        const path=entered?areaPath(plan,'L:S:'+face,'K:'+line,['paid'])??areaPath(plan,'S:'+face,'K:'+line,['paid']):pathFromHere(a,'K:'+line)
        if(!path)return 'no way to the '+line+' gate inside the gates from here'
        const lane=(AREA.pedestals[0]+AREA.pedestals[1])/2,px=-g.uz,pz=g.ux
        if(!await drive(walkTo(areaMover,path[0].x,path[0].z,.3))||!await drive(follow(areaMover,path)))return 'paid walk to the '+line+' gate stopped at '+stuck.at+' toward '+stuck.toward
        if(!await drive(walkTo(areaMover,g.x-g.ux*2.3+px*lane,g.z-g.uz*2.3+pz*lane)))return 'could not walk up to the '+line+' gate lane'
        const w=world.area?.walker;if(!w||!w.paid)return 'not inside the gates'
        look(world.area!,yawToward(w,{x:g.x+px*lane,z:g.z+pz*lane}))
        note=line+' gate 2.3 m ahead ('+w.floor+'), not tapped: W up to the reader, X taps, W through'
        return true
      }
      case 'face-prop':{
        // p56: straight in front of a gate-area prop, facing it (QA had not seen the posters' faces up close).
        if(!world.inArea||world.area!.onStreet)return 'not in a free-walk station area'
        const a=world.area!,plan=a.plan,line=world.complexes.originFace!.line,g=plan.gates.find(q=>q.line===line),w=a.walker
        if(!g)return 'no '+line+' gate in this area'
        const zone=w.paid?'paid':'unpaid',side=w.paid?-1:1
        // Props on the walker's floor, hanging on a corridor or landing of its own fare zone (within reach of the wall).
        const onFloor=a.view.propPlaces.filter(p=>p.name===s.prop&&p.y>w.y+.3&&p.y<w.y+2.4&&plan.runs.some(r=>{
          if(r.zone!==zone||(r.kind!=='corridor'&&r.kind!=='landing')||Math.abs(r.a.y-w.y)>.3||Math.abs(r.b.y-w.y)>.3)return false
          const l2=(r.b.x-r.a.x)**2+(r.b.z-r.a.z)**2||1,t=((p.x-r.a.x)*(r.b.x-r.a.x)+(p.z-r.a.z)*(r.b.z-r.a.z))/l2
          return t>=0&&t<=1&&Math.hypot(r.a.x+(r.b.x-r.a.x)*t-p.x,r.a.z+(r.b.z-r.a.z)*t-p.z)<=r.half+.6
        }))
        if(!onFloor.length)return 'no '+s.prop+' on this floor of the '+zone+' side'
        let pick:PropPlace|undefined
        if(s.exit){
          const e=a.complex.plan.exits.find(x=>x.label===s.exit);if(!e)return 'no exit labelled '+s.exit
          const way=areaPath(plan,(w.paid?'K:':'U:')+line,'E:'+e.key,[zone]);if(!way)return 'no way to exit '+s.exit+' on this side'
          // The first of them the way passes within 4 m of (walk distance at its nearest point first reached).
          let bd=Infinity
          for(const p of onFloor){
            let d=0
            for(let i=1;i<way.length;i++){
              const A=way[i-1],B=way[i],l=way[i].jump?0:Math.hypot(B.x-A.x,B.z-A.z)
              let hit=-1;for(let t=0;t<=l+1e-9;t+=.1){const f=l?t/l:0;if(Math.hypot(A.x+(B.x-A.x)*f-p.x,A.z+(B.z-A.z)*f-p.z)<=4){hit=t;break}}
              if(hit>=0){if(d+hit<bd){bd=d+hit;pick=p}break}
              d+=l
            }
          }
        }else{
          // The nearest to the gate on the walker's side of its gate line.
          pick=onFloor.filter(p=>((p.x-g.x)*g.ux+(p.z-g.z)*g.uz)*side>0).sort((p,q)=>Math.hypot(p.x-g.x,p.z-g.z)-Math.hypot(q.x-g.x,q.z-g.z))[0]
        }
        if(!pick)return 'no '+s.prop+(s.exit?' on the way to '+s.exit:' on the '+zone+' side of the '+line+' gate')
        // Straight out from its face (its model's front, +Z turned by its yaw, points into the corridor), `at` m from its
        // centre or the nearest distance within 0.2 m of it that is floor the walker may stand on.
        const fx=Math.sin(pick.yaw),fz=Math.cos(pick.yaw)
        let reached=false
        for(const d of [0,-.1,.1,-.2,.2].map(k=>s.at+k)){
          const x=pick.x+fx*d,zz=pick.z+fz*d
          if(!a.index.surface(x,zz,w.y,w.paid))continue
          const way=pathToPoint(a,x,zz,zone);if(!way)continue
          if(await drive(walkTo(areaMover,way[0].x,way[0].z,.3))&&await drive(follow(areaMover,way))&&await drive(walkTo(areaMover,x,zz,.05))){reached=true;break}
        }
        if(!reached)return 'could not walk up to the '+s.prop+(stuck.at?' (stopped at '+stuck.at+')':'')
        const aw=world.area!.walker;if(aw.paid!==w.paid)return 'crossed the gate line on the way'
        const dist=Math.hypot(pick.x-aw.x,pick.z-aw.z)
        a.view.yaw=yawToward(aw,pick);a.view.pitch=Math.atan2(pick.y-(aw.y+EYE),dist)
        const info=propInfo({path:plan.gates.map(q=>q.node),complex:a.complex}),label=propLabel(a.view.propPlaces,pick,a.complex.plan.station,info)
        if(!await until(()=>world.area===a&&a.view.propsDrawn,QA_AREA.props))note=label.text+', '+dist.toFixed(1)+' m ahead (its model is still loading)'
        else if(!scenePoints(a.view.scene,n=>n==='prop:'+s.prop).length)note='the '+s.prop+' model did not load (left out with its face)'
        else note='facing the '+label.text+', '+dist.toFixed(1)+' m ahead'
        return true
      }
      case 'face-exit-board':{
        // p58: straight in front of an exit board, facing it (QA never saw 銀座's 「出口 B10 →」 from ginza-free-h).
        if(!world.inArea||world.area!.onStreet)return 'not in a free-walk station area'
        const a=world.area!,plan=a.plan,line=world.complexes.originFace!.line,w=a.walker,zone=w.paid?'paid':'unpaid'
        const home=plan.nodes[(w.paid?'K:':'U:')+line]??{x:w.x,z:w.z}
        const numbers=(m:T.Mesh)=>String(m.userData.sign?.ja??'').replace(/^出口 /,'').replace(/ →$/,'').split('・')
        const boards=a.view.scene.children.filter(isPlaque).filter(m=>m.name==='area-exit-board'&&numbers(m).includes(s.exit))
          .map(m=>({m,h:hungOf(m)})).sort((p,q)=>Math.hypot(p.h.x-home.x,p.h.z-home.z)-Math.hypot(q.h.x-home.x,q.h.z-home.z))
        if(!boards.length)return 'no exit board names exit '+s.exit+' in this area'
        // Out in front of its face (+Z turned by its yaw), `at` m from its centre or the nearest distance within 0.2 m of
        // it that is floor of the walker's fare zone on its floor; walked by a way that never walks into a doorway
        // (doorSafePath: at 銀座 the straight way down the exit B10 corridor goes through the exit B2 / passage doorway).
        let pick:typeof boards[number]|undefined
        const walkOn=async(way:readonly {x:number;z:number}[])=>{for(const q of way)if(!await drive(walkTo(areaMover,q.x,q.z,.05))||world.area?.walker!==w)return false;return true}
        for(const b of boards){
          const fx=Math.sin(b.h.yaw),fz=Math.cos(b.h.yaw)
          for(const d of [0,-.1,.1,-.2,.2].map(k=>s.at+k)){
            const x=b.h.x+fx*d,zz=b.h.z+fz*d
            if(!a.index.surface(x,zz,w.y,w.paid))continue
            const way=doorSafePath(a,x,zz);if(!way)continue
            if(await walkOn(way)){pick=b;break}
            if(world.area?.walker!==w)return 'went through a doorway on the way to the exit '+s.exit+' board'
          }
          if(pick)break
        }
        if(!pick)return 'could not walk up to the exit '+s.exit+' board'+(stuck.at?' (stopped at '+stuck.at+')':'')
        const aw=world.area!.walker;if(aw.paid!==w.paid)return 'crossed the gate line on the way'
        const h=pick.h,dist=Math.hypot(h.x-aw.x,h.z-aw.z),sign=pick.m.userData.sign
        a.view.yaw=yawToward(aw,h);a.view.pitch=Math.atan2(h.y-(aw.y+EYE),dist)
        note='facing 「'+sign.ja+'」 / 「'+sign.en+'」, '+dist.toFixed(1)+' m ahead, hung '+(h.y-aw.y).toFixed(2)+' m over the floor ('+aw.floor+', '+zone+')'
        return true
      }
      case 'area-door':{
        // p68: at 新宿 the doorway off the arriving line's unpaid concourse into its commerce site (or, elsewhere, the
        // public passage). `at` m before its door line, facing it; `through` walks on into it (the site, or the passage).
        if(!world.inArea||world.area!.onStreet)return 'not in a free-walk station area'
        const a=world.area!,w=a.walker,own=s.line??world.complexes.originFace?.line,d=a.plan.portals.find(p=>p.to<0&&p.toLine==='shop:'+own)??a.plan.portals.find(p=>p.to<0)
        if(!d)return 'no doorway to a commerce site or public passage in this area'
        if(w.paid)return 'not outside the gates'
        // Along the unpaid concourses from the arrival's own one when the doorway is another line's (p69, far across 新宿).
        const x=d.x-d.ux*s.at,zz=d.z-d.uz*s.at,via=areaPath(a.plan,'U:'+world.complexes.originFace!.line,`D:${d.line}:shop`,['unpaid'])
        const way=pathToPoint(a,x,zz,'unpaid')??(via&&via.length>1?via.slice(0,-1):undefined)
        if(!way||!await drive(walkTo(areaMover,way[0].x,way[0].z,.3))||!await drive(follow(areaMover,way))||!await drive(walkTo(areaMover,x,zz,.1)))return 'could not walk up to the doorway'+(stuck.at?' (stopped at '+stuck.at+')':'')
        const aw=world.area!.walker;a.view.yaw=yawToward(aw,d);a.view.pitch=0
        if(!s.through){note='facing the doorway '+s.at.toFixed(1)+' m ahead ('+d.toLine+')';return true}
        for(let i=0;i<120&&world.inArea;i++){world.areaWalk(.1,0);if(i%10===9)await tick()}
        if(world.inArea)return 'walked into the doorway but stayed in the area'
        note=world.commerce?'through the doorway into '+world.commerce.walk.site.title:'through the doorway (platform scene)';return true
      }
      case 'face-machine':{
        // p65: straight in front of the ticket machine nearest the line's gate, outside the gates, facing its screen.
        if(!world.inArea||world.area!.onStreet)return 'not in a free-walk station area'
        const a=world.area!,line=world.complexes.originFace!.line,g=a.plan.gates.find(q=>q.line===line),w=a.walker
        if(!g)return 'no '+line+' gate in this area'
        if(w.paid)return 'not outside the gates'
        const ms=a.machines.list.filter(m=>m.place.line===line&&Math.abs(m.place.y-w.y)<.3).sort((p,q)=>Math.hypot(p.place.x-g.x,p.place.z-g.z)-Math.hypot(q.place.x-g.x,q.place.z-g.z))
        if(!ms.length)return 'no ticket machine by the '+line+' gate'
        const m=ms[0],f=machineFront(m.place),fx=Math.sin(m.place.yaw),fz=Math.cos(m.place.yaw)
        let reached=false
        for(const d of [0,-.1,.1,-.2].map(k=>s.at+k)){
          const x=f.x+fx*d,zz=f.z+fz*d
          if(!a.index.surface(x,zz,w.y,false))continue
          const way=pathToPoint(a,x,zz,'unpaid');if(!way)continue
          if(await drive(walkTo(areaMover,way[0].x,way[0].z,.3))&&await drive(follow(areaMover,way))&&await drive(walkTo(areaMover,x,zz,.05))){reached=true;break}
        }
        if(!reached)return 'could not walk up to the ticket machine'+(stuck.at?' (stopped at '+stuck.at+')':'')
        const aw=world.area!.walker;if(aw.paid)return 'crossed the gate line on the way'
        // The screen's middle: 1.32 m up the model, drawn at AREA_MACHINE.scale.
        const dist=Math.hypot(f.x-aw.x,f.z-aw.z)
        a.view.yaw=yawToward(aw,f);a.view.pitch=Math.atan2(1.32*AREA_MACHINE.scale-EYE,dist+.05)
        if(a.machine!==m)return 'at the ticket machine, but out of its reach'
        const snap=m.adapter.snapshot()
        note='facing the ticket machine (券売機・ICチャージ, Y), '+dist.toFixed(1)+' m ahead, '+(ms.length)+' by the '+line+' gate: '+snap.offers.length+' destinations, IC ¥'+snap.balance+', cash ¥'+snap.cash
        return true
      }
      case 'shibuya-exit':{
        if(!await until(()=>!!world.walker,5))return 'not on the platform'
        // Along the platform to the Shibuya landing, at the alighting door's distance from the edge.
        const ok=await drive(alongTo(platform,()=>world.shibuyaOffset))
        if(!ok)return 'could not reach the Shibuya landing'
        if(!world.beginShibuya({kind:'exit',exit:s.exit}))return 'beginShibuya refused'
        const trip=world.shibuya!,g=guided(()=>world.shibuya?.phase==='inside'?{walk:world.shibuya.inside.walk,tap:()=>world.shibuya!.tap()}:undefined)
        if(!await drive(guidedTo(g,Infinity)))return 'exit walk stopped (gate refused?)'
        if(!await until(()=>trip.streetReady,40)){note='at the exit top; street data still loading (press F there)';return true}
        return trip.toStreet()||'toStreet refused'
      }
    }
  }
  try{
    say('starting')
    for(const s of spawn.steps){
      say(s.do+' …')
      const r=await step(s)
      if(r!==true){el.dataset.frames=String(frames);el.dataset.tPaused=String(Math.round(pausedMs));el.dataset.tWalk=String(Math.round(walkMs));say('STOPPED at '+s.do+': '+r);return false}
    }
    if(hitches)console.info('[qa-spawn]',spawn.id,hitches+' frame hitch pause(s) resumed on the way')
    const tReady=performance.now()
    el.dataset.tReady=String(Math.round(tReady-t0));el.dataset.frames=String(frames);el.dataset.tPaused=String(Math.round(pausedMs));el.dataset.tWalk=String(Math.round(walkMs))
    say('ready'+(note?' ('+note+')':''))
    guard()
    await settle()
    el.dataset.tSettled=String(Math.round(performance.now()-tReady))
    return true
  }catch(e){
    if(e instanceof Stop)return false
    say('ERROR '+(e instanceof Error?e.message:String(e)));return false
  }
}

/** p54, the 0 key on the dev server (Game.qaToGate, docs/qa/dev-spawn.md): the `to-gate` step alone, from where the
 * player stands, with the same tag (`to-gate`, data-state, data-progress, data-settled). One at a time. */
export const QA_TO_GATE={id:'to-gate',steps:[{do:'to-gate'}] as const satisfies readonly QaStep[]}
let toGateBusy=false
export async function runQaToGate(host:QaHost){
  if(toGateBusy)return false
  toGateBusy=true
  try{return await runQaSpawn(QA_TO_GATE,host)}finally{toGateBusy=false}
}
