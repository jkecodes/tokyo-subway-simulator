import {stationMesh} from '../scene/station-models.ts'
import {bindWell} from '../scene/station-lighting.ts'
import * as T from 'three'
import {drawFronts,streetFront,type Shop,type WallUse} from './shopfronts.ts'
import {finishMetres,finishTexture,worldUV,type PassageFinish} from '../scene/passage-finishes.ts'
import type {XY,Way,Footprint} from '../shibuya/footways.ts'
import {terrainGrid,wellContains,WELL_DEPTH,type Ground,type Headhouse} from './exit-street.ts'
import {headhouseGeometry,type HouseGeometry,type Part} from './headhouse-parts.ts'
import {patternKey,type HouseStyle,type Pattern,type Slot} from './headhouse-style.ts'
import {plainBack} from '../scene/sign-back.ts'
import {buildingSeed,skinBuilding} from '../scene/building-skin.ts'
import {outsideBands,type StationAir} from './area/station-air.ts'

/** Three.js side of the exit tops (docs/stations/exits-system.md, "Exit tops and headhouses").
 * One builder draws the street around an exit — DEM terrain, mapped ways and buildings, the
 * exit headhouses — for both the street walk and the view up the exit stair from inside, so what
 * the player sees from the stair is the same structure, street and sky they step out into. */
export type Light='day'|'dusk'|'night'
/** Outdoor light for a game light mode. Colours are artistic, not measured. */
export function outdoorLight(l:Light){
  if(l==='night')return {sky:0x16243a,fog:0x1a2534,hemi:{sky:0x6d7f9c,ground:0x2a2622,i:.9},sun:.12,spot:{color:0xdfe8ff,i:26},glow:.05,lamps:true}
  if(l==='dusk')return {sky:0xc2a08f,fog:0xb79c90,hemi:{sky:0xffe2c8,ground:0x8d7f70,i:1.45},sun:.7,spot:{color:0xffd9b0,i:46},glow:.12,lamps:true}
  return {sky:0xb9d3db,fog:0xc1d2d4,hemi:{sky:0xfffaf0,ground:0xc7bfad,i:1.85},sun:1.25,spot:{color:0xfff3dc,i:70},glow:.2,lamps:false}
}
const hexCss=(c:number)=>'#'+c.toString(16).padStart(6,'0')
/** Canvas texture of a procedural pattern, one tile = `cell` metres. Plain fills and rectangles
 * only (no gradients), so headless tests with a stub canvas build the same scene. */
