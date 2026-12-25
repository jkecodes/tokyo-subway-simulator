/**
 * Builders shared by the station views: the guided walk (guided-view.ts) and the free-walk station area
 * (area/view.ts). Moved out of GuidedView unchanged (p50) so both draw the same stairs, platform slabs, exit tops,
 * plaques and metre-scaled finishes. Plan positions are the caller's; widths, heights and finishes are schematic
 * (as GuidedView documents).
 */
import * as T from 'three'
import {corridorFinish,finishMetres,finishTexture,tiledBoxes} from '../scene/passage-finishes.ts'
import {createStationSurface} from '../scene/station-surfaces.ts'
import {addStreet,HouseMaterials,outdoorLight,skyDome,type Light,type StreetInput} from './exit-scene.ts'
import type {Ground} from './exit-street.ts'
import type {Part} from './headhouse-parts.ts'
import {plainBack} from '../scene/sign-back.ts'
import type {StationAir} from './area/station-air.ts'

export type Keep=(d:{g?:T.BufferGeometry;m?:T.Material;t?:T.Texture})=>void
type P3={x:number;y:number;z:number}
/** A box of the scenery: centre, size, colour, yaw then pitch (Object3D 'YXZ'). */
export type Box=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,yaw?:number,pitch?:number)=>void
/** A station sign: Japanese over English, accent bar on the left. */
export function signPlaque(ja:string,en:string,accent:string,width:number,height:number,keep:Keep){
  const c=document.createElement('canvas');c.width=768;c.height=172;const p=c.getContext('2d')!
  p.fillStyle='#22272b';p.fillRect(0,0,768,172);p.fillStyle=accent;p.fillRect(0,0,15,172)
  p.fillStyle='white';p.font='bold 56px sans-serif';p.textBaseline='middle';p.fillText(ja,31,53,706)
  p.fillStyle='#e7e9e3';p.font='36px sans-serif';p.fillText(en,32,124,702)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const g=new T.PlaneGeometry(width,height),m=plainBack(new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));keep({g,m,t})
  // Its text, for checks of how it reads (area/view.ts signFit).
  const mesh=new T.Mesh(g,m);mesh.userData.sign={ja,en,accent,width,height};return mesh
}
/** A sign of two or more rows, each Japanese over English, 0.46 m a row (p57: one board for the transfer doorways of
 * several lines that share one gate point). A row may carry its own accent bar (p58: a doorway's way over an exit's). */
export const SIGN_ROW=.46
export function signRows(rows:readonly {ja:string;en:string;accent?:string}[],accent:string,width:number,keep:Keep){
  const n=rows.length,c=document.createElement('canvas');c.width=768;c.height=150*n;const p=c.getContext('2d')!
  p.fillStyle='#22272b';p.fillRect(0,0,768,150*n)
  rows.forEach((r,i)=>{p.fillStyle=r.accent??accent;p.fillRect(0,150*i,15,150)})
  p.textBaseline='middle'
  rows.forEach((r,i)=>{
    p.fillStyle='white';p.font='bold 50px sans-serif';p.fillText(r.ja,31,150*i+48,706)
    p.fillStyle='#e7e9e3';p.font='32px sans-serif';p.fillText(r.en,32,150*i+110,702)
    if(i)p.fillStyle='#3a4045',p.fillRect(15,150*i-2,753,3)
  })
  const height=SIGN_ROW*n,t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const g=new T.PlaneGeometry(width,height),m=plainBack(new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));keep({g,m,t})
  const mesh=new T.Mesh(g,m);mesh.userData.sign={ja:rows.map(r=>r.ja).join('\n'),en:rows.map(r=>r.en).join('\n'),accent,width,height,rows:rows.map(r=>({...r}))};return mesh
}
/** One flight (stair or escalator) from a to b, width across: treads, the closed space under it (skirts down to
 * `baseFloor`, a floor under the flight, an end wall under its top step), and either walls up to the street slab
 * (`climbing`: a stair up to the street, open near the top) or side walls, handrails and a pitched ceiling. */
