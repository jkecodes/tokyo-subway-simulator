/** Station and fare topology from Tokyo Metro; distances along the middle gallery are a scale model,
 * not a survey. Exit B3 is an exit NUMBER, not a third basement floor. No retail-only shortcut. */
export type End='G07'|'H06'
export type ToranomonLanding={toranomon:End;at:number}
export type Branch='business'|'atrium'
export type Point={x:number;y:number;z:number}
export const metroEvidence={route:'https://www.tokyometro.jp/info/files/200514_toranomon_norikaeeki.pdf',g07:'https://www.tokyometro.jp/station/toranomon/yardmap/index_print.html',h06:'https://www.tokyometro.jp/news/images_h/metroNews230621_g15.pdf',exits:'https://www.tokyometro.jp/station/toranomon-hills/yardmap/index_print.html',facility:'https://www.toranomonhills.com/access/train.html'}
export const gateG=10,gateH=460,end=488
export const endpoints={G07:{line:'G',name:'虎ノ門',floor:'B1',gate:'西新橋方面改札'},H06:{line:'H',name:'虎ノ門ヒルズ',floor:'B2',gate:'虎ノ門ヒルズ駅 改札'}} as const
export const other=(e:End):End=>e==='G07'?'H06':'G07'
export const endAt=(id:string,code:string):End|undefined=>id==='G07'&&code==='G'?'G07':id==='H06'&&code==='H'?'H06':undefined
// Simplified bend sequence from operator diagrams. Not longitude/latitude; transfer length is rounded.
const raw:[[number,number,number],...[number,number,number][]]=[[0,0,0],[0,0,-10],[0,-3.8,-39],[-13,-3.8,-49],[-13,-3.8,-188],[7,-3.8,-209],[7,-3.8,-335],[-63,-3.8,-370],[-88,-3.8,-401],[-105,-3.8,-401]]
const reach=raw.slice(2).reduce((s,p,i)=>s+Math.hypot(p[0]-raw[i+1][0],p[2]-raw[i+1][2]),0),k=450/reach
const g=[0,0,-10];const scaled=raw.map((p,i)=>i<2?p:[g[0]+(p[0]-g[0])*k,p[1],g[2]+(p[2]-g[2])*k]);const last=scaled.at(-1)!
const stations:number[]=scaled.map((_,i)=>i===0?0:i===1?gateG:0);for(let i=2;i<stations.length;i++)stations[i]=stations[i-1]+Math.hypot(scaled[i][0]-scaled[i-1][0],scaled[i][2]-scaled[i-1][2]);stations[stations.length-1]=gateH
scaled.push([last[0]-8,-3.8,last[2]],[last[0]-22,0,last[2]],[last[0]-28,0,last[2]]);stations.push(468,482,end)
export const spine=scaled.map((p,i)=>({d:stations[i],x:p[0],y:p[1],z:p[2]}))
export function sample(d:number){d=Math.max(0,Math.min(end,d));const i=Math.min(spine.length-2,Math.max(0,spine.findLastIndex(a=>a.d<=d))),a=spine[i],b=spine[i+1],f=(d-a.d)/(b.d-a.d);return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,yaw:Math.atan2(a.x-b.x,a.z-b.z)}}
export const spurs={business:{at:279,length:15,sign:1},atrium:{at:gateH-5,length:19,sign:-1}} as const
export class TransferWalk{
 onCross?:(enter:boolean,endpoint:End)=>boolean
 readonly start:End;d:number;branch?:Branch;offset=0;private permit?:number
 constructor(start:End){this.start=start;this.d=start==='G07'?0:end}
 get dir(){return this.start==='G07'?1:-1}
 get paid(){return this.d<gateG||this.d>gateH}
 get reader(){return [gateG,gateH].find(g=>Math.abs(this.d-g)<1.05)}
 get readerEnd(){return this.reader===undefined?undefined:this.reader===gateG?'G07':'H06'}
 get nearby(){return (Object.keys(spurs) as Branch[]).find(b=>Math.abs(this.d-spurs[b].at)<1.25)}
 get platform():End|undefined{return this.d<.01?'G07':this.d>end-.01?'H06':undefined}
 tap(){const r=this.reader;if(this.branch||r===undefined)return false;this.permit=r;return true}
 toggleBranch(){if(this.branch){if(this.offset>.02)return false;this.branch=undefined;return true}const b=this.nearby;if(!b||this.paid)return false;this.d=spurs[b].at;this.branch=b;this.offset=0;return true}
 move(m:number){if(!Number.isFinite(m)||!m)return;if(this.branch){this.offset=Math.max(0,Math.min(spurs[this.branch].length,this.offset+m));return}let n=Math.max(0,Math.min(end,this.d+m*this.dir));for(const g of (n>=this.d?[gateG,gateH]:[gateH,gateG])){if(!((this.d<g&&n>=g)||(this.d>g&&n<=g)))continue;if(this.permit===g){this.permit=undefined;const enter=g===gateG?n<this.d:n>this.d;if(!this.onCross||this.onCross(enter,g===gateG?'G07':'H06')){if(n===g)n+=Math.sign(n-this.d)*.001;continue}}n=g+Math.sign(this.d-g)*.025;break}this.d=n;if(this.permit!==undefined&&Math.abs(this.d-this.permit)>1.25)this.permit=undefined}
 pose(){const a=sample(this.d);if(!this.branch)return {...a,yaw:a.yaw+(this.dir<0?Math.PI:0)};const s=spurs[this.branch],yaw=a.yaw+s.sign*Math.PI/2;return {x:a.x-Math.sin(yaw)*this.offset,y:a.y,z:a.z-Math.cos(yaw)*this.offset,yaw}}
}
