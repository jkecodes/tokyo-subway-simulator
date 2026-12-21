import * as T from 'three'
import {drawProps,placeProps,propInfo,solidTest} from './concourse-props.ts'
import {concourseFront,drawFronts,type Shop} from './shopfronts.ts'
import {corridorFinish,finishMetres,finishTexture,tiledBoxes} from '../scene/passage-finishes.ts'
import {WalkClearance} from './walk-clearance.ts'
import {corridorJoints,type JointSeg} from './corridor-joints.ts'
import type {GuidedWalk} from './guided-walk.ts'
import {createStationSurface} from '../scene/station-surfaces.ts'
import {addStreet,HouseMaterials,outdoorLight,skyDome,type Light,type StreetInput} from './exit-scene.ts'
import type {Ground} from './exit-street.ts'
import type {Part} from './headhouse-parts.ts'
import {plainBack} from '../scene/sign-back.ts'
export type Sign={ja:string;en:string;accent:string}
export type Level={floor:number;ring:[number,number][]}
/** A schematic platform slab around a face landing: centre, direction along the track, length. */
export type Slab={x:number;z:number;floor:number;ax:number;az:number;length:number;width:number;
  /** Which side the face's own track lies on: +1 = (az, −ax) of the slab direction, −1 = the other. */
  track:1|-1
  /** Island platform (the main scene's `side > 0`): a track on both long edges, else a wall on the far edge. */
  island?:boolean}
/** Yellow dot (点状) tactile tile, one 0.3 m block per repeat; generated, no canvas or download. */
export function tactileDots(){
  const n=64,px=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    // 5 × 5 domes; light top-left, shaded lower-right, a dark joint at the block edge.
    const cx=(x+.5)/n*5,cy=(y+.5)/n*5,dx=cx-Math.floor(cx)-.5,dy=cy-Math.floor(cy)-.5,r=Math.hypot(dx,dy)
    const dome=r<.3?1-r/.3:0,lit=dome?(-dx-dy)*.9:0,joint=Math.min(x,y,n-1-x,n-1-y)<1?1:0
    const k=1+.22*dome+.25*lit-.28*joint,p=(x+y*n)*4
    px[p]=Math.min(255,232*k);px[p+1]=Math.min(255,176*k);px[p+2]=Math.min(255,38*k);px[p+3]=255
  }
  const t=new T.DataTexture(px,n,n,T.RGBAFormat)
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4
  t.needsUpdate=true
  return t
}
/** Platform markings on a slab, in slab-local metres across (0 = centre, + toward `track`): which
 * long edges face a track, where each edge's line and tactile row run. Shared with the tests. */
export function slabMarkings(s:Slab){
  const half=s.width/2,edges=s.island?[s.track,-s.track as 1|-1]:[s.track]
  return {edges:edges.map(side=>({side,edge:side*half,line:side*(half-.04),tactile:side*(half-.8)})),
    wall:s.island?undefined:-s.track*half}
}
/** Both faces of one island give a slab in the same place: draw it once (coplanar copies would flicker). */
export function distinctSlabs(slabs:Slab[]){
  const out:Slab[]=[]
  for(const s of slabs){
    const o=out.find(o=>o.floor===s.floor&&Math.abs(o.ax*s.ax+o.az*s.az)>.95&&
      Math.abs((s.x-o.x)*o.az-(s.z-o.z)*o.ax)<o.width/2&&Math.abs((s.x-o.x)*o.ax+(s.z-o.z)*o.az)<o.length/2)
    if(!o)out.push({...s})
    else if(s.island)o.island=true
  }
  return out
}
/** Guided first-person view of one GuidedWalk (Shibuya, generic complexes). Plan positions passed
 * in are sourced by the caller; corridor widths, ceiling heights, materials and every
 * stair/escalator position are schematic. Real station finishes are not modelled here. */
