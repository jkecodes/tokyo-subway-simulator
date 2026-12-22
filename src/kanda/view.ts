import type {Painter} from '../scene/venue.ts'
import * as T from 'three'
import {WalkClearance} from '../station-access/walk-clearance.ts'
import {KandaWalk,type Face,type Access} from './walk.ts'
import {plainBack} from '../scene/sign-back.ts'
/** Original, metre-scale, guided public circulation model. XY follows OSM; floor heights,
 * corridor widths, material and gate geometry are schematic, not surveyed architecture. */
export class KandaView{
  walk:KandaWalk;camera=new T.PerspectiveCamera(66,1,.05,420)
  private scene=new T.Scene();private geom=new T.BoxGeometry()
  private mats=new Map<number,T.MeshStandardMaterial>();private inst:T.InstancedMesh[]=[]
  look=0;pitch=0
  private cabins:{deck:T.Mesh;i:number;car:T.Group;doors:T.Mesh[]}[]=[]
  private signs:{g:T.PlaneGeometry;m:T.MeshBasicMaterial;t:T.CanvasTexture}[]=[]
  private plaque(ja:string,en:string,accent:string,width:number,height:number){
    const c=document.createElement('canvas');c.width=768;c.height=172;const p=c.getContext('2d')!
    p.fillStyle='#1c2c35';p.fillRect(0,0,768,172);p.fillStyle=accent;p.fillRect(0,0,15,172)
    p.fillStyle='white';p.font='bold 59px sans-serif';p.textBaseline='middle';p.fillText(ja,31,53,706)
    p.fillStyle='#e7e9e3';p.font='38px sans-serif';p.fillText(en,32,124,702)
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const g=new T.PlaneGeometry(width,height),m=plainBack(new T.MeshBasicMaterial({map:t,side:T.DoubleSide}));this.signs.push({g,m,t});return new T.Mesh(g,m)
  }
  constructor(from:Face,to:Face,mode:Access='stairs'){
    const walk=this.walk=new KandaWalk(from,to,mode),scene=this.scene
    scene.background=new T.Color(0xb4c7cd);scene.add(new T.HemisphereLight(0xfffaf2,0xa4b9c3,2))
    const sun=new T.DirectionalLight(0xffe6bb,1.3);sun.position.set(-30,50,-20);scene.add(sun)
    // Nothing of the scenery stands in the walk itself (walk-clearance.ts).
    const buckets=new Map<number,T.Matrix4[]>(),clear=new WalkClearance(walk)
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,yaw=0,pitch=0)=>{
      const q=buckets.get(col)??[];q.push(...clear.pieces(x,y,z,w,h,d,yaw,pitch));buckets.set(col,q)
    }
    for(let i=1;i<walk.metres.length;i++){
      const a=walk.sample(walk.metres[i-1]),b=walk.sample(walk.metres[i]),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz)
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2
      const kind=walk.equipment.find(e=>e.i===i-1)?.kind
      if(kind==='lift'){
        // Open-sided cutaway shaft, stationary landings and travelling cabin floor.
        const mid=(a.y+b.y)/2
        for(const side of [-1,1])box(a.x+side*1.2,mid+1.2,a.z,.12,Math.abs(dy)+2.55,2.32,0x788f98)
        box(a.x,mid+1.2,a.z+1.15,2.45,Math.abs(dy)+2.55,.12,0xafbfc4)
        for(const h of [a.y,b.y]){box(a.x,h+2.42,a.z-1.2,2.48,.21,.27,0x48565d);box(a.x+.98,h+1.08,a.z-.95,.15,.25,.08,0x3ba3ce)}
        if(!this.mats.has(0x54636b))this.mats.set(0x54636b,new T.MeshStandardMaterial({color:0x54636b}))
        const deck=new T.Mesh(this.geom,this.mats.get(0x54636b));deck.position.set(a.x,a.y-.05,a.z);deck.scale.set(2.32,.1,2.22);scene.add(deck)
        const car=new T.Group();scene.add(car);car.visible=false
        const part=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>{
          if(!this.mats.has(c))this.mats.set(c,new T.MeshStandardMaterial({color:c}))
          const o=new T.Mesh(this.geom,this.mats.get(c));o.position.set(x,y,z);o.scale.set(w,h,d);car.add(o);return o
        }
        for(const side of [-1,1]){part(side*1.05,1.12,0,.09,2.24,2,0xcfcac2);part(side*.94,.91,0,.06,.065,1.8,0x879697)}
        part(0,.01,0,2.12,.1,2,0x49565c);part(0,2.25,0,2.2,.12,2.13,0xefede5);part(0,2.165,0,1.5,.024,.72,0xffffff)
        part(0,1.12,1.05,2.15,2.24,.09,0xbec8c8);part(0,2.12,-1,2.16,.25,.1,0x596872)
        const sign=this.plaque('神田　JR','1F  ⇅  2F', '#6bc69a',.88,.20);sign.position.set(.02,2.11,-.92);car.add(sign)
        const doors=[-1,1].map(side=>part(side*.43,1,-.97,.85,2,.075,side<0?0xb9c4c5:0xc6cfd0))
        part(.968,1.15,-.91,.16,.65,.03,0x394b53);for(const h of [1.04,1.24])part(.968,h,-.881,.087,.08,.018,0xc8deb9)
        this.cabins.push({deck,i:i-1,car,doors})
        continue
      }
      const slope=Math.abs(dy)>.12
      const width=y<-1?3.4:4.2,covered=y<3
      if(slope){
        const n=Math.ceil(Math.abs(dy)/.16)
        for(let j=0;j<n;j++){const f=(j+.5)/n;box(a.x+dx*f,a.y+dy*f-.13,a.z+dz*f,width,.25,run/n+.05,kind==='escalator'?0x434b50:0xb7b7ae,yaw)}
      }else box(x,y-.1,z,width,.20,run+.16,0xcac7bc,yaw)
      if(covered)box(x,y+3.08,z,width+.18,.2,Math.hypot(run,dy)+.15,0xdfddd3,yaw,-Math.atan2(dy,run))
      for(const side of [-1,1]){
        const ox=Math.cos(yaw)*side*(width*.5+.07),oz=-Math.sin(yaw)*side*(width*.5+.07)
        box(x+ox,y+(covered?1.5:.36),z+oz,.13,covered?3:.67,Math.hypot(run,dy)+.12,covered?0xd5d1c5:0x727c82,yaw,-Math.atan2(dy,run))
        box(x+ox*.90,y+1.12,z+oz*.90,.07,.07,Math.hypot(run,dy)+.08,0x899799,yaw,-Math.atan2(dy,run))
      }
      if(covered&&!slope)for(let k=1;k<run-1;k+=2.8)for(const side of [-1,1]){
        const fx=k/run,ox=Math.cos(yaw)*side*(width*.5-.015),oz=-Math.sin(yaw)*side*(width*.5-.015)
        box(a.x+dx*fx+ox,y+1.34,a.z+dz*fx+oz,.016,2.45,.018,0xb0afa7,yaw)
        box(a.x+dx*fx+ox,y+.16,a.z+dz*fx+oz,.028,.28,Math.min(2.8,run-k+.4),0x93918b,yaw)
      }
      for(let k=2;k<run-1;k+=5){const f=k/run;box(a.x+dx*f,a.y+dy*f+2.93,a.z+dz*f,.22,.04,1.5,0xfffae2,yaw)}
      if(run>1.3){box(x,y+.014,z,.32,.024,Math.hypot(run,dy),0xcfa744,yaw,-Math.atan2(dy,run))}
    }
    // Draw a passenger-facing route sign BEFORE each reader, plus a station-specific wayfinding
    // strip along the long public passage. These are original text/geometry, not operator photos.
    const board=(d:number,ja:string,en:string,accent:string)=>{
      const a=walk.sample(d),b=walk.sample(d+.5),yaw=Math.atan2(a.x-b.x,a.z-b.z)
      const panel=this.plaque(ja,en,accent,2.26,.52)
      panel.position.set(a.x,a.y+2.31,a.z);panel.rotation.y=yaw;scene.add(panel)
    }
    for(const r of walk.readers){
      const metro=Math.abs(r-walk.metres[walk.path.indexOf('6329181638')])<.05
      board(Math.max(.6,r-1.35),metro?'神田　内神田方面改札':'神田　JR 北口改札',metro?'Uchikanda gate  ·  IC':'JR North gate  ·  IC',metro?'#efa72c':'#79bc68')
    }
    if(walk.readers.length===2){const mid=(walk.readers[0]+walk.readers[1])/2;board(mid,from[0]==='M'?'↑ JR 神田駅 北口':'↑ 銀座線　神田駅','Exit 1  ·  Kanda interchange','#efbe61')}
    for(const r of walk.readers){
      const q=walk.sample(r),o=walk.sample(r-.5),yaw=o.yaw
      for(const side of [-1,1]){
        const x=q.x+Math.cos(yaw)*side*.72,z=q.z-Math.sin(yaw)*side*.72
        box(x,q.y+.49,z,.43,.98,1.55,0x899c9d,yaw);box(x,q.y+1,z,.43,.06,1.52,0x233434,yaw);box(x,q.y+1.04,z,.24,.025,.35,0x30a8ca,yaw)
      }
    }
    for(const [c,arr] of buckets){const m=new T.MeshStandardMaterial({color:c});this.mats.set(c,m);const mesh=new T.InstancedMesh(this.geom,m,arr.length);arr.forEach((v,i)=>mesh.setMatrixAt(i,v));scene.add(mesh);this.inst.push(mesh)}
  }
  render(r:Painter,aspect:number){
    const p=this.walk.sample(),a=this.walk.sample(this.walk.distance-.55),b=this.walk.sample(this.walk.distance+.55)
    const lift=this.walk.cabin
    for(const {deck,i,car,doors} of this.cabins){
      const b=this.walk.metres[i],z=this.walk.metres[i+1]
      deck.position.y=this.walk.sample(Math.max(b,Math.min(z,this.walk.distance))).y-.05
      car.visible=!!lift&&Math.min(lift.from,lift.to)===b
      if(car.visible&&lift){
        const preceding=this.walk.sample(b-.55),entry=this.walk.sample(b),yaw=Math.atan2(preceding.x-entry.x,preceding.z-entry.z)
        car.position.set(p.x,p.y,p.z);car.rotation.y=yaw
        const aperture=lift.seconds<1.2?1-lift.seconds/1.2:lift.seconds>5.2?Math.min(1,lift.seconds-5.2):0
        doors.forEach((door,j)=>door.position.x=(j?1:-1)*(.43+aperture*.88))
      }
    }
    this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.camera.position.set(p.x,p.y+1.64,p.z)
    this.camera.rotation.set(this.pitch*.75+Math.atan2(b.y-a.y,Math.hypot(a.x-b.x,a.z-b.z))*.35,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    if(lift){const anchor=Math.min(lift.from,lift.to),prev=this.walk.sample(anchor-.55),q=this.walk.sample(anchor);this.camera.rotation.set(this.pitch,Math.atan2(prev.x-q.x,prev.z-q.z)+this.look,0,'YXZ')}
    r.setRenderTarget(null);r.render(this.scene,this.camera)
  }
  dispose(){this.signs.forEach(s=>{s.t.dispose();s.m.dispose();s.g.dispose()});this.inst.forEach(m=>m.dispose());this.mats.forEach(m=>m.dispose());this.geom.dispose();this.scene.clear()}
}
