import * as T from 'three'
import type {PassageFinish} from './passage-finishes.ts'

/** Metre-scaled surface shading for every walked scene (passages, stations areas, streets).
 *
 * One program replaces the flat colours and small tiled images: the joints of tiles, panels, slabs
 * and blocks are drawn analytically (so they stay sharp at the player's feet and fade out in the
 * distance), and the grain, relief and gloss come from the CC0 surface photographs the main scene
 * has already loaded. A photograph only modulates the material's own colour, about its own mean:
 * no colour of a scene moves. Which finish a face gets follows from the finish its builder named,
 * or, for plain coloured boxes, from the way the face points. */
export type Finish=PassageFinish|'auto'|'plain'
const order:Finish[]=['plain','floor-tile','wall-panel','wall-tile','ceiling-panel','stair','asphalt','paver','paving','facade','auto']
export const finishIndex=(f:Finish)=>order.indexOf(f)

export interface FinishMaps{grain:T.Texture;grainNormal:T.Texture;wall:T.Texture;wallNormal:T.Texture;stone:T.Texture;facades:T.Texture}
export interface FinishOptions{
  finish:Finish
  /** Metres that one unit of the geometry's own UV covers; 0 lays the finish in world metres. */
  uvMetres?:number
  outdoor:boolean
  /** Scene origin the shader measures from (large map coordinates lose millimetres in a shader). */
  origin:T.Vector3
  /** 0 by day … 1 at night: how many windows are lit. A uniform object is shared as is, so a venue can
   * change it while the scene is open (a new time of day in settings). */
  dark:number|{value:number}
  relief:boolean
  /** Daylight reaching the surface, where the scene's own lights do not follow the time of day. */
  dim?:number|{value:number}
}
const uniform=(v:number|{value:number})=>typeof v==='number'?{value:v}:v

