import * as T from 'three'

/** The game's only dusk panorama (qwantani_dusk_1_puresky) is a bright blue-hour sky: measured from the
 * file, its cosine-weighted mean radiance is about 0.99/1.21/1.68 (RGB) against 0.97/0.98/1.00 for the
 * daytime sky (kloofendal_38d), and its horizon band twice the day's. Lit by it, a street at 夕方 came out
 * brighter and bluer than at noon (browser QA, busta-2f: day ≈102/102/97, dusk ≈118/119/124). This grades
 * it into a dusk once, per elevation: an orange glow low on the horizon, a dimmer violet band above it, a
 * deep blue zenith and a dark ground. The grade is a multiplier on the panorama's own radiance, so its
 * clouds and gradients stay; only colour and level change. */
const stops:readonly [number,readonly [number,number,number]][]=[
  // [elevation in radians, RGB multiplier]
  [-.12,[.40,.30,.24]],
  [-.02,[.62,.40,.24]],
  [.04,[.80,.45,.22]],
  [.16,[.62,.36,.26]],
  [.40,[.38,.28,.30]],
  [.95,[.22,.22,.32]],
]
/** The multiplier the dusk grade applies at an elevation (radians above the horizon). */
export function duskTint(elevation:number):[number,number,number]{
  if(elevation<=stops[0][0])return [...stops[0][1]]
  for(let i=1;i<stops.length;i++){
    const [e1,c1]=stops[i];if(elevation>e1)continue
    const [e0,c0]=stops[i-1],t=T.MathUtils.smoothstep(elevation,e0,e1)
    return [0,1,2].map(k=>c0[k]+(c1[k]-c0[k])*t) as [number,number,number]
  }
  return [...stops[stops.length-1][1]]
}
let half:Float32Array|undefined
/** A graded copy of an equirectangular panorama (half or full float, RGBA); the source is left as it is.
 * Anything without pixel data (a plain texture in tests) is returned unchanged. */
export function gradeDusk(source:T.Texture):T.Texture{
  const img=source.image as {data?:ArrayLike<number>;width?:number;height?:number}|undefined
  if(!img?.data||!img.width||!img.height)return source
  const {width:w,height:h}=img,src=img.data,fromHalf=src instanceof Uint16Array
  const step=src.length/(w*h)
  if(fromHalf&&!half){half=new Float32Array(65536);for(let i=0;i<65536;i++)half[i]=T.DataUtils.fromHalfFloat(i)}
  const out=fromHalf?new Uint16Array(src.length):new Float32Array(src.length)
  for(let y=0;y<h;y++){
    // An HDR file stores the zenith row first and HDRLoader marks it flipY, so the upload puts row 0 at the
    // top of the sphere; a texture without flipY has row 0 at the bottom (nadir).
    const top=source.flipY?y:(h-1-y),el=Math.PI/2-(top+.5)/h*Math.PI,[r,g,b]=duskTint(el)
    for(let x=0;x<w;x++){
      const i=(y*w+x)*step
      if(fromHalf){
        out[i]=T.DataUtils.toHalfFloat(half![src[i]]*r);out[i+1]=T.DataUtils.toHalfFloat(half![src[i+1]]*g);out[i+2]=T.DataUtils.toHalfFloat(half![src[i+2]]*b)
        if(step>3)out[i+3]=src[i+3]
      }else{out[i]=src[i]*r;out[i+1]=src[i+1]*g;out[i+2]=src[i+2]*b;if(step>3)out[i+3]=src[i+3]}
    }
  }
  const t=new T.DataTexture(out,w,h,source.format as T.PixelFormat,source.type)
  t.mapping=source.mapping;t.colorSpace=source.colorSpace;t.flipY=source.flipY
  t.wrapS=source.wrapS;t.wrapT=source.wrapT;t.magFilter=source.magFilter;t.minFilter=source.minFilter;t.generateMipmaps=source.generateMipmaps
  t.needsUpdate=true
  return t
}