export function flightBoxes(a:P3,b:P3,o:{width:number;escalator?:boolean;climbing:boolean;baseFloor:(x:number,z:number,floor:number,under:number)=>number;box:Box;
  /** The side walls of a flight down (default `box`): the station area draws them whole, as its other edge walls. */
  wall?:Box}){
  const {width,box}=o,dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2
  const n=Math.ceil(Math.abs(dy)/.18)
  for(let j=0;j<n;j++){const f=(j+.5)/n;box(a.x+dx*f,a.y+dy*f-.1,a.z+dz*f,width,.2,run/n+.05,o.escalator?0x3e4448:0xb9b6ad,yaw)}
  // The space under the flight is closed (p43 QA, 銀座 A9: a stair that rises back beside its own
  // corridor showed the scene background under its treads). Skirts carry each side wall down to
  // the lower floor, a floor runs under the flight and an end wall stands under its top step:
  // stair wall panels and floor tiles, all below the treads, never in the walk.
  const lo=dy>0?a:b,hi=dy>0?b:a,ux=(hi.x-lo.x)/(run||1),uz=(hi.z-lo.z)/(run||1),skirt=o.climbing?.3:.4
  if(run>.3)for(let j=0;j<n;j++){
    const f=(j+.5)/n,ty=a.y+dy*f,px=a.x+dx*f,pz=a.z+dz*f,top=ty-skirt+.04
    for(const side of [-1,1]){
      const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1),bottom=o.baseFloor(px+ox,pz+oz,lo.y,top)
      if(top-bottom>.05)box(px+ox,(top+bottom)/2,pz+oz,.12,top-bottom,run/n+.05,0xd8d4ca,yaw)
    }
  }
  // Under a stair to the street the end wall reaches just under the pavement (the stair head's edge).
  const bx=hi.x+ux*.15,bz=hi.z+uz*.15,bt=o.climbing?-.02:hi.y-.2,bb=o.baseFloor(bx,bz,lo.y,bt)
  if(run>.3){box(x,lo.y-.104,z,width+.36,.2,run,0xcac7bc,yaw);if(bt-bb>.05)box(bx,(bb+bt)/2,bz,width+.36,bt-bb,.3,0xd8d4ca,yaw)}
  if(o.climbing){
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
        box(px+ox,ty+.95,pz+oz,.08,.06,len,o.escalator?0x9aa3a6:0xc8c3b6,yaw)
      }
      if(ty+2.25< -.35)box(px,-.35-.08,pz,width+.4,.16,len,0xe4e1d8,yaw)
    }
    return
  }
  const wall=o.wall??box
  for(const side of [-1,1]){
    const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1)
    box(x+ox,y+.55,z+oz,.16,1.1,Math.hypot(run,dy)+.1,o.escalator?0x9aa3a6:0xc8c3b6,yaw,-Math.atan2(dy,run))
    wall(x+ox,y+1.9,z+oz,.12,4.6,Math.hypot(run,dy)+.1,0xd8d4ca,yaw,-Math.atan2(dy,run))
  }
  box(x,y+3.3,z,width+.4,.16,Math.hypot(run,dy)+.2,0xe4e1d8,yaw,-Math.atan2(dy,run))
}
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
/** A schematic platform slab around a face landing: centre, direction along the track, length. */
export type Slab={x:number;z:number;floor:number;ax:number;az:number;length:number;width:number;
  /** Which side the face's own track lies on: +1 = (az, −ax) of the slab direction, −1 = the other. */
  track:1|-1
  /** Island platform (the main scene's `side > 0`): a track on both long edges, else a wall on the far edge. */
  island?:boolean}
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
/** Schematic platform slabs: a textured stone floor; along every track edge the edge line, a dotted tactile row
 * 0.8 m in and the trackbed; a wall behind a side platform. `open(x, y, z, w, d, yaw)` is false where a 0.6 m
 * strip cell must stay out (a stair down through the slab). Mesh names as the guided view's (`prefix`). */
export function drawSlabs(scene:T.Object3D,slabs:Slab[],box:Box,open:(x:number,y:number,z:number,w:number,d:number,yaw:number)=>boolean,keep:Keep,prefix='guided'){
  if(!slabs.length)return
  const floor=createStationSurface('sf-granite',t=>{keep({t});return t})
  floor.color.set(0xd9d6cc);floor.name=prefix+'-platform-floor'
  const dots=tactileDots(),tactile=new T.MeshStandardMaterial({map:dots,roughness:.55,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})
  tactile.name=prefix+'-tactile'
  const line=new T.MeshStandardMaterial({color:0xeeece4,roughness:.6,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4})
  line.name=prefix+'-edge-line'
  keep({m:floor});keep({m:tactile,t:dots});keep({m:line})
  // A flat strip on the floor, `across` metres from the slab centre, with UVs in `tile`-metre repeats.
  // Laid in runs that leave out every 0.6 m cell the walk passes through (a stair down through the slab).
  const strip=(s:Slab,across:number,width:number,lift:number,m:T.Material,tile:number,name:string)=>{
    const yaw=Math.atan2(s.ax,s.az),cell=.6,n=Math.max(1,Math.round(s.length/cell)),step=s.length/n,y=s.floor*4+lift
    const at=(t:number)=>[s.x+s.az*across+s.ax*t,s.z-s.ax*across+s.az*t] as const
    const cells:boolean[]=[]
    for(let i=0;i<n;i++){const [cx,cz]=at(-s.length/2+(i+.5)*step);cells.push(open(cx,y,cz,width,step,yaw))}
    for(let i=0;i<n;){
      if(!cells[i]){i++;continue}
      let j=i;while(j<n&&cells[j])j++
      const len=(j-i)*step,t=-s.length/2+(i+j)/2*step,[cx,cz]=at(t)
      const g=new T.PlaneGeometry(width,len),uv=g.getAttribute('uv') as T.BufferAttribute
      for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*width/tile,(uv.getY(k)*len+i*step)/tile)
      const mesh=new T.Mesh(g,m);mesh.name=name
      mesh.rotation.set(-Math.PI/2,0,yaw,'YXZ')
      mesh.position.set(cx,y,cz)
      keep({g});scene.add(mesh);i=j
    }
  }
  for(const s of distinctSlabs(slabs)){
    const y=s.floor*4,yaw=Math.atan2(s.ax,s.az),px=s.az,pz=-s.ax,mark=slabMarkings(s)
    box(s.x,y-.177,s.z,s.width,.35,s.length,0xb9b6ad,yaw)
    box(s.x,y+3.7,s.z,s.width,.2,s.length,0xe9e6de,yaw)
    strip(s,0,s.width,0,floor,1,prefix+'-platform-floor')
    for(const e of mark.edges){
      strip(s,e.line,.08,.004,line,1,prefix+'-edge-line')
      strip(s,e.tactile,.3,.008,tactile,.3,prefix+'-tactile')
      const t=e.side*(s.width/2+1.6)
      box(s.x+px*t,y-1.1,s.z+pz*t,3,.2,s.length,0x4a4744,yaw)
    }
    if(mark.wall!==undefined){const w=mark.wall+Math.sign(mark.wall)*.08;box(s.x+px*w,y+1.85,s.z+pz*w,.16,3.7,s.length,0xd8d4ca,yaw)}
  }
}
/** A stair that climbs to a street opening: lower end a, the opening b (y = 0), plan unit (ux, uz) from b to a. */
export type Climb={a:P3;b:P3;ux:number;uz:number}
/** What a street opening shows (sky, headhouse, street, the light falling down the stair). `ground` is relative to
 * the exit (0 at the exit point); `skip` leaves out parts that would stand where people walk. */
