import * as T from 'three'
/** Wayfinding boards and wall notices for the public walks (free passages, the Shinjuku west works).
 *
 * Every text face is its own single-sided plane (FrontSide), so it never shows mirrored from behind;
 * a board read from both sides is two planes back to back, each with its own words and arrows.
 * Planes and boxes go straight into the scene (not a group), so the walk clearance audit
 * (scripts/stations/clearance-lib.mjs viewBoxes) sees them. Each text plane records in userData the
 * height in metres of its main line (`textHeight`) and its words, for the legibility tests. */
export type BoardStyle='jr-exit'|'jr-gate'|'shinkansen'|'works'|'detour'|'notice'
const palette:Record<BoardStyle,{bg:string;bar:string;ja:string;en:string}>={
 // JR East station signs: yellow exit signs with black text, black line / gate signs with white text.
 'jr-exit':{bg:'#f3c300',bar:'#1b1b1b',ja:'#111111',en:'#2a2a2a'},
 'jr-gate':{bg:'#1d2124',bar:'#3a9a4a',ja:'#ffffff',en:'#d6d9db'},
 'shinkansen':{bg:'#1d2124',bar:'#ed6d00',ja:'#ffffff',en:'#d6d9db'},
 // Works notices: red on white with a yellow-black edge; the temporary-route boards blue on white.
 'works':{bg:'#ffffff',bar:'#f2c200',ja:'#c8161d',en:'#222222'},
 'detour':{bg:'#ffffff',bar:'#1d4f9c',ja:'#123f8c',en:'#22303f'},
 'notice':{bg:'#fbfbf7',bar:'#2b6a3f',ja:'#1c1c1c',en:'#3a3a3a'}}