const vertexHead=`
varying vec3 vFinP;varying vec3 vFinN;varying vec3 vFinV;
uniform vec3 finOrigin;
#ifdef FIN_UV
varying vec2 vFinUv;uniform float finUv;
#endif
#ifdef FIN_FACADE
attribute vec4 skin;varying vec4 vSkin;varying vec2 vFacade;
#endif
`
const vertexBody=`
#include <begin_vertex>
{
  vec4 finPos=vec4(transformed,1.);vec3 finNor=normal;
  #ifdef USE_INSTANCING
    finPos=instanceMatrix*finPos;
    mat3 im=mat3(instanceMatrix);
    finNor=im*(finNor/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
  #endif
  finPos=modelMatrix*finPos;
  mat3 mm=mat3(modelMatrix);
  vFinN=mm*(finNor/vec3(dot(mm[0],mm[0]),dot(mm[1],mm[1]),dot(mm[2],mm[2])));
  vFinV=cameraPosition-finPos.xyz;
  vFinP=finPos.xyz-finOrigin;
  #ifdef FIN_UV
    vFinUv=uv*finUv;
  #endif
  #ifdef FIN_FACADE
    vSkin=skin;vFacade=uv;
  #endif
}
`
const fragmentHead=`
varying vec3 vFinP;varying vec3 vFinN;varying vec3 vFinV;
uniform sampler2D finGrain,finGrainNor,finWall,finWallNor,finStone;
uniform int finKind;uniform float finOutdoor,finDark,finDim;
#ifdef FIN_UV
varying vec2 vFinUv;
#endif
#ifdef FIN_FACADE
varying vec4 vSkin;varying vec2 vFacade;uniform sampler2D finFacades;
#endif
vec3 finNormal;float finRelief;float finRough;float finMetal;vec3 finGlow;
float finHash(vec2 p){p=fract(p*vec2(.1031,.1030)+.137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.31+p.y*3.7);}
// Coverage of the joints of a grid of 'size' cells: antialiased, and thinning to its true share of the pixel far away.
float finJoint(vec2 p,vec2 size,float w,vec2 px){
  vec2 d=(.5-abs(fract(p/size)-.5))*size;
  vec2 a=(1.-smoothstep(vec2(w)-px*.5,vec2(w)+px,d))*min(vec2(1.),2.*w/max(px,vec2(1e-5)));
  a*=1.-smoothstep(size*.35,size*1.1,px);
  return max(a.x,a.y);
}
vec3 finPhoto(sampler2D t,vec2 p,vec2 dx,vec2 dy){
  return textureGrad(t,p,dx,dy).rgb/max(textureLod(t,vec2(.5),12.).rgb,vec3(.02));
}
float finMono(vec3 c){return dot(c,vec3(.3333));}
vec3 finSlope(sampler2D t,vec2 p,vec2 dx,vec2 dy){return textureGrad(t,p,dx,dy).xyz*2.-1.;}
void finSurface(inout vec3 col){
  vec3 dPx=dFdx(vFinP),dPy=dFdy(vFinP);
  vec3 n=normalize(vFinN);if(dot(n,vFinV)<0.)n=-n;
  bool level=abs(n.y)>.72,up=n.y>0.;
  // Tangent of a wall, snapped to 1/32 turn: a curved or slightly noisy wall keeps one continuous plane per facet.
  float ang=floor(atan(-n.z,n.x)*5.0929582+.5)/5.0929582;
  vec2 t=vec2(sin(ang),cos(ang));
  vec3 T3=level?vec3(1.,0.,0.):vec3(t.x,0.,t.y),B3=level?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec2 p=vec2(dot(vFinP,T3),dot(vFinP,B3)),dx=vec2(dot(dPx,T3),dot(dPx,B3)),dy=vec2(dot(dPy,T3),dot(dPy,B3));
  vec2 g=p,gx=dx,gy=dy;
  #ifdef FIN_UV
    g=vFinUv;gx=dFdx(vFinUv);gy=dFdy(vFinUv);
  #endif
  vec2 px=max(abs(gx),abs(gy));
  float lum=dot(col,vec3(.2126,.7152,.0722)),top=max(col.r,max(col.g,col.b)),sat=(top-min(col.r,min(col.g,col.b)))/max(top,.001);
  int kind=finKind;
  bool yellow=level&&up&&col.r>.45&&col.b<col.r*.35&&col.g>col.r*.4&&col.g<col.r*.95;
  if(kind==10){
    if(finOutdoor>.5)kind=level?(up?(lum<.12?6:8):5):(lum>.16&&sat<.45?5:0);
    else kind=lum<.16||sat>.55?0:level?(up?1:4):2;
    if(yellow)kind=0;
  }
  float rough=roughness;finMetal=metalness;finRelief=.35;finGlow=vec3(0.);
  float broad=finMono(finPhoto(finGrain,p*.071,dx*.071,dy*.071))*.55+finMono(finPhoto(finWall,p.yx*.043,dx.yx*.043,dy.yx*.043))*.45;
  vec3 grain=finPhoto(finGrain,g*.83,gx*.83,gy*.83);
  float fine=finMono(grain);
  vec3 slope=finSlope(finGrainNor,g*.83,gx*.83,gy*.83);
  if(kind==1){ // polished stone tiles, 600 mm
    vec2 cell=floor(g/.6);float tone=finHash(cell),j=finJoint(g,vec2(.6),.0022,px);
    float speck=finMono(finPhoto(finGrain,g*1.9+tone*7.,gx*1.9,gy*1.9));
    col*=mix(1.,speck,.42)*(.86+.16*tone)*mix(1.,broad,.45);
    col=mix(col,col*.34,j);rough=mix(.27+.12*tone+.16*(broad-.8),.85,j);finRelief=.10;
  }else if(kind==2){ // enamel panels, 1.2 × 0.8 m, with a shadow gap
    vec2 size=vec2(1.2,.8),cell=floor(g/size);float tone=finHash(cell+3.),j=finJoint(g,size,.0038,px);
    vec2 e=fract(g/size);
    col*=(.965+.05*tone)*mix(1.,broad,.30)*(.97+.05*e.y)*mix(1.,fine,.07);
    col=mix(col,col*.36,j);rough=mix(.36+.08*tone,.8,j);finRelief=.05;
  }else if(kind==3){ // glazed wall tiles, 200 × 100 mm, stack bond
    vec2 size=vec2(.2,.1),cell=floor(g/size);float tone=finHash(cell+11.),j=finJoint(g,size,.0021,px);
    col*=(.94+.10*tone)*mix(1.,broad,.32);col=mix(col,col*.55,j);rough=mix(.17+.12*tone,.8,j);
    vec2 e=fract(g/size)-.5;float near=1.-smoothstep(.01,.05,max(px.x,px.y));
    slope=normalize(vec3(sign(e)*smoothstep(vec2(.40),vec2(.5),abs(e))*.7*near+(vec2(finHash(cell),finHash(cell+5.))-.5)*.05*near,1.));finRelief=1.;
  }else if(kind==4){ // metal ceiling panels, 600 mm, with fine perforation
    float j=finJoint(g,vec2(.6),.005,px),near=1.-smoothstep(.002,.007,max(px.x,px.y));
    vec2 h=fract(g/.02)-.5;float hole=(1.-smoothstep(.16,.24,length(h)))*near;
    col*=mix(1.,broad,.22)*(.98+.04*finHash(floor(g/.6)))*(1.-.42*hole-.034*(1.-near));
    col=mix(col,col*.38,j);rough=.58;finRelief=.04;
  }else if(kind==5){ // fair-faced concrete
    vec3 c=finPhoto(finWall,g*.42,gx*.42,gy*.42);
    col*=mix(vec3(1.),c,.72)*mix(1.,fine,.22)*mix(1.,broad,.45);
    slope=finSlope(finWallNor,g*.42,gx*.42,gy*.42);rough=.82;finRelief=.55;
    if(!level)col*=mix(1.,.80,smoothstep(.55,1.,finMono(finPhoto(finWall,vec2(p.x*.9,p.y*.035),vec2(dx.x*.9,dx.y*.035),vec2(dy.x*.9,dy.y*.035))))*.5);
  }else if(kind==6){ // asphalt: open aggregate, worn and patched
    vec3 s=finPhoto(finStone,g*1.35,gx*1.35,gy*1.35);
    col*=mix(1.,finMono(s),.55)*mix(1.,broad,.75)*mix(1.,fine,.25);
    rough=.88;finRelief=.75;slope=finSlope(finGrainNor,g*2.1,gx*2.1,gy*2.1);
  }else if(kind==7){ // interlocking blocks, 200 × 100 mm, running bond
    vec2 size=vec2(.2,.1),q=g;float row=floor(q.y/size.y);q.x+=mod(row,2.)*.1;
    vec2 cell=floor(q/size);float tone=finHash(cell+17.),j=finJoint(q,size,.0032,px);
    col*=mix(.80+.36*tone,1.,smoothstep(.05,.16,max(px.x,px.y)))*mix(1.,fine,.5)*mix(1.,broad,.6);
    col=mix(col,col*.42,j);rough=.84;finRelief=.5;
  }else if(kind==8){ // concrete paving flags, 600 × 300 mm
    vec2 size=vec2(.6,.3),q=g;float row=floor(q.y/size.y);q.x+=mod(row,2.)*.3;
    float tone=finHash(floor(q/size)+29.),j=finJoint(q,size,.0036,px);
    col*=(.90+.17*tone)*mix(1.,fine,.45)*mix(1.,broad,.7);
    col=mix(col,col*.45,j);rough=.82;finRelief=.5;
  }else{ // painted or bare small parts
    col*=mix(1.,fine,.16)*mix(1.,broad,.2);finRelief=.10;
  }
  if(yellow){ // tactile paving: 5 × 5 domes on a 300 mm block
    vec2 e=fract(g/.06)-.5;float r=length(e),near=1.-smoothstep(.006,.022,max(px.x,px.y)),dome=1.-smoothstep(.27,.36,r);
    col*=mix(.93,mix(.80,1.12,dome),near)*(1.-.4*finJoint(g,vec2(.3),.002,px));
    slope=normalize(vec3(e/max(r,.001)*smoothstep(.16,.30,r)*dome*near*1.5,1.));finRelief=1.;rough=.55;
  }
  #ifdef FIN_FACADE
  if(!level){
    // skin = style, seed, metres above the footing, top of the wall; uv = bays along the wall, storeys above the shop front.
    int style=int(vSkin.x+.5);float seed=vSkin.y,y=vSkin.z,h=vSkin.w,u=vFacade.x,v=vFacade.y;
    vec2 ux=dFdx(vFacade),uy=dFdy(vFacade);
    float parapet=h<6.7?1.:smoothstep(h-.92,h-.88,y),ground=1.-smoothstep(3.88,3.94,y);
    vec2 cellPos=vec2(style==1||style==3?1.:0.,style>1?1.:0.);
    float y0=style==0?38.:style==1?38.:style==2?10.:5.,span=style==0?540.:style==1?549.:style==2?537.:508.;
    vec2 k=vec2(621./1254.,span/1254.);
    vec2 at=vec2((cellPos.x*627.+3.+fract(u)*621.)/1254.,1.-(cellPos.y*627.+y0+(1.-fract(v))*span)/1254.);
    vec3 photo=textureGrad(finFacades,at,ux*k,uy*k).rgb;
    float light=dot(photo,vec3(.3333));
    vec3 tint=mix(vec3(1.),col/max(top,.05),style==3?.25:.55)*(.86+.26*finHash(vec2(seed*91.,3.)));
    float glass=style==3?.85:(1.-smoothstep(.10,.24,light))*step(photo.r,photo.b*1.12);
    vec3 plain=col*mix(vec3(1.),finPhoto(finWall,p*.42,dx*.42,dy*.42),.7);
    vec3 wall=photo*tint;
    // Windows in use: one decision per pane group and storey.
    vec2 bay=vec2(floor(u*(style==3?5.:style==2?4.:2.)),floor(v*(style==3?4.:3.)));
    float lit=step(1.-.46*finDark,finHash(bay+floor(seed*53.)));
    finGlow=glass*lit*finDark*mix(vec3(1.,.72,.42),vec3(.80,.92,1.),step(.6,finHash(bay+9.)))*(.35+light*1.5);
    col=mix(wall,plain,parapet);finGlow*=1.-parapet;
    float r=mix(mix(.80,.12,glass),.85,parapet);
    // Shop fronts: fascia, glazing with a lit interior, doors and a few rolled shutters.
    float su=u*(style==3?4.:2.)+floor(seed*7.),shop=floor(su),f=fract(su),rnd=finHash(vec2(shop,seed*31.));
    float ax=max(abs(dFdx(su)),abs(dFdy(su))),ay=max(abs(dPx.y),abs(dPy.y));
    float pier=1.-smoothstep(.035-ax,.035+ax,min(f,1.-f));
    float fascia=smoothstep(2.86-ay,2.86+ay,y)*(1.-smoothstep(3.52-ay,3.52+ay,y));
    float pane=smoothstep(.34-ay,.34+ay,y)*(1.-smoothstep(2.78-ay,2.78+ay,y))*(1.-pier);
    float mull=1.-smoothstep(.006,.006+ax*4.,abs(fract(f*4.)-.5)*-1.+.5);
    vec3 hue=.5+.5*cos(6.2832*(rnd+vec3(0.,.33,.67)));
    vec3 sign=mix(vec3(.62,.60,.56),mix(mix(vec3(.30),hue*.5,.55),mix(vec3(.045,.055,.075),vec3(.55,.53,.49),step(.75,rnd)),step(.38,finHash(vec2(shop,7.)))),.85);
    float open=step(rnd,.76);
    // Behind the glass: a dim room, its ceiling lights, and goods on shelves as soft uneven tones.
    float dim=1.-smoothstep(.04,.16,max(ax*4.,ay)),row=floor(y*2.2);
    float goods=smoothstep(.12,.3,fract(y*2.2))*(.55+.45*sin(f*(17.+9.*finHash(vec2(shop,row)))+row*2.1))*(1.-smoothstep(1.5,1.9,y));
    vec3 room=mix(vec3(.50,.38,.24),vec3(.34,.38,.41),step(.5,finHash(vec2(shop,3.))))*(.08+.20*smoothstep(.2,2.6,y)+.22*goods*dim+.75*smoothstep(2.35,2.55,y)*(1.-smoothstep(2.6,2.72,y))*step(.35,fract(f*3.)));
    vec3 shutter=vec3(.40,.41,.40)*(.82+.18*sin(y*62.)*(1.-smoothstep(.01,.05,ay)))*mix(1.,broad,.6);
    vec3 frontCol=mix(plain*.92,mix(shutter,mix(room,vec3(.09),mull*.85),open),pane);
    frontCol=mix(frontCol,sign,fascia*(1.-pier*.6));
    col=mix(col,frontCol,ground);
    r=mix(r,mix(.75,mix(.6,.09,open),pane),ground);
    finGlow=mix(finGlow,(pane*open*(1.-mull)*room*(.35+1.7*finDark)+fascia*(1.-pier)*sign*(.05+1.3*finDark)),ground);
    rough=r;finRelief=mix(.12,.4,parapet);if(ground>.5)finRelief=.1;
    // Rain streaks under the parapet, dust at the pavement.
    col*=mix(1.,.80,(1.-smoothstep(0.,.5,y))*.8)*mix(1.,broad,.35);
  }else{kind=5;}
  #endif
  col*=finDim;
  finRough=clamp(rough,.06,1.);
  vec3 N=n;
  finNormal=normalize(N+(T3*slope.x+B3*slope.y)*finRelief);
}
`
export function applyFinish(m:T.MeshStandardMaterial,maps:FinishMaps,o:FinishOptions){
  const before=Object.hasOwn(m,'onBeforeCompile')?m.onBeforeCompile:undefined
  const beforeKey=Object.hasOwn(m,'customProgramCacheKey')?m.customProgramCacheKey.bind(m):undefined
  const facade=o.finish==='facade',useUv=!!o.uvMetres&&!facade
  m.onBeforeCompile=(s,r)=>{
    before?.call(m,s,r)
    const defs=(useUv?'#define FIN_UV\n':'')+(facade?'#define FIN_FACADE\n':'')
    Object.assign(s.uniforms,{finGrain:{value:maps.grain},finGrainNor:{value:maps.grainNormal},finWall:{value:maps.wall},finWallNor:{value:maps.wallNormal},finStone:{value:maps.stone},
      finOrigin:{value:o.origin},finKind:{value:finishIndex(o.finish)},finOutdoor:{value:Number(o.outdoor)},finDark:uniform(o.dark),finDim:uniform(o.dim??1),finUv:{value:o.uvMetres??1},...(facade?{finFacades:{value:maps.facades}}:{})})
    s.vertexShader=defs+vertexHead+s.vertexShader.replace('#include <begin_vertex>',vertexBody)
    s.fragmentShader=defs+s.fragmentShader
      .replace('void main() {',fragmentHead+'\nvoid main() {')
      .replace('#include <color_fragment>','#include <color_fragment>\nfinSurface(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=finRough;')
      .replace('#include <normal_fragment_maps>',o.relief?'normal=normalize(mat3(viewMatrix)*finNormal);':'')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=finGlow;')
  }
  m.customProgramCacheKey=()=>'finish-1'+Number(useUv)+Number(facade)+Number(o.relief)+(beforeKey?.()??'')
  m.needsUpdate=true
}