export function exitTopGroup(c:Climb,street:StreetInput,ground:Ground,light:Light,skip:(p:Part)=>boolean,opts:{radius?:number;step?:number;sky?:boolean;spot?:boolean;cut?:(x:number,z:number)=>boolean;air?:StationAir}={}){
  const group=new T.Group(),disposables:{dispose():void}[]=[],mats=new HouseMaterials({light,fog:false})
  // The stair's own footprint stays open in the terrain, from the exit to where it is 0.4 m deep.
  const run=Math.hypot(c.a.x-c.b.x,c.a.z-c.b.z),slope=Math.abs(c.a.y-c.b.y)/(run||1)
  const reach=Math.min(run,.4/(slope||1)+(street.houses[0]?.house.length?street.houses[0].house.length:3))
  const cut=(x:number,z:number)=>{const u=(x-c.b.x)*c.ux+(z-c.b.z)*c.uz,v=(x-c.b.x)*-c.uz+(z-c.b.z)*c.ux;return (u>-.2&&u<reach+.75&&Math.abs(v)<2.2)||!!opts.cut?.(x,z)}
  addStreet(group,street,ground,mats,{where:'inside',radius:opts.radius??70,step:opts.step??2,cut,skip,air:opts.air},disposables)
  if(opts.sky!==false)group.add(skyDome(light,{x:c.b.x,y:0,z:c.b.z},170,disposables))
  if(opts.spot!==false){
    // Daylight or the street light falling down the stair from the opening.
    const lit=outdoorLight(light),spot=new T.SpotLight(lit.spot.color,lit.spot.i,Math.max(24,run+14),.75,.7,1.1)
    spot.position.set(c.b.x-c.ux*.6,3.2,c.b.z-c.uz*.6);spot.target.position.set(c.a.x,c.a.y,c.a.z);group.add(spot,spot.target)
  }
  return {group,mats,disposables}
}
/** Corridor floors, walls, ceilings and stairs get metre-scaled finishes (passage-finishes.ts) on one merged mesh
 * per finish; `userData.boxes` keeps the solid boxes for the clearance audit. Other colours stay plain, one
 * instanced mesh each. Empties `buckets`. */
export function mergeBuckets(scene:T.Object3D,buckets:Map<number,T.Matrix4[]>,keep:Keep,prefix='guided-'){
  const geom=new T.BoxGeometry(),mats=new Map<number,T.MeshStandardMaterial>(),inst:T.InstancedMesh[]=[]
  for(const [c,arr] of buckets){const kind=corridorFinish[c];if(!kind)continue;buckets.delete(c)
    const t=finishTexture(kind),m=new T.MeshStandardMaterial({map:t,roughness:kind==='floor-tile'?.55:.8}),g=tiledBoxes(arr,finishMetres[kind])
    m.name=prefix+kind;const mesh=new T.Mesh(g,m);mesh.name=prefix+kind;mesh.userData.boxes=arr;mesh.userData.color=c
    keep({g,m,t});scene.add(mesh)}
  for(const [c,arr] of buckets){const m=new T.MeshStandardMaterial({color:c});mats.set(c,m);const mesh=new T.InstancedMesh(geom,m,arr.length);arr.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.userData.color=c;scene.add(mesh);inst.push(mesh)}
  buckets.clear()
  return {geom,mats,inst}
}
