/** Camera velocity in world metres and radians/second, not elapsed wall time as a blur amount.
 * Output is in display pixels; no history image, persistent trail or camera cut ghost. */
export type ViewPose={x:number;y:number;z:number;dx:number;dy:number;dz:number}
const limit=(x:number,n:number)=>Math.max(-n,Math.min(n,x))
export class MotionSample{
  private prev?:ViewPose
  private time=0
  private view=''
  readonly velocity={x:0,y:0,radial:0}
  update(now:number,view:string,p:ViewPose,enabled:boolean){
    const v=this.velocity,a=this.prev,dt=(now-this.time)*.001,cut=this.view!==view
    v.x=v.y=v.radial=0
    this.prev=p;this.time=now;this.view=view
    // Never affect the exterior/orbit camera. The film shader protects near-field lettering.
    if(!a||cut||!enabled||!['front','platform','cab','passenger','window'].includes(view)||dt<=0||dt>.25)return v
    const yaw=Math.atan2(p.dx,-p.dz),old=Math.atan2(a.dx,-a.dz)
    const dyaw=Math.atan2(Math.sin(yaw-old),Math.cos(yaw-old))
    const dpitch=Math.asin(limit(p.dy,1))-Math.asin(limit(a.dy,1))
    const x=p.x-a.x,y=p.y-a.y,z=p.z-a.z
    if(Math.abs(dyaw)>.65||Math.abs(dpitch)>.5||Math.hypot(x,y,z)>15)return v
    // Screen-plane velocity, and forward movement radiating away from the vanishing point.
    const side=(x*Math.cos(yaw)+z*Math.sin(yaw))/dt,forward=(x*Math.sin(yaw)-z*Math.cos(yaw))/dt
    const clean=(n:number,m:number)=>Math.abs(n)<.09?0:limit(n,m)
    v.x=clean(dyaw/dt*1.5+side*.16,2.2);v.y=clean(dpitch/dt*1.5+y/dt*.15,1.7)
    v.radial=clean(forward*.07,2.1)
    return v
  }
}
