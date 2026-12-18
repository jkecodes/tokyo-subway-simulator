import * as T from 'three'
import type {GuidedWalk} from './guided-walk.ts'
export type Sign={ja:string;en:string;accent:string}
export type Level={floor:number;ring:[number,number][]}
/** A schematic platform slab around a face landing: centre, direction along the track, length. */
export type Slab={x:number;z:number;floor:number;ax:number;az:number;length:number;width:number;
  /** Which side the face's own track lies on: +1 = (az, −ax) of the slab direction, −1 = the other. */
  track:1|-1}
/** Guided first-person view of one GuidedWalk (Shibuya, generic complexes). Plan positions passed
 * in are sourced by the caller; corridor widths, ceiling heights, materials and every
 * stair/escalator position are schematic. Real station finishes are not modelled here. */
export class GuidedView{
  walk:GuidedWalk;camera=new T.PerspectiveCamera(66,1,.05,420)
  private scene=new T.Scene();private geom=new T.BoxGeometry()
  private mats=new Map<number,T.MeshStandardMaterial>();private inst:T.InstancedMesh[]=[]
  private extra:{g:T.BufferGeometry;m:T.Material;t?:T.Texture}[]=[]
  look=0;pitch=0
  private plaque(ja:string,en:string,accent:string,width:number,height:number){
    const c=document.createElement('canvas');c.width=768;c.height=172;const p=c.getContext('2d')!
    p.fillStyle='#22272b';p.fillRect(0,0,768,172);p.fillStyle=accent;p.fillRect(0,0,15,172)
    p.fillStyle='white';p.font='bold 56px sans-serif';p.textBaseline='middle';p.fillText(ja,31,53,706)
    p.fillStyle='#e7e9e3';p.font='36px sans-serif';p.fillText(en,32,124,702)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const g=new T.PlaneGeometry(width,height),m=new T.MeshBasicMaterial({map:t,side:T.DoubleSide});this.extra.push({g,m,t});return new T.Mesh(g,m)
  }
  /** `openings`: plan points [x, z] where the walk reaches the street; a sky-lit opening is drawn
   * above each. `slabs`: schematic platforms to stand on at faces with no mapped footprint. */
  constructor(walk:GuidedWalk,signs:{toward:Sign;gate?:Sign},ways:Level[],openings:[number,number][]=[],slabs:Slab[]=[]){
    this.walk=walk;const scene=this.scene
    scene.background=new T.Color(0x2e3134);scene.fog=new T.Fog(0x2e3134,40,140)
    scene.add(new T.HemisphereLight(0xfff8ec,0x6e6a64,2.1))
    const buckets=new Map<number,T.Matrix4[]>(),tmp=new T.Object3D()
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,yaw=0,pitch=0)=>{
      tmp.position.set(x,y,z);tmp.rotation.set(pitch,yaw,0,'YXZ');tmp.scale.set(w,h,d);tmp.updateMatrix()
      const q=buckets.get(col)??[];q.push(tmp.matrix.clone());buckets.set(col,q)
    }
    // Platform context: the mapped platform halves as 1 m floor and ceiling tiles, with stairwells
    // left open wherever a stair or escalator of this walk passes through that plane.
    const slopes:{a:{x:number;y:number;z:number};b:{x:number;y:number;z:number}}[]=[]
    for(let i=1;i<walk.metres.length;i++){const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]);if(Math.abs(b.y-a.y)>.12)slopes.push({a,b})}
    const well=(x:number,z:number,plane:number)=>slopes.some(({a,b})=>{
      if(Math.min(a.y,b.y)>=plane||Math.max(a.y,b.y)<=plane)return false
      const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,u=((x-a.x)*dx+(z-a.z)*dz)/l,v=Math.abs((x-a.x)*dz-(z-a.z)*dx)/l
      return u>-1.2&&u<l+1.2&&v<2.2
    })
    const inside=(x:number,z:number,ring:[number,number][])=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,zi]=ring[i],[xj,zj]=ring[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
    for(const pf of ways){
      const y=pf.floor*4,xs=pf.ring.map(p=>p[0]),zs=pf.ring.map(p=>p[1])
      for(let x=Math.floor(Math.min(...xs))+.5;x<Math.max(...xs);x+=1)for(let z=Math.floor(Math.min(...zs))+.5;z<Math.max(...zs);z+=1){
        if(!inside(x,z,pf.ring))continue
        if(!well(x,z,y-.3))box(x,y-.175,z,1.02,.35,1.02,0xc9c6bd)
        if(!well(x,z,y+3.6))box(x,y+3.7,z,1.02,.2,1.02,0xe9e6de)
      }
    }
    const level=(y:number)=>{for(const pf of ways)if(pf.floor*4===y)return pf;return undefined}
    for(let i=1;i<walk.metres.length;i++){
      const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2
      const kind=walk.equipment.find(e=>e.i===i-1)?.kind
      const slope=Math.abs(dy)>.12,onPlatform=!slope&&!!level(a.y)&&!!level(b.y)
      const width=slope?2.6:4.4
      if(slope){
        const n=Math.ceil(Math.abs(dy)/.18)
        for(let j=0;j<n;j++){const f=(j+.5)/n;box(a.x+dx*f,a.y+dy*f-.1,a.z+dz*f,width,.2,run/n+.05,kind==='escalator'?0x3e4448:0xb9b6ad,yaw)}
        for(const side of [-1,1]){
          const ox=Math.cos(yaw)*side*(width*.5+.1),oz=-Math.sin(yaw)*side*(width*.5+.1)
          box(x+ox,y+.55,z+oz,.16,1.1,Math.hypot(run,dy)+.1,kind==='escalator'?0x9aa3a6:0xc8c3b6,yaw,-Math.atan2(dy,run))
          box(x+ox,y+1.9,z+oz,.12,4.6,Math.hypot(run,dy)+.1,0xd8d4ca,yaw,-Math.atan2(dy,run))
        }
        box(x,y+3.3,z,width+.4,.16,Math.hypot(run,dy)+.2,0xe4e1d8,yaw,-Math.atan2(dy,run))
        continue
      }
      if(onPlatform)continue
      box(x,y-.1,z,width,.2,run+.2,0xcac7bc,yaw)
      box(x,y+3.1,z,width+.2,.16,run+.2,0xe4e1d8,yaw)
      for(const side of [-1,1]){
        const ox=Math.cos(yaw)*side*(width*.5+.07),oz=-Math.sin(yaw)*side*(width*.5+.07)
        box(x+ox,y+1.5,z+oz,.13,3,run+.12,0xd5d1c5,yaw)
      }
      for(let k=2;k<run-1;k+=5){const f=k/run;box(a.x+dx*f,y+2.98,a.z+dz*f,.22,.04,1.5,0xfffae2,yaw)}
      if(run>1.3)box(x,y+.014,z,.32,.024,run,0xcfa744,yaw)
    }
    // Readers: a gate line across the path, with a sign before it.
    for(const r of walk.readers){
      const q=walk.sample(r),yaw=walk.sample(r-.5).yaw
      for(const side of [-1,1]){
        const ox=Math.cos(yaw)*side*.72,oz=-Math.sin(yaw)*side*.72
        box(q.x+ox,q.y+.49,q.z+oz,.43,.98,1.55,0x8e9a9c,yaw);box(q.x+ox,q.y+1.02,q.z+oz,.24,.025,.35,0x30a8ca,yaw)
      }
      if(signs.gate){const s=walk.sample(Math.max(.6,r-1.6)),p=this.plaque(signs.gate.ja,signs.gate.en,signs.gate.accent,2.3,.52);p.position.set(s.x,s.y+2.45,s.z);p.rotation.y=walk.sample(Math.max(.6,r-1.6)-.5).yaw;scene.add(p)}
    }
    // Direction board at the start and before every change of floor.
    for(let i=0;i<walk.path.length-1;i++){
      const a=walk.sample(walk.metres[i]),b=walk.sample(walk.metres[i+1])
      if(i>0&&Math.abs(b.y-a.y)<.12)continue
      const d=Math.min(walk.metres[i]+1.2,walk.metres[i+1]-.2),s=walk.sample(d)
      const p=this.plaque(signs.toward.ja,signs.toward.en,signs.toward.accent,2.3,.52)
      p.position.set(s.x,s.y+2.55,s.z);p.rotation.y=walk.sample(d-.5).yaw;scene.add(p)
    }
    // Schematic platform slabs: floor, a tactile line 0.8 m from the track edge, and the trackbed.
    for(const s of slabs){
      const y=s.floor*4,yaw=Math.atan2(s.ax,s.az),px=s.az,pz=-s.ax
      box(s.x,y-.175,s.z,s.width,.35,s.length,0xc9c6bd,yaw)
      box(s.x,y+3.7,s.z,s.width,.2,s.length,0xe9e6de,yaw)
      const o=s.track*(s.width/2-.8),t=s.track*(s.width/2+1.6)
      box(s.x+px*o,y+.012,s.z+pz*o,.3,.024,s.length,0xd8b540,yaw)
      box(s.x+px*t,y-1.1,s.z+pz*t,3,.2,s.length,0x4a4744,yaw)
    }
    // Street opening at an exit: sky light through the top of the escalator or stair.
    for(const [x,z] of openings){
      const g=new T.PlaneGeometry(4,4),m=new T.MeshBasicMaterial({color:0xcfe0e6,side:T.DoubleSide})
      this.extra.push({g,m});const sky=new T.Mesh(g,m);sky.rotation.x=Math.PI/2;sky.position.set(x,4.2,z);scene.add(sky)
    }
    for(const [c,arr] of buckets){const m=new T.MeshStandardMaterial({color:c});this.mats.set(c,m);const mesh=new T.InstancedMesh(this.geom,m,arr.length);arr.forEach((v,i)=>mesh.setMatrixAt(i,v));scene.add(mesh);this.inst.push(mesh)}
  }
  render(r:T.WebGLRenderer,aspect:number){
    const p=this.walk.sample(),a=this.walk.sample(this.walk.distance-.55),b=this.walk.sample(this.walk.distance+.55)
    this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.camera.position.set(p.x,p.y+1.64,p.z)
    this.camera.rotation.set(this.pitch*.75+Math.atan2(b.y-a.y,Math.hypot(a.x-b.x,a.z-b.z))*.35,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    r.setRenderTarget(null);r.render(this.scene,this.camera)
  }
  dispose(){this.extra.forEach(e=>{e.t?.dispose();e.m.dispose();e.g.dispose()});this.inst.forEach(m=>m.dispose());this.mats.forEach(m=>m.dispose());this.geom.dispose();this.scene.clear()}
}