export interface Face{ja:string;en:string;sub?:string}
export interface BoardSpec{x:number;y:number;z:number;yaw:number;width:number;style:BoardStyle;front:Face;back?:Face;hang?:number;name?:string}
/** Canvas proportions: 1024 × 256 px; the Japanese line is drawn at 112 px (44 % of the height). */
export const CANVAS={w:1024,h:256,ja:112,en:46,sub:40}
export const boardHeight=(width:number)=>width*CANVAS.h/CANVAS.w
/** Height in metres of the main (Japanese) line on a board of this width. */
export const mainTextHeight=(width:number)=>boardHeight(width)*CANVAS.ja/CANVAS.h
export class Boards{
 readonly meshes:T.Object3D[]=[]
 private textures:T.Texture[]=[];private mats:T.Material[]=[];private geos:T.BufferGeometry[]=[];private unit=new T.BoxGeometry()
 private solid=new Map<number,T.MeshStandardMaterial>()
 readonly scene:T.Scene
 constructor(scene:T.Scene){this.scene=scene;this.geos.push(this.unit)}
 private texture(style:BoardStyle,f:Face){
  const p=palette[style],c=document.createElement('canvas');c.width=CANVAS.w;c.height=CANVAS.h
  const t=c.getContext('2d')!
  t.fillStyle=p.bg;t.fillRect(0,0,CANVAS.w,CANVAS.h)
  if(style==='works'){for(let i=-1;i<CANVAS.w/32+1;i++){t.fillStyle=i%2?'#f2c200':'#1b1b1b';t.beginPath();t.moveTo(i*32,0);t.lineTo(i*32+32,0);t.lineTo(i*32+16,14);t.lineTo(i*32-16,14);t.fill();t.beginPath();t.moveTo(i*32,CANVAS.h);t.lineTo(i*32+32,CANVAS.h);t.lineTo(i*32+16,CANVAS.h-14);t.lineTo(i*32-16,CANVAS.h-14);t.fill()}}
  else{t.fillStyle=p.bar;t.fillRect(0,0,CANVAS.w,12)}
  t.textBaseline='middle';t.fillStyle=p.ja;t.font=`bold ${CANVAS.ja}px "Noto Sans JP Variable",sans-serif`
  t.fillText(f.ja,30,98,CANVAS.w-60)
  t.fillStyle=p.en;t.font=`${CANVAS.en}px "Inter Variable",sans-serif`;t.fillText(f.en,32,f.sub?184:196,CANVAS.w-64)
  if(f.sub){t.font=`${CANVAS.sub}px "Noto Sans JP Variable",sans-serif`;t.fillText(f.sub,32,228,CANVAS.w-64)}
  const tex=new T.CanvasTexture(c as HTMLCanvasElement);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;this.textures.push(tex);return tex
 }
 private batches=new Map<number,T.Matrix4[]>();private dummy=new T.Object3D()
 /** A solid box, batched by colour into one InstancedMesh per colour at finish(). */
 box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0){
  const o=this.dummy;o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,yaw,0);o.updateMatrix()
  let b=this.batches.get(color);if(!b)this.batches.set(color,b=[]);b.push(o.matrix.clone())
 }
 finish(){
  for(const [color,ms] of this.batches){
   let m=this.solid.get(color);if(!m){m=new T.MeshStandardMaterial({color,roughness:.62});this.solid.set(color,m);this.mats.push(m)}
   const o=new T.InstancedMesh(this.unit,m,ms.length);ms.forEach((q,i)=>o.setMatrixAt(i,q));o.computeBoundingSphere();this.scene.add(o);this.meshes.push(o)
  }
  this.batches.clear();return this
 }
 /** One readable face: a FrontSide plane whose front (+z of the plane) points along `yaw`. */
 face(x:number,y:number,z:number,yaw:number,width:number,style:BoardStyle,f:Face,name='sign'){
  const h=boardHeight(width),g=new T.PlaneGeometry(width,h),m=new T.MeshBasicMaterial({map:this.texture(style,f),side:T.FrontSide})
  this.geos.push(g);this.mats.push(m)
  const o=new T.Mesh(g,m);o.rotation.y=yaw;o.position.set(x,y,z);o.name=name
  o.userData={ja:f.ja,en:f.en,style,textHeight:mainTextHeight(width)}
  this.scene.add(o);this.meshes.push(o);return o
 }
 /** A board: two faces back to back (or one face on a backing plate against a wall), framed,
  * hung on two rods from the ceiling at `hang` when given. */
 board(s:BoardSpec){
  const h=boardHeight(s.width),sx=Math.sin(s.yaw),sz=Math.cos(s.yaw)
  this.box(0x30363a,s.x,s.y,s.z,s.width+.06,h+.06,.03,s.yaw)
  const out=[this.face(s.x+sx*.017,s.y,s.z+sz*.017,s.yaw,s.width,s.style,s.front,s.name)]
  if(s.back)out.push(this.face(s.x-sx*.017,s.y,s.z-sz*.017,s.yaw+Math.PI,s.width,s.style,s.back,s.name))
  if(s.hang!==undefined)for(const k of [-.38,.38]){
   const px=s.x+Math.cos(s.yaw)*k*s.width,pz=s.z-Math.sin(s.yaw)*k*s.width,top=s.hang,bot=s.y+h/2
   this.box(0x7b8084,px,(top+bot)/2,pz,.03,top-bot,.03)
  }
  return out
 }
 dispose(){for(const o of this.meshes)this.scene.remove(o);for(const t of this.textures)t.dispose();for(const m of this.mats)m.dispose();for(const g of this.geos)g.dispose();for(const o of this.meshes)if((o as T.InstancedMesh).isInstancedMesh)(o as T.InstancedMesh).dispose()}
}
/** Generated station advertising (public/art/posters.png, 2 × 2 atlas, the same art the platform
 * walls use), one quarter per light box. The atlas is loaded once per scene and every quarter is a
 * clone sharing its image (one upload). In a headless test there is no image loader: the box then
 * keeps a drawn placeholder texture, never an untextured blank. */
export function posterAtlas(keep:(t:T.Texture)=>void){
 let base:T.Texture|undefined
 return (n:number)=>{
  if(typeof window!=='undefined'&&typeof Image!=='undefined'){
   if(!base){base=new T.TextureLoader().load('/art/posters.png');base.colorSpace=T.SRGBColorSpace;base.anisotropy=8;keep(base)}
   const t=base.clone();t.offset.set(n%2*.5+.002,(n%4<2?.5:0)+.002);t.repeat.set(.496,.496);keep(t);return t
  }
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d')!
  g.fillStyle=['#1f6fd0','#e7e1cf','#f2f2f2','#14234f'][n%4];g.fillRect(0,0,64,64)
  const t=new T.CanvasTexture(c as HTMLCanvasElement);keep(t);return t
 }
}