export class GuidedView{
  walk:GuidedWalk;camera=new T.PerspectiveCamera(66,1,.05,420)
  readonly scene=new T.Scene();private geom=new T.BoxGeometry()
  private mats=new Map<number,T.MeshStandardMaterial>();private inst:T.InstancedMesh[]=[]
  private extra:{g?:T.BufferGeometry;m?:T.Material;t?:T.Texture}[]=[]
  private clear?:WalkClearance;private shopped=false
  private disposed=false
  /** Number of concourse props placed on this walk's walls (drawn once their models load). */
  props=0
  /** Real shops in the station (inStation, public/data/shops/) on the walls of the level corridors this walk
   * passes within 12 m; parts that would stand in the walk are left out (walk-clearance.ts). Once per view. */
  addShops(shops:readonly Shop[]){
    if(this.shopped||!shops.length)return 0;this.shopped=true
    const w=this.walk,segments:{a:{x:number;y:number;z:number};b:{x:number;y:number;z:number};width:number}[]=[]
    for(let i=1;i<w.metres.length;i++){const a=w.sample(w.metres[i-1]),b=w.sample(w.metres[i]);if(Math.abs(b.y-a.y)<.12)segments.push({a,b,width:4.4})}
    const fronts=shops.map(q=>concourseFront(q,segments)).filter(f=>!!f)
    const clear=this.clear
    const blocked=(b:{x:number;y:number;z:number;w:number;h:number;d:number;yaw:number})=>!!clear&&clear.blocks(b.x,b.y,b.z,b.w,b.h,b.d,b.yaw)
    const group=new T.Group();group.name='concourse-shops'
    for(const d of drawFronts(group,fronts,{fog:true,skip:blocked}))this.extra.push({g:d instanceof T.BufferGeometry?d:undefined,m:d instanceof T.Material?d:undefined,t:d instanceof T.Texture?d:undefined})
    this.scene.add(group)
    return fronts.length
  }
  look=0;pitch=0
  /** Exit tops of this walk: what each street opening shows (sky, headhouse, street). */
  private tops=new Map<string,{group:T.Group;mats:HouseMaterials;disposables:{dispose():void}[]}>()
  readonly light:Light
  /** Stair segments that climb to a street opening: lower end a, the opening b (y = 0). */
  readonly climbs:{a:{x:number;y:number;z:number};b:{x:number;y:number;z:number};ux:number;uz:number}[]=[]
  private plaque(ja:string,en:string,accent:string,width:number,height:number){
    const c=document.createElement('canvas');c.width=768;c.height=172;const p=c.getContext('2d')!
    p.fillStyle='#22272b';p.fillRect(0,0,768,172);p.fillStyle=accent;p.fillRect(0,0,15,172)
    p.fillStyle='white';p.font='bold 56px sans-serif';p.textBaseline='middle';p.fillText(ja,31,53,706)
    p.fillStyle='#e7e9e3';p.font='36px sans-serif';p.fillText(en,32,124,702)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const g=new T.PlaneGeometry(width,height),m=plainBack(new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));this.extra.push({g,m,t});return new T.Mesh(g,m)
  }
  /** `openings`: plan points [x, z] where the walk reaches the street; a sky-lit opening is drawn
   * above each. `slabs`: schematic platforms to stand on at faces with no mapped footprint. */
  constructor(walk:GuidedWalk,signs:{toward:Sign;gate?:Sign},ways:Level[],openings:[number,number][]=[],slabs:Slab[]=[],light:Light='day'){
    this.walk=walk;this.light=light;const scene=this.scene
    for(let i=1;i<walk.metres.length;i++){
      const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i])
      for(const [ox,oz] of openings){
        const [p,q]=Math.hypot(b.x-ox,b.z-oz)<.05&&Math.abs(b.y)<.01?[a,b]:Math.hypot(a.x-ox,a.z-oz)<.05&&Math.abs(a.y)<.01?[b,a]:[]
        if(!p||!q)continue
        const l=Math.hypot(p.x-q.x,p.z-q.z)||1;this.climbs.push({a:p,b:q,ux:(p.x-q.x)/l,uz:(p.z-q.z)/l})
      }
    }
    // Only a stair that comes up from below the street is clipped at the street; one that comes
    // down from an upper concourse keeps its own walls and ceiling.
    const climbing=(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>Math.min(a.y,b.y)<-.1&&this.climbs.some(c=>(Math.hypot(c.a.x-a.x,c.a.z-a.z)<.05&&Math.hypot(c.b.x-b.x,c.b.z-b.z)<.05)||(Math.hypot(c.a.x-b.x,c.a.z-b.z)<.05&&Math.hypot(c.b.x-a.x,c.b.z-a.z)<.05))
    scene.background=new T.Color(0x2e3134);scene.fog=new T.Fog(0x2e3134,40,140)
    scene.add(new T.HemisphereLight(0xfff8ec,0x6e6a64,2.1))
    // Nothing of the scenery stands in the walk itself (walk-clearance.ts).
    const buckets=new Map<number,T.Matrix4[]>(),clear=this.clear=new WalkClearance(walk)
    const propRuns:{a:{x:number;y:number;z:number};b:{x:number;y:number;z:number};width:number;d0:number}[]=[]
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,yaw=0,pitch=0)=>{
      const q=buckets.get(col)??[];q.push(...clear.pieces(x,y,z,w,h,d,yaw,pitch));buckets.set(col,q)
    }
    // Platform context: the mapped platform halves as 1 m floor and ceiling tiles, with stairwells
    // left open wherever a stair or escalator of this walk passes through that plane.
    const slopes:{a:{x:number;y:number;z:number};b:{x:number;y:number;z:number}}[]=[]
    for(let i=1;i<walk.metres.length;i++){const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]);if(Math.abs(b.y-a.y)>.12)slopes.push({a,b})}
    const well=(x:number,z:number,plane:number)=>slopes.some(({a,b})=>{
      if(Math.min(a.y,b.y)>=plane||Math.max(a.y,b.y)<=plane)return false
      const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,u=((x-a.x)*dx+(z-a.z)*dz)/l,v=Math.abs((x-a.x)*dz-(z-a.z)*dx)/l
      return u>-1.2&&u<l+1.2&&v<2.2
    })
    const inside=(x:number,z:number,ring:[number,number][])=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
    for(const pf of ways){
      const y=pf.floor*4,xs=pf.ring.map(p=>p[0]),zs=pf.ring.map(p=>p[1])
      for(let x=Math.floor(Math.min(...xs))+.5;x<Math.max(...xs);x+=1)for(let z=Math.floor(Math.min(...zs))+.5;z<Math.max(...zs);z+=1){
        if(!inside(x,z,pf.ring))continue
        if(!well(x,z,y-.3))box(x,y-.175,z,1.02,.35,1.02,0xc9c6bd)
        if(!well(x,z,y+3.6))box(x,y+3.7,z,1.02,.2,1.02,0xe9e6de)
      }
    }
    const level=(y:number)=>{for(const pf of ways)if(pf.floor*4===y)return pf;return undefined}
    // A walk across a schematic platform (same-floor transfer) stays on its open floor, not in a corridor.
    const onSlab=(p:{x:number;y:number;z:number})=>slabs.some(s=>{
      const rx=p.x-s.x,rz=p.z-s.z
      return Math.abs(p.y-s.floor*4)<.05&&Math.abs(rx*s.ax+rz*s.az)<=s.length/2&&Math.abs(rx*s.az-rz*s.ax)<=s.width/2
    })
    const joints:JointSeg[]=[]
    // Level corridor runs of the walk, for the base under a flight: where a flight passes over one of its own
    // corridors higher than that corridor's ceiling, the base stands on the ceiling, not across the corridor.
    const runs:{a:{x:number;y:number;z:number};ux:number;uz:number;run:number}[]=[]
    for(let i=1;i<walk.metres.length;i++){
      const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]),run=Math.hypot(b.x-a.x,b.z-a.z)
      if(Math.abs(b.y-a.y)>.12||run<.05||(!!level(a.y)&&!!level(b.y))||(onSlab(a)&&onSlab(b)))continue
      runs.push({a,ux:(b.x-a.x)/run,uz:(b.z-a.z)/run,run})
    }
    const overCorridor=(x:number,z:number,y:number)=>runs.some(r=>{
      if(Math.abs(r.a.y-y)>.05)return false
      const u=(x-r.a.x)*r.ux+(z-r.a.z)*r.uz,v=(x-r.a.x)*r.uz-(z-r.a.z)*r.ux
      return u>-.1&&u<r.run+.1&&Math.abs(v)<2.35
    })
    /** Bottom of the base under a flight at (x, z) whose underside is at `under`: the lower floor, or the
     * ceiling of a corridor of that floor the flight crosses above. */
    const baseFloor=(x:number,z:number,floor:number,under:number)=>under>floor+3.25&&overCorridor(x,z,floor)?floor+3.1:floor-.2
    for(let i=1;i<walk.metres.length;i++){
      const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2
      const kind=walk.equipment.find(e=>e.i===i-1)?.kind
      const slope=Math.abs(dy)>.12,onPlatform=!slope&&((!!level(a.y)&&!!level(b.y))||(onSlab(a)&&onSlab(b)))
      const width=slope?2.6:4.4
      joints.push({a,b,kind:slope?'stair':onPlatform?'platform':'corridor'})
      if(slope){
        const n=Math.ceil(Math.abs(dy)/.18)
        for(let j=0;j<n;j++){const f=(j+.5)/n;box(a.x+dx*f,a.y+dy*f-.1,a.z+dz*f,width,.2,run/n+.05,kind==='escalator'?0x3e4448:0xb9b6ad,yaw)}
        // The space under the flight is closed (p43 QA, 銀座 A9: a stair that rises back beside its own
        // corridor showed the scene background under its treads). Skirts carry each side wall down to
        // the lower floor, a floor runs under the flight and an end wall stands under its top step:
        // stair wall panels and floor tiles, all below the treads, never in the walk.
        const lo=dy>0?a:b,hi=dy>0?b:a,ux=(hi.x-lo.x)/(run||1),uz=(hi.z-lo.z)/(run||1),skirt=climbing(a,b)?.3:.4
        if(run>.3)for(let j=0;j<n;j++){
          const f=(j+.5)/n,ty=a.y+dy*f,px=a.x+dx*f,pz=a.z+dz*f,top=ty-skirt+.04
          for(const side of [-1,1]){
            const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1),bottom=baseFloor(px+ox,pz+oz,lo.y,top)
            if(top-bottom>.05)box(px+ox,(top+bottom)/2,pz+oz,.12,top-bottom,run/n+.05,0xd8d4ca,yaw)
          }
        }
        // Under a stair to the street the end wall reaches just under the pavement (the stair head's edge).
        const bx=hi.x+ux*.15,bz=hi.z+uz*.15,bt=climbing(a,b)?-.02:hi.y-.2,bb=baseFloor(bx,bz,lo.y,bt)
        if(run>.3){box(x,lo.y-.104,z,width+.36,.2,run,0xcac7bc,yaw);if(bt-bb>.05)box(bx,(bb+bt)/2,bz,width+.36,bt-bb,.3,0xd8d4ca,yaw)}
        if(climbing(a,b)){
          // A stair up to the street: side walls and the ceiling only below the street. The
          // ceiling is the street slab (flat, 0.35 m under the ground) where the stair is deep
          // enough for headroom; nearer the top it is open to the headhouse and the sky.
          for(let j=0;j<n;j++){
            const f=(j+.5)/n,ty=a.y+dy*f,px=a.x+dx*f,pz=a.z+dz*f,len=run/n+.05
            for(const side of [-1,1]){
              const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1)
              // Up to the street slab or the street: no open band between a deep flight's walls and the slab.
              // In two parts at the foot level's ceiling: where a corridor of the foot level runs through
              // this wall (a flight that doubles back beside its corridor), only the part in that corridor
              // gives way and the wall above the corridor ceiling stays.
              const top=-.02,bottom=ty-.3,cut=Math.min(top,Math.max(bottom,lo.y+3.02))
              for(const [b0,b1] of [[bottom,cut],[cut,top]])if(b1-b0>.05)box(px+ox,(b0+b1)/2,pz+oz,.12,b1-b0,len,0xd8d4ca,yaw)
              box(px+ox,ty+.95,pz+oz,.08,.06,len,kind==='escalator'?0x9aa3a6:0xc8c3b6,yaw)
            }
            if(ty+2.25< -.35)box(px,-.35-.08,pz,width+.4,.16,len,0xe4e1d8,yaw)
          }
          continue
        }
        for(const side of [-1,1]){
          const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1)
          box(x+ox,y+.55,z+oz,.16,1.1,Math.hypot(run,dy)+.1,kind==='escalator'?0x9aa3a6:0xc8c3b6,yaw,-Math.atan2(dy,run))
          box(x+ox,y+1.9,z+oz,.12,4.6,Math.hypot(run,dy)+.1,0xd8d4ca,yaw,-Math.atan2(dy,run))
        }
        box(x,y+3.3,z,width+.4,.16,Math.hypot(run,dy)+.2,0xe4e1d8,yaw,-Math.atan2(dy,run))
        continue
      }
      if(onPlatform)continue
      // Runs of 3 m and more: a gate-area display or AED fits on a short run by the gates (concourse-props.ts).
      if(run>=3)propRuns.push({a,b,width,d0:walk.metres[i-1]})
      box(x,y-.1,z,width,.2,run+.2,0xcac7bc,yaw)
      box(x,y+3.1,z,width+.2,.16,run+.2,0xe4e1d8,yaw)
      for(const side of [-1,1]){
        const ox=Math.cos(yaw)*side*(width*.5+.07),oz=-Math.sin(yaw)*side*(width*.5+.07)
        box(x+ox,y+1.5,z+oz,.13,3,run+.12,0xd5d1c5,yaw)
      }
      for(let k=2;k<run-1;k+=5){const f=k/run;box(a.x+dx*f,y+2.98,a.z+dz*f,.22,.04,1.5,0xfffae2,yaw)}
      if(run>1.3)box(x,y+.014,z,.32,.024,run,0xcfa744,yaw)
    }
    // Where a flight meets a level corridor, the flight's own walls and ceiling stand higher than the
    // corridor ceiling: a bulkhead across the stair mouth, from the corridor ceiling up to the flight's
    // ceiling (the street slab or the street for a stair up to the street), closes the band above the
    // corridor ceiling that a look back down the stair otherwise ran out through. Above head room.
    for(let k=0;k<joints.length;k++){
      const s=joints[k];if(s.kind!=='stair')continue
      const up=climbing(s.a,s.b)
      for(const [m,o,nb] of [[s.a,s.b,joints[k-1]],[s.b,s.a,joints[k+1]]] as const){
        if(nb?.kind!=='corridor'||(up&&m.y>o.y))continue
        const l=Math.hypot(o.x-m.x,o.z-m.z),vx=(o.x-m.x)/l,vz=(o.z-m.z)/l
        if(l<.3)continue
        const bottom=m.y+3.02,top=up?-.02:m.y+3.46
        if(top-bottom>.05)box(m.x+vx*.08,(top+bottom)/2,m.z+vz*.08,2.6+.36,top-bottom,.12,0xd8d4ca,Math.atan2(vx,vz))
      }
    }
    // Outer corners, width steps and dead ends of the corridors are closed (corridor-joints.ts): no view out
    // of the station into the background and the exit's sky dome.
    for(const j of corridorJoints(joints))box(j.x,j.y,j.z,j.w,j.h,j.d,j.part==='wall'?0xd5d1c5:j.part==='floor'?0xcac7bc:0xe4e1d8,j.yaw)
    // Readers: a gate line across the path, with a sign before it.
    for(const r of walk.readers){
      const q=walk.sample(r),yaw=walk.sample(r-.5).yaw
      for(const side of [-1,1]){
        const ox=Math.cos(yaw)*side*.72,oz=-Math.sin(yaw)*side*.72
        box(q.x+ox,q.y+.49,q.z+oz,.43,.98,1.55,0x8e9a9c,yaw);box(q.x+ox,q.y+1.02,q.z+oz,.24,.025,.35,0x30a8ca,yaw)
      }
      const at=Math.max(.6,r-1.6),g=walk.sample(at),gy=walk.sample(at-.5).yaw
      if(signs.gate&&!clear.blocks(g.x,g.y+2.45,g.z,2.3,.52,.02,gy)){const p=this.plaque(signs.gate.ja,signs.gate.en,signs.gate.accent,2.3,.52);p.position.set(g.x,g.y+2.45,g.z);p.rotation.y=gy;scene.add(p)}
    }
    // Direction board at the start and before every change of floor.
    for(let i=0;i<walk.path.length-1;i++){
      const a=walk.sample(walk.metres[i]),b=walk.sample(walk.metres[i+1])
      if(i>0&&Math.abs(b.y-a.y)<.12)continue
      // On the level floor before a flight, never over the flight itself (the head would meet it).
      const d=Math.abs(b.y-a.y)<.12?Math.min(walk.metres[i]+1.2,walk.metres[i+1]-.2):Math.max(.3,walk.metres[i]-1.2),s=walk.sample(d),yaw=walk.sample(d-.5).yaw
      if(clear.blocks(s.x,s.y+2.55,s.z,2.3,.52,.02,yaw))continue
      const p=this.plaque(signs.toward.ja,signs.toward.en,signs.toward.accent,2.3,.52)
      p.position.set(s.x,s.y+2.55,s.z);p.rotation.y=yaw;scene.add(p)
    }
    // Schematic platform slabs: a textured stone floor; along every track edge the edge line, a
    // dotted tactile row 0.8 m in and the trackbed; a wall behind a side platform.
    if(slabs.length){
      const floor=createStationSurface('sf-granite',t=>{this.extra.push({t});return t})
      floor.color.set(0xd9d6cc);floor.name='guided-platform-floor'
      const dots=tactileDots(),tactile=new T.MeshStandardMaterial({map:dots,roughness:.55,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})
      tactile.name='guided-tactile'
      const line=new T.MeshStandardMaterial({color:0xeeece4,roughness:.6,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})
      line.name='guided-edge-line'
      this.extra.push({m:floor},{m:tactile,t:dots},{m:line})
      // A flat strip on the floor, `across` metres from the slab centre, with UVs in `tile`-metre repeats.
      // Laid in runs that leave out every 0.6 m cell the walk passes through (a stair down through the slab).
      const strip=(s:Slab,across:number,width:number,lift:number,m:T.Material,tile:number,name:string)=>{
        const yaw=Math.atan2(s.ax,s.az),cell=.6,n=Math.max(1,Math.round(s.length/cell)),step=s.length/n,y=s.floor*4+lift
        const at=(t:number)=>[s.x+s.az*across+s.ax*t,s.z-s.ax*across+s.az*t] as const
        const open:boolean[]=[]
        for(let i=0;i<n;i++){const [cx,cz]=at(-s.length/2+(i+.5)*step);open.push(!clear.blocks(cx,y,cz,width,.02,step,yaw))}
        for(let i=0;i<n;){
          if(!open[i]){i++;continue}
          let j=i;while(j<n&&open[j])j++
          const len=(j-i)*step,t=-s.length/2+(i+j)/2*step,[cx,cz]=at(t)
          const g=new T.PlaneGeometry(width,len),uv=g.getAttribute('uv') as T.BufferAttribute
          for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*width/tile,(uv.getY(k)*len+i*step)/tile)
          const mesh=new T.Mesh(g,m);mesh.name=name
          mesh.rotation.set(-Math.PI/2,0,yaw,'YXZ')
          mesh.position.set(cx,y,cz)
          this.extra.push({g});scene.add(mesh);i=j
        }
      }
      for(const s of distinctSlabs(slabs)){
        const y=s.floor*4,yaw=Math.atan2(s.ax,s.az),px=s.az,pz=-s.ax,mark=slabMarkings(s)
        box(s.x,y-.177,s.z,s.width,.35,s.length,0xb9b6ad,yaw)
        box(s.x,y+3.7,s.z,s.width,.2,s.length,0xe9e6de,yaw)
        strip(s,0,s.width,0,floor,1,'guided-platform-floor')
        for(const e of mark.edges){
          strip(s,e.line,.08,.004,line,1,'guided-edge-line')
          strip(s,e.tactile,.3,.008,tactile,.3,'guided-tactile')
          const t=e.side*(s.width/2+1.6)
          box(s.x+px*t,y-1.1,s.z+pz*t,3,.2,s.length,0x4a4744,yaw)
        }
        if(mark.wall!==undefined){const w=mark.wall+Math.sign(mark.wall)*.08;box(s.x+px*w,y+1.85,s.z+pz*w,.16,3.7,s.length,0xd8d4ca,yaw)}
      }
    }
    // Street openings: until the street data is in, each shows the sky, flat pavement around the
    // stair and daylight (or the street light) coming down it; exitTop() replaces it with the
    // real street, terrain and headhouse.
    for(const c of this.climbs)this.exitTop([c.b.x,c.b.z],{houses:[],ways:[],buildings:[],path:[[c.b.x,c.b.z]]},()=>0)
    // Posters, hydrant and AED cabinets, departure frames on the corridor walls (concourse-props.ts, Codex p36 models).
    const places=placeProps(propRuns,walk.readers.map(r=>({...walk.sample(r),d:r})),(x,y,z,w,h,d,yaw)=>clear.blocks(x,y,z,w,h,d,yaw),solidTest([...buckets.values()].flat()))
    this.props=places.length
    void drawProps(scene,places,false,propInfo(walk as Parameters<typeof propInfo>[0],signs.gate)).then(d=>{if(this.disposed)d.forEach(x=>x.dispose());else this.extra.push(...d.map(m=>({m:m as T.Material})))})
    // Corridor floors, walls, ceilings and stairs get metre-scaled finishes (passage-finishes.ts) on one merged
    // mesh per finish; `userData.boxes` keeps the solid boxes for the clearance audit. Other parts stay plain.
    for(const [c,arr] of buckets){const kind=corridorFinish[c];if(!kind)continue;buckets.delete(c)
      const t=finishTexture(kind),m=new T.MeshStandardMaterial({map:t,roughness:kind==='floor-tile'?.55:.8}),g=tiledBoxes(arr,finishMetres[kind])
      m.name='guided-'+kind;const mesh=new T.Mesh(g,m);mesh.name='guided-'+kind;mesh.userData.boxes=arr;mesh.userData.color=c
      this.extra.push({g,m,t});scene.add(mesh)}
    for(const [c,arr] of buckets){const m=new T.MeshStandardMaterial({color:c});this.mats.set(c,m);const mesh=new T.InstancedMesh(this.geom,m,arr.length);arr.forEach((v,i)=>mesh.setMatrixAt(i,v));scene.add(mesh);this.inst.push(mesh)}
  }
  /** Show what the exit at `at` opens onto. `ground` is relative to the exit (0 at the exit point,
   * the walk's street level); the street input is the same one the street walk draws. */
  exitTop(at:[number,number],street:StreetInput,ground:Ground){
    const c=this.climbs.find(q=>Math.hypot(q.b.x-at[0],q.b.z-at[1])<.05);if(!c)return false
    const key=at[0].toFixed(2)+','+at[1].toFixed(2),old=this.tops.get(key)
    if(old){old.group.removeFromParent();old.disposables.forEach(d=>d.dispose());old.mats.dispose()}
    const group=new T.Group(),disposables:{dispose():void}[]=[],mats=new HouseMaterials({light:this.light,fog:false})
    // The stair's own footprint stays open in the terrain, from the exit to where it is 0.4 m deep.
    const run=Math.hypot(c.a.x-c.b.x,c.a.z-c.b.z),slope=Math.abs(c.a.y-c.b.y)/(run||1)
    const reach=Math.min(run,.4/(slope||1)+(street.houses[0]?.house.length?street.houses[0].house.length:3))
    const cut=(x:number,z:number)=>{const u=(x-c.b.x)*c.ux+(z-c.b.z)*c.uz,v=(x-c.b.x)*-c.uz+(z-c.b.z)*c.ux;return u>-.2&&u<reach+.75&&Math.abs(v)<2.2}
    // No part may stand in the walk itself near the exit (the stair, and the first metres outside).
    const probes:{x:number;y:number;z:number}[]=[]
    for(let d=0;d<=this.walk.length+.01;d+=.4){if(d>14&&d<this.walk.length-14)continue;const p=this.walk.sample(d);for(const h of [.25,1.2,2.1])probes.push({x:p.x,y:p.y+h,z:p.z})}
    for(let u=.4;u<2.2;u+=.4)for(const h of [.25,1.2,2.1])probes.push({x:c.b.x-c.ux*u,y:h,z:c.b.z-c.uz*u})
    const blocks=(p:Part)=>probes.some(q=>{const dx=q.x-p.x,dz=q.z-p.z,s=Math.sin(p.yaw),co=Math.cos(p.yaw),lx=dx*co-dz*s,lz=dx*s+dz*co;return Math.abs(lx)<p.w/2+.15&&Math.abs(lz)<p.d/2+.15&&Math.abs(q.y-p.y)<p.h/2})
    addStreet(group,street,ground,mats,{where:'inside',radius:70,step:2,cut,skip:blocks},disposables)
    group.add(skyDome(this.light,{x:c.b.x,y:0,z:c.b.z},170,disposables))
    // Daylight or the street light falling down the stair from the opening.
    const lit=outdoorLight(this.light),spot=new T.SpotLight(lit.spot.color,lit.spot.i,Math.max(24,run+14),.75,.7,1.1)
    spot.position.set(c.b.x-c.ux*.6,3.2,c.b.z-c.uz*.6);spot.target.position.set(c.a.x,c.a.y,c.a.z);group.add(spot,spot.target)
    this.scene.add(group);this.tops.set(key,{group,mats,disposables})
    return true
  }
  render(r:T.WebGLRenderer,aspect:number){
    const p=this.walk.sample(),a=this.walk.sample(this.walk.distance-.55),b=this.walk.sample(this.walk.distance+.55)
    this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.camera.position.set(p.x,p.y+1.64,p.z)
    this.camera.rotation.set(this.pitch*.75+Math.atan2(b.y-a.y,Math.hypot(a.x-b.x,a.z-b.z))*.35,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    r.setRenderTarget(null);r.render(this.scene,this.camera)
  }
  dispose(){this.disposed=true;this.tops.forEach(t=>{t.disposables.forEach(d=>d.dispose());t.mats.dispose()});this.tops.clear();this.extra.forEach(e=>{e.t?.dispose();e.m?.dispose();e.g?.dispose()});this.inst.forEach(m=>m.dispose());this.mats.forEach(m=>m.dispose());this.geom.dispose();this.scene.clear()}
}
