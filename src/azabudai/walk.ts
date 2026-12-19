/** A public, unpaid walk between two distinct Metro stations, not a fare transfer.
 * Anchors reproduce only the sequence and changes of direction in the operator's opening
 * diagram. This is NOT GIS centreline data or a surveyed vertical/architectural model. */
export const evidence = {
  access: 'https://www.azabudai-hills.com/access/',
  opening: 'https://www.azabudai-hills.com/assets/files/topics/20251022_notice.pdf',
  kamiyacho: 'https://www.tokyometro.jp/station/kamiyacho/yardmap/index_print.html',
  roppongi: 'https://www.tokyometro.jp/station/roppongi-itchome/yardmap/index_print.html',
  residenceB: 'https://www.azabudai-hills.com/floor_map/residence-b_b1.html',
  completed: 'https://www.mori.co.jp/press/release/20251029_1/',
  length: 'https://www.mori.co.jp/_mori_assets/files/assets/3f2dbd9a710d4daaaa8451a27e512959/9c3a2fc03b694c7799ec64f51dc6bd1f/230808_2.pdf#page=61',
} as const
export const ends = {
  H05:{line:'H',station:'神谷町',en:'Kamiyacho',exit:'5',gate:'飯倉方面改札'},
  N05:{line:'N',station:'六本木一丁目',en:'Roppongi-itchome',exit:'4',gate:'南改札'},
} as const
export type End=keyof typeof ends
export type AzabudaiLanding={azabudai:End;at:number}
export const other=(from:End):End=>from==='H05'?'N05':'H05'
export const publicEnd=(code?:string):End|undefined=>code==='H05'||code==='N05'?code:undefined
export const entranceOffset=8.2
export const atEntrance=(w?:{paid:boolean;positionName:string;u:number;lateral:number})=>
  !!w&&!w.paid&&w.positionName==='unpaid-concourse'&&Math.abs(w.u-entranceOffset)<1.5&&Math.abs(w.lateral)<1.05
// Schematic local coordinates; never project these onto the street map as surveyed coordinates.
const knots=[[0,0],[3,-22],[41,-27],[54,-46],[50,-85],[78,-102],[111,-109],[138,-127],
  [179,-148],[171,-163],[193,-181],[220,-193],[213,-212],[267,-243],[309,-261],[352,-268],
  [388,-264],[413,-253],[426,-236],[433,-207],[470,-206],[500,-209],[550,-219],[565,-166]]
const clip=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n))
const spine:number[][]=[knots[0]]
for(let i=1;i<knots.length-1;i++){
  const a=knots[i-1],b=knots[i],c=knots[i+1]
  const reach=Math.min(6,Math.hypot(a[0]-b[0],a[1]-b[1])*.3,Math.hypot(c[0]-b[0],c[1]-b[1])*.3)
  const trim=(p:number[])=>{const l=Math.hypot(p[0]-b[0],p[1]-b[1]);return b.map((n,j)=>n+(p[j]-n)*reach/l)}
  const p=trim(a),q=trim(c)
  for(let j=0;j<=6;j++){const u=j/6,v=1-u;spine.push(b.map((n,k)=>v*v*p[k]+2*v*u*n+u*u*q[k]))}
}
spine.push(knots.at(-1)!)
const lengths=[0]
for(let i=1;i<spine.length;i++)lengths.push(lengths[i-1]+Math.hypot(spine[i][0]-spine[i-1][0],spine[i][1]-spine[i-1][1]))
export const length=700 // operator's rounded extent of overall east-west public network, not Central Walk alone
const scale=length/lengths.at(-1)!
export function sample(s:number){
  const a=clip(s,0,length)/scale,i=Math.max(1,lengths.findIndex((n,j)=>j>0&&n>=a-1e-8))
  const p=spine[i-1],q=spine[i],l=lengths[i]-lengths[i-1],t=clip((a-lengths[i-1])/l,0,1)
  const dx=(q[0]-p[0])/l,dz=(q[1]-p[1])/l
  return {x:(p[0]+(q[0]-p[0])*t)*scale,z:(p[1]+(q[1]-p[1])*t)*scale,dx,dz}
}
export const section=(d:number)=>d<110?'Station Square':d<341?'Garden Plaza':d<485?'Azabudai Hills Market':'Central Walk'
export class PublicWalk{
  distance=0;lateral=0
  readonly from:End;constructor(from:End){this.from=from}
  get target(){return other(this.from)}
  get along(){return this.from==='H05'?this.distance:length-this.distance}
  get atStart(){return this.distance<.11}
  get atEnd(){return this.distance>length-.11}
  move(forward:number,across=0){this.distance=clip(this.distance+forward,0,length);this.lateral=clip(this.lateral+across,-1.68,1.68)}
  get eye(){const p=sample(this.along),sign=this.from==='H05'?1:-1
    const x=p.x-p.dz*sign*this.lateral,z=p.z+p.dx*sign*this.lateral
    return {x,z,yaw:Math.atan2(-p.dx*sign,-p.dz*sign)}}
}
