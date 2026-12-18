import * as T from 'three'
import type {Course} from '../course.ts'
import {crossingPose,installSites,setRinging,type Consist,type Crossing} from '../crossings.ts'
import {gapAt} from './way.ts'

const yellow=0xffc225,black=0x23252a,metal=0x777b79
type Mechanism={group:T.Group;arms:T.Group[];lights:T.Mesh[];deck:T.BufferGeometry}
const upright=new T.Euler()
/** Original procedural models; shared geometry and culled by course distance. */
export class CrossingScenery {
  private box=new T.BoxGeometry(1,1,1)
  private sphere=new T.SphereGeometry(1,8,6)
  private body=new T.MeshStandardMaterial({vertexColors:false,roughness:.85})
  private road=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide})
  private red=new T.MeshBasicMaterial({color:0xff352e,toneMapped:false})
  private unlit=new T.MeshStandardMaterial({color:0x451719})
  private sites:Crossing[]=[]
  private active=new Map<number,Mechanism>()
  private scene:T.Scene
  private course:Course
  constructor(scene:T.Scene,c:Course){this.scene=scene;this.course=c}
  async load(){this.sites=await installSites(this.course,gapAt)}
  private build(s:Crossing){
    const c=this.course,g=new T.Group(),f=c.frame(s.d)
    g.name='Crossing '+s.id;g.position.set(f.x,f.y,f.z);g.rotation.set(f.pitch,f.yaw,0,'YXZ')
    const slope=s.slope, norm=Math.hypot(1,slope), w=s.width/2, g2=s.gap
    const vertices:number[]=[],colors:number[]=[]
    function strip(a:number,b:number,z0:number,z1:number,y:number,col:number){
      const color=new T.Color(col)
      for(const [x,z] of [[a,z0],[b,z1],[b,z0],[a,z0],[a,z1],[b,z1]]){
        vertices.push(x,y,z*norm-x*slope);colors.push(color.r,color.g,color.b)
      }
    }
    // A real flangeway on either side of each modelled rail. Panel tops sit
    // just below rail head; paths, collision and wheel positions are unchanged.
    const rail=(c.line.train.gauge+.067)/2
    const tracks=[-rail,rail,g2-rail,g2+rail].sort((a,b)=>a-b)
    const ext=16,gap=.104
    let start=-ext
    for(const stop of [...tracks,g2+ext+gap]){
      strip(start,stop-gap,-w,w,-.046,0x66696a)
      for(const side of [-1,1])strip(start,stop-gap,side*(w-.23),side*(w-.12),-.041,0xe9e7d6)
      start=stop+gap
    }
    // Road stop lines only when control equipment is documented.
    if(s.light||s.gate)for(const x of [-8,g2+8])strip(x-.16,x+.16,-w+.3,w-.3,-.04,0xeee9dc)
    const deck=new T.BufferGeometry();deck.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    deck.setAttribute('color',new T.Float32BufferAttribute(colors,3));deck.computeVertexNormals()
    g.add(new T.Mesh(deck,this.road))
    const blocks:{m:T.Matrix4;col:number}[]=[],arms:T.Group[]=[],lights:T.Mesh[]=[]
    const block=(x:number,y:number,z:number,a:number,b:number,d:number,col:number,rot=upright)=>{
      blocks.push({m:new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(rot),new T.Vector3(a,b,d)),col})
    }
    // Arm runs across the roadway, never across the rails. Keep the swept
    // envelope wholly outside both rolling-stock paths, even on oblique roads.
    const roadDir=new T.Vector3(1/norm,0,-slope/norm),crossDir=new T.Vector3(slope/norm,0,1/norm)
    const armBasis=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),crossDir)
    const equipment=(side:number,both:boolean)=>{
      const halfArm=s.gate==='half'||s.gate==='double_half'
      const extent=halfArm?w*.95:w*1.85
      const clear=c.line.train.width/2+1.55+Math.abs(crossDir.x)*(2*w+.75)
      const centreX=side<0?-clear:g2+clear
      const centre=new T.Vector3(centreX,0,-slope*centreX)
      const edge=both?-side:side
      const base=centre.clone().addScaledVector(crossDir,(w+.3)*edge).addScaledVector(roadDir,both?side*.7:0)
      const {x,z}=base
      block(x,.52,z,.40,1.05,.43,metal)
      if(!both&&(s.light||s.gate)){
        for(let k=0;k<9;k++)block(x,1.13+k*.23,z,.13,.235,.13,k%2?black:yellow)
        for(const tilt of [-1,1])block(x,2.92,z,.97,.14,.13,yellow,new T.Euler(0,Math.atan2(-crossDir.z,crossDir.x),tilt*.76,'YXZ'))
      }
      if(s.gate){
        const parent=new T.Group(),arm=new T.Group()
        parent.position.set(x,1,z);parent.quaternion.copy(armBasis)
        if(edge>0)parent.rotateY(Math.PI)
        const bat=new T.InstancedMesh(this.box,this.body,10);bat.name='striped crossing arm'
        for(let i=0;i<10;i++){
          bat.setMatrixAt(i,new T.Matrix4().makeScale(extent/10+.005,.088,.083).setPosition((i+.5)*extent/10,0,0))
          bat.setColorAt(i,new T.Color(i%2?black:yellow))
        }
        arm.add(bat);parent.add(arm);g.add(parent);arms.push(arm)
      }
      if(s.light&&!both){
        for(const phase of [0,1]){
          const p=base.clone().addScaledVector(crossDir,(phase-.5)*.36)
          block(p.x,2.27,p.z,.27,.28,.27,black)
          p.addScaledVector(roadDir,side*.14)
          const bulb=new T.Mesh(this.sphere,this.unlit);bulb.position.set(p.x,2.27,p.z);bulb.scale.setScalar(.12)
          bulb.userData.phase=phase;lights.push(bulb);g.add(bulb)
        }
      }
    }
    if(s.gate||s.light)for(const side of [-1,1]){equipment(side,false);if(s.gate==='double_half')equipment(side,true)}
    if(blocks.length){
      const mesh=new T.InstancedMesh(this.box,this.body,blocks.length)
      blocks.forEach(({m,col},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(col))})
      g.add(mesh)
    }
    this.scene.add(g)
    return {group:g,arms,lights,deck}
  }
  update(position:number,elapsed:number,opposing:readonly number[]=[]){
    const trains:Consist[]=[{position,direction:1,half:this.course.halfTrain},...opposing.map(p=>({position:p,direction:-1 as const,half:this.course.halfTrain}))]
    const ringing:number[]=[]
    for(const s of this.sites){
      let m=this.active.get(s.id)
      if(Math.abs(s.d-position)>this.course.halfTrain+340){
        if(m){this.drop(m);this.active.delete(s.id)}
        continue
      }
      if(!m){m=this.build(s);this.active.set(s.id,m)}
      const p=crossingPose(s.d,s.cut,trains,elapsed)
      for(const arm of m.arms)arm.rotation.z=(1-p.closed)*1.46
      for(const l of m.lights)l.material=p.flash===l.userData.phase?this.red:this.unlit
      if(s.bell&&p.warning)ringing.push(s.d)
    }
    setRinging(this.course,ringing)
  }
  private drop(m:Mechanism){
    m.group.removeFromParent();m.deck.dispose()
    m.group.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()})
  }
  dispose(){
    setRinging(this.course,[]);for(const m of this.active.values())this.drop(m);this.active.clear()
    for(const x of [this.box,this.sphere,this.body,this.road,this.red,this.unlit])x.dispose()
  }
}
