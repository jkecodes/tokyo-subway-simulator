import {arcade} from './ginza-arcade.ts'
import {Batch} from '../scene/geometry.ts'
import {canvasMap,font} from '../scene/materials.ts'
import {passageNodes,passages} from './passages.ts'
import {flight,passageLength,type Walker} from './walker.ts'

// Names identify public nodes in the game, NOT exact real sign wording, exit numbers or distances.
const en:Record<string,string>={
 'tokyo-marunouchi-central':'Tokyo / Marunouchi', 'tokyo-marunouchi-metro':'Tokyo / Metro','tokyo-keiyo':'Tokyo / Keiyo',
 'tokyo-yaesu':'Tokyo / Yaesu','otemachi-tozai':'Otemachi','nijubashi-7':'Nijubashimae',
 'yurakucho-d5':'Yurakucho / D5','yurakucho-unpaid':'Yurakucho','hibiya-unpaid':'Hibiya','ginza-unpaid':'Ginza',
 'higashi-ginza-unpaid':'Higashi-ginza','toranomon-unpaid':'Toranomon','toranomon-hills-unpaid':'Toranomon Hills',
 gyoko:'Gyoko Passage',oazo:'Marunouchi Oazo','forum-b1':'Tokyo International Forum','hibiya-arcade':'Tokyo Midtown Hibiya',
 'ginza6-b2':'GINZA SIX B2',yaechika:'Yaechika','midtown-yaesu':'Tokyo Midtown Yaesu',
}
function legend(b:Batch,id:string,arrow:'←'|'→'|'↑'|'↶'|'●',ja:string,label:string){
 const key='passage-way:'+id+':'+arrow
 if(!b.kit.has(key))b.kit.sign(key,canvasMap(640,168,(c,w,h)=>{
   c.fillStyle='#133940';c.fillRect(0,0,w,h);c.fillStyle='#8ee1d1';c.fillRect(0,0,102,h)
   c.fillStyle='#082b32';c.textAlign='center';c.textBaseline='middle';c.font='bold 76px sans-serif';c.fillText(arrow,50,84)
   c.textAlign='left';c.fillStyle='#fff'
   // Fit by changing font size, never by distorting glyphs. Two short rows stay readable in POV.
   for(const [str,y,preferred] of [[ja,55,53],[label,121,36]] as const){
     let px=preferred as number
     do {c.font='bold '+px+'px '+font;if(c.measureText(str).width<w-135)break;px-=1}while(px>16)
     c.fillText(str,118,y)
   }
 },true),1)
 b.ownSign(key);return key
}
function named(b:Batch,node:string,arrow:'←'|'→'|'↑'|'↶'|'●'){
 const p=passageNodes[node]
 return legend(b,node,arrow,p.station??p.label,en[node]??'Public passage')
}
/** Only the topology is verified. This modular cross-passage is an original schematic interior. */
export function drawPassage(b:Batch,w:Walker,trail:readonly string[]){
 if(w.arcadeRoute){drawArcade(b,w,trail);return}
 const d=w.top+flight.branch,x=w.stair.x,h=w.stair.floor+w.stair.rise+(w.stair.rise<0?0:.36)
 const first=1.24,last=first+(trail.length-1)*passageLength
 // Leave a viewing distance beyond the logical turnaround; controls still stop on the last node.
 const end=last+1.45,start=1.195,mid=x+(start+end)/2
 b.box('base',d,mid,h-.085,end-start,.17,2.46,0xaebcb9)
 b.box('base',d,mid,h+2.59,end-start,.12,2.50,0xf4f3e8)
 for(const side of [-1,1]){
   // Plain upper wall + contrasting low plinth, not a texture stretched over the whole passage.
   b.box('base',d+side*1.23,mid,h+1.29,end-start,2.58,.12,0xe2e8df)
   b.box('base',d+side*1.161,mid,h+.32,end-start,.64,.022,0x446367)
   b.box('light',d+side*1.152,mid,h+.68,end-start,.055,.022,0x69a89e)
   b.box('paint',d+side*.94,mid,h+.005,end-start,.01,.065,0x37605f)
 }
 for(let t=start+.9;t<end-.15;t+=2.9){
   b.box('strip',d,x+t,h+2.51,.15,.032,1.6,0xf0f2e2)
   b.box('base',d,x+t,h+.008,.032,.012,2.22,0x8d9c98)
 }
 const node=trail.at(-1)!
 const onward=passages.some(([a,z])=>(a===node&&!trail.includes(z))||(z===node&&!trail.includes(a)))
 for(let i=1;i<trail.length;i++){
   const a=first+(i-1)*passageLength,from=trail[i-1],to=trail[i]
   // Keep a series of small plaques readable even when the player enters by strafing and looks sideways.
   for(const side of [-1,1]){
     const ry=side>0?0:Math.PI,forward=side>0?'→':'←',back=side>0?'←':'→'
     for(let at=1.05;at<passageLength;at+=5.76){
       b.face(named(b,to,forward),d+side*1.145,x+a+at,h+1.55,1.64,.43,ry)
       b.face(named(b,from,back),d+side*1.145,x+a+at,h+1.17,1.20,.315,ry)
     }
   }
   // Transverse hanging blades give perspective at normal eye height in each walking direction.
   for(const at of [4.7,13.7]){
     const t=x+a+at
     b.box('base',d,t,h+2.23,.075,.40,1.59,0x173a3f)
     b.face(named(b,to,'↑'),d,t-.041,h+2.23,1.57,.38,-Math.PI/2)
     b.face(named(b,from,'↑'),d,t+.041,h+2.23,1.57,.38,Math.PI/2)
   }
 }
 b.box('base',d,x+end,h+1.28,.12,2.56,2.45,0x4c6f70)
 b.face(named(b,node,onward?'●':'↶'),d,x+end-.068,h+1.60,1.66,.44,-Math.PI/2)
}

