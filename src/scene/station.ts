import {stationMesh} from './station-models.ts'
import {visualProfile,awajichoWallRuns} from '../station-realism/visual-profile.ts'
import {StationFurniture,boxAt,intersects,type Bounds} from '../station-realism/furniture.ts'
import {kandaFace,jrDecks} from '../station-realism/kanda.ts'
import {stationSurvey} from '../station-access/atlas.ts'
import {placeStreetMarkers} from '../station-access/street.ts'
import {coveredRoof} from '../station-access/canopy.ts'
import {stairOpening,stationStairSpec,stationCeiling,isLuxuryStation,platformGap,gapRange} from '../station-access/geometry.ts'
import * as T from 'three'
import {Batch,HALF,PI,tint,random,type ProfilePoint} from './geometry.ts'
import {type Course,type Platform} from '../course.ts'
import {gateOfTunnel} from './way.ts'
import {type Network,clamp} from '../lines.ts'
import type {Surfaces} from './materials.ts'
import {signs,type BoardService} from './signs.ts'
import {stationFinishes} from './station-surfaces.ts'
import {stationFinish,finishKeys,mixColor,litColor,type FinishProfile} from '../station-realism/operator-finish.ts'

/** Tile, trim, lower dado and ceiling colours for a line without a hand-tuned theme, from its colour. */
function stationTheme(hex:string):[number,number,number,number]{
  const c=parseInt(hex.slice(1),16),r=c>>16&255,g=c>>8&255,b=c&255
  const mix=(k:number,to:number)=>(Math.round(r+(to-r)*k)<<16)|(Math.round(g+(to-g)*k)<<8)|Math.round(b+(to-b)*k)
  return [mix(.9,255),c,mix(.62,0),mix(.7,170)]
}
const themes:Record<string,[number,number,number,number]>={
 // tile, trim, lower dado, ceiling
 G:[0xfcefd9,0xffb127,0x5d5954,0xa59f94],M:[0xf3f1ec,0xe32c30,0x7e8285,0xa2aaa9],
 Mb:[0xfff4db,0xce282e,0x8c7e74,0x9e9690],H:[0xe5ebec,0xafbac5,0x61707c,0x738494],
 T:[0xd0e0de,0x1a9dd2,0x486578,0xb8c3c3],C:[0xe7ebd0,0x229d82,0x526b5a,0x99a39d],
 Y:[0xf8efde,0xd9ac60,0x88644c,0xbab5ab],Z:[0xe9e6eb,0x9184cb,0x544967,0x797a8b],
 N:[0xdceae1,0x1aacb5,0x5e7979,0xa8b8b8],F:[0xf4dfc1,0xc88d56,0x775040,0x987e65],
 A:[0xf5e1d5,0xe26560,0x945643,0xa19d95],I:[0xe5eaf0,0x3b77b7,0x364965,0x858d95],
 S:[0xe3eacc,0x96ba48,0x52635c,0x838b88],E:[0xe9ded6,0xb44878,0x574c58,0x777682],J:[0xe9f0e1,0x80c241,0x4d5f4a,0x8c9489]
}
const landmarks:Record<string,number[]>={
  E23:[0x474747,0xb64778,0x121319,0x39393e],
  E06:[0xc1cbc5,0x84bd81,0x385950,0x7d9389],
  E28:[0xc9cbca,0x96374c,0x525957,0x565858],
  G19:[0xe2ca99,0x9b251e,0x4a2721,0x634e42],
  G16:[0xdec9b4,0xb75c32,0x504e44,0x817a6a],
  G15:[0xc1ac99,0xd39b32,0x55352b,0x84796b],
  G11:[0xfcecd2,0xb28a54,0x5b3f2d,0x8c7252],
  G10:[0xffe1b9,0xc77f33,0x635445,0xf3dfbf],
  G09:[0x141618,0xf49523,0x11171b,0x242528],
  G02:[0xcba780,0xa08255,0x473628,0x766457],
  M17:[0xf2dccc,0xb1332e,0x743b33,0xb2a192],
  F16:[0xdbd3c9,0x955a34,0x554838,0x948e85],
  T09:[0xcdd7d9,0x1f94c1,0x475667,0x848890],
  A18:[0xe8d6c8,0xa73b36,0x46201b,0x785c51]
}
export class Station {
  batch:Batch
  slideA:Batch
  slideB:Batch
  steps:Batch
  st:Platform
  labels:ReturnType<typeof signs>
  private readonly side:number
  private readonly t:Course['line']['train']
  private readonly a:number
  private readonly z:number
  private readonly gap:number
  private readonly edge:number
  private readonly floor:number
  private readonly y:number
  private readonly wall:number
  private readonly farWall:number
  private readonly c:Course
  private readonly palette:number[]
  private readonly luxury:boolean
  private readonly historic:boolean
  private readonly shibuya:boolean
  private readonly stacked:boolean
  private readonly elevated:boolean
  private readonly metal:boolean
  private readonly seed:number
  private readonly group:T.Group
  readonly placement=new StationFurniture()
  private readonly kanda:ReturnType<typeof kandaFace>
  /** Wall, column, ceiling, light and sign-backing finish of this platform face (station or operator group). */
  private readonly body:FinishProfile
  private wallArea=false
  private last=0
  private jobs:(()=>void)[]=[]
  constructor(c:Course,kit:Surfaces,st:Platform,net:Network,scene:T.Scene,renderer?:T.WebGLRenderer,run?:BoardService,groundAt?:(x:number,z:number)=>number|null){
    this.st=st;this.c=c;this.t=c.line.train
    this.a=st.d-st.half;this.z=st.d+st.half
    this.side=st.side;this.kanda=kandaFace(st.stop.code,c.dir)
    this.seed=st.i*23+c.line.code.charCodeAt(0)*31
    this.palette=landmarks[st.stop.code]??themes[c.line.code]??stationTheme(c.line.color)
    this.body=stationFinish(st.stop,c.line.code)
    this.stacked=st.layout==='stacked'
    this.luxury=isLuxuryStation(st.stop.name)
    this.historic=['浅草','田原町','稲荷町','上野','門前仲町','浅草橋'].includes(st.stop.name)
    this.shibuya=st.stop.code==='G01'
    this.elevated=st.outside
    this.metal=['H','M','Z','E','N','I'].includes(c.line.code)
    this.gap=platformGap(c,st)
    this.edge=st.edge
    this.floor=this.t.floor-.026
    this.y=stationCeiling(c,st)
    this.wall=st.side===1?-2.48:-this.edge-clamp(st.width||5.3,4.1,7.7)
    // An island's far wall stands beyond the opposite track where that track lies widest.
    this.farWall=this.stacked?(st.side>0?this.gap-this.edge:2.45):(st.side>0?gapRange(c,st).max:this.gap)-this.wall
    this.batch=new Batch(c,kit,'Station / '+st.stop.name)
    this.slideA=new Batch(c,kit,'Screen doors A');this.slideB=new Batch(c,kit,'Screen doors B')
    this.steps=new Batch(c,kit,'Gap fillers')
    // Stations can switch from porcelain to glazed tile. Decode the three
    // PBR channels on separate frames instead of making the first platform
    // draw upload them along with all the new vertex buffers.
    if(renderer){
      for(const key of finishKeys(this.body)){
        const finish=kit.material(key)
        if(finish instanceof T.MeshStandardMaterial){
          for(const source of new Set([finish.map,finish.normalMap,finish.roughnessMap]))
            if(source)this.jobs.push(()=>renderer.initTexture(source))
        }
      }
      const decorative=st.stop.code==='G09'?['street-print','jade-post']:st.stop.code==='G10'?['ochre-post']:[]
      for(const key of decorative)this.jobs.push(()=>renderer.initTexture(kit.material(key).map!))
    }
    const sheets:(()=>string)[]=[]
    this.labels=signs(kit,c,st,net,sheets,run)
    this.group=new T.Group()
    this.group.name=st.stop.name
    // Canvas text, texture transfer and modelling run in separate frames,
    // well ahead of the platform. Nothing partial enters the visible scene.
    for(const paint of sheets){
      let key:string
      this.jobs.push(()=>{key=paint()})
      if(renderer)this.jobs.push(()=>renderer.initTexture(kit.material(key).map!))
    }
    const survey=stationSurvey(st.stop)
    if(survey)this.jobs.push(()=>placeStreetMarkers(this.batch,st,survey,groundAt))
    if(this.kanda?.jr)this.jobs.push(()=>this.kandaJR(),()=>this.platformDoors())
    else this.jobs.push(()=>this.platform(),()=>this.platformDoors(),()=>this.furniture(),()=>this.canopy(),()=>this.ends())
    this.jobs.push(()=>this.installVendors())
    for(const b of [this.batch,this.slideA,this.slideB,this.steps])
      this.jobs.push(()=>this.group.add(b.finish().group))
    this.jobs.push(()=>scene.add(this.group))
    if(!renderer)this.prepare(true)
  }
  get pending(){return this.jobs.length>0}
  prepare(immediate=false){
    do{this.jobs.shift()?.()}while(immediate&&this.jobs.length)
  }
  private protectedFace(kind:'name'|'map'|'column',key:string,d:number,x:number,y:number,w:number,h:number,yaw:number){
    this.placement.sign(kind,d,x,w,yaw,kind==='column'?1.35:3.6)
    this.batch.face(key,d,x,y,w,h,yaw)
  }
  private installVendors(){
    const p=this.placement,st=this.st,spec=stationStairSpec(this.c,st),opening=stairOpening(spec)
    p.reserve('stair',{d0:opening.a-1.65,d1:opening.z+1.4,x0:opening.left-.55,x1:opening.right+.55})
    // Keep the continuous platform-edge walking strip clear, including islands without screen doors.
    const e=this.side*this.edge
    p.reserve('edge',{d0:this.a,d1:this.z,x0:Math.min(e,e+this.side*1.28),x1:Math.max(e,e+this.side*1.28)})
    if(st.side>0||this.kanda?.jr){
      const far=st.side>0?this.gap-this.edge:-this.edge-clamp(st.width||5.3,4.1,7.7)
      p.reserve('edge',{d0:this.a,d1:this.z,x0:Math.min(far,far-this.side*1.28),x1:Math.max(far,far-this.side*1.28)})
    }
    for(const m of p.fit(this.a,this.z))this.vending(m.d,m.x,m.s)
  }
  /** A surface colour as seen under this profile's lamp colour temperature (vertex tint only, no extra lights). */
  private lit(color:number){
    return litColor(color,this.body.light.tint,this.body.light.wash)
  }
  /** Station-scope profiles own their colours; a group palette keeps a landmark's or line's tint in it. */
  private tone(own:number,line:number|undefined,share:number){
    return this.body.scope==='station'||line===undefined?own:mixColor(own,line,share)
  }
  /** A flat face across the track (end walls), split into finish-sized panels so the pattern keeps its scale. */
  private panels(key:keyof typeof stationFinishes,d:number,x:number,y0:number,y1:number,width:number,depth:number,color:number){
    const cell=stationFinishes[key].repeatMetres*this.body.wall.scale
    const nx=Math.max(1,Math.round(width/cell)),ny=Math.max(1,Math.round((y1-y0)/cell))
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)
      this.batch.box(key,d,x-width/2+(i+.5)*width/nx,y0+(j+.5)*(y1-y0)/ny,width/nx,(y1-y0)/ny,depth,color)
  }
  private platform(){
    const {batch:b,a,z,wall,farWall,side,gap,y,floor:f,st,edge:e}=this
    const [tiles,trim,dark]=this.palette
    const luminous=(d:number)=>{
      const pool=Math.cos((d-st.d)*Math.PI/5.8)**2
      const sideLight=.35+.5*pool
      return (.91+sideLight*.39)*(['G09','G10','E28'].includes(st.stop.code)?1.25:1)*this.body.light.intensity
    }
    const spec=stationStairSpec(this.c,st),opening=stairOpening(spec)
    const apron=(left:number,right:number)=>{
      const cuts=spec.rise<0&&opening.left>left&&opening.right<right
      const sweep=(key:string,profile:ProfilePoint[],tint:number,tile:number,span?:number,light?:(d:number)=>number)=>{
        for(const [lo,hi,section] of cuts?coveredRoof(a,z,profile,opening):[[a,z,profile] as [number,number,ProfilePoint[]]])
          b.sweep(key,lo,hi,section,tint,tile,span,undefined,light,
            key==='granite'&&!this.elevated?{left,right,wall:side>0?'island':left===wall?'left':'right',
              origin:st.d,pitch:['G09','G10'].includes(st.stop.code)?2.8:this.body.light.spacing}:undefined)
      }
      sweep('cement',[[left,-.39,.17],[left,.37,.38],[left+.135,f-.15,.54],[right-.135,f-.15,.54],[right,.37,.38],[right,-.39,.17]],0xa4a39d,2)
      sweep('granite',[[left,f-.16,.55],[left,f],[left+.31,f,.9],[left+1.05,f,1.28],[(left+right)/2,f,1.1],[right-.45,f],[right,f],[right,f-.16,.38]],0xffffff,2.12,1.55,luminous)
      if(cuts){
        const bottom=f+spec.rise,d=(opening.a+opening.z)/2
        for(const x of [opening.left-.05,opening.right+.05]){
          b.box('cement',d,x,(f+bottom)/2,.10,f-bottom,opening.z-opening.a,0xbfbbb0)
          for(let step=opening.a+.35;step<opening.z;step+=1.3)b.pole('steel',step,x,f+.51,.028,1.02,0x777f7f)
          b.pipe('steel',opening.a+.18,opening.z,x,f+1.02,.04,0xb9bdbc)
        }
      }
      for(const x of [left+.3,right-.3]){
        b.sweep('floor-line',a,z,[[x-.025,f+.003],[x+.025,f+.003]],0xebe7d6)
      }
      for(const s of [-1,1]){
        const x=s<0?left:right
        if((x===wall||x===farWall)&&side<0)continue
        const mark=x-s*.64
        b.sweep('bumps',a,z,[[mark-.152,f+.014],[mark+.152,f+.014]],0xffffff,.304,2)
        const x2=mark-s*.23
        b.sweep('ribs',a,z,[[x2-.068,f+.011],[x2+.068,f+.011]],0xffffff,.29,2)
        const strip=x-s*.042
        b.sweep('floor-line',a,z,[[strip-.034,f+.005],[strip+.034,f+.005]],0xe3e1d6)
        b.sweep('steel',a,z,[[x+s*.01,.72],[x+s*.01,.77]],0xb3bcc5)
        b.sweep('reflection',a,z,[[x-s*1.27,f+.022],[x-s*2.48,f+.022]],0xe2ebff,1)
        for(let d=a+.3;d<z-.3;d+=.75){
          b.box('rubber',d,x-s*.13,f+.012,.18,.012,.055,0x292f31)
        }
      }
      if(left===wall||right===farWall){
        const x=left===wall?left+1.45:right-1.45
        b.sweep('ribs',a,z,[[x-.15,f+.009],[x+.15,f+.009]],0xfbd484,.3)
      }
    }
    if(side>0)apron(e,gap-e)
    else {apron(wall,-e);if(!this.stacked)apron(gap+e,farWall)}
    b.sweep('bed',a,z,[[wall,-.41],[farWall,-.41]],0x4f4e4c,2.8)
    const ginza=st.stop.code==='G09',kyobashi=st.stop.code==='G10'
    const profile=visualProfile(st.stop),body=this.body.wall
    for(const [x,sign] of [[wall,1],[farWall,-1]]){
      const high=this.elevated?(this.shibuya?1.68:f+1.63):y
      const finish=this.lit(landmarks[st.stop.code]&&this.body.scope==='group'?tiles:
        this.tone(body.tint,this.luxury?0xb8c1ce:tiles,this.luxury?.45:.35))
      const section:ProfilePoint[]=[[x,-.36,.50],[x,.86,.72],[x,1.36,.91],[x,2.7,1.08],[x,high,.77]]
      if(profile?.wall==='showa-windows'){
        b.sweep('sf-kanda-glass',a,z,section,0xffffff,4,1.6,undefined,luminous)
        b.sweep('sf-granite',a,z,[[x+.008*sign,-.25],[x+.008*sign,.85]],0x858582)
      }else if(profile?.wall==='awajicho-panels'){
        const toward=this.c.stations.find(p=>p.stop.name==='大手町')?.d
        for(const r of awajichoWallRuns(a,z,toward,st.d)){
          b.sweep(r.brick?'sf-terracotta':'paint',r.a,r.z,section,r.brick?0xc6a681:0xe8e8e1,1,1.6,undefined,luminous)
          if(!r.brick)for(let at=r.a+.59;at<r.z;at+=.59){
            b.box('base',at,x+.009*sign,(f+high)/2,.014,high-f,.012,0xa4a6a3)
          }
        }
      }else{
        // Operator/station finish (station-finishes.md). An optional plinth runs to dado.height above the floor.
        const dado=body.dado,top=dado&&f+dado.height<high-.3?f+dado.height:undefined
        const upper:ProfilePoint[]=top===undefined?section:[[x,top,.74],...section.filter(p=>p[1]>top+.05)]
        if(top!==undefined)b.sweep(dado!.key,a,z,[[x+.006*sign,-.36,.5],[x+.006*sign,top,.7]],this.lit(this.tone(dado!.tint,dark,.25)),stationFinishes[dado!.key].repeatMetres,1.6,undefined,luminous)
        b.sweep(body.key,a,z,upper,finish,stationFinishes[body.key].repeatMetres*body.scale,1.6,undefined,luminous)
      }
      const bands=ginza?[[.89,.2,dark],[3.91,.255,trim],[3.73,.052,0x908a7c]]:
        kyobashi?[[f+.11,.22,dark],[3.53,.17,0x795d41],[3.76,.27,0xb6a28a]]:[[f+.11,.22,dark],[f+.48,.056,trim],[3.34,.11,trim],[3.5,.03,dark]]
      if(kyobashi)b.sweep('strip',a,z,[[x+.037*sign,3.35],[x+.037*sign,3.53]],0xffb260)
      for(const [height,size,color] of (profile?.wall?[]:bands)){
        if(height<high)b.sweep('paint',a,z,[[x+.022*sign,height-size/2],[x+.022*sign,height+size/2]],color)
      }
      if(this.elevated){
        b.sweep('steel',a,z,[[x,high-.03],[x,high+.065]],0x777f86)
        if(this.shibuya)b.sweep('glass',a,z,[[x,high],[x,5.9]],0xabcfe7)
      }
      const facing=sign*HALF
      // Count the boards that actually exist. A route map, exit or name
      // sign must not consume an advert slot. Opposite walls start two
      // campaigns apart, so the four faces of each pair show all four prints.
      let campaign=(this.seed+(sign===1?0:2))%4,openBays=0
      const posters=(d:number,h:number,inset:number)=>{
        for(const dz of [-.84,.84]){
          b.box('steel',d+dz,x+inset*sign,h,.105,1.59,1.59,0x565d64)
          b.face('ad'+campaign,d+dz,x+(inset+.062)*sign,h,1.47,1.47,facing,tint(0xffffff,.69))
          campaign=(campaign+1)%4
        }
      }
      let index=0,wallMaps=0
      for(let d=st.d-Math.floor((st.half-3)/4.7)*4.7;d<z-2.06;d+=4.7,index++){
        const isLabel=Math.abs(d-st.d)<1||index%3===1
        if(ginza){
          // A continuous charcoal wall, silver street scenes and discreet
          // joints. Alternating name boards, art and commercial panels.
          const bay=index%6
          if((bay===0||bay===3)&&d+6.74<z){
            b.face('street-print',d+2.35,x+.038*sign,2.26,9.29,2.91,facing)
            b.face('glass',d+2.35,x+.043*sign,2.26,9.29,2.91,facing,0x485667)
          }else if(bay===2||Math.abs(d-st.d)<1||d+2.52>z){
            b.box('steel',d,x+.08*sign,2.48,.127,.846,3.82,this.body.sign.backing)
            this.protectedFace('name',this.labels.name,d,x+.151*sign,2.48,3.74,.775,facing)
          }else if(bay===5){
            posters(d,2.48,.068)
          }
          for(const dz of [-.026,2.32])b.box('base',d+dz,x+.047*sign,2.23,.016,3.02,.018,0x18191a)
          continue
        }
        if(!this.elevated){
          const h=2.49
          if(isLabel){
            b.box('steel',d,x+.073*sign,h,.126,.861,3.96,this.body.sign.backing)
            this.protectedFace('name',this.labels.name,d,x+.145*sign,h,3.83,.8,facing)
          }else if(index%5===2&&side<0){
            const kind=wallMaps++%3
            const key=kind===0?this.labels.area??this.labels.map:kind===1?this.labels.directory??this.labels.map:this.labels.map
            const wide=key===this.labels.map?4.53:3.27,tall=key===this.labels.map?1.13:1.63
            if(key===this.labels.area&&sign===1)this.wallArea=true
            b.box('paint',d,x+.113*sign,h,.2,tall+.12,wide+.11,mixColor(this.body.sign.backing,0x32353d,.3))
            this.protectedFace('map',key,d,x+.227*sign,h,wide,tall,facing)
          }else{
            posters(d,h,.061)
          }
          b.box('base',d+2.32,x+.023*sign,high/2,.048,high,.029,0x62676b)
          if(this.luxury)b.box('steel',d+2.22,x+.068*sign,high/2,.074,high,.1,0x8a8172)
        }else{
          b.box('steel',d,x+sign*.15,high/2+.66,.17,high+1.4,.14,mixColor(0x788282,this.body.column.tint,.4))
          if(isLabel){
            b.box('paint',d,x+.21*sign,2.7,.11,.81,3.64,mixColor(this.body.sign.backing,0,.35))
            this.protectedFace('name',this.labels.name,d,x+.28*sign,2.7,3.53,.735,facing)
          }else if(openBays++%3===0){
            // Paired clip frames on the column, keeping views between bays.
            for(const dy of [-.5,.5])b.box('steel',d,x+.231*sign,2.58+dy,.062,.069,3.22,0x73797a)
            posters(d,2.58,.317)
          }
        }
      }
    }
  }
  /** Kanda JR: three distinct elevated islands / six numbered faces and separate roofs.
   * Active clearances still use the actual vehicle envelope and the pedestrian bound.
   * Outside the station limits the unchanged route model remains generalised. */
  private kandaJR(){
    const k=this.kanda
    if(!k?.west)return
    const {batch:b,st,floor:f,a,z,edge:e,side}=this
    const width=side<0?clamp(st.width||5.3,4.1,7.7):this.gap-2*e
    const decks=jrDecks(k.n,k.west,e,width)
    const roof=this.y,spec=stationStairSpec(this.c,st),opening=stairOpening(spec)
    for(const deck of decks){
      const {left:l,right:r,mid:m,first}=deck,active=first===k.n||first+1===k.n
      const slab=(key:string,profile:ProfilePoint[],color:number,tile:number)=>{
        const pieces=active?coveredRoof(a,z,profile,opening):[[a,z,profile] as [number,number,ProfilePoint[]]]
        for(const [lo,hi,part] of pieces)b.sweep(key,lo,hi,part,color,tile)
      }
      // The slab face stays flush with the deck edge: a lip beyond it would stand in the train's path.
      slab('cement',[[l,-1.13],[l,f-.15],[r,f-.15],[r,-1.13]],0xa8aaa3,1.9)
      slab('granite',[[l,f-.14],[l,f],[r,f],[r,f-.14]],0xd2d0c4,2)
      if(active){
        // A descending flight is a lined opening inside the elevated station, not a hole to the sky.
        // The walkable 1F passage remains open beyond the bottom; upper fascia is above headroom.
        const bottom=f+spec.rise,depth=-spec.rise,d=(opening.a+opening.z)/2
        for(const x of [opening.left-.045,opening.right+.045]){
          b.box('cement',d,x,bottom+depth/2,.10,depth,opening.z-opening.a,0xbfbbb0)
          b.box('steel',d,x,f-.008,.13,.045,opening.z-opening.a,0x8b8f8d)
        }
        const topOfPassage=Math.min(f-.12,bottom+2.7)
        b.box('cement',opening.z+.07,spec.x,(f+topOfPassage)/2,spec.width+.58,f-topOfPassage,.16,0x9d9d91)
        b.box('base',opening.z+2.2,spec.x,bottom-.11,spec.width+.60,.22,5.5,0xb4b0a1)
        for(const x of [opening.left,opening.right]){
          for(let d=opening.a+.35;d<opening.z;d+=1.3)b.pole('steel',d,x,f+.51,.028,1.02,0x777f7f)
          b.pipe('steel',opening.a+.18,opening.z,x,f+1.02,.04,0xb9bdbc)
        }
      }
      for(const edgeX of [l,r]){
        const s=edgeX===l?1:-1,mark=edgeX+s*.60
        b.sweep('bumps',a,z,[[mark-.15,f+.011],[mark+.15,f+.011]],0xffffff,.30)
        b.sweep('floor-line',a,z,[[edgeX+s*.008,f+.005],[edgeX+s*.076,f+.005]],0xe3e1d6)
      }
      // No broad wall enclosing neighbouring tracks. Each island has its own pitched canopy.
      const roofProfile:ProfilePoint[]=[[l-.55,roof-.20],[l+.8,roof+.09],[m,roof+.31],[r-.8,roof+.09],[r+.55,roof-.20]]
      b.sweep('sf-roof-sheet',a,z,roofProfile,0xc0c2bb,1)
      // Roof purlins follow each pitched run; the section stays open between islands.
      for(let x=l+.30;x<r+.2;x+=1.05)b.sweep('steel',a,z,[[x-.034,roof-.12],[x-.034,roof-.22],[x+.034,roof-.22],[x+.034,roof-.12]],0x7a7e79)
      for(const x of [l+.76,r-.76]){
        const p:ProfilePoint[]=[[x-.065,roof-.35],[x+.065,roof-.35]]
        b.sweep('lamp',a,z,p,0xe4e4cc)
      }
      let j=0
      for(let d=a+4;d<z-3;d+=8,j++){
        if(active&&d>opening.a-2.5&&d<opening.z+2.5)continue
        b.box('steel',d,m,f+(roof-f)*.5,.24,roof-f,.38,0x8f9998)
        this.placement.reserve('column',boxAt(d,m,.36,.26))
        this.placement.solid('column',boxAt(d,m,.2,.13))
        for(const dx of [-1,1]){
          const x=dx<0?l+.08:r-.08
          if(first===3||first===5){
            // Reused rail canopy supports on the two inner JR islands: straight stem
            // bending out into the roof rafter. Silhouette, not an as-built section.
            const p=(t:number)=>b.coord(d,m+(x-m)*t*t,roof-1.18+.98*(2*t-t*t))
            for(let n=0;n<4;n++)b.rod('steel',p(n/4),p((n+1)/4),.084,0x788181,.12)
            b.rod('steel',b.coord(d,m,roof-.14),b.coord(d,x,roof-.17),.053,0x7c8583,.078)
          }else b.rod('steel',b.coord(d,m,roof-.79),b.coord(d,x,roof-.16),.075,0x848b87,.12)
        }
        if(j%3===1){
          // The rectangular board has two printed faces, not a solid coloured texture.
          const dd=d+2.7,h=f+2.54
          const xx=m+.12
          b.box('paint',dd,xx,h,.18,.70,3.35,0x303c3d)
          for(const [n,trackX] of [[first,deck.x],[first+1,deck.y]]){
            const facing=trackX<xx?-1:1
            this.protectedFace('name',this.labels.tracks[n-1],dd,xx+facing*.095,h,3.24,.65,facing*HALF)
          }
          for(const o of [-1,1])b.box('steel',dd+o*1.10,xx,(h+.36+roof)/2,.031,roof-h-.36,.031,0x677071)
        }
        if(active&&j%6===1){
          const dd=d-1.35,h=f+2.48
          for(const [dz,key,w,hgt] of [[0,this.labels.platform,2.42,.51],[-2.0,this.labels.led,2.45,.62]] as const){
            const zz=dd+dz
            b.box('rubber',zz,m,h,w,hgt,.12,0x2c3134)
            b.face(key,zz-.068,m,h,w-.08,hgt-.055,0)
            b.face(key,zz+.068,m,h,w-.08,hgt-.055,PI)
            for(const dx of [-.85,.85])b.box('steel',zz,m+dx,(h+roof)/2,.032,roof-h,.032,0x697672)
          }
        }
        if(active&&j%5===2&&this.freeFloor(boxAt(d+2.5,m,1.76,.075),spec)){
          const dd=d+2.5,xx=m,h=f+1.59,face=-side
          this.placement.solid('sign-stand',boxAt(dd,xx,1.76,.075))
          const stand=b.model('sign-stand',dd,xx,f+.99,3.52,1.98,.146,face*HALF)
          if(!stand)b.box('paint',dd,xx,h,.11,.78,3.5,0x394548)
          this.protectedFace('name',this.labels.name,dd,xx+face*.064,h,3.44,.72,face*HALF)
          if(!stand)for(const off of [-1.22,1.22])b.box('steel',dd+off,xx,f+.62,.072,1.24,.08,0x697270)
        }
        if(active&&j%7===3&&this.labels.area&&this.freeFloor(boxAt(d+2.7,m,1.61,.08),spec)){
          const dd=d+2.7,h=f+1.58
          this.placement.solid('sign-stand',boxAt(dd,m,1.61,.08))
          b.box('paint',dd,m,h,.13,1.58,3.22,0x434b49)
          this.protectedFace('map',this.labels.area,dd,m-side*.071,h,3.14,1.51,-side*HALF)
          if(this.labels.directory)this.protectedFace('map',this.labels.directory,dd,m+side*.071,h,3.14,1.51,side*HALF)
          for(const off of [-1.1,1.1])b.box('steel',dd+off,m,f+.42,.08,.84,.08,0x6e7671)
        }
        if(active&&j%5===4)this.placement.requests.push({d:d+2.1,x:m,s:side})
      }
      for(const [n,x] of [[first,deck.x],[first+1,deck.y]]){
        if(n===k.n)continue // the continuous ridden rail comes from trackSection()
        b.sweep('stone',a,z,[[x-1.77,-.29],[x+1.77,-.29]],0x8a8172,1.55)
        for(const s of [-1,1]){
          const rail=x+s*this.t.gauge*.5
          b.sweep('steel',a,z,[[rail-.036,-.135],[rail-.036,-.012],[rail+.036,0],[rail+.036,-.12]],0xbabdba,1.6)
        }
        for(let d=a+.2;d<z;d+=.68)b.box('sleeper',d,x,-.18,2.14,.13,.19,0x685f55)
      }
    }
    // Existing walk/access owns the actual flight. Do not add fictitious station exits.
    this.stairs(spec)
  }
  private platformDoors(){
    const {t,st,gap,edge,side,batch:b,floor:f}=this
    const full=this.c.line.code==='N'&&st.i!==0
    const width=Math.max(1.96,t.doorWidth+.44)
    const top=f+(full?2.57:1.32)
    const trainHalf=this.c.halfTrain
    const positions:number[]=[]
    for(let i=0;i<t.count;i++){
      const centre=st.d+trainHalf-(i+.5)*t.length
      for(const dz of t.doors){
        const d=centre-dz
        positions.push(d)
        const sill=this.c.bodyEdge(centre,dz,side as 1|-1)
        if(edge-sill>.112){
          const pos=side*(sill+.745)
          this.steps.box('steel',d,pos,f-.014,t.doorWidth+.14,.035,.46,0xb7b6af,side*HALF)
          this.steps.box('paint',d,pos-side*.204,f+.007,t.doorWidth+.136,.012,.044,0xf8bb43,side*HALF)
        }
      }
    }
    positions.sort((a,b)=>a-b)
    const strip=this.palette[1]
    const pattern=(edgeX:number,s:number,animated:boolean)=>{
      const x=edgeX+s*.17
      let cursor=this.a+.32
      const panel=(first:number,last:number)=>{
        const d=(first+last)/2,l=last-first-.04
        if(l<=0)return
        const wide=Math.max(.1,l-.057)
        b.box('paint',d,x,f+.47,.168,.94,wide,0xe2e4e1)
        b.box('rubber',d,x-s*.072,f+.09,.067,.18,wide,0x41454b)
        b.box('paint',d,x,f+.65,.188,.13,wide,strip)
        b.box('glass',d,x,(top+f+.94)/2,.066,top-f-.95,wide,0x8e9aa3)
        b.box('steel',d,x,top,.179,.086,wide+.05,0x9ea9b1)
        for(const o of [-1,1]){
          b.box('paint',d+o*wide*.485,x,(top+f)/2,.2,top-f,.093,0xc9cdcc)
          b.box('rubber',d+o*wide*.45,x-s*.098,f+.42,.011,.52,.02,0x576168)
          b.box('light',d+o*wide*.475,x-s*.017,top+.052,.12,.028,.095,0xe7a943)
        }
        b.box('steel',d,x-s*.107,f+.32,.027,.048,.26,0x727d82)
        if(l>2.3){
          b.box('base',d,x,f+.47,.192,.94,.033,0x767c82)
          b.box('steel',d,x,(top+f+.96)*.5,.091,top-f-.89,.034,0x828b99)
        }
      }
      for(let i=0;i<positions.length;i++){
        const d=positions[i]
        panel(cursor,d-width*.5)
        cursor=d+width*.5
        for(const o of [-1,1]){
          const leaf=animated?(o<0?this.slideA:this.slideB):b
          const center=d+o*width*.25
          const xx=x+s*.086
          const span=width*.5-.017
          leaf.box('glass',center,xx,f+(top-f)*.57,.033,(top-f)*.78,span,0x8ebed6)
          if(!leaf.model('platform-door',center,xx,(top+f)/2,.067,top-f-.06,span)){
            leaf.box('paint',center,xx,f+.16,.055,.31,span,0x9ba3ab)
            leaf.box('steel',center,xx,top-.074,.067,.069,span,0x9da5a9)
            leaf.box('rubber',d+o*.015,xx,f+(top-f)*.49,.045,top-f-.06,.026,0x34383a)
            leaf.box('steel',d+o*(width*.5-.026),xx,f+(top-f)*.49,.057,top-f-.07,.058,0x798393)
          }
          leaf.box('paint',center,xx,f+.72,.055,.06,span,strip)
          leaf.box('light',center,xx,f+.92,.04,.043,.122,0xd9ddcf)
          b.box('paint',d+o*(width*.5+.19),edgeX+s*1.28,f+.015,.61,.01,.066,strip)
        }
        if(i===positions.length-1&&animated)b.face(this.labels.car,d-width*.5-.62,x-s*.103,f+.71,.86,.267,-s*HALF)
      }
      panel(cursor,this.z-.36)
    }
    if(this.kanda?.jr&&this.kanda.n>=5)return // 5/6: expansion schedule is not proof of installed platform doors.
    pattern(edge*side,side,true)
    if(!this.stacked&&!this.kanda?.jr)pattern(gap-edge*side,-side,false)
  }
  private furniture(){
    const {side:s,batch:b,st,floor:f,y,edge:e,gap}=this
    const [tiles,trim,dark]=this.palette
    const count=Math.floor((st.half-3)/6.2)
    const center=s>0?gap/2:(this.wall-e)/2
    const column=s>0?e+2.5:-(e+2.35)
    const theme=(this.seed%5+5)%5
    const ginza=st.stop.code==='G09',kyobashi=st.stop.code==='G10',tochomae=st.stop.code==='E28'
    // Reviewed bespoke columns (Kanda Metro glass, Ginza/Kyobashi light posts, Tochomae) keep their own shape;
    // every other column takes the cladding form of its finish profile.
    const bespoke=!!(this.kanda&&!this.kanda.jr)||ginza||kyobashi||tochomae,clad=this.body.column
    const round=bespoke?!ginza&&!kyobashi&&(this.luxury||this.c.line.code==='E'||theme===1):clad.form.endsWith('round')
    const height=y-f
    const start=st.d-count*6.2
    const maps:(()=>void)[]=[],benches:(()=>void)[]=[]
    const spec=stationStairSpec(this.c,st),stairs=spec.d
    if(s<0){
      const guide=this.wall+1.45
      this.placement.reserve('edge',{d0:this.a,d1:this.z,x0:guide-.30,x1:guide+.30})
    }
    const o=stairOpening(spec);this.placement.reserve('stair',{d0:o.a-1.65,d1:o.z+1.4,x0:o.left-.55,x1:o.right+.55})
    const radius=tochomae?.39:.274+(theme===3?.07:0),stairKeep=this.stairKeep(spec)
    for(let i=0;i<count*2+1;i++){
      const d=start+i*6.2
      const nearStair=d>stairs-1.5&&d<stairs+10.4
      const far=s<0?gap-column:gap-e-2.5
      for(const x of this.shibuya?[]:this.stacked?[column]:[column,far]){
        if(s>0&&Math.abs(x-column)<1&&x!==column)continue
        if(nearStair&&Math.abs(x-spec.x)<spec.width*.5+.44)continue
        // No column (with its pole sign and extinguisher) in the flight or on its landing.
        if(stairKeep.some(k=>intersects(k,boxAt(d,x,radius+.05,radius+.1))))continue
        this.placement.reserve('column',boxAt(d,x,.57,.57))
        // Drawn extent: cladding, foot ring, the pole sign on one face and the extinguisher on the other.
        this.placement.solid('column',boxAt(d,x,radius+.05,radius+.1))
        const paint=bespoke?(st.stop.code==='E23'?0x2c2b30:this.luxury?0xc1bab1:this.historic?0x963d2b:tiles):this.lit(clad.joint)
        const delta=x===column?-s:s
        const pole=(h:number,thick:number,extra:number,mat:string,color:number)=>{
          if(round)b.pole(mat,d,x,h,radius+extra,thick,color)
          else b.box(mat,d,x,h,(radius+extra)*2,thick,(radius+extra)*2,color)
        }
        const modeled=round&&!this.kanda&&!ginza&&!kyobashi&&!tochomae&&
          b.model('column',d,x,f+height/2,2*(radius+.045),height,2*(radius+.045))
        if(!modeled)pole(f+height/2,height,0,this.luxury?'steel':'base',paint)
        if(this.kanda&&!this.kanda.jr){
          // Metro specifies glass-clad platform columns for Kanda's Showa office district design.
          // Original pale backing, four glazed faces and fine metal returns (not copied photos).
          b.box('paint',d,x,f+height*.5,radius*2+.035,height-.14,radius*2+.035,0xb3cfc8)
          b.box('glass',d,x,f+height*.5,radius*2+.052,height-.16,radius*2+.052,0xacd7cf)
          for(const a of [-1,1])for(const h of [-1,1])
            b.box('steel',d+a*(radius+.02),x+h*(radius+.02),f+height*.5,.022,height-.13,.022,0x879493)
          pole(f+.08,.16,.035,'steel',0x667376)
        }else if(ginza||kyobashi){
          // Layer an anodised reveal, a graded translucent inset and a thin
          // glossy cover. The glass catches the actual station reflections.
          const t=ginza?0xc4e37c:0xffcb79
          pole(f+.12,.24,.014,'steel',0x7d8080)
          pole(y-.11,.22,.012,'steel',0x595551)
          for(const side of [-1,1]){
            for(const off of [-1,1])b.box('steel',d+off*(radius-.025),x+side*radius,f+height*.5,.027,height-.19,.049,0x646360)
            const fx=x+side*(radius+.008)
            const amplitude=ginza?.21:.46
            b.sweep('light',d-radius+.042,d+radius-.042,[[fx,f+.234,1.37],[fx,f+.6,.52],[fx,f+height*.52,amplitude],[fx,y-.63,.45],[fx,y-.218,1.64]],t)
            b.box('glass',d,x+side*(radius+.012),f+height*.5,.006,height-.44,radius*2-.065,0x8e9878)
            b.box('steel',d+side*(radius+.019),x,f+height*.5,radius*2-.03,height-.22,.038,ginza?0x364141:0xbfa47e)
            const front=d+side*(radius+.041)
            b.face(ginza?'jade-post':'ochre-post',front,x,(y+f)*.5,radius*2-.084,height-.49,side>0?PI:0)
            b.face('glass',front+side*.005,x,(y+f)*.5,radius*2-.084,height-.49,side>0?PI:0,0x8c8880)
            for(const h of [f+.24,y-.22])b.box('lamp',d+side*(radius+.04),x,h,radius*2-.048,.035,.012,t)
          }
        }else if(tochomae){
          pole(f+.09,.18,.008,'steel',0x717473)
          for(let dy=1.02;dy<height-.12;dy+=1.04)pole(f+dy,.014,.004,'paint',0x545a5d)
          pole(y-.19,.38,.041,'steel',0x525656)
        }else if(!modeled){
          // Cladding around the unchanged structure: split into finish-sized courses so the pattern keeps its scale.
          const tone=this.lit(st.stop.code==='E23'?0x2c2b30:this.historic?mixColor(clad.tint,0x963d2b,.6):
            this.luxury&&this.body.scope==='group'?mixColor(clad.tint,0xc1bab1,.5):
            landmarks[st.stop.code]&&this.body.scope==='group'?tiles:this.tone(clad.tint,tiles,.2))
          const lo=f+.34,hi=y-.44,span=hi-lo,r=radius+.008
          const course=clad.form==='tiled-square'?stationFinishes[clad.key].repeatMetres:clad.form==='clad-square'?1.2:clad.form==='smooth-round'?1:0
          const n=course?Math.max(2,Math.round(span/course)):1
          for(let k=0;k<n;k++){
            const mid=lo+span*(k+.5)/n,h=span/n-(n>1?.012:0)
            if(round)b.pole(clad.key,d,x,mid,r,h,tone)
            else b.box(clad.key,d,x,mid,r*2,h,r*2,tone)
          }
          pole(f+.17,.34,.023,'steel',clad.foot)
          pole(y-.22,.44,.045,'paint',dark)
          pole(y-.5,.096,.012,'paint',trim)
          pole(y-.6,.043,.012,'steel',0xbcc2c5)
          if(theme===0||this.luxury){
            pole(f+.76,.026,.01,'paint',trim)
            pole(f+.82,.016,.01,'paint',dark)
          }
        }
        b.face('shadow',d,x,f+.026,2,1.7,0,0xffffff,-HALF)
        const signX=x+delta*(radius+(this.kanda?.jr===false?.055:.025))
        b.box('steel',d,signX,f+1.6,.042,1.52,.408,this.body.sign.frame)
        this.protectedFace('column',this.labels.pole,d,signX+delta*.024,f+1.6,.372,1.485,delta*HALF)
        b.box('steel',d,signX,f+.712,.039,.118,.404,mixColor(this.body.sign.frame,0x84898c,.5))
        b.face(this.labels.operator,d,signX+delta*.021,f+.712,.382,.104,delta*HALF)
        if(i%4===3){
          b.box('red',d,x-delta*(radius+.04),f+1.14,.12,.48,.23,tint(0x881816,.4))
        }
      }
      if(nearStair)continue
      if(i%3===1&&i<count*2-1)benches.push(()=>{
        for(const x of s<0?[column+s*.22,this.wall+.54,column-.55]:[column+s*.22]){
          const where=this.placement.site(d+3.1,x,1.35,.55,this.a,this.z)
          if(where!==undefined){this.bench(where,x,s);break}
        }
      })
      if(i%5===0&&i<count*2-1)this.placement.requests.push({d:d+2.06,x:s>0?center+.07:this.wall+.48,s})
      if(i%4===2&&i<count*2-1&&!(s<0&&this.wallArea))maps.push(()=>{
        const x=s<0&&this.elevated?this.wall+.18:column+s*.24
        const area=i%8===2?this.labels.area??this.labels.directory:undefined
        const at=this.placement.site(d+3.1,x,area?1.72:2.12,.15,this.a,this.z)
        if(at===undefined)return
        this.placement.solid('map-stand',boxAt(at,x,Math.max(area?1.675:2.075,1.75),.08))
        b.box('paint',at,x,f+1.49,.132,area?1.72:1.12,area?3.35:4.15,mixColor(this.body.sign.backing,0x3b4248,.3))
        this.protectedFace('map',area??this.labels.map,at,x-s*.075,f+1.49,area?3.2:4,area?1.6:1,-s*HALF)
        if(this.labels.directory)this.protectedFace('map',this.labels.directory,at,x+s*.075,f+1.49,area?3.2:4,area?1.6:1,s*HALF)
        for(const o of [-1,1])b.box('steel',at+o*1.7,x,f+.52,.085,1.04,.085,0x636a70)
      })
    }
    for(const place of [...maps,...benches])place()
    this.stairs(spec)
  }
  /** The flight with its side walls, and the 1.5 m landing in front of its platform end. */
  private stairKeep(spec:ReturnType<typeof stationStairSpec>):Bounds[]{
    const hw=spec.width/2
    return [{d0:spec.d,d1:spec.d+spec.run,x0:spec.x-hw-.11,x1:spec.x+hw+.11},{d0:spec.d-1.5,d1:spec.d,x0:spec.x-hw,x1:spec.x+hw}]
  }
  /** A floor-standing fitting may go here: off the flight and its landing and clear of other solids. */
  private freeFloor(b:Bounds,spec:ReturnType<typeof stationStairSpec>){
    return !this.stairKeep(spec).some(k=>intersects(k,b))&&!this.placement.solids.some(k=>intersects(k,b))
  }
  private stairs({d,x,width,count,stepRise,stepRun}:ReturnType<typeof stationStairSpec>){
    const {batch:b,floor:f,y}=this
    if(stepRise<0){
      for(let j=0;j<count;j++){
        const h=f+(j+1)*stepRise
        b.box('base',d+j*stepRun,x,h-.065,width,.13,stepRun+.01,0xb9b9b1)
        b.box('paint',d+j*stepRun-.13,x,h+.003,width,.014,.034,0xe4bf58)
      }
      for(const o of [-1,1]){
        const xx=x+o*(width/2+.025)
        b.rod('steel',b.coord(d,xx,f+.88),b.coord(d+count*stepRun,xx,f+count*stepRise+.88),.038,0xb5b9b5)
      }
      return
    }
    for(let j=0;j<count;j++){
      const h=(j+1)*stepRise
      b.box('base',d+j*stepRun,x,f+h/2,width,h,.294,0xaaa49c)
      b.box('steel',d+j*stepRun-.132,x,f+h,width,.014,.048,0xc0b9aa)
      if(j%6===0)b.box('paint',d+j*stepRun-.112,x,f+h+.007,width,.014,.036,0xd9ad48)
    }
    for(const o of [-1,1]){
      const xx=x+o*(width/2+.057)
      b.box('paint',d+count*.146,xx,(f+y)/2,.106,y-f,count*.305,0x8c8e8d)
      b.rod('steel',b.coord(d,xx-o*.11,f+.82),b.coord(d+count*.292,xx-o*.11,y+.82),.038,0xddd5c8)
      b.rod('strip',b.coord(d,xx-o*.059,f+.39),b.coord(d+count*.292,xx-o*.059,y+.39),.018,0xffe7ad)
    }
    b.box('rubber',d-.48,x,y-.7,width+.29,.56,.14,0x22252a)
    b.face(this.labels.exit,d-.556,x,y-.7,width+.19,.51,0)
  }
  private bench(d:number,x:number,s:number){
    this.placement.reserve('bench',boxAt(d,x,1.35,.55))
    this.placement.solid('bench',{d0:d-1.25,d1:d+1.25,x0:Math.min(x-s*.225,x+s*.275),x1:Math.max(x-s*.225,x+s*.275)})
    const {batch:b,floor:f}=this
    if(b.model('bench',d,x+s*.025,f+.44125,2.5,.8825,.5,-s*HALF)){
      b.face('shadow',d,x,f+.03,1.58,4.4,0,0xffffff,-HALF)
      return
    }
    for(let j=0;j<5;j++){
      const dz=d+(j-2)*.485
      b.box('paint',dz,x,f+.432,.446,.095,.45,this.historic?0x975138:0x737f88)
      b.box('paint',dz,x+s*.232,f+.645,.077,.478,.45,this.luxury?0x997d60:this.palette[2],0,0,-s*.11)
      b.box('steel',dz,x+s*.23,f+.812,.085,.028,.432,0x979690)
    }
    for(const o of [-1,1]){
      b.box('steel',d+o*.86,x,f+.236,.081,.43,.088,0x565d60)
      b.box('steel',d+o*1.22,x,f+.62,.43,.06,.042,0x6d7477)
    }
    b.box('steel',d,x,f+.362,.128,.07,2.35,0x525b5f)
    b.face('shadow',d,x,f+.03,1.58,4.4,0,0xffffff,-HALF)
  }
  private vending(d:number,x:number,s:number){
    const {batch:b,floor:f}=this
    const front=x-s*.384
    this.placement.solid('vending',{d0:d-.59,d1:d+.59,x0:Math.min(x+s*.37,x-s*.465),x1:Math.max(x+s*.37,x-s*.465)})
    // The recycling bin shares the existing 1.18 × .835 vending solid.
    if(stationMesh('bin')&&stationMesh('vending')){
      b.model('vending',d-.16,x-s*.0475,f+.93,.86,1.86,.835,-s*HALF)
      b.model('bin',d+.43,x-s*.18,f+.4665,.32,.933,.56,-s*HALF)
      return
    }
    b.box('paint',d,x,f+.939,.73,1.86,1.15,0xf1efe9)
    b.box('rubber',d,x,f+.091,.736,.16,1.17,0x292f34)
    b.box('light',d,front,f+1.376,.038,.82,1.053,0xa9bdc9)
    b.box('strip',d,front,f+1.829,.059,.074,1.054,0x7a9aea)
    const rng=random(143)
    for(let j=0;j<3;j++){
      b.box('paint',d,front-s*.024,f+1+j*.235,.045,.06,1.05,0x3469ac)
      for(let i=0;i<10;i++){
        const dd=d+(i-4.5)*.098
        const col=[0x489c4d,0xbd3b20,0x426294,0xfbc467,0x865137,0xcfdaee][Math.floor(rng()*6)]
        b.pole('light',dd,front-s*.028,f+1.114+j*.235,.031,.151,col)
        b.box('light',dd,front-s*.053,f+1+j*.235,.02,.032,.055,0xedf7ee)
      }
    }
    b.box('glass',d,front-s*.065,f+1.39,.024,.78,1.064,0x869eb8)
    b.box('rubber',d,front,f+.33,.04,.234,.87,0x20242a)
    b.box('base',d+.29,front,f+.795,.065,.239,.28,0x485465)
    b.box('light',d+.29,front-s*.045,f+.811,.012,.065,.171,0x90d486)
  }
  private canopy(){
    const {batch:b,side:s,st,a,z,gap,wall,farWall,y,edge:e}=this
    const cl=this.body.ceiling,li=this.body.light,opening=stairOpening(stationStairSpec(this.c,st))
    const ceiling=this.lit(landmarks[st.stop.code]&&this.body.scope==='group'?this.palette[3]:this.tone(cl.tint,this.palette[3],.25))
    const member=this.lit(cl.member),own=this.body.scope==='station'
    const sweep=(key:string,a:number,z:number,pts:ProfilePoint[],color:number,tile=1,step=3.2)=>{
      for(const [start,end,part] of coveredRoof(a,z,pts,opening))b.sweep(key,start,end,part,color,tile,step)
    }
    const inFlight=(d:number,x:number,halfX=0,halfD=0)=>d+halfD>opening.a&&d-halfD<opening.z&&x+halfX>opening.left&&x-halfX<opening.right
    const widths=farWall-wall
    const open=this.elevated&&!this.shibuya
    const ginza=st.stop.code==='G09',kyobashi=st.stop.code==='G10',tochomae=st.stop.code==='E28'
    if(!this.shibuya){
      const roofMin=open?Math.max(wall,-4.6):wall-.24,roofMax=open?Math.min(farWall,gap+4.6):farWall+.24
      sweep(cl.key,a,z,[[roofMin,y+.24,.48],[(roofMin+roofMax)/2,y+.24,1],[roofMax,y+.24,.48]],ceiling,stationFinishes[cl.key].repeatMetres)
      // Applied ceiling members by pattern (station-finishes.md). Kyobashi and group-level luxury
      // stations keep their reviewed slat pitch; the soffit finish above shows between members.
      const pattern=kyobashi||(this.luxury&&!own)?'slats':cl.pattern
      const div=kyobashi?1.16:this.luxury&&!own?.207:cl.pitch
      const slatColor=ginza?0x202026:this.luxury&&!own?0xa69f8e:member
      const depth=pattern==='louvre'?.2:pattern==='coffer'||pattern==='deck'?.16:.06
      if(pattern==='slats'||pattern==='grid')for(let x=roofMin;x<roofMax;x+=div){
        sweep('base',a,z,[[x,y+.1,.6],[x,y+.043],[x+div*(ginza||kyobashi?.992:.88),y+.043],[x+div,y+.107,.5]],slatColor,1,4.2)
      }else if(pattern==='louvre'||pattern==='coffer'||pattern==='deck'||pattern==='lattice'){
        const fin=pattern==='louvre'?.022:.06
        for(let x=roofMin+div/2;x<roofMax;x+=div)sweep('base',a,z,[[x-fin/2,y+.2],[x-fin/2,y+.2-depth],[x+fin/2,y+.2-depth],[x+fin/2,y+.2]],slatColor,1,4.2)
      }
      const clear=(d:number,reach:number)=>d+reach<opening.a-.1||d-reach>opening.z+.1
      if(pattern==='grid'||pattern==='coffer'||pattern==='lattice'){
        // Cross members over the full soffit width; none are drawn across the stair well.
        const step=pattern==='grid'?Math.max(div,1):div
        for(let d=a+step/2;d<z;d+=step){
          if(!clear(d,.05))continue
          b.box('base',d,(roofMin+roofMax)/2,y+.2-depth/2,roofMax-roofMin,depth,.05,slatColor)
          if(pattern==='lattice'&&d+step<z&&clear(d+step/2,step/2+.05)){
            // Two diagonals per bay turn each square into four triangles.
            for(let x=roofMin;x+div<=roofMax+.01;x+=div){
              b.rod('base',b.coord(d,x,y+.15),b.coord(d+step,x+div,y+.15),.02,slatColor,.045)
              b.rod('base',b.coord(d+step,x,y+.15),b.coord(d,x+div,y+.15),.02,slatColor,.045)
            }
          }
        }
      }
      for(let d=a;d<z;d+=2.8){
        if(d+1.41>opening.a&&d-1.41<opening.z)continue
        b.box('steel',d,gap/2,y-.037,roofMax-roofMin,.137,.082,ginza?0x343336:mixColor(this.metal?0x77838a:0x858478,cl.member,.5))
        if(ginza||kyobashi){
          for(const x of [e+.96,gap-e-.96]){
            b.box('paint',d,x,y-.205,2.12,.203,2.789,ginza?0xe5d8ba:0xf2e4d3)
            b.pole('rubber',d,x,y-.308,.182,.024,0x3d3d3e)
            b.pole('lamp',d,x,y-.328,.132,.029,0xffefd2)
            if(kyobashi){
              b.box('rubber',d+.92,x,y-.311,1.32,.05,.297,0x262521)
              for(let j=0;j<6;j++)b.box('steel',d+.81+.044*j,x,y-.339,1.32,.03,.013,0x938c7f)
            }
          }
        }
        if(open)b.box('steel',d,gap/2,y-.116,widths,.19,.18,0x665e54)
      }
    }else{
      const arch:ProfilePoint[]=[]
      for(let i=0;i<=32;i++){
        const t=i/32
        const x=wall+t*widths
        const h=4.67+Math.pow(Math.sin(PI*t),.54)*3.04+.79*Math.abs(Math.sin(t*2*PI))
        arch.push([x,h])
      }
      sweep(cl.key,a,z,arch,this.lit(cl.tint),stationFinishes[cl.key].repeatMetres,3)
      for(let d=a;d<z;d+=2.8)for(let i=1;i<arch.length;i++){
        const [x0,y0]=arch[i-1],[x1,y1]=arch[i]
        if(inFlight(d,(x0+x1)/2,Math.abs(x1-x0)/2+.16,.16))continue
        b.rod('paint',b.coord(d,x0,y0-.14),b.coord(d,x1,y1-.14),.11,this.lit(cl.member),.31)
      }
    }
    const lightY=this.shibuya?5.46:y-(ginza||kyobashi?.356:.26)
    const xs=this.stacked?[s*(e+.72),s*(e+2.87)]:[s*(e+.72),s*(e+2.87),gap-s*(e+.72),gap-s*(e+2.87)]
    if(s>0)xs.push(gap/2)
    if(ginza||kyobashi)xs.splice(0,xs.length,e+.115,gap-e-.115,...(kyobashi?[gap/2]:[]))
    for(const x of xs){
      sweep('steel',a,z,[[x-.145,lightY-.035],[x-.145,lightY+.091],[x+.145,lightY+.091],[x+.145,lightY-.035]],0x7b8081)
      // Fixture pitch, length and colour temperature come from the finish profile; same emissive boxes, no new lights.
      const pitch=ginza||kyobashi?2.8:li.spacing
      const len=ginza||tochomae?2.792:Math.min(pitch-.06,kyobashi?2.46:this.luxury&&!own?2.738:li.length)
      const lamp=tint(ginza||kyobashi?0xffebcf:this.luxury&&!own?0xffedc8:li.tint,li.intensity)
      for(let d=st.d-Math.floor((st.half-1.4)/pitch)*pitch;d<z-1.16;d+=pitch){
        if(inFlight(d,x,.19,Math.max(1.4,len/2)))continue
        b.box('lamp',d,x,lightY,.182,.072,len,lamp)
        b.box('base',d+len/2+.02,x,lightY-.013,.207,.085,.017,0x52565a)
      }
    }
    if(!ginza&&!kyobashi)for(const x of this.stacked?[-s*1.2]:[-s*1.2,gap+s*1.2]){
      for(let i=0;i<4;i++){
        const xx=x+i*.13
        sweep('steel',a,z,[[xx-.04,y-.24],[xx,y-.292],[xx+.046,y-.244],[xx+.04,y-.167],[xx-.04,y-.167]],i===0?0x91665c:0x77706a,1,3.3)
      }
      for(let d=a+2;d<z;d+=4.2){
        if(inFlight(d,x,.6,1.2))continue
        b.box('steel',d,x+.15,y-.318,.69,.065,.08,0x414447)
        b.box('strip',d,x-.28,y-.182,.089,.08,2.2,mixColor(0xd9e9fb,li.tint,.6))
      }
    }
    // Suspended station boards and real connection colours.
    let j=0
    // Signs and their paired indicators hang between the 6.2 m pillar
    // centres. A cumulative phase error previously intersected end pillars.
    for(let d=st.d+1.97-Math.floor((st.half+.6)/12.4)*12.4;d<z-3.1;d+=12.4,j++){
      const x=s*(e+1.49)
      if(inFlight(d+2,x,1.8,3.4))continue
      const h=Math.min(3.96,this.floor+2.57)
      const key=j%3===2?this.labels.exit:this.labels.platform
      const width=j%3===2?2.08:2.54
      b.box('rubber',d,x,h,width,.578,.14,this.body.sign.backing)
      b.face(key,d-.074,x,h,width-.097,.494,0)
      b.face(key,d+.074,x,h,width-.097,.494,PI)
      for(const off of [-.76,.76]){
        b.box('steel',d,x+off,(y+h)/2,.035,y-h,.035,this.body.sign.frame)
      }
      if(j%3===0){
        b.box('rubber',d+2.15,x,h,2.45,.657,.17,0x131719)
        b.face(this.labels.led,d+2.058,x,h,2.37,.593,0)
        b.face(this.labels.led,d+2.242,x,h,2.37,.593,PI)
        for(const off of [-.72,.72])b.box('steel',d+2.15,x+off,(y+h)/2,.038,y-h,.038,0x8c9194)
      }
      if(this.historic){
        b.pole('lamp',d+1.8,x+s*.69,3.91,.169,.52,0xff5621)
        for(const t of [-1,1])b.pole('base',d+1.8,x+s*.69,3.91+t*.28,.14,.067,0x302623)
      }
      if(this.luxury&&!ginza){
        for(let k=0;k<20;k++){
          const theta=k*PI/10,end=theta+PI/10
          const radius=.81,dd=d+4.4,xx=s*(e+1.79)
          b.rod('strip',b.coord(dd+radius*Math.cos(theta),xx+radius*Math.sin(theta),lightY-.3),
            b.coord(dd+radius*Math.cos(end),xx+radius*Math.sin(end),lightY-.3),.044,0xffe5bb)
        }
      }
    }
  }
  private ends(){
    const {batch:b,a,z,st,c,side,edge,gap,wall,y,floor}=this
    const x=side*(edge+.29)
    for(const d of [a,z]){
      gateOfTunnel(b,d)
      const dir=d===z?-1:1
      const endWidth=side>0?gap-edge*2:-wall-edge
      const center=side>0?gap/2:(wall-edge)/2
      if(!this.elevated){
        const w=this.body.wall,endTone=this.lit(mixColor(w.tint,0xa4a8a7,.3))
        this.panels(w.key,d,center,floor-.12,y+.13,endWidth,.28,endTone)
        b.box('rubber',d+dir*.142,center,floor+1.04,1.22,2.15,.047,0x393e3d)
        b.box('paint',d+dir*.193,center,floor+1.04,1.093,2.06,.069,0x787e7e)
        b.box('glass',d+dir*.24,center,floor+1.51,.81,.54,.024,0x474a47)
        b.box('light',d+dir*.24,center,floor+2.34,.5,.23,.041,0x45bd8b)
        if(side<0&&!this.stacked){
          this.panels(w.key,d,gap-center,floor,y,endWidth,.22,this.lit(mixColor(w.tint,0x878580,.4)))
        }
      }else{
        b.box('steel',d,center,floor+.65,endWidth,1.22,.1,0x76777b)
      }
      // A stacked face has no opposite platform: its far side is the wall.
      for(const x of this.stacked?[side*(edge+.36)]:[side*(edge+.36),gap-side*(edge+.36)]){
        this.placement.solid('end-post',boxAt(d+dir*.5,x,.07,.07))
        b.pole('base',d+dir*.5,x,floor+1.32,.054,2.62,0x777875)
        for(let j=0;j<5;j++)b.pole('paint',d+dir*.5,x,floor+.5+j*.34,.061,.16,0xffb535)
      }
    }
    const at=st.d+c.halfTrain+2.7
    this.placement.solid('stop-marker',boxAt(at,x,.03,.03))
    b.box('steel',at,x,1.91,.044,1.75,.045,0x625f56)
    b.box('base',at,x,2.602,.44,.443,.08,0x262729)
    b.face(this.labels.stop,at-.044,x,2.602,.407,.407,0)
    for(const o of [-1,1]){
      const d=at-2.7+o*.15
      b.box('light',d,0,.01,.96,.008,.087,0xffbd36)
    }
  }
  update(open:number){
    if(open===this.last)return
    const distance=open*Math.max(.93,this.t.doorWidth*.5+.17)
    this.slideA.slide(-distance);this.slideB.slide(distance)
    this.steps.slide(Math.min(open*4,1)*.49)
    this.last=open
  }
  dispose(){
    this.jobs.length=0
    this.group.removeFromParent();this.labels.dispose()
    this.batch.dispose();this.slideA.dispose();this.slideB.dispose();this.steps.dispose()
  }
}