function patternTexture(p:Pattern){
  if(p.kind==='plain'||typeof document==='undefined')return
  const c=document.createElement('canvas'),n=128;c.width=c.height=n*4
  const ctx=c.getContext('2d') as CanvasRenderingContext2D|null;if(!ctx)return
  ctx.scale?.(4,4)
  let seed=p.base^p.line;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)|0)>>>0)/4294967296
  ctx.fillStyle=hexCss(p.base);ctx.fillRect(0,0,n,n);ctx.fillStyle=hexCss(p.line)
  switch(p.kind){
  case 'glass-grid':ctx.fillRect(0,0,n,5);ctx.fillRect(0,0,5,n);ctx.globalAlpha=.25;ctx.fillRect(n/2,0,2,n);break
  case 'panel-joints':ctx.fillRect(0,0,n,2);ctx.fillRect(0,n/2,n,2);ctx.fillRect(0,0,2,n/2);ctx.fillRect(n/2,n/2,2,n/2);break
  case 'board-formed':for(let y=0;y<n;y+=16){ctx.globalAlpha=.35+rnd()*.3;ctx.fillRect(0,y,n,2)}ctx.globalAlpha=.15;for(let i=0;i<40;i++)ctx.fillRect(rnd()*n,rnd()*n,6+rnd()*20,1);break
  case 'granite':for(let i=0;i<500;i++){ctx.globalAlpha=.2+rnd()*.5;ctx.fillRect(rnd()*n,rnd()*n,1+rnd()*2,1+rnd()*2)}ctx.globalAlpha=.6;ctx.fillRect(0,0,n,2);ctx.fillRect(0,0,2,n);break
  case 'terrazzo':for(let i=0;i<260;i++){ctx.globalAlpha=.3+rnd()*.5;ctx.fillStyle=rnd()<.3?'#e9e3d4':hexCss(p.line);ctx.fillRect(rnd()*n,rnd()*n,2+rnd()*3,2+rnd()*3)}break
  case 'tile':for(let i=0;i<4;i++){ctx.fillRect(0,i*n/4,n,2);ctx.fillRect(i*n/4,0,2,n)}break
  case 'steel-rib':for(let x=0;x<n;x+=n/4){ctx.globalAlpha=.6;ctx.fillRect(x,0,6,n);ctx.globalAlpha=.25;ctx.fillRect(x+6,0,3,n)}break
  case 'brick':for(let r=0;r<8;r++){ctx.fillRect(0,r*16,n,2);for(let k=0;k<4;k++)ctx.fillRect(((k*32)+(r%2)*16)%n,r*16,2,16)}break
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1/p.cell,1/p.cell);t.anisotropy=8;return t
}
/** One material per pattern and slot (glass and lamps behave differently). */
export class HouseMaterials{
  private items=new Map<string,T.Material>();private textures:T.Texture[]=[]
  readonly opts:{light:Light;fog:boolean}
  constructor(opts:{light:Light;fog:boolean}){this.opts=opts}
  get(p:Pattern,slot:Slot):T.Material{
    const key=slot+'|'+patternKey(p);let m=this.items.get(key)
    if(m)return m
    const lit=outdoorLight(this.opts.light),fog=this.opts.fog
    if(slot==='lamp'){
      // Lamps glow at night and stay pale by day (MeshBasic: not lit, overbright by night).
      const c=new T.Color(p.base).multiplyScalar(lit.lamps?2.2:1.15);m=new T.MeshBasicMaterial({color:c,fog})
    }else if(slot==='glass'||(slot==='wall'&&p.kind==='glass-grid')||(slot==='roof'&&p.kind==='glass-grid')){
      const map=patternTexture(p);if(map)this.textures.push(map)
      m=new T.MeshStandardMaterial({roughness:.8,color:p.base,map,metalness:.1,transparent:true,opacity:slot==='roof'?.55:.42,depthWrite:false,side:T.DoubleSide,fog});m.name='glazing'
    }else{
      const map=patternTexture(p);if(map)this.textures.push(map)
      const mat=new T.MeshStandardMaterial({roughness:.8,color:map?0xffffff:p.base,map,fog})
      if(slot==='accent'||slot==='sign'){mat.color.set(p.base);mat.map=null;mat.emissive.set(p.base);mat.emissiveIntensity=lit.lamps?.55:.12}
      else{mat.emissive.set(p.base);mat.emissiveIntensity=lit.glow;mat.userData.bounce=true}
      m=mat
    }
    this.items.set(key,m);return m
  }
  dispose(){this.items.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose())}
}
/** Boxes merged into one geometry; UVs in metres so a pattern keeps its scale on every face. */
export function boxesGeometry(parts:readonly Pick<Part,'x'|'y'|'z'|'w'|'h'|'d'|'yaw'>[]){
  const pos:number[]=[],nor:number[]=[],uv:number[]=[],idx:number[]=[]
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),s=new T.Vector3(1,1,1),v=new T.Vector3(),nm=new T.Matrix3()
  for(const p of parts){
    const g=new T.BoxGeometry(p.w,p.h,p.d),uvs=g.getAttribute('uv'),dims=[[p.d,p.h],[p.d,p.h],[p.w,p.d],[p.w,p.d],[p.w,p.h],[p.w,p.h]]
    for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;uvs.setXY(i,uvs.getX(i)*dims[f][0],uvs.getY(i)*dims[f][1])}
    m.compose(v.set(p.x,p.y,p.z),q.setFromEuler(e.set(0,p.yaw,0)),s);nm.getNormalMatrix(m);g.applyMatrix4(m)
    const base=pos.length/3,P=g.getAttribute('position'),N=g.getAttribute('normal'),U=g.getAttribute('uv')
    for(let i=0;i<P.count;i++){pos.push(P.getX(i),P.getY(i),P.getZ(i));nor.push(N.getX(i),N.getY(i),N.getZ(i));uv.push(U.getX(i),U.getY(i))}
    const I=g.getIndex()!;for(let i=0;i<I.count;i++)idx.push(base+I.getX(i))
    g.dispose()
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx)
  return g
}
type Disposable={dispose():void}
export interface HouseInput{exit:{x:number;z:number};house:Headhouse;style:HouseStyle;label?:{title:string;sub:string}}
/** The headhouse as meshes in `target`: parts by material slot, roofs, and a lit exit sign. */
export function addHouse(target:T.Object3D,h:HouseInput,ground:Ground,mats:HouseMaterials,opts:{where:'outside'|'inside';skip?:(p:Part)=>boolean},disposables:Disposable[]):HouseGeometry{
  const geo=headhouseGeometry(h.exit,h.house,h.style,ground)
  const bySlot=new Map<Slot,Part[]>()
  const fitted=new Map<T.BufferGeometry,Part[]>()
  const kind=h.style.archetype,asset=kind+'-'+(1+h.style.variant%2)
  for(const p of geo.parts){
    if(p.where&&p.where!==opts.where)continue
    if(opts.skip?.(p))continue
    // Only replace solid pieces. Preserve the surveyed polygon, glazing, sign and the opening.
    const part=kind==='glazed-canopy'
      ? p.slot==='accent'?'header':p.slot==='frame'&&p.h>p.d?'post':null
      : kind==='facade-portal'&&p.slot==='frame'&&p.w<p.h?'wall'
      : p.slot==='wall'&&!p.where?'wall':p.slot==='frame'&&p.h<p.w?'header':null
    const shape=part&&stationMesh(asset,part)
    if(shape){
      const list=fitted.get(shape)??[];list.push(p);fitted.set(shape,list)
      continue
    }
    const l=bySlot.get(p.slot)??[];l.push(p);bySlot.set(p.slot,l)
  }
  for(const [shape,list] of fitted){
    const mat=new T.MeshStandardMaterial({roughness:.8,vertexColors:true,fog:mats.opts.fog})
    const mesh=new T.InstancedMesh(shape,mat,list.length)
    const pose=new T.Object3D()
    list.forEach((p,i)=>{
      pose.position.set(p.x,p.y,p.z)
      const along=shape.name.endsWith('/header')&&p.d>p.w
      pose.rotation.y=p.yaw+(along?Math.PI/2:0)
      pose.scale.set(along?p.d:p.w,p.h,along?p.w:p.d)
      pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix)
    })
    target.add(mesh);disposables.push(mesh,mat)
  }
  for(const [slot,list] of bySlot){const g=boxesGeometry(list);disposables.push(g);target.add(new T.Mesh(g,mats.get(h.style.materials[slot],slot)))}
  for(const r of geo.roofs){
    if(r.ring.length<3)continue
    const g=new T.ExtrudeGeometry(new T.Shape(r.ring.map(([x,z])=>new T.Vector2(x,-z))),{depth:r.depth,bevelEnabled:false})
    g.rotateX(-Math.PI/2);g.translate(0,r.y,0);disposables.push(g);target.add(new T.Mesh(g,mats.get(h.style.materials[r.slot],r.slot)))
  }
  if(geo.sign&&h.label&&typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=448;c.height=176;const ctx=c.getContext('2d') as CanvasRenderingContext2D|null
    if(ctx){
      ctx.fillStyle='#22272b';ctx.fillRect(0,0,448,176);ctx.fillStyle=h.style.accent;ctx.fillRect(0,0,448,18)
      ctx.fillStyle='#fff';ctx.font='bold 64px sans-serif';ctx.fillText(h.label.title,26,92,400);ctx.font='30px sans-serif';ctx.fillText(h.label.sub,26,150,400)
      const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
      const m=plainBack(new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,fog:mats.opts.fog})),g=new T.PlaneGeometry(geo.sign.w,Math.min(geo.sign.h*1.6,geo.sign.w*176/448))
      disposables.push(tex,m,g)
      const s=new T.Mesh(g,m);s.position.set(geo.sign.x-geo.sign.nx*.03,geo.sign.y,geo.sign.z-geo.sign.nz*.03);s.rotation.y=Math.atan2(geo.sign.nx,geo.sign.nz)
      if(opts.where==='inside')s.position.set(geo.sign.x+geo.sign.nx*.0,geo.sign.y,geo.sign.z)
      target.add(s)
    }
  }
  return geo
}
/** The stair going down inside a headhouse's well, seen from the street: paving around it,
 * well walls and treads. Well walls stop 2 cm below the lowest ground beside them, so no box of
 * the underground structure shows above the terrain (tests check this). */