/** A continuous open lobby, a turn alongside the concourse, and a high-lit public gallery.
 * Keep centreline and walls tied to the same limits as the player, never a backdrop behind a sign. */
function drawArcade(b:Batch,w:Walker,trail:readonly string[]){
 const a=arcade,D=w.top+flight.branch,X=w.stair.x,H=w.stair.floor+w.stair.rise+.36
 const limit=(trail.length-1)*passageLength,end=limit+1.3,roof=3.22
 const box=(mat:string,x:number,z:number,y:number,width:number,length:number,height:number,color:number)=>
   b.box(mat,D+z,X+x,H+y,width,height,length,color)
 const slab=(x0:number,x1:number,z0:number,z1:number)=>{
   box('base',(x0+x1)/2,(z0+z1)/2,-.065,x1-x0,z1-z0,.13,0xcfc7b4)
   box('base',(x0+x1)/2,(z0+z1)/2,roof+.06,x1-x0,z1-z0,.12,0xede7db)
 }
 slab(a.mouth,a.far,a.back,a.elbow)
 slab(a.near,a.far,a.elbow,end)
 const side=(x:number,z0:number,z1:number)=>{
   box('base',x,(z0+z1)/2,roof/2,.09,z1-z0,roof,0xd9d3c5)
   box('base',x,(z0+z1)/2,.17,.12,z1-z0,.34,0x666963)
 }
 const cap=(z:number,x0:number,x1:number)=>{
   box('base',(x0+x1)/2,z,roof/2,x1-x0,.085,roof,0xcfc8b5)
   box('base',(x0+x1)/2,z,.17,x1-x0,.12,.34,0x686a64)
 }
 cap(a.back,a.mouth,a.far);cap(a.elbow,a.mouth,a.near);cap(end,a.near,a.far)
 side(a.mouth,1.06,a.elbow);side(a.near,a.elbow,end);side(a.far,a.back,end)
 const axis=(a.near+a.far)/2
 // The inlaid stone bands actually turn from the threshold into the gallery.
 for(const off of [-.32,.32]){
   const xx=axis-off
   box('paint',(a.mouth+xx)/2,off,.009,xx-a.mouth,.08,.014,0x95764d)
   box('paint',xx,(end+off)/2,.009,.08,end-off,.014,0x95764d)
 }
 // Cross joints, wall bays and lit ceiling ribbons expose perspective even with the HUD off.
 for(let z=a.back+1.6;z<end;z+=2.8){
   const inner=z<a.elbow?a.mouth:a.near
   box('base',(inner+a.far)/2,z,.004,a.far-inner,.025,.007,0x88877d)
   for(const xx of [a.near+.65,a.far-.65]){
     box('base',xx,z,roof-.085,.27,.30,.17,0x8d7e6e)
   }
   for(const xx of [a.near+.065,a.far-.065])
     if(z>a.elbow)box('base',xx,z,1.50,.08,.12,2.85,0x8d8271)
 }
 for(const xx of [axis-1.7,axis+1.7]){
   box('strip',xx,(end+a.back)/2,roof-.045,.15,end-a.back,.05,0xffedcf)
 }
 // Frames at the origin of each link give a view THROUGH to the destination, not at a tiled cap.
 for(let i=1;i<trail.length;i++){
   const z=(i-1)*passageLength+3
   for(const xx of [a.near+.13,a.far-.13])
     box('base',xx,z,roof/2,.24,.25,roof,0x817465)
   box('base',axis,z,roof-.20,a.far-a.near,.25,.40,0x887e6d)
   for(const offset of [0,passageLength*.53]){
     const at=z+offset
     b.box('base',D+at,X+axis,H+2.68,2.63,.53,.095,0x29434a)
     b.face(named(b,trail[i],'↑'),D+at-.05,X+axis,H+2.68,2.59,.51,0)
     b.face(named(b,trail[i-1],i===1?'→':'↑'),D+at+.05,X+axis,H+2.68,2.59,.51,Math.PI)
   }
 }
 // A change in the actual overhead section announces the arcade before the walker crosses
 // its node. Midtown's published B1 photo shows repeating warm arches / dark ribs. Original
 // low-poly interpretation; no photographs, exact fixtures or architectural dimensions copied.
 for(const z of [passageLength-3.4, passageLength-1.6, passageLength+.20]){
   const R=(a.far-a.near)/2-.18,point=(i:number)=>{const angle=i*Math.PI/12
     return b.coord(D+z,X+axis+R*Math.cos(angle),H+2.03+1.10*Math.sin(angle))}
   for(let i=0;i<12;i++)b.rod('base',point(i),point(i+1),.05,0x78533f,.095)
   for(const xx of [a.near+.18,a.far-.18])
     box('base',xx,z,1.01,.11,.12,2.02,0x78533f)
 }
 b.box('base',D+passageLength-1.62,X+axis,H+2.56,2.70,.63,.10,0x29434a)
 b.face(named(b,'hibiya-arcade','●'),D+passageLength-1.675,X+axis,H+2.56,2.65,.60,0)
 b.face(named(b,trail[0],'↑'),D+passageLength-1.565,X+axis,H+2.56,2.65,.60,Math.PI)
 // The return elbow has one physical opening on its side. A horizontal wall strip catches it
 // from the inbound eye; it is not another exit, added shop, or opening into paid track.
 b.face(named(b,trail[0],'→'),D+a.back+.055,X+axis,H+1.65,2.7,.71,Math.PI)
 b.face(named(b,trail.at(-1)!,'●'),D+end-.06,X+axis,H+1.70,2.60,.68,0)
}
