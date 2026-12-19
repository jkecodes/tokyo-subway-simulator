import * as T from 'three'
import {ends,length,PublicWalk,sample,section,type End} from './walk.ts'

/** Original continuous covered walkway. Geometry and collision share the same centreline.
 * Architecture is illustrative; neither textures nor meshes are taken from the operator. */
export class AzabudaiView {
  readonly walk:PublicWalk
  look=0;pitch=0
  private scene=new T.Scene();private camera=new T.PerspectiveCamera(67,1,.055,105)
  private geometry:T.BufferGeometry[]=[];private mats:T.Material[]=[];private maps:T.Texture[]=[];private inst:T.InstancedMesh[]=[]
  constructor(from:End){
    this.walk=new PublicWalk(from)
    const scene=this.scene
    scene.background=new T.Color(0xaaa493);scene.fog=new T.FogExp2(0xa9a290,.017)
    scene.add(new T.HemisphereLight(0xfff4dd,0xafabac,2.35))
    const sun=new T.DirectionalLight(0xffffed,1.2);sun.position.set(-4,6,8);scene.add(sun)
    const materials=new Map<number,T.MeshStandardMaterial>()
    const material=(color:number)=>{let m=materials.get(color);if(!m){m=new T.MeshStandardMaterial({color,roughness:.73,side:T.DoubleSide});materials.set(color,m);this.mats.push(m)}return m}
    const instances=new Map<number,T.Matrix4[]>(),dummy=new T.Object3D()
    const frame=(d:number,lat:number,h:number)=>{const s=sample(d);return {x:s.x-s.dz*lat,z:s.z+s.dx*lat,y:h,theta:Math.atan2(s.dx,s.dz)}}
    const box=(c:number,d:number,lat:number,h:number,w:number,y:number,depth:number)=>{
      const f=frame(d,lat,h);dummy.position.set(f.x,h,f.z);dummy.rotation.set(0,f.theta,0);dummy.scale.set(w,y,depth);dummy.updateMatrix()
      if(!instances.has(c))instances.set(c,[]);instances.get(c)!.push(dummy.matrix.clone())
    }
    const extent=(s:number)=>2.80+1.15*Math.exp(-(((s-72)/25)**2))+.70*Math.exp(-(((s-441)/39)**2))
    const ceil=(s:number)=>3.62+.92*Math.exp(-(((s-72)/27)**2))+.65*Math.exp(-(((s-441)/40)**2))
    // Continuous ribbons rather than rotated overlapping floor slabs: no daylight gaps at elbows.
    const strip=(c:number,a:(d:number)=>[number,number],b:(d:number)=>[number,number])=>{
      const pos:number[]=[],idx:number[]=[]
      for(let i=0;i<=length;i++){for(const edge of [a(i),b(i)]){const f=frame(i,edge[0],edge[1]);pos.push(f.x,f.y,f.z)}
        if(i>0){const k=i*2;idx.push(k-2,k,k-1,k-1,k,k+1)}}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
      this.geometry.push(g);scene.add(new T.Mesh(g,material(c)))
    }
    strip(0xc8beac,s=>[-extent(s),0],s=>[extent(s),0]);strip(0xddd3bb,s=>[-extent(s),ceil(s)],s=>[extent(s),ceil(s)])
    for(const side of [-1,1]){
      strip(0xd5c5ae,s=>[side*extent(s),0],s=>[side*extent(s),ceil(s)])
      strip(0x655950,s=>[side*(extent(s)-.04),.01],s=>[side*(extent(s)-.04),.27])
      strip(0x94816c,()=>[side*1.92,.006],()=>[side*1.98,.006])
      strip(0xffe5b1,s=>[side*(extent(s)-.28),ceil(s)-.04],s=>[side*(extent(s)-.46),ceil(s)-.04])
    }
    for(let s=1;s<length-1;s+=3){
      const w=extent(s),h=ceil(s),part=section(s)
      box(0xa99f8d,s,0,.009,w*1.94,.012,.018)
      for(const side of [-1,1]){
        if(part==='Garden Plaza'||part==='Azabudai Hills Market'){
          box(0x536566,s,side*(w-.12),1.69,.10,2.54,2.54)
          box(0x8e7357,s-.80,side*(w-.18),1.7,.09,2.65,.08)
          box(0xc5ad84,s,side*(w-.16),2.96,.16,.11,2.56)
        }else{
          box(0xb6aa96,s,side*(w-.03),1.6,.05,2.95,.055)
          if(part==='Central Walk')box(0x85715d,s,side*(w-.13),1.09,.21,.09,2.96)
        }
      }
      if((s-1)%9===0)box(0xfff1d1,s,0,h-.04,.62,.05,1.51)
    }
    const g=new T.BoxGeometry();this.geometry.push(g)
    for(const [col,list] of instances){const m=new T.InstancedMesh(g,material(col),list.length);list.forEach((v,i)=>m.setMatrixAt(i,v));m.computeBoundingSphere();scene.add(m);this.inst.push(m)}
    // Two physically separate faces. Text facing a returning passenger must not be mirrored.
    const sign=(s:number,end:End,part:string)=>{
      const c=document.createElement('canvas');c.width=1024;c.height=250
      const ctx=c.getContext('2d')!,e=ends[end]
      ctx.fillStyle='#263e3b';ctx.fillRect(0,0,1024,250);ctx.fillStyle='#b0b59d';ctx.fillRect(0,0,15,250)
      ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.font='bold 64px "Noto Sans JP Variable", sans-serif';ctx.fillText('↑ '+e.station+'駅　'+e.exit+'番出口',36,74)
      ctx.font='40px sans-serif';ctx.fillStyle='#e6e8d9';ctx.fillText(e.en+'  ·  '+part,41,179)
      const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;this.maps.push(t)
      const mat=new T.MeshBasicMaterial({map:t});this.mats.push(mat);const geo=new T.PlaneGeometry(3.1,.76);this.geometry.push(geo)
      const p=frame(s,0,2.85),f=sample(s);const m=new T.Mesh(geo,mat);m.rotation.y=p.theta+(end==='N05'?Math.PI:0)
      const off=end==='N05'?-.035:.035;m.position.set(p.x+f.dx*off,p.y,p.z+f.dz*off);scene.add(m)
    }
    for(const d of [4,62,128,210,301,385,458,530,606,683,696])for(const e of ['H05','N05'] as const)sign(d,e,section(d))
  }
  move(forward:number,across:number){this.walk.move(forward*Math.cos(this.look)+across*Math.sin(this.look),across*Math.cos(this.look)-forward*Math.sin(this.look))}
  render(renderer:T.WebGLRenderer,aspect:number){const e=this.walk.eye,c=this.camera;c.aspect=aspect;c.updateProjectionMatrix();c.position.set(e.x,1.62,e.z);c.rotation.set(this.pitch,e.yaw+this.look,0,'YXZ');renderer.setRenderTarget(null);renderer.render(this.scene,c)}
  dispose(){for(const i of this.inst)i.dispose();for(const g of this.geometry)g.dispose();for(const m of this.mats)m.dispose();for(const m of this.maps)m.dispose();this.scene.clear()}
}