export function wellParts(h:Pick<HouseInput,'exit'|'house'>,ground:Ground){
  const w=h.house,walls:Part[]=[],treads:Part[]=[],paving:Part[]=[]
  if(!w.length)return {walls,treads,paving}
  const yaw=Math.atan2(w.ux,w.uz),at=(u:number,v:number):XY=>[h.exit.x+w.ux*u-w.uz*v,h.exit.z+w.uz*u+w.ux*v]
  const top=ground(h.exit.x,h.exit.z)
  // Paving over the terrain cells cut around the well, draped in 1 m pieces on the slope.
  for(let u=-1.64;u<w.length+1.64;u+=1)for(let v=-(w.width/2+1.64);v<w.width/2+1.64;v+=1){
    const uc=u+.5,vc=v+.5;if(uc>0&&uc<w.length&&Math.abs(vc)<w.width/2)continue
    const [x,z]=at(uc,vc);paving.push({x,y:ground(x,z)+.02,z,w:1.02,h:.08,d:1.02,yaw,slot:'floor'})
  }
  const lowest=(pts:XY[])=>Math.min(...pts.map(([x,z])=>ground(x,z)))
  const bottom=top-WELL_DEPTH-.6
  for(const side of [-1,1]){
    const v=side*(w.width/2+.1),[x,z]=at(w.length/2,v),cap=lowest([at(0,v-.1),at(0,v+.1),at(w.length/2,v),at(w.length,v-.1),at(w.length,v+.1)])-.02
    walls.push({x,y:(cap+bottom)/2,z,w:.2,h:cap-bottom,d:w.length,yaw,slot:'wall'})
  }
  {const [x,z]=at(w.length+.1,0),cap=lowest([at(w.length,-w.width/2-.2),at(w.length+.2,-w.width/2-.2),at(w.length,w.width/2+.2),at(w.length+.2,w.width/2+.2),at(w.length+.1,0)])-.02;walls.push({x,y:(cap+bottom)/2,z,w:w.width+.4,h:cap-bottom,d:.2,yaw,slot:'wall'})}
  const n=Math.round(WELL_DEPTH/.17)
  for(let i=0;i<n;i++){const u=(i+.5)*w.length/n,[x,z]=at(u,0);treads.push({x,y:top-(i+.5)*WELL_DEPTH/n,z,w:w.width,h:.17,d:w.length/n+.02,yaw,slot:'tread'})}
  return {walls,treads,paving}
}
export function addWell(target:T.Object3D,h:HouseInput,ground:Ground,mats:HouseMaterials,disposables:Disposable[]){
  const {walls,treads,paving}=wellParts(h,ground);if(!walls.length)return
  for(const [list,slot] of [[paving,'floor'],[walls,'frame'],[treads,'tread']] as const){
    const g=boxesGeometry(list)
    const mat=mats.get(h.style.materials[slot],slot).clone()
    bindWell(g,h.exit,h.house,slot!=='floor')
    mat.vertexColors=true
    disposables.push(g,mat)
    target.add(new T.Mesh(g,mat))
  }
}
/** A sky hemisphere that ignores fog (seen through an exit opening, or as the street's sky). */
export function skyDome(light:Light,centre:{x:number;y:number;z:number},radius:number,disposables:Disposable[]){
  const g=new T.SphereGeometry(radius,24,10,0,Math.PI*2,0,Math.PI/2),m=new T.MeshBasicMaterial({color:outdoorLight(light).sky,side:T.BackSide,fog:false,depthWrite:false})
  disposables.push(g,m);const s=new T.Mesh(g,m);s.position.set(centre.x,centre.y-.5,centre.z);s.renderOrder=-1;m.userData.sky=true;return s
}
export interface StreetInput{houses:HouseInput[];ways:Way[];buildings:Footprint[];path:XY[];shops?:Shop[]}
/** Terrain, mapped ways, buildings, headhouses and street lamps around an exit walk. `radius`
 * limits the terrain apron; `cut` opens extra terrain cells (the stair's own footprint); nothing is drawn inside
 * `air`, the station's own floors (area/station-air.ts): ground, ways, lamps, shop fronts, and the buildings' walls. */
