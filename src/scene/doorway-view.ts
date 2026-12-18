import {PerspectiveCamera,Quaternion,Vector3} from 'three'
// Ownership/collisions change instantly at the open doorway. Keep only the
// visual offset between the two coordinate frames, not stale camera controls.
export class DoorwayView{
  private from=new Vector3()
  private rotation=new Quaternion()
  private identity=new Quaternion()
  private temp=new Quaternion()
  private since=0
  private duration=0
  private pending=false
  capture(camera:PerspectiveCamera,now:number){
    this.from.copy(camera.position);this.rotation.copy(camera.quaternion)
    this.since=now;this.pending=true
  }
  clear(){this.duration=0;this.pending=false}
  apply(camera:PerspectiveCamera,now:number){
    if(this.pending){
      this.pending=false;this.from.sub(camera.position)
      this.rotation.multiply(this.temp.copy(camera.quaternion).invert())
      this.duration=Math.min(600,Math.max(160,this.from.length()*560))
    }
    if(!this.duration)return
    const u=Math.max(0,(now-this.since)/this.duration)
    if(u>=1){this.clear();return}
    const k=(1-u)**2*(1+2*u)
    camera.position.addScaledVector(this.from,k)
    camera.quaternion.premultiply(this.temp.copy(this.identity).slerp(this.rotation,k))
  }
}
