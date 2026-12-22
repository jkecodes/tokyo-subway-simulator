import {context as C} from './context.ts'
/** 品川 2F 東西自由通路 down to the street at both ends (p48), in the passage's own frame (x east, z south,
 * metres; docs/stations/concourse/品川.json origin) and heights above the passage floor (y 0).
 * All shapes come from scripts/shinagawa-ends/context.py (OSM via docs/stations/shinagawa/passage-ends.json and
 * public/data/urban); every estimate is listed in docs/stations/shinagawa/README.md ("p48 推定値"). */
export type P=[number,number]
export type Side='takanawa'|'konan'
export type Stair=(typeof C.stairs)[number]
export const ctx=C
/** Ground (GSI DEM5A, least-squares plane over the samples of that side), metres above the passage floor. */
export function streetY(side:Side,x:number,z:number){const [a,b,c]=C.ground[side];return a+b*x+c*z-C.passageTP}
export const sideOf=(x:number):Side=>x<20?'takanawa':'konan'
const unit=(a:readonly number[],b:readonly number[]):P=>{const n=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/n,(b[1]-a[1])/n]}
/** Steps of a straight two-flight stair: `risers` risers of `rise/risers`, 0.30 m treads, the rest of the plan
 * length a mid landing. y(s) runs through the tread nosings: 0 at the head (s 0), the foot's street level at s L. */
export function stairPlan(s:Stair){
 const u=unit(s.top,s.bottom),L=Math.hypot(s.bottom[0]-s.top[0],s.bottom[1]-s.top[1]),n=s.risers,h=-s.rise/n,T=.3
 const n1=Math.ceil(n/2),s1=n1*T,land=L-n*T,s2=s1+land
 const y=(d:number)=>d<=0?0:d<=s1?-h*d/T:d<=s2?-h*n1:d<=L?-h*n1-h*(d-s2)/T:s.rise
 /** Tread k: from d0 to d0+T, its top at y. */
 const treads:{d0:number;y:number}[]=[]
 for(let k=0;k<n1;k++)treads.push({d0:k*T,y:-h*k})
 for(let k=0;k<n-n1;k++)treads.push({d0:s2+k*T,y:-h*(n1+k)})
 return {u,a:[-u[1],u[0]] as P,L,n,h,T,n1,s1,s2,land,y,treads,along:(x:number,z:number)=>(x-s.top[0])*u[0]+(z-s.top[1])*u[1]}
}
export const stairById=(id:string)=>C.stairs.find(s=>s.id===id)!
/** A band along a straight line from `a` to `b`, extended s0 before a and s1 past b, closed ring. */
export function bandRing(a:readonly number[],b:readonly number[],half:number,s0=0,s1=0):number[][]{
 const u=unit(a,b),v=[-u[1],u[0]],p=[a[0]-u[0]*s0,a[1]-u[1]*s0],q=[b[0]+u[0]*s1,b[1]+u[1]*s1]
 const r=[[p[0]+v[0]*half,p[1]+v[1]*half],[q[0]+v[0]*half,q[1]+v[1]*half],[q[0]-v[0]*half,q[1]-v[1]*half],[p[0]-v[0]*half,p[1]-v[1]*half]]
 return [...r,r[0]].map(p=>[Math.round(p[0]*100)/100,Math.round(p[1]*100)/100])
}
/** The escalator (w1503807250, up only): flat 2.4 m at each end, the incline between. */
export const esc=C.escalator
export function escPlan(){
 const u=unit(esc.top,esc.bottom),L=Math.hypot(esc.bottom[0]-esc.top[0],esc.bottom[1]-esc.top[1]),f=esc.flat
 const y=(d:number)=>d<=f?0:d>=L-f?esc.rise:esc.rise*(d-f)/(L-2*f)
 return {u,a:[-u[1],u[0]] as P,L,y,along:(x:number,z:number)=>(x-esc.top[0])*u[0]+(z-esc.top[1])*u[1],angle:Math.atan2(-esc.rise,L-2*f)}
}
export const th=C.thresholds
/** The face of each 高輪口 lift where people board it (p55: on 2F the passage wall stood in front of the door, a plain
 * tiled wall with the lift behind it): at 2F and at the street, the door's glass face (centre `face`, z of that face),
 * `n` the plan direction from the walk into the shaft, `wall` how far the walk's own edge (the 2F passage wall line,
 * C.enclosed) stands in front of the glass (0 at the street, open air). The lift's place and door sides are
 * context.py's (OSM nodes; door sides estimated, docs/stations/shinagawa/README.md); the front built on them is
 * generic (a stainless frame, two leaves, a sign), not a survey of the real lift. */
export type LiftFront={id:string;level:'2f'|'ground';x:number;z:number;y:number;n:P;wall:number}
export function liftFronts():LiftFront[]{
 const out:LiftFront[]=[]
 for(const l of C.lifts){
  const [x0,z0,x1,z1]=l.shaft,cx=(x0+x1)/2
  for(const level of ['2f','ground'] as const){
   const south=(level==='2f'?l.door2f:l.doorGround)==='south',z=south?z1:z0,n:P=south?[0,-1]:[0,1]
   let wall=0
   if(level==='2f'){
    // The passage edge crossed going from the glass face out to the lift's 2F threshold.
    const t=th[l.id as keyof typeof th] as unknown as Record<string,number[]>,tz=t['2f'][1],ring=C.enclosed[0]
    let best=Infinity
    for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i];if((a[0]-cx)*(b[0]-cx)>0||Math.abs(b[0]-a[0])<1e-9)continue
     const zc=a[1]+(b[1]-a[1])*(cx-a[0])/(b[0]-a[0]),d=(zc-z)*-n[1];if(d>=-1e-6&&d<=Math.abs(tz-z)&&d<best)best=d}
    wall=Number.isFinite(best)?Math.max(0,best):0
   }
   out.push({id:l.id,level,x:cx,z,y:level==='2f'?0:streetY('takanawa',cx,(z0+z1)/2),n,wall})
  }
 }
 return out
}
/** Half the width (m) of the opening cut in the 2F passage wall at a lift door: the wall's pieces are up to 0.8 m
 * (CommerceView), so the gap is at least LIFT_GAP − 0.4 m to each side of the door's centre. */
export const LIFT_GAP=1.5
/** Openings in the 2F passage wall in front of each lift's 2F door (CommerceView leaves no wall where one covers it). */
export const liftOpenings=():number[][][]=>liftFronts().filter(f=>f.level==='2f').map(f=>{
 const zw=f.z-f.n[1]*f.wall,z0=zw-.4,z1=zw+.4
 return [[f.x-LIFT_GAP,z0],[f.x+LIFT_GAP,z0],[f.x+LIFT_GAP,z1],[f.x-LIFT_GAP,z1],[f.x-LIFT_GAP,z0]]
})
