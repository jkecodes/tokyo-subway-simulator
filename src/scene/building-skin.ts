import * as T from 'three'
import {finishTexture} from './passage-finishes.ts'

/** Wall coordinates for a mapped building outline extruded by ExtrudeGeometry (already turned
 * upright): every wall holds a whole number of window bays and storeys, so no window is cut at a
 * corner or under the roof. Heights stay the mapped ones; the facade style is artistic, chosen from
 * the building's height and a stable seed. Writes `uv` = (bays, storey modules above the shop front)
 * and `skin` = (style, seed, metres above the footing, wall height).
 * Styles are the four sheets of public/art/facades.png: 0 white flats, 1 brown flats, 2 concrete offices, 3 curtain wall. */
const modules=[{w:11,h:9.6},{w:11,h:9.6},{w:11,h:10.2},{w:18,h:15.2}]
export const SHOP_FRONT=3.9,PARAPET=.9
export function facadeStyle(height:number,seed:number){
  if(height>34)return seed<.72?3:2
  if(height>17)return seed<.34?2:seed<.58?3:seed<.8?0:1
  return seed<.3?0:seed<.62?1:2
}
export const buildingSeed=(ring:readonly (readonly number[])[],osm?:number)=>{
  const s=Math.sin((osm??Math.round(ring[0][0]*8)*131+Math.round(ring[0][1]*8))%100003*12.9898)*43758.5453
  return s-Math.floor(s)
}
export function skinBuilding(g:T.BufferGeometry,footing:number,top:number,seed:number){
  const P=g.getAttribute('position'),N=g.getAttribute('normal'),height=Math.max(.5,top-footing),style=facadeStyle(height,seed),m=modules[style]
  const uv=new Float32Array(P.count*2),skin=new Float32Array(P.count*4)
  const rows=(style===3?4:3),upper=Math.max(.1,height-SHOP_FRONT-PARAPET),storeys=Math.max(1,Math.round(upper/(m.h/rows)))
  for(let i=0;i<P.count;i++){const y=P.getY(i)-footing;uv[i*2+1]=(y-SHOP_FRONT)/upper*storeys/rows;skin.set([style,seed,y,height],i*4)}
  if(!g.getIndex())for(let i=0;i+5<P.count;){
    if(Math.abs(N.getY(i))>.7){i+=3;continue}
    // One wall is two triangles: find its two plan corners.
    let far=i,most=0;for(let k=1;k<6;k++){const d=Math.hypot(P.getX(i+k)-P.getX(i),P.getZ(i+k)-P.getZ(i));if(d>most){most=d;far=i+k}}
    // Bays run left to right as seen from outside, so the photographs are not mirrored.
    const ax=P.getX(i),az=P.getZ(i),dx=P.getX(far)-ax,dz=P.getZ(far)-az,flip=dx*N.getZ(i)-dz*N.getX(i)<0?1:0
    const bays=Math.max(style===3?.2:.5,Math.round(most/m.w*(style===3?10:2))/(style===3?10:2)),shift=Math.floor(seed*8)
    for(let k=0;k<6;k++){const f=most?((P.getX(i+k)-ax)*dx+(P.getZ(i+k)-az)*dz)/(most*most):0;uv[(i+k)*2]=(flip?1-f:f)*bays+shift}
    i+=6
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('skin',new T.BufferAttribute(skin,4))
  return g
}
/** The same for merged walls (six vertices each, any number of buildings in one geometry): every wall
 * takes its own foot and head. Walls that start well above the lowest foot are set-back upper floors: no shop front. */
export function skinWalls(g:T.BufferGeometry,key:string){
  const P=g.getAttribute('position'),N=g.getAttribute('normal'),uv=new Float32Array(P.count*2),skin=new Float32Array(P.count*4)
  let seed=0;for(const c of key)seed=(seed*31+c.charCodeAt(0))%997;seed=(seed*.6180339)%1
  let floor=Infinity;for(let i=0;i<P.count;i++)floor=Math.min(floor,P.getY(i))
  for(let i=0;i+2<P.count;){
    if(Math.abs(N.getY(i))>.7||i+5>=P.count){i+=3;continue}
    let y0=Infinity,y1=-Infinity,far=i,most=0
    for(let k=0;k<6;k++){y0=Math.min(y0,P.getY(i+k));y1=Math.max(y1,P.getY(i+k));const d=Math.hypot(P.getX(i+k)-P.getX(i),P.getZ(i+k)-P.getZ(i));if(d>most){most=d;far=i+k}}
    const raised=y0>floor+6,lift=raised?SHOP_FRONT+.2:0,height=y1-y0,style=facadeStyle(height+lift,seed),m=modules[style],rows=style===3?4:3
    const upper=Math.max(.1,height-(raised?0:SHOP_FRONT)-PARAPET),storeys=Math.max(1,Math.round(upper/(m.h/rows))),per=style===3?10:2
    const ax=P.getX(i),az=P.getZ(i),dx=P.getX(far)-ax,dz=P.getZ(far)-az,flip=dx*N.getZ(i)-dz*N.getX(i)<0,bays=Math.max(1/per,Math.round(most/m.w*per)/per)
    for(let k=0;k<6;k++){
      const f=most?((P.getX(i+k)-ax)*dx+(P.getZ(i+k)-az)*dz)/(most*most):0,y=P.getY(i+k)-y0
      uv[(i+k)*2]=(flip?1-f:f)*bays;uv[(i+k)*2+1]=(y-(raised?0:SHOP_FRONT))/upper*storeys/rows
      skin.set([style,seed,y+lift,height+lift],(i+k)*4)
    }
    i+=6
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('skin',new T.BufferAttribute(skin,4))
  return g
}
/** The four wall tints of a street's mapped buildings; scene/venue.ts draws the facade on them. */
export function buildingMaterials(keep:{push(d:{dispose():void}&T.Material):void}){
  const map=finishTexture('facade')
  return [0xd5c9b8,0xc0c4bb,0xaabac1,0xd9cec6].map((color,i)=>{
    const m=new T.MeshStandardMaterial({color,map,roughness:.8});m.name='street-facade'
    if(!i)m.addEventListener('dispose',()=>map.dispose())
    keep.push(m);return m
  })
}
