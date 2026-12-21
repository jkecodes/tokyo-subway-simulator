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
import {shibuyaFaceAt,shibuyaLanding} from '../shibuya/plan.ts'
import {linkEnds,lookToward,type QaSpawn,type QaStep} from './qa-spawn.ts'
import {alongTo,backTo,climbTo,guidedTo,laneTo,lookOffset,nearestAlong,nodeDistance,platformTo,tapOut,type GuidedMover,type PlatformMover} from './qa-walk.ts'

export interface QaHost{
  world:RailWorld
  /** The game still exists (not disposed). */
  alive:()=>boolean
  /** The game is running (not paused or loading). */
  running:()=>boolean
  /** Refresh the HUD for the camera mode, as Game does after getting off. */
  view:()=>void
}
const frame=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()))
class Stop extends Error{}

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

export async function runQaSpawn(spawn:QaSpawn,host:QaHost){
  const el=tag(),world=host.world
  const say=(text:string)=>{el.textContent='DEV QA spawn: '+spawn.id+' · '+text;el.dataset.qaSpawn=spawn.id;el.dataset.state=text;console.info('[qa-spawn]',spawn.id,text)}
  /** One frame, waiting through a pause; throws if the game went away. */
  const tick=async()=>{do{await frame();if(!host.alive())throw new Stop('game closed')}while(!host.running())}
  const drive=async(g:Generator<void,boolean>)=>{let r=g.next();while(!r.done){await tick();r=g.next()}return r.value}
  const until=async(ok:()=>boolean,seconds:number)=>{const end=performance.now()+seconds*1000;while(!ok()){if(performance.now()>end)return false;await tick()}return true}
  const platform:PlatformMover={get walker(){return world.walker},move:(a,l)=>world.walkPlatformAxis(a,l),
    tap:()=>!world.surface&&!world.fares.open&&!!world.walker?.tap()}
  const guided=(trip:()=>{walk:GuidedMover['walk'];tap:()=>boolean}|undefined):GuidedMover=>({get walk(){return trip()?.walk},move:m=>{world.walkPlatform(m,0)},tap:()=>trip()?.tap()??false})
  let note=''
  async function step(s:QaStep):Promise<string|true>{
    switch(s.do){
      case 'enter-commerce':return world.beginCommerce()||'beginCommerce refused (not at the entrance, or the site is closed)'
      case 'stand':{
        const w=world.commerce?.walk
        if(!w||w.site.id!==s.site)return 'not in '+s.site
        if(!canStand(w.site,s.at[0],s.at[1]))return 'point is not on the '+s.site+' floor'
        // A public commerce floor: the whole site is outside the gates, so this changes no fare zone.
        ;[w.x,w.z]=s.at;w.look=lookToward(s.at,s.toward);w.pitch=0;return true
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
      case 'tap-out':{
        const w=world.walker;if(!w)return 'not on the platform'
        if(!await drive(platformTo(platform,w.stair.d-1.2,w.stair.x)))return 'could not reach the stair foot'
        return await drive(tapOut(platform))||'the gate did not let the walker out (see the HUD fare message)'
      }
      case 'exit-walk':{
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
          // The prop models load after the corridor is built.
          if(!await until(()=>scenePoints(view.scene,n=>n===name).length>0,20))return 'no '+s.prop+' on this walk'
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
        const w=world.walker;if(!w||!w.upper||w.paid)return 'not on the unpaid concourse'
        if(!await drive(backTo(platform,flight.gate+1)))return 'could not walk back to the reader'
        if(!w.atReader||w.paid)return 'not at the reader on the unpaid side'
        world.facePlatform(Math.PI);return true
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
      if(r!==true){say('STOPPED at '+s.do+': '+r);return false}
    }
    say('ready'+(note?' ('+note+')':''))
    return true
  }catch(e){
    if(e instanceof Stop)return false
    say('ERROR '+(e instanceof Error?e.message:String(e)));return false
  }
}
