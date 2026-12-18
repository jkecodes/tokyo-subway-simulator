import {visualProfile} from '../station-realism/visual-profile.ts'
import {ginzaGate} from '../station-realism/gate-architecture.ts'
import * as T from 'three'
import type {Course} from '../course.ts'
import {Batch} from '../scene/geometry.ts'
import {canvasMap,type Surfaces} from '../scene/materials.ts'
import {endOfExit,flight,type Walker} from './walker.ts'
import {portalAt} from '../surface-transfer/corridor.ts'
import {paintSign,specKey,type SignSpec} from '../wayfinding/paint.ts'
import {signSizes} from '../wayfinding/sign-system.ts'
import {gateEnterSign,gateExitSign,platformSign,stairEndSign,transferSign} from '../wayfinding/station-signs.ts'

import {drawPassage} from './passage-view.ts'

/** Lightweight, procedural demonstration of passenger circulation. No real fare system,
 * street, store interiors or claim of surveyed mezzanine/exit geometry. */
export class AccessScene{
  private shell:Batch;private paddle:T.Mesh<T.BoxGeometry,T.MeshBasicMaterial>
  private publicHall?:Batch;private hallKey=''
  constructor(privateCourse:Course,kit:Surfaces,scene:T.Scene,private w:Walker,stop?:{name:string;code:string}){
    w.onChoice=()=>this.update(w)
    const b=this.shell=new Batch(privateCourse,kit,'Passenger concourse'),s=w.stair,x=s.x,d=w.top,atGrade=s.rise<0,h=s.floor+s.rise+(atGrade?0:.36)
    const floor=(a:number,z:number,y:number)=>b.box('base',d+(a+z)/2,x,y-.09,2.64,.18,z-a,0xc4c3b6)
    // Shared sign grammar, styled by this platform's operator; Japanese / English / zh-Hant rows
    // are fitted by size and wrap, never squeezed or cut (src/wayfinding).
    const code=stop?.code??privateCourse.line.code
    const {w:sw,h:sh}=signSizes.placard
    const placard=(spec:SignSpec,distance:number,height:number,direction:number,width=2.1)=>{
      const key=specKey(spec)
      if(!kit.has(key))kit.sign(key,canvasMap(sw,sh,(ctx,w,h)=>{paintSign(ctx,w,h,spec)},true),1)
      b.ownSign(key);b.face(key,distance,x,height,width,width*sh/sw,direction)
    }
    // Exit number only where the street walk starting at this stair is verified (Kuramae A4/A6).
    const exitRef=stop?portalAt(stop.code,privateCourse.dir):undefined
    // Three shallow treads bring the landing above the roof slab.
    if(atGrade)floor(-.16,1.2,h);else for(let i=0;i<3;i++)floor(.4*i,.4*(i+1),h-.24+.12*i)
    floor(1.2,flight.exit,h)
    b.box('base',d+flight.exit/2,x,h+2.8,2.73,.12,flight.exit,0xe0ded4)
    for(let i=1;i<flight.exit;i+=2.4)b.box('strip',d+i,x,h+2.72,.18,.035,1.8,0xe8f1ec)
    b.box('base',d+flight.gate,x,h+2.29,2.21,.54,.14,0x18272b)
    placard(gateExitSign(code,exitRef),d+flight.gate-.081,h+2.29,0)
    placard(gateEnterSign(code),d+flight.gate+.081,h+2.29,Math.PI)
    // Reviewed transfers only (station-picker evidence). Hung between two ceiling light strips,
    // above head height; it is scenery and adds nothing to the walker's collision limits.
    const transfer=stop&&transferSign(stop.name,stop.code)
    if(transfer){
      const at=d+2.2,hy=h+2.25
      b.box('base',at,x,hy,2.21,.52,.14,0x18272b)
      for(const dx of [-.8,.8])b.box('steel',at,x+dx,(hy+.26+h+2.74)/2,.03,h+2.74-hy-.26,.03,0x8a8f8d)
      placard(transfer,at-.081,hy,0)
      placard(platformSign(code),at+.081,hy,Math.PI)
    }
    // Low rails, bright handrails and tactile guidance lead to the same gate plane used by collision.
    for(const dir of [-1,1]){
      const xx=x+dir*1.28
      for(const [a,z] of [[0,flight.branch-1.1],[flight.branch+1.1,flight.exit]]){
        b.box('porcelain',d+(a+z)/2,xx,h+1.34,.12,2.68,z-a,0xc5c7bf)
        b.pipe('steel',d+a,d+z,xx,h+1.04,.035,0x979b98)
      }
      if(dir<0||!w.hub)b.box('porcelain',d+flight.branch,xx,h+1.34,.12,2.68,2.2,0xc5c7bf)
      b.box('steel',d+flight.gate,x+dir*.83,h+.47,.50,.94,1.68,0xc1c5c7)
      b.box('rubber',d+flight.gate,x+dir*.83,h+.98,.49,.11,1.62,0x273333)
      for(const side of [-1,1]){
        b.box('light',d+flight.gate+side*.56,x+dir*.83,h+1.043,.32,.018,.28,0x309ec4)
        b.box('paint',d+flight.gate+side*.56,x+dir*.83,h+1.056,.16,.015,.10,0xf5f8fb)
      }
    }
    b.box('paint',d+flight.gate-1.1,x,h+.003,1.1,.01,.12,0xffc64d)
    b.box('paint',d+flight.gate+1.1,x,h+.003,1.1,.01,.12,0xffc64d)
    if(atGrade)floor(flight.exit,endOfExit+.30,h)
    else for(let i=0;i<flight.steps;i++){
      const y=(i+1)*flight.riser,cd=d+flight.exit+(i+.5)*flight.tread
      b.box('base',cd,x,h+y/2,2.64,y,flight.tread+.01,0xbfb6a3)
      b.box('paint',cd-flight.tread*.43,x,h+y+.006,2.53,.012,.033,0xe9b956)
    }
    const h2=h+(atGrade?0:flight.steps*flight.riser),start=d+flight.exit,end=start+flight.steps*flight.tread
    for(const dir of [-1,1])b.rod('steel',b.coord(start,x+dir*1.22,h+.96),b.coord(end,x+dir*1.22,h2+.96),.04,0xc6c9c6)
    floor(end-d,endOfExit+.30,h2)
    b.box('steel',d+endOfExit+.20,x,h2+.48,2.66,.96,.10,0x5d716d)
    b.box('strip',d+endOfExit+.13,x,h2+.86,2.3,.05,.029,0xffcd68)
    placard(stairEndSign(code,atGrade,exitRef),d+endOfExit+.12,h2+.72,0,1.8)
    const profile=stop&&visualProfile(stop)
    if(profile?.gate&&profile.accent)ginzaGate(b,d+flight.gate,x,h,profile.gate,profile.accent)
    scene.add(b.finish().group)
    const p=this.paddle=new T.Mesh(new T.BoxGeometry(.99,.49,.08),new T.MeshBasicMaterial({color:0xb04c47}));scene.add(p)
    p.position.copy(b.coord(d+flight.gate,x,h+.63));p.rotation.y=b.frame(d+flight.gate).yaw
  }
  update(w:Walker){
    this.paddle.visible=!w.permit
    if(!w.hub)return
    const key=w.publicTrail.length+':'+w.hub+'>'+ (w.destination??'')
    if(this.hallKey===key)return
    this.hallKey=key;this.publicHall?.dispose()
    const b=this.publicHall=new Batch(this.shell.course,this.shell.kit,'Public underground connection • schematic')
    drawPassage(b,w,w.destination?[...w.publicTrail,w.destination]:w.publicTrail)
    this.shell.group.parent?.add(b.finish().group)
  }
  dispose(){this.w.onChoice=undefined;this.publicHall?.dispose();this.shell.dispose();this.paddle.removeFromParent();this.paddle.geometry.dispose();this.paddle.material.dispose()}
}
