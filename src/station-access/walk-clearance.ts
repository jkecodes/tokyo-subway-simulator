import * as T from 'three'

/** Body of a walker following a guided walk: probes at three heights above the walk line, every
 * quarter metre, with a 0.2 m radius. Scenery boxes of a guided view (walls, rails, ceilings,
 * slabs, treads) are laid in pieces of at most `PIECE` metres, and any piece the body would pass
 * through is left out: where one corridor turns into the next, the outgoing corridor's side wall
 * no longer runs across the incoming one, and a stair rising through a slab gets its well.
 * docs/stations/clearance-audit.md ("Guided walks"). Scenery only: the walk itself is unchanged. */
export const WALK_BODY={radius:.2,heights:[.3,1,1.8],step:.25}
const PIECE=1.2,CELL=2,K=65536
type Walkable={length:number;sample(d:number):{x:number;y:number;z:number}}
const q=new T.Quaternion(),e=new T.Euler(),ex=new T.Vector3(),ey=new T.Vector3(),ez=new T.Vector3(),c=new T.Vector3(),s=new T.Vector3()
export class WalkClearance{
  private grid=new Map<number,number[]>()
  private box={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,z0:Infinity,z1:-Infinity}
  constructor(walk:Walkable){
    const b=this.box
    for(let d=0;d<=walk.length+1e-9;d+=WALK_BODY.step){
      const p=walk.sample(d),k=(Math.floor(p.x/CELL)+K/2)*K+Math.floor(p.z/CELL)+K/2
      let list=this.grid.get(k);if(!list)this.grid.set(k,list=[])
      for(const h of WALK_BODY.heights)list.push(p.x,p.y+h,p.z)
      b.x0=Math.min(b.x0,p.x);b.x1=Math.max(b.x1,p.x);b.z0=Math.min(b.z0,p.z);b.z1=Math.max(b.z1,p.z)
      b.y0=Math.min(b.y0,p.y+WALK_BODY.heights[0]);b.y1=Math.max(b.y1,p.y+WALK_BODY.heights.at(-1)!)
    }
  }
  /** True when the body passes through a box at `c` of size w×h×d along the unit axes ex, ey, ez. */
  private hit(cx:number,cy:number,cz:number,w:number,h:number,d:number){
    const r=WALK_BODY.radius,hx=w/2+r,hy=h/2,hz=d/2+r,reach=Math.hypot(hx,hy,hz),b=this.box
    if(cx+reach<b.x0||cx-reach>b.x1||cz+reach<b.z0||cz-reach>b.z1||cy+reach<b.y0||cy-reach>b.y1)return false
    for(let i=Math.floor((cx-reach)/CELL);i<=Math.floor((cx+reach)/CELL);i++)for(let j=Math.floor((cz-reach)/CELL);j<=Math.floor((cz+reach)/CELL);j++){
      const list=this.grid.get((i+K/2)*K+j+K/2);if(!list)continue
      for(let n=0;n<list.length;n+=3){
        const vx=list[n]-cx,vy=list[n+1]-cy,vz=list[n+2]-cz
        if(Math.abs(vx*ex.x+vy*ex.y+vz*ex.z)<hx&&Math.abs(vx*ez.x+vy*ez.y+vz*ez.z)<hz&&Math.abs(vx*ey.x+vy*ey.y+vz*ey.z)<hy)return true
      }
    }
    return false
  }
  private axes(yaw:number,pitch:number){
    q.setFromEuler(e.set(pitch,yaw,0,'YXZ'))
    ex.set(1,0,0).applyQuaternion(q);ey.set(0,1,0).applyQuaternion(q);ez.set(0,0,1).applyQuaternion(q)
  }
  /** Would a box (centre, size, yaw then pitch as Object3D 'YXZ') stand in the walk? */
  blocks(x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
    this.axes(yaw,pitch);return this.hit(x,y,z,w,h,d)
  }
  /** Matrices of the pieces of one box that stay out of the walker's way. */
  pieces(x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
    const out:T.Matrix4[]=[]
    this.axes(yaw,pitch)
    const nx=w>PIECE*1.35?Math.ceil(w/PIECE):1,nz=d>PIECE*1.35?Math.ceil(d/PIECE):1,pw=w/nx,pd=d/nz
    s.set(pw,h,pd)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const u=w*((i+.5)/nx-.5),v=d*((j+.5)/nz-.5)
      c.set(x+ex.x*u+ez.x*v,y+ex.y*u+ez.y*v,z+ex.z*u+ez.z*v)
      if(this.hit(c.x,c.y,c.z,pw,h,pd))continue
      out.push(new T.Matrix4().compose(c,q,s))
    }
    return out
  }
}
