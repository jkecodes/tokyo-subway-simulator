/**
 * Metre-scaled finishes for walked passages and the street around exits: station corridor floor
 * tiles (600 mm), wall panels, ceiling panels, stair concrete, asphalt, sidewalk pavers, paving
 * slabs and building window bands. Original procedural pixels (no photographs or downloaded
 * images). UVs are laid in world metres from each face's own plane (`worldUV`), so one texture
 * repeats at the same physical size on every box, wall or terrain cell instead of stretching.
 */
import * as T from 'three'

export type PassageFinish='floor-tile'|'wall-panel'|'wall-tile'|'ceiling-panel'|'stair'|'asphalt'|'paver'|'paving'|'facade'
/** How many metres one copy of each texture covers. */
export const finishMetres:Record<PassageFinish,number>={
  'floor-tile':1.2,'wall-panel':1.2,'wall-tile':1.2,'ceiling-panel':1.2,'stair':1,'asphalt':2,'paver':1.2,'paving':2,'facade':3.2,
}
/** The colour each finish has on average, for drawing it without its pixels (scene/venue.ts); facades take the material's own colour. */
export const finishColour:Record<PassageFinish,number>={
  'floor-tile':0xc8c5ba,'wall-panel':0xd9d5c9,'wall-tile':0xdcdad2,'ceiling-panel':0xe2e0d8,'stair':0xbab7ae,'asphalt':0x50565a,'paver':0xbdb4a5,'paving':0xb2afa4,'facade':0xffffff,
}
const SIZE=128
function hash(x:number,y:number,seed=0){
  let n=Math.imul(x+31,2246822519)^Math.imul(y+101,3266489917)^Math.imul(seed+7,374761393)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
const byte=(v:number)=>Math.round(Math.min(255,Math.max(0,v)))
const frac=(x:number)=>x-Math.floor(x)
/** Distance (in texture units) to the nearest joint of a grid with `n` cells across. */
const joint=(t:number,n:number)=>{const f=frac(t*n);return Math.min(f,1-f)/n}

/** sRGB pixels of one finish (wrap-seamless: every pattern repeats a whole number of times). */
export function finishPixels(kind:PassageFinish){
  const px=new Uint8Array(SIZE*SIZE*4)
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const u=(x+.5)/SIZE,v=(y+.5)/SIZE,grain=hash(x,y,3)-.5,px1=1/SIZE
    let rgb=[200,200,200]
    switch(kind){
      case 'floor-tile':{ // 2 × 2 tiles of 600 mm, grey porcelain with a speckle, 4 mm joints
        const i=Math.floor(u*2),j=Math.floor(v*2),tone=(hash(i,j,11)-.5)*10,spot=hash(x,y,5)>.93?-18:0
        const g=Math.min(joint(u,2),joint(v,2))<px1*1.1
        rgb=g?[150,148,141]:[202+tone+grain*7+spot,199+tone+grain*7+spot,188+tone+grain*6+spot];break}
      case 'wall-panel':{ // enamel panels 1.2 m × 0.6 m, running bond, shallow seams
        const row=Math.floor(v*2),uu=u+(row%2)*.5,tone=(hash(Math.floor(frac(uu)*1),row,13)-.5)*6
        const seam=Math.min(joint(uu,1),joint(v,2))<px1*1.1
        rgb=seam?[170,167,158]:[219+tone+grain*3,215+tone+grain*3,203+tone+grain*3];break}
      case 'wall-tile':{ // glazed tiles 200 × 100 mm
        const tone=(hash(Math.floor(u*6),Math.floor(v*12),41)-.5)*12,g=Math.min(joint(u,6),joint(v,12))<px1*1.1
        rgb=g?[176,174,166]:[222+tone+grain*4,220+tone+grain*4,212+tone+grain*4];break}
      case 'ceiling-panel':{ // 600 mm aluminium panels with a fine perforation grid
        const seam=Math.min(joint(u,2),joint(v,2))<px1*1.1,hole=(x%4===1)&&(y%4===1)
        rgb=seam?[176,175,170]:hole?[200,199,194]:[232,230,222];break}
      case 'stair':{ // fair-faced concrete, coarse aggregate
        const chip=hash(x>>1,y>>1,9)>.86?-16:0
        rgb=[188+grain*14+chip,185+grain*14+chip,176+grain*12+chip];break}
      case 'asphalt':{
        const stone=hash(x,y,17)>.9?22:hash(x,y,19)>.92?-14:0
        rgb=[78+grain*12+stone,84+grain*12+stone,88+grain*12+stone];break}
      case 'paver':{ // interlocking blocks 200 × 100 mm, running bond, mixed tones
        const row=Math.floor(v*12),uu=u+(row%2)*(1/12),col=Math.floor(uu*6)
        const tone=(hash(((col%6)+6)%6,row,23)-.5)*26,g=Math.min(joint(uu,6),joint(v,12))<px1*1.1
        rgb=g?[132,126,116]:[196+tone+grain*6,187+tone+grain*6,172+tone+grain*5];break}
      case 'paving':{ // 1 m concrete slabs
        const g=Math.min(joint(u,2),joint(v,2))<px1*.9,tone=(hash(Math.floor(u*2),Math.floor(v*2),29)-.5)*8
        rgb=g?[140,138,130]:[180+tone+grain*10,177+tone+grain*10,166+tone+grain*9];break}
      case 'facade':{ // one 3.2 m storey: window band with mullions every 1.6 m, white wall (the material colour tints it)
        const win=v>.3&&v<.82&&joint(u,2)>.035,mull=win&&joint(u,8)<px1*1.2
        rgb=win&&!mull?[96+grain*8,110+grain*8,122+grain*8]:[244+grain*6,244+grain*6,240+grain*6];break}
    }
    const p=(x+y*SIZE)*4;px[p]=byte(rgb[0]);px[p+1]=byte(rgb[1]);px[p+2]=byte(rgb[2]);px[p+3]=255
  }
  return px
}

