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
