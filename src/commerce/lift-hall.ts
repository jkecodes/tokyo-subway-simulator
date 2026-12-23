import * as T from 'three'
/** Lift hall fittings (p56, issue #15: QA could not tell where the 品川 高輪口 lift door was): the canvas art for a
 * lift's door leaves and frame (hairline-finished metal), its hall position indicator (floor numeral and up / down
 * lamps) and its hall call button plate. Original drawings in the common Japanese manner, not a copy of any maker's
 * fitting; each venue passes its own finish (colours, lamp colour), so one station's lift does not look like another's.
 * Everything is a schematic choice: no survey of the real lifts' fittings. */
export type LiftFinish={
 /** Door leaves: hairline metal base and the dark line at each leaf edge (the gap to the jamb and to the other leaf). */
 leaf:string;leafEdge:string
 /** The frame (jambs and head) round the door. */
 frame:string;frameEdge:string
 /** The indicator's face, its lit lamps and numeral, an unlit lamp. */
 indicator:string;lamp:string;lampOff:string
 /** The call button plate, the buttons and the ring round each. */
 plate:string;button:string;ring:string
}
const hasCanvas=()=>typeof document!=='undefined'
function canvas(w:number,h:number){const c=document.createElement('canvas');c.width=w;c.height=h;return {c,p:c.getContext('2d')!}}
function tex(c:unknown){const t=new T.CanvasTexture(c as HTMLCanvasElement);t.colorSpace=T.SRGBColorSpace;return t}
/** A deterministic 0..1 sequence (no Math.random: the same lines every load). */
const noise=(i:number)=>{const s=Math.sin(i*12.9898+78.233)*43758.5453;return s-Math.floor(s)}
/** Vertical hairline finish (ヘアライン): fine lighter and darker vertical lines over `base`, `edge` lines `rim`
 * pixels wide down both sides. On a unit box it maps once per face, so each leaf shows its own edges. */
export function hairline(base:string,edge:string,rim=3):T.CanvasTexture|undefined{
 if(!hasCanvas())return undefined
 const W=128,H=256,{c,p}=canvas(W,H)
 p.fillStyle=base;p.fillRect(0,0,W,H)
 for(let x=0;x<W;x++){const n=noise(x);p.fillStyle=n>.5?`rgba(255,255,255,${(n-.5)*.22})`:`rgba(0,0,0,${(.5-n)*.16})`;p.fillRect(x,0,1,H)}
 p.fillStyle=edge;p.fillRect(0,0,rim,H);p.fillRect(W-rim,0,rim,H)
 return tex(c)
}
const tri=(p:CanvasRenderingContext2D,x:number,y:number,s:number,up:boolean)=>{p.beginPath()
 if(up){p.moveTo(x-s,y+s*.8);p.lineTo(x+s,y+s*.8);p.lineTo(x,y-s*.8)}else{p.moveTo(x-s,y-s*.8);p.lineTo(x+s,y-s*.8);p.lineTo(x,y+s*.8)}
 p.closePath();p.fill()}
/** The hall position indicator: the floor the car stands at (`floor`), ▲ left and ▼ right, each lit or not. */
export function indicator(f:LiftFinish,floor:string,up:boolean,down:boolean):T.CanvasTexture|undefined{
 if(!hasCanvas())return undefined
 const {c,p}=canvas(256,80)
 p.fillStyle=f.frameEdge;p.fillRect(0,0,256,80)
 p.fillStyle=f.indicator;p.fillRect(6,6,244,68)
 p.fillStyle=up?f.lamp:f.lampOff;tri(p,48,40,17,true)
 p.fillStyle=down?f.lamp:f.lampOff;tri(p,208,40,17,false)
 p.fillStyle=f.lamp;p.font='bold 56px sans-serif';p.textAlign='center';p.textBaseline='middle';p.fillText(floor,128,42,90)
 return tex(c)
}
/** The hall call plate: one round button per direction the car can go from here (▲ above ▼), braille dots beside. */
export function callPlate(f:LiftFinish,up:boolean,down:boolean):T.CanvasTexture|undefined{
 if(!hasCanvas())return undefined
 const {c,p}=canvas(64,192)
 p.fillStyle=f.plate;p.fillRect(0,0,64,192)
 p.fillStyle=f.frameEdge;p.fillRect(0,0,64,3);p.fillRect(0,189,64,3);p.fillRect(0,0,3,192);p.fillRect(61,0,3,192)
 const keys=[up&&'up',down&&'down'].filter(Boolean) as string[],y0=keys.length===1?96:66
 keys.forEach((k,i)=>{const y=y0+i*60
  p.fillStyle=f.ring;p.beginPath();p.arc(30,y,20,0,Math.PI*2);p.fill()
  p.fillStyle=f.button;p.beginPath();p.arc(30,y,15,0,Math.PI*2);p.fill()
  p.fillStyle=f.ring;tri(p,30,y,8,k==='up')
  p.fillStyle=f.frameEdge;for(const [dx,dy] of [[0,-6],[0,0],[5,-6]])p.fillRect(52+dx,y+dy,3,3)})
 return tex(c)
}
