// Last metres of a normal automatic stop only. Match position, velocity and
// acceleration on entry; reach the original berth at zero speed/acceleration.
// This is a simulator motion curve, not a real train-control algorithm.
export function berthRelease(distance:number,speed:number,accel:number){
  if(distance<=0||distance>1.5||speed<=.08||accel>=0)return
  const duration=2.5*distance/speed
  const c=-accel*duration*duration/(2*distance)-1.5
  // Reject a stalled/overspeed/emergency approach rather than creating a
  // non-monotone curve or taking control of a train that isn't braking normally.
  if(duration<.3||duration>4||c<-.4||c>.5)return
  return {distance,duration,c}
}
export function berthPose(b:NonNullable<ReturnType<typeof berthRelease>>,seconds:number){
  const u=Math.min(1,Math.max(0,seconds/b.duration)),r=1-u,h=1+.5*u+b.c*u*u,dh=.5+2*b.c*u
  return {remaining:b.distance*r**3*h,
    speed:b.distance/b.duration*(3*r*r*h-r**3*dh),
    accel:-b.distance/b.duration**2*(6*r*h-6*r*r*dh+r**3*2*b.c)}
}
