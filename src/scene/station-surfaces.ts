/**
 * Original metre-scaled station finishes. No image downloads or baked photographs:
 * channels are authored in texture space, and reflected light comes from the scene.
 * Batch.sweep U crosses the section and V follows the track; use repeatMetres as tile.
 */
import * as T from 'three'

interface Finish {
  rgb: readonly [number,number,number] // sRGB
  rough:number
  metal:number
  relief:number // bump scale, metres (shading only)
  repeatMetres:number
}
const finish=(rgb:Finish['rgb'],rough:number,metal:number,relief:number,repeatMetres=1):Finish=>
  ({rgb,rough,metal,relief,repeatMetres})
export const stationFinishes={
  'sf-kanda-glass':finish([201,211,206],.23,.04,.005,4),
  'sf-ginza-facet':finish([214,216,215],.42,.64,.0003,2),
  'sf-glazed-tile':finish([228,225,212],.28,.02,.0025),
  'sf-mosaic':finish([191,209,204],.36,.02,.002),
  'sf-terracotta':finish([180,117,88],.66,.01,.003),
  'sf-granite':finish([188,186,177],.53,.02,.0012),
  'sf-cast-concrete':finish([187,186,177],.86,0,.003),
  'sf-perforated-panel':finish([209,208,201],.50,.34,.003),
  'sf-ribbed-metal':finish([201,201,196],.41,.55,.007),
  'sf-brushed-steel':finish([202,205,207],.34,.78,.0004),
  'sf-roof-sheet':finish([166,171,169],.62,.40,.009),
  'sf-terrazzo':finish([195,188,175],.44,.02,.0015),
} as const
export type StationSurfaceKey=keyof typeof stationFinishes
export function isStationSurface(s:string):s is StationSurfaceKey{
  return Object.hasOwn(stationFinishes,s)
}
const TAU=Math.PI*2,SIZE=128
function hash(x:number,y:number,seed=0){
  let n=Math.imul(x+31,2246822519)^Math.imul(y+101,3266489917)^Math.imul(seed+7,374761393)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
const frac=(x:number)=>x-Math.floor(x)
const joint=(t:number)=>Math.min(frac(t),1-frac(t))
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const byte=(v:number)=>Math.round(Math.min(255,Math.max(0,v)))
const glassPalette=[[190,205,205],[210,216,207],[185,203,198],[221,219,205],[199,211,215]]
// All macro geometry repeats exactly (bounded cells, wrap-safe pitches); tiny grains
// are part of the one seamless repeating field, not regenerated across segments.
export function stationSurfacePixels(key:StationSurfaceKey){
  const s=stationFinishes[key],size=key==='sf-kanda-glass'?256:SIZE
  const albedo=new Uint8Array(size*size*4),packed=new Uint8Array(albedo.length)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size,grain=hash(x,y,7)-.5
    let rgb:readonly number[]=s.rgb,shade=0,h=.60,r=s.rough
    if(key==='sf-kanda-glass'){
      // Assembly of broad, unequal rectangles, rather than an even glazed-tile grid.
      const row=Math.floor(u*4),count=[3,4,3,5][row],q=v*count+[0,.51,.29,.73][row]
      const col=Math.floor(q)%count
      rgb=glassPalette[Math.floor(hash(row,col,5)*glassPalette.length)]
      const seam=clamp(1-Math.min(joint(u*4)/4,joint(q)/count)*size/.94)
      shade=grain*.8-45*seam;h-=.38*seam;r+=.39*seam
    }else if(key==='sf-glazed-tile'||key==='sf-mosaic'||key==='sf-terracotta'){
      const [a,b]=key==='sf-mosaic'?[14,14]:key==='sf-terracotta'?[5,2]:[5,3]
      const i=Math.floor(u*a),q=v*b+(key==='sf-mosaic'?0:(i%2)*.5)
      const k=hash(i,Math.floor(q)%b,29)
      const edge=Math.min(joint(u*a)/a,joint(q)/b)
      const groove=clamp(1-edge/(key==='sf-mosaic'?.006:.0075))
      shade=(k-.5)*(key==='sf-mosaic'?34:15)+grain*(key==='sf-terracotta'?14:3)-48*groove
      h+=.06*k-.36*groove;r+=.35*groove+grain*.035
    }else if(key==='sf-granite'||key==='sf-terrazzo'){
      // Offset a seed per aggregate cell; a few large and many fine inclusions.
      const n=key==='sf-granite'?49:33,i=Math.floor(u*n),j=Math.floor(v*n)
      const k=hash(i,j,1),dx=frac(u*n)-(.25+.5*hash(i,j,2)),dy=frac(v*n)-(.25+.5*hash(i,j,3))
      const chip=Math.abs(dx)+Math.abs(dy)*1.35<.16+.46*k
      shade=grain*(key==='sf-granite'?33:12)+(chip?(k>.52?25:-46):0)
      const edge=clamp(1-Math.min(joint(u*2)/2,joint(v*2)/2)/.006)
      shade-=36*edge;h+=grain*.07-edge*.28;r+=edge*.28+grain*.1
    }else if(key==='sf-cast-concrete'){
      const cloud=4*Math.sin(TAU*(u+v)) + 3*Math.sin(TAU*(v*3-u*2))
      const tie=clamp(1-Math.hypot(joint(u*2+.5),joint(v*2+.5))/.029)
      const air=grain>.482?1:0
      shade=grain*15+cloud-35*tie-14*air;h+=grain*.08-.40*tie-.1*air
    }else if(key==='sf-perforated-panel'){
      const row=Math.floor(u*16),px=joint(u*16+.5),py=joint(v*16+(row%2)*.5+.5)
      const hole=clamp((.223-Math.hypot(px,py))*18)
      shade=grain*3-95*hole;h-=.45*hole;r+=.23*hole
    }else if(key==='sf-ribbed-metal'||key==='sf-roof-sheet'){
      const roof=key==='sf-roof-sheet',wave=(1-Math.cos(TAU*u*(roof?8:16)))*.5
      const rib=roof?wave:Math.min(1,wave*2)
      const seam=roof?clamp(1-joint(v+.5)/.012):0
      shade=grain*(roof?10:3)-15*(1-rib)-10*seam
      h=.17+.67*rib+.1*seam;r+=grain*.07
    }else if(key==='sf-ginza-facet'){
      // Soft cross-brushed/vibration-finish silver. Radial/square/triangular
      // sheets are location-dependent and must come from the profile's geometry.
      const brush=Math.sin(TAU*(u*23+v*17+Math.sin(TAU*v*3)*.85))
      shade=brush*4+grain*6;h+=brush*.08;r+=brush*.07+grain*.05
    }else{
      const scratch=(hash(x,0,3)-.5)*8+grain*4
      shade=scratch;r+=scratch*.008;h+=scratch*.01
    }
    const p=(x+y*size)*4
    for(let i=0;i<3;i++)albedo[p+i]=byte(rgb[i]+shade)
    albedo[p+3]=255
    // THREE expects bump in red, linear roughness in green. Reuse one sampler.
    packed[p]=byte(255*h);packed[p+1]=byte(255*r);packed[p+2]=0;packed[p+3]=255
  }
  return {size,albedo,packed}
}
export function createStationSurface(key:StationSurfaceKey,keep:(map:T.DataTexture)=>T.DataTexture){
  const {size,albedo,packed}=stationSurfacePixels(key)
  const tex=(bytes:Uint8Array<ArrayBufferLike>,color:boolean)=>{
    const t=new T.DataTexture(bytes,size,size,T.RGBAFormat)
    t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter
    t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8
    t.needsUpdate=true
    return keep(t)
  }
  const detail=tex(packed,false),f=stationFinishes[key]
  return new T.MeshStandardMaterial({map:tex(albedo,true),roughness:1,roughnessMap:detail,
    metalness:f.metal,bumpMap:detail,bumpScale:f.relief})
}
