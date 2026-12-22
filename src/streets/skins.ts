// Original repeatable drawings. No facade photograph or third-party artwork.
// One texture-array sample per pixel; layer selection is batched per vertex,
// so these motifs don't split a street cell into one draw call per building.
import * as T from 'three'
import type {LightMode} from '../scene/materials.ts'
// Motifs are drawn on a 128-unit sheet, rasterised `fine` times denser.
const unit=128, fine=3, size=unit*fine, layers=13
const wallBG=['#bbb5a9','#d5d0c3','#c1b5a6','#bbaba3','#657883','#b0b7b2']
const roofBG=['#536064','#5e5853','#92908b','#848780','#777e7e','#808e93']
function makeSheets(){
 const data=new Uint8Array(size*size*4*layers)
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 ctx.scale(fine,fine)
 for(let layer=0;layer<layers;layer++){
  const light=new Uint8Array(unit*unit)
  const box=(x:number,y:number,w:number,h:number,c:string,glow=0)=>{
   ctx.fillStyle=c;ctx.fillRect(x,y,w,h)
   for(let j=Math.max(0,y);j<Math.min(unit,y+h);j++)light.fill(glow,j*unit+Math.max(0,x),j*unit+Math.min(unit,x+w))
  }
  const pane=(x:number,y:number,w:number,h:number,glow=205)=>{
   box(x-2,y-2,w+4,h+5,'#637075');box(x,y,w,h,'#627c88',glow)
   // upper sash picks up sky, lower section reads as curtains, not one solid lit quad.
   for(let yy=0;yy<h;yy+=3){
    const a=1-yy/h;box(x,y+yy,w,Math.min(3,h-yy),'rgb('+Math.round(60+65*a)+','+Math.round(75+65*a)+','+Math.round(79+64*a)+')',Math.round(glow*(.55+.38*a)))
   }
   const shade=Math.floor(w*.29);box(x+2,y+3,shade,h-6,'#a7a6a0',Math.round(glow*.50))
   for(let i=1;i<shade;i+=4)box(x+2+i,y+3,1,h-6,'#878c89',Math.round(glow*.39))
   box(x+Math.floor(w*.54),y+h-10,Math.max(2,Math.floor(w*.23)),7,'#505e62',12)
   box(x,y,w,3,'#889ba3',glow);box(x+Math.floor(w/2),y,2,h,'#47535a')
   box(x-2,y+h+2,w+5,2,'#d2cbbe')
  }
  const utility=(x:number,y:number)=>{
   box(x+1,y+2,13,9,'#78776f');box(x,y,13,8,'#dedbcf')
   for(let n=0;n<4;n++)box(x+2+n*2,y+1,1,5,'#929892')
   box(x+10,y+2,2,3,'#b6b9aa');box(x+12,y+7,2,8,'#ada99c')
  }
  if(layer<6||layer===12){
   box(0,0,unit,unit,wallBG[layer===12?3:layer])
   switch(layer){
   case 0: // lapped board, asymmetric domestic windows and eave shadow
    for(let j=0;j<128;j+=9){box(0,j,128,1,'#a7a498');box(0,j+2,128,1,'#c6c3b7')}
    pane(15,32,36,58);pane(80,37,27,44);box(9,25,48,4,'#847b70');box(4,0,2,128,'#929389');utility(58,77);break
   case 1: // stucco, inset vestibule and sash/shutter
    pane(12,30,38,59);box(53,30,14,59,'#9c9991')
    for(let j=31;j<88;j+=4)box(53,j,14,1,'#696d6c')
    pane(89,38,22,40,140);box(0,119,128,6,'#a0988c');utility(81,94);box(6,23,51,3,'#9e9d92');break
   case 2: // recessed balcony, parapet, balcony dividers and steel rail
    box(2,17,124,85,'#665d57');pane(12,24,41,60);pane(76,24,39,60,145)
    box(0,87,128,30,'#a39b92');box(0,87,128,5,'#d1c9bc')
    for(let j=0;j<128;j+=8)box(j,72,2,16,'#8e9899')
    box(0,69,128,4,'#d0cec3');box(62,13,4,74,'#bcb2a7');box(0,117,128,6,'#645e58');utility(46,74);box(71,85,8,4,'#665b50');box(72,81,6,4,'#6c775d');break
   case 3: // small-scale masonry commercial upper floors
    for(let j=0;j<128;j+=9){box(0,j,128,1,'#a49688');for(let x=(j%2)*8;x<128;x+=16)box(x,j,1,8,'#a49688')}
    pane(9,30,48,61);pane(72,30,48,61,190);box(0,114,128,5,'#716e68');break
   case 4: // glass curtain wall with transoms and opaque spandrels
    for(let i=0;i<4;i++){box(i*32+2,7,29,86,i%3===0?'#758e99':'#607c8b',200)
     box(i*32+2,12,29,8,'#9caaab',90);box(i*32+2,94,29,29,'#536973')}
    box(0,62,128,3,'#4e6067');box(0,122,128,4,'#acb4b0');break
   case 5: // sheet siding with a tall continuous clerestory
    for(let x=0;x<128;x+=6){box(x,0,2,128,'#8a999c');box(x+2,0,1,128,'#d2d7ce')}
    for(let x=0;x<128;x+=32)pane(x+4,16,23,28,128)
    box(0,117,128,10,'#8c8a82');break
   case 12: // shop ground floor only: canopy and unlettered display bays
    box(4,46,78,76,'#566e76',190);box(85,47,36,80,'#4c5c60',115)
    for(let x=0;x<128;x+=32)box(x,50,3,70,'#8c9086')
    box(0,22,128,18,'#657c78');box(0,39,128,6,'#495e59');box(0,45,128,3,'#c0bda9');break
   }
  }else{
   const r=layer-6;box(0,0,128,128,roofBG[r])
   if(r===0||r===1||r===5){
    const w=r===1?16:r===5?8:13
    for(let x=0;x<128;x+=w){box(x,0,1,128,'#495459');box(x+1,0,1,128,'#7a8281')}
    if(r===1)for(let y=0;y<128;y+=11)box(0,y,128,2,'#434c51')
   }else{
    box(0,0,2,128,'#7b7d78');box(0,0,128,2,'#7b7d78')
    box(27,36,32,23,'#747c7c');box(27,36,32,3,'#a9aeab')
    for(let y=42;y<55;y+=3)box(31,y,22,1,'#515e60')
   }
  }
  const pix=ctx.getImageData(0,0,size,size).data
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const j=(size-1-y)*size+x,k=(layer*size*size+y*size+x)*4
   const hash=Math.imul(x+367*y+8461*layer,73129)^(Math.imul(y+463*x,1031)>>>3)
   const ux=x/fine,uy=y/fine,n=((hash&15)-7)*.62+1.35*Math.cos((ux+layer*8)*Math.PI/32)*Math.sin(uy*Math.PI/64)
   for(let c=0;c<3;c++)data[k+c]=Math.max(0,Math.min(255,pix[j*4+c]+n));data[k+3]=light[Math.floor((size-1-y)/fine)*unit+Math.floor(ux)]
  }
 }
 const tex=new T.DataArrayTexture(data,size,size,layers)
 tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=8;tex.needsUpdate=true
 return tex
}
export class StreetSkins{
 private atlas?:T.DataArrayTexture;private mat?:T.MeshStandardMaterial
 private glow={value:0}
 material(mode:LightMode){
  this.glow.value=mode==='night'?1:mode==='dusk'?.32:0
  if(this.mat)return this.mat
  const atlas=this.atlas=makeSheets(),glow=this.glow
  const m=this.mat=new T.MeshStandardMaterial({roughness:.83,side:T.DoubleSide})
  m.name='Original street skins';m.customProgramCacheKey=()=> 'street-skin-1'
  m.onBeforeCompile=s=>{
   s.uniforms.streetAtlas={value:atlas};s.uniforms.streetGlow=glow
   s.vertexShader='attribute float skinKey; attribute vec4 skinPaint; flat varying vec4 sourcePaint; varying vec2 skinUv; flat varying float skinId;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nskinUv=uv;skinId=skinKey;sourcePaint=skinPaint;')
   s.fragmentShader='uniform highp sampler2DArray streetAtlas; uniform float streetGlow; flat varying vec4 sourcePaint; varying vec2 skinUv; flat varying float skinId;\n'+s.fragmentShader.replace('#include <map_fragment>',`
    float variant=floor(skinId/16.);float motif=mod(skinId,16.);
    bool shop=motif==3.&&skinUv.y>=0.&&skinUv.y<1.;
    vec4 skin=texture(streetAtlas,vec3(skinUv+vec2(variant*.25,0.),shop?12.:motif));
    if(motif<6.&&skinUv.y<0.)skin=vec4(.28,.27,.245,0.);
    vec3 paint=variant<.5?vec3(.81,.92,1.01):variant<1.5?vec3(1.03,.98,.88):variant<2.5?vec3(.68,.75,.73):vec3(.97,.81,.72);
    if(motif>=6.)paint=variant<.5?vec3(.83,.89,.98):variant<1.5?vec3(.92,.88,.79):variant<2.5?vec3(.67,.72,.73):vec3(.94,.70,.60);
    vec3 body=skin.rgb*paint;
    // Mapped colour applies to the wall finish, never to glazing, lights or roof.
    if(motif<6.&&sourcePaint.a>.5)
      body=mix(body,(.13+.85*sourcePaint.rgb)*(.40+dot(skin.rgb,vec3(.25,.60,.15))),.73*(1.-skin.a));
    diffuseColor.rgb*=body;
   `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.42,skin.a);').replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec2 room=floor(skinUv*vec2(2.,1.))+vec2(variant*5.,motif*19.);
    float occupied=fract(sin(dot(room,vec2(34.1,19.3)))*2917.7);
    totalEmissiveRadiance+=skin.a*streetGlow*step(.45,occupied)*(.34+.55*occupied)*mix(vec3(1.,.65,.30),vec3(.71,.83,.95),step(.82,occupied));
   `)
  }
  return m
 }
 dispose(){this.mat?.dispose();this.atlas?.dispose()}
}
