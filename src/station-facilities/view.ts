import type {Painter} from '../scene/venue.ts'
import * as T from 'three'
import {VerticalSession,flights,liftRise} from './model.ts'

/** A small separate 3D cutaway: the generic station hall does not have a surveyed
 * lift shaft. Each lobby is connected only to its documented floor/fare area. */
export class FacilityView{
  scene=new T.Scene(); camera=new T.PerspectiveCamera(65,1,.03,60)
  private materials=new Map<number,T.MeshStandardMaterial>()
  private cube=new T.BoxGeometry(1,1,1);private textures:T.CanvasTexture[]=[]
  private signs:T.MeshBasicMaterial[]=[]
  private cab=new T.Group()
  private doors:{mesh:T.Mesh,side:number,f:number}[]=[]
  private treads:{mesh:T.Mesh,index:number,start:number,end:number,lane:number,base:number}[]=[]
  constructor(v:VerticalSession){
    const sc=this.scene
    sc.background=new T.Color(0xa5bac6)
    sc.add(new T.HemisphereLight(0xfff6da,0x879baa,2))
    const sun=new T.DirectionalLight(0xfff8ea,1.7);sun.position.set(-5,9,4);sc.add(sun)
    if(v.escalator)this.escalators()
    else this.elevator(v)
  }
  private box(x:number,y:number,s:number,width:number,height:number,len:number,color:number,parent:T.Object3D=this.scene){
    let mat=this.materials.get(color);if(!mat){mat=new T.MeshStandardMaterial({color,roughness:.78});this.materials.set(color,mat)}
    const mesh=new T.Mesh(this.cube,mat);mesh.position.set(x,y,-s);mesh.scale.set(width,height,len);parent.add(mesh);return mesh
  }
  private sign(x:number,y:number,s:number,text:string,flip=false){
    const cv=document.createElement('canvas');cv.width=512;cv.height=96
    const c=cv.getContext('2d')!;c.fillStyle='#1b2e38';c.fillRect(0,0,512,96);c.fillStyle='#f5cf59';c.fillRect(0,0,11,96)
    c.fillStyle='#fff';c.font='600 44px sans-serif';c.textBaseline='middle';c.fillText(text,22,48,472)
    const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;this.textures.push(tex)
    const mat=new T.MeshBasicMaterial({map:tex});this.signs.push(mat)
    const mesh=new T.Mesh(this.cube,mat);mesh.scale.set(2.45,.46,.035);mesh.position.set(x,y,-s);if(flip)mesh.rotation.y=Math.PI
    this.scene.add(mesh)
  }
  private elevator(v:VerticalSession){
    const rise=liftRise(v.id),paid=v.id==='platform-lift'
    this.scene.add(this.cab)
    const doors=(f:number,base:number,parent:T.Group|T.Scene,s:number)=>{
      for(const side of [-1,1])this.doors.push({side,f,mesh:this.box(side*.57,base+1.12,s,1.11,2.24,.06,0x91afb0,parent)})
    }
    for(const f of [0,1]){
      const y=f*rise,street=!paid&&f===1
      this.box(0,y-.12,-1.9,4,.24,3.8,street?0x9da5a4:0xc7beaa)
      for(const side of [-1,1]){
        this.box(side*1.81,y+.68,-1.9,.12,street?1.36:3.25,3.8,0xc9c7bd)
        this.box(side*1.55,y+1.2,.05,.83,2.4,.14,0x8b9192)
      }
      this.box(1.37,y+1.12,-.06,.18,.32,.04,0x2b4958)
      this.box(1.37,y+1.14,-.10,.09,.08,.03,0xf4d175)
      this.box(0,y+.015,-.3,1.95,.03,.17,0xe9be3f)
      this.sign(0,y+2.52,.07,paid?(f?'B1 · Gates':'B3 · Platform'):(f?'1F · A5':'B1 · A5'))
      if(street){this.box(0,y+.42,-3.8,3.7,.84,.16,0x9ebabe);this.sign(0,y+1.53,-3.77,'A5 · Street limit',true)}
      else this.box(0,y+1.35,-3.84,3.74,2.7,.12,0xb0a999)
      doors(f,y,this.scene,.04)
    }
    this.box(0,-.06,.92,2.25,.12,1.91,0x616e71,this.cab)
    this.box(0,2.4,.92,2.25,.12,1.91,0xecf1dc,this.cab)
    this.box(0,1.18,1.93,2.25,2.36,.08,0xb4bdb9,this.cab)
    for(const i of [-1,1]){
      this.box(i*1.12,1.18,.93,.10,2.36,1.89,0xa2abb0,this.cab)
      this.box(i*1.04,.87,.94,.04,.05,1.48,0xe1e4de,this.cab)
    }
    this.box(.65,1.19,1.86,.3,.57,.05,0x283c41,this.cab)
    for(let i=0;i<2;i++)this.box(.65,1.09+i*.2,1.82,.1,.10,.03,0xffdc79,this.cab)
    doors(-1,0,this.cab,.16)
  }
  private escalators(){
    const plank=(a:number,b:number,y:number)=>this.box(0,y-.1,(a+b)/2,3.65,.2,b-a,0xb9b8b0)
    plank(-2.7,0,0);plank(4.8,7.4,1.7);plank(12.2,14.9,3.4)
    for(let k=0;k<flights.length;k++){
      const {a,b,lane}=flights[k],y=k*1.7,n=16,t=(b-a)/n
      for(let i=0;i<n;i++){
        this.box(-lane,y+1.7*(i+1)/n-.08,a+(i+.5)*t,1.52,.16,t+.01,0xbbae94)
        this.box(-lane,y+1.7*(i+1)/n+.005,a+(i+.12)*t,1.49,.012,.04,0xf0d093)
      }
      for(let i=0;i<=n;i++){
        const mesh=this.box(lane,0,a,1.48,.14,t,0x667882)
        this.box(0,.53,.36,.99,.11,.23,0xffce43,mesh)
        this.treads.push({mesh,index:i,start:a,end:b,lane,base:y})
      }
      for(const x of [-1.78,0,1.78]){
        const rail=this.box(x,y+1.7/2+.76,(a+b)/2,.10,.15,Math.hypot(b-a,1.7),0x2a4350)
        rail.rotation.x=Math.atan2(1.7,b-a)
        for(let i=0;i<=5;i++)this.box(x,y+1.7*i/5+.33,a+(b-a)*i/5,.05,.75,.05,0x80959f)
      }
    }
    this.sign(0,2.7,.05,'A6   ↑   1F');this.sign(0,4.35,7.38,'A6   →   ↑');this.sign(0,5.7,14.62,'A6   ·   1F')
    for(const side of [-1,1])this.box(side*1.9,2.2,6,.14,5.2,18.1,0xd2cbb8)
  }
  render(v:VerticalSession,renderer:Painter,aspect:number,yaw:number,pitch:number){
    if(v.escalator)for(const {mesh,index,start,end,base} of this.treads){
      const t=(end-start)/16
      const s=start+index*t+(v.beltTime*.7%t)-t/2
      mesh.visible=s>=start&&s<=end
      mesh.position.z=-s;mesh.position.y=base+1.7*(s-start)/(end-start)-.07
    }
    else{
      this.cab.position.y=v.car*liftRise(v.id)
      for(const d of this.doors)d.mesh.position.x=d.side*(.57+1.10*(d.f===-1||v.car===d.f?v.door:0))
    }
    const cam=this.camera;cam.aspect=aspect;cam.updateProjectionMatrix();cam.position.set(v.x,v.level+1.55,-v.s)
    cam.rotation.set(pitch,yaw,0,'YXZ')
    renderer.render(this.scene,cam)
  }
  dispose(){this.scene.clear();this.cube.dispose();for(const m of this.materials.values())m.dispose();for(const m of this.signs)m.dispose();for(const t of this.textures)t.dispose()}
}