export function addStreet(target:T.Object3D,input:StreetInput,ground:Ground,mats:HouseMaterials,opts:{where:'outside'|'inside';radius?:number;step?:number;cut?:(x:number,z:number)=>boolean;skip?:(p:Part)=>boolean;air?:StationAir},disposables:Disposable[]){
  const open=(x:number,z:number,m:number)=>input.houses.some(h=>wellContains(h.house,h.exit.x,h.exit.z,x,z,m))
  const air=opts.air,step=opts.step??1.5
  /** Does the ground come through station air anywhere on the square of half side `half` round (x, z)? */
  const sunk=(x:number,z:number,half:number)=>{
    if(!air)return false
    const n=Math.max(1,Math.ceil(half))
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const px=x+half*i/n,pz=z+half*j/n,y=ground(px,pz);if((air.ground??air.hits)(px,pz,y-.02,y+.08,.4))return true}
    return false
  }
  // A box standing in the station: a shop front below a slope or beside an upper concourse, a headhouse part (a second exit's on lower ground, a roof beside an upper concourse's stair).
  const inside=(p:Pick<Part,'x'|'y'|'z'|'w'|'h'|'d'|'yaw'>)=>{
    if(!air)return false
    const sn=Math.sin(p.yaw),co=Math.cos(p.yaw),nw=Math.max(1,Math.ceil(p.w/.5)),nd=Math.max(1,Math.ceil(p.d/.5))
    for(let i=0;i<=nw;i++)for(let j=0;j<=nd;j++){const u=(i/nw-.5)*p.w,v=(j/nd-.5)*p.d;if(air.hits(p.x+co*u+sn*v,p.z-sn*u+co*v,p.y-p.h/2+.02,p.y+p.h/2-.02,0))return true}
    return false
  }
  const grid=terrainGrid(input.path,ground,(x,z)=>open(x,z,.75)||!!opts.cut?.(x,z)||sunk(x,z,step/2),opts.radius??150,step)
  const lit=outdoorLight(mats.opts.light),fog=mats.opts.fog
  const lambert=(c:number)=>{const m=new T.MeshStandardMaterial({roughness:.8,color:c,fog,emissive:c,emissiveIntensity:lit.glow});m.userData.bounce=true;disposables.push(m);return m}
  // Paving, asphalt, sidewalk blocks and window bands in world metres (passage-finishes.ts); `tint` multiplies the texture.
  const finished=(kind:PassageFinish,glow:number,tint=0xffffff)=>{const t=finishTexture(kind),m=new T.MeshStandardMaterial({roughness:.8,color:tint,map:t,fog,emissive:glow,emissiveIntensity:lit.glow});m.name='street-'+kind;m.userData.bounce=true;disposables.push(m,t);return m}
  {
    const {x0,z0,nx,nz,step,heights}=grid,pos:number[]=[],index:number[]=[]
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)pos.push(x0+i*step,heights[j*(nx+1)+i],z0+j*step)
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){if(grid.open[j*nx+i])continue;const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;index.push(a,c,b,b,c,d)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
    worldUV(g,finishMetres.paving);disposables.push(g);target.add(new T.Mesh(g,finished('paving',0xb3b0a4)))
  }
  const road:Part[]=[],walk:Part[]=[],lamps:Part[]=[],poles:Part[]=[]
  const inGrid=(x:number,z:number)=>x>grid.x0&&z>grid.z0&&x<grid.x0+grid.nx*grid.step&&z<grid.z0+grid.nz*grid.step
  for(const w of input.ways)for(let i=1;i<w.path.length;i++){
    const a=w.path[i-1],b=w.path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(l/4)),yaw=Math.atan2(b[0]-a[0],b[1]-a[1])
    const list=w.width>3.5?road:walk,width=Math.max(1.2,w.width),ux=(b[0]-a[0])/(l||1),uz=(b[1]-a[1])/(l||1)
    for(let k=0;k<n;k++){
      const f=(k+.5)/n,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f,len=l/n+.05
      if(!inGrid(x,z))continue
      // Near an exit, the way is laid in 1 m pieces so none of it covers the stair well.
      // (Likewise where it comes down through the station's floors: only the pieces in them are left out.)
      if(input.houses.some(h=>Math.hypot(h.exit.x-x,h.exit.z-z)<width/2+len/2+12)||sunk(x,z,Math.hypot(width,len)/2)){
        const nu=Math.ceil(len),nv=Math.ceil(width)
        for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
          const du=-len/2+(i+.5)*len/nu,dv=-width/2+(j+.5)*width/nv,px=x+ux*du-uz*dv,pz=z+uz*du+ux*dv
          if(open(px,pz,.75)||opts.cut?.(px,pz)||sunk(px,pz,.5))continue
          list.push({x:px,y:ground(px,pz)+.03,z:pz,w:width/nv+.02,h:.05,d:len/nu+.02,yaw,slot:'floor'})
        }
        continue
      }
      if(open(x,z,.4)||opts.cut?.(x,z))continue
      list.push({x,y:ground(x,z)+.03,z,w:width,h:.05,d:len,yaw,slot:'floor'})
    }
    // Street lamps along avenues, every ~24 m at the kerb (lit at dusk and night).
    if(w.width>3.5&&lit.lamps)for(let s=12;s<l;s+=24){
      const f=s/l,ox=-(b[1]-a[1])/l*(w.width/2+.6),oz=(b[0]-a[0])/l*(w.width/2+.6),x=a[0]+(b[0]-a[0])*f+ox,z=a[1]+(b[1]-a[1])*f+oz
      if(!inGrid(x,z)||open(x,z,1))continue
      const y=ground(x,z);if(air?.hits(x,z,y,y+6.2,.5))continue
      poles.push({x,y:y+3,z,w:.14,h:6,d:.14,yaw,slot:'frame'});lamps.push({x,y:y+6.05,z,w:.5,h:.18,d:.9,yaw,slot:'lamp'})
    }
  }
  for(const [list,kind,c] of [[road,'asphalt',0x51585b],[walk,'paver',0xc4bbac]] as const)if(list.length){const g=worldUV(boxesGeometry(list),finishMetres[kind]);disposables.push(g);target.add(new T.Mesh(g,finished(kind,c)))}
  if(poles.length){const g=boxesGeometry(poles);disposables.push(g);target.add(new T.Mesh(g,lambert(0x59626a)))}
  if(lamps.length){const g=boxesGeometry(lamps),m=new T.MeshBasicMaterial({color:new T.Color(0xfff0cf).multiplyScalar(2.4),fog});m.userData.lamp=true;disposables.push(g,m);target.add(new T.Mesh(g,m))}
  const shelters=new Set(input.houses.filter(h=>h.house.kind==='osm').map(h=>h.house.osm))
  const cx=grid.x0+grid.nx*grid.step/2,cz=grid.z0+grid.nz*grid.step/2
  const facade=[0xd5c9b8,0xc0c4bb,0xaabac1,0xd9cec6].map(c=>finished('facade',c,c)),drawn=new Set<Footprint>()
  input.buildings.forEach((b,n)=>{
    const osm=(b as {osm?:number}).osm
    if(b.ring.length<3||(osm!==undefined&&shelters.has(osm))||input.houses.some(h=>(h.house.kind==='osm'&&h.house.ring===b.ring)||h.house.replaces===b.ring))return
    const bx=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,bz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length
    if(Math.abs(bx-cx)>grid.nx*grid.step/2+40||Math.abs(bz-cz)>grid.nz*grid.step/2+40)return
    const hs=b.ring.map(([x,z])=>ground(x,z)),low=Math.min(...hs)-.5,high=Math.max(...hs)+Math.max(3,b.height)
    const draw=(ring:readonly (readonly [number,number])[],y0:number,y1:number)=>{
      const g=new T.ExtrudeGeometry(new T.Shape(ring.map(([x,z])=>new T.Vector2(x,-z))),{depth:y1-y0,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,y0,0);skinBuilding(g,low+.5,high,buildingSeed(b.ring,osm))
      disposables.push(g);target.add(new T.Mesh(g,facade[n%4]));drawn.add(b)
    }
    // Its walls are left out at the heights of the station's floors it stands over or beside; over an exit stair's open
    // mouth (a stair climbing inside it) it is drawn with the mouth cut out up to the stair's head room (p62).
    const mouth=air?.mouths?.(b.ring)
    for(const [y0,y1] of air?outsideBands(low,high,air.over(b.ring)):[[low,high]]){
      if(!mouth||mouth.y1<=y0||mouth.y0>=y1){draw(b.ring,y0,y1);continue}
      const m0=Math.max(y0,mouth.y0),m1=Math.min(y1,mouth.y1)
      if(m0-y0>.05)draw(b.ring,y0,m0)
      for(const p of mouth.pieces)if(p.length>=3)draw(p,m0,m1)
      if(y1-m1>.05)draw(b.ring,m1,y1)
    }
  })
  // Real shops: ground-floor fronts on the walls of the mapped buildings they are in (shopfronts.ts).
  if(input.shops?.length&&input.buildings.length){
    // Nearest the walk first; at most 48 fronts (each has its own name texture), never two on one wall span,
    // and only on outlines drawn above (not on one a headhouse replaces, or one too far out to be drawn).
    const [px,pz]=input.path[0],used:WallUse=new Map()
    const near=input.shops.filter(q=>inGrid(q.x,q.z)&&Math.hypot(q.x-px,q.z-pz)<180).sort((a,b)=>Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz))
    const fronts:NonNullable<ReturnType<typeof streetFront>>[]=[]
    for(const q of near){if(fronts.length>=48)break;const f=streetFront(q,input.buildings,ground,used,b=>drawn.has(b));if(f)fronts.push(f)}
    disposables.push(...drawFronts(target,fronts,{fog,skip:b=>!!opts.skip?.({...b,slot:'frame'})||inside(b)}))
  }
  const houses=input.houses.map(h=>addHouse(target,h,ground,mats,{where:opts.where,skip:air?p=>!!opts.skip?.(p)||inside(p):opts.skip},disposables))
  if(opts.where==='outside')for(const h of input.houses)addWell(target,h,ground,mats,disposables)
  return {grid,houses}
}
