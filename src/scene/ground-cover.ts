import * as T from 'three'
import type {Surfaces} from './materials.ts'

/** City ground along the open lines. The survey mesh carries heights only, so what covers it is
 * artistic: a patchwork of paved lots, asphalt and gravel yards with planted corners, and woodland
 * on the high or steep ground. No road or lot boundary here claims to be a mapped one. Grain comes
 * from the surface photographs the kit has loaded; drawn in scene metres, fading out with distance. */
export function groundCover(m:T.MeshStandardMaterial,kit:Surfaces){
  m.onBeforeCompile=s=>{
    const std=(k:string)=>kit.material(k) as T.MeshStandardMaterial
    Object.assign(s.uniforms,{gcFine:{value:std('bed').map},gcStone:{value:std('stone').map}})
    s.vertexShader='varying vec3 vCoverP;varying vec3 vCoverN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCoverP=position;vCoverN=normal;')
    s.fragmentShader=`varying vec3 vCoverP;varying vec3 vCoverN;uniform sampler2D gcFine,gcStone;float gcRough;
float gcHash(vec2 p){p=mod(p,2048.);p=fract(p*vec2(.1031,.1030)+.137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31+p.y*3.7);}
float gcNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gcHash(i),gcHash(i+vec2(1.,0.)),f.x),mix(gcHash(i+vec2(0.,1.)),gcHash(i+1.),f.x),f.y);}
vec3 gcPhoto(sampler2D t,vec2 p){return texture2D(t,p).rgb/max(textureLod(t,vec2(.5),12.).rgb,vec3(.02));}
void gcGround(inout vec3 col){
  // The survey mesh already darkens and greens its colour with height: read that back as "wooded".
  float wood=clamp((.115-col.r)/.047*2.2+smoothstep(.10,.30,1.-normalize(vCoverN).y),0.,1.);
  vec2 p=vCoverP.xz,q=mat2(.891,.454,-.454,.891)*p;
  // Lots of uneven size: rows about 21 m deep, each cut at its own pitch.
  float row=floor(q.y/21.),wide=16.+18.*gcHash(vec2(row,3.));
  vec2 lot=vec2(floor(q.x/wide+gcHash(vec2(row,9.))),row),in2=vec2(fract(q.x/wide+gcHash(vec2(row,9.)))*wide,fract(q.y/21.)*21.);
  float kind=gcHash(lot),tone=.82+.36*gcHash(lot+7.);
  float px=max(length(dFdx(p)),length(dFdy(p))),near=1.-smoothstep(.25,1.6,px);
  float edge=min(min(in2.x,wide-in2.x),min(in2.y,21.-in2.y)),kerb=(1.-smoothstep(.12,.12+max(px,.03),edge))*(1.-smoothstep(.5,3.,px));
  float n=gcNoise(p*.11)*.6+gcNoise(p*.43)*.4;
  vec3 fine=gcPhoto(gcFine,p*.41),stone=gcPhoto(gcStone,p*.55);
  float broad=.72+.56*n;
  vec3 concrete=vec3(.255,.250,.235)*mix(vec3(1.),fine,.6),asphalt=vec3(.092,.096,.100)*mix(vec3(1.),fine,.7),gravel=vec3(.235,.215,.185)*mix(vec3(1.),stone,.8);
  vec3 green=mix(vec3(.070,.105,.040),vec3(.125,.150,.062),gcNoise(p*1.7))*mix(vec3(1.),stone.ggg,.75);
  vec3 lotCol=kind<.40?concrete:kind<.72?asphalt:kind<.90?gravel:green;
  gcRough=kind<.72?.86:.97;
  float slab=kind<.40?(1.-smoothstep(.015,.015+max(px,.004),min(abs(fract(in2.x/3.)-.5)*-3.+1.5,abs(fract(in2.y/3.)-.5)*-3.+1.5)))*(1.-smoothstep(.05,.4,px)):0.;
  lotCol*=(1.-.35*slab)*tone;
  // Planted corners and weeds along the edges.
  float weeds=smoothstep(.60,.74,n+.22*(1.-smoothstep(0.,1.6,edge))-.10*step(kind,.72));
  lotCol=mix(lotCol,green,weeds*.85);
  lotCol=mix(lotCol,vec3(.30,.295,.28),kerb*.75);
  vec3 trees=mix(vec3(.030,.052,.020),vec3(.085,.110,.040),gcNoise(p*.32))*(.6+.8*gcNoise(p*1.9));
  col=mix(lotCol*broad,trees,wood);
  // Far away the lots merge into the average of the city floor.
  col=mix(col,mix(vec3(.150,.150,.138),vec3(.060,.082,.032),wood)*(.85+.3*n),smoothstep(1.2,7.,px));
}
`+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ngcGround(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>','float roughnessFactor=gcRough;')
  }
  m.customProgramCacheKey=()=>'ground-cover-1'
}