export function finishTexture(kind:PassageFinish){
  const t=new T.DataTexture(finishPixels(kind),SIZE,SIZE,T.RGBAFormat)
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4
  t.needsUpdate=true;t.userData.finish=kind // scene/venue.ts draws the same finish at full detail
  return t
}

/** Replace a geometry's UVs by world-metre coordinates on each face's dominant plane (positions must
 * already be in world space: merged boxes, terrain grids, wall strips). */
export function worldUV(g:T.BufferGeometry,metres:number){
  const P=g.getAttribute('position'),N=g.getAttribute('normal')
  if(!P||!N)return g
  const uv=new Float32Array(P.count*2)
  for(let i=0;i<P.count;i++){
    const ax=Math.abs(N.getX(i)),ay=Math.abs(N.getY(i)),az=Math.abs(N.getZ(i))
    const [a,b]=ay>=ax&&ay>=az?[P.getX(i),P.getZ(i)]:ax>=az?[P.getZ(i),P.getY(i)]:[P.getX(i),P.getY(i)]
    uv[i*2]=a/metres;uv[i*2+1]=b/metres
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  return g
}

/** One merged geometry for unit-box instances (the instance matrices of a box bucket). Each face is
 * mapped in metres along the box's own edge directions, measured from the world origin, so pieces of
 * one corridor cut by the walk clearance continue the same tile grid, and tiles run along the corridor. */
export function tiledBoxes(matrices:readonly T.Matrix4[],metres:number){
  const unit=new T.BoxGeometry(1,1,1),P=unit.getAttribute('position'),N=unit.getAttribute('normal'),I=unit.getIndex()!
  const count=P.count,pos=new Float32Array(matrices.length*count*3),nor=new Float32Array(matrices.length*count*3),uv=new Float32Array(matrices.length*count*2),idx:number[]=[]
  const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3(),t=new T.Vector3(),q=new T.Quaternion(),sc=new T.Vector3()
  const axes=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
  matrices.forEach((m,k)=>{
    nm.getNormalMatrix(m);m.decompose(t,q,sc)
    axes[0].set(1,0,0).applyQuaternion(q);axes[1].set(0,1,0).applyQuaternion(q);axes[2].set(0,0,1).applyQuaternion(q)
    for(let i=0;i<count;i++){
      v.fromBufferAttribute(P,i).applyMatrix4(m);n.fromBufferAttribute(N,i)
      // ±x faces span (z, y); ±y faces (x, z); ±z faces (x, y) — in the box's own axes.
      const [a,b]=Math.abs(n.x)>.5?[2,1]:Math.abs(n.y)>.5?[0,2]:[0,1]
      const o2=(k*count+i)*2;uv[o2]=v.dot(axes[a])/metres;uv[o2+1]=v.dot(axes[b])/metres
      n.applyMatrix3(nm).normalize()
      const o=(k*count+i)*3;pos[o]=v.x;pos[o+1]=v.y;pos[o+2]=v.z;nor[o]=n.x;nor[o+1]=n.y;nor[o+2]=n.z
    }
    for(let i=0;i<I.count;i++)idx.push(k*count+I.getX(i))
  })
  unit.dispose()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(idx)
  return g
}

/** Colour → finish for the guided corridors (the colours guided-view.ts lays its boxes in). */
export const corridorFinish:Readonly<Record<number,PassageFinish>>={
  0xcac7bc:'floor-tile',0xc9c6bd:'floor-tile',0xb9b6ad:'stair',
  0xd5d1c5:'wall-panel',0xd8d4ca:'wall-tile',
  0xe4e1d8:'ceiling-panel',0xe9e6de:'ceiling-panel',
}
