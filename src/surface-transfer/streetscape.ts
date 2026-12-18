import * as T from 'three'
import {StreetWalk,type StreetData,type StreetEnd,type Point} from './corridor.ts'
/** Separate metre-scale street scene. The underlying prototype station is not a surveyed
 * interior: join it explicitly at its landing, not by drawing a fictitious street past it. */
export class StreetScene{
  readonly scene=new T.Scene()
  readonly walk:StreetWalk
  readonly camera=new T.PerspectiveCamera(65,1,.05,650)
  look=0;pitch=0
  private materials=new Map<number,T.MeshLambertMaterial>()
  private box=new T.BoxGeometry()
  private glass?:T.InstancedMesh
  private extra:T.BufferGeometry[]=[];private textures:T.Texture[]=[];private labels:T.Material[]=[]
  constructor(data:StreetData,start:StreetEnd){
    this.walk=new StreetWalk(data,start)
    const scene=this.scene;scene.background=new T.Color(0xb9d3db);scene.fog=new T.Fog(0xc1d2d4,90,300)
    scene.add(new T.HemisphereLight(0xfffaf0,0xc7bfad,1.85))
    const sun=new T.DirectionalLight(0xfff1d2,1.25);sun.position.set(-80,130,-32);scene.add(sun)
    const mat=(color:number)=>{let m=this.materials.get(color);if(!m){m=new T.MeshLambertMaterial({color});this.materials.set(color,m)}return m}
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,yaw=0)=>{
      const m=new T.Mesh(this.box,mat(c));m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=yaw;scene.add(m)
    }
    const strip=(a:Point,b:Point,width:number,y:number,c:number)=>{
      const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
      if(l>.01)box((a[0]+b[0])/2,y,(a[1]+b[1])/2,width,.028,l+.035,c,Math.atan2(dx,dz))
    }
    box(60,-.16,-75,680,.19,680,0xb5b3a3)
    for(const road of data.roads){
      const p=road.path,major=['trunk','primary','secondary'].includes(road.class)
      for(let i=1;i<p.length;i++){
        const a=p[i-1],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
        strip(a,b,major?8.4:road.class==='tertiary'?6:4.7,-.051,0x4e565a)
        if(major)for(let u=1.8;u<l-1;u+=7){
          const f=u/l;box(a[0]+dx*f,-.028,a[1]+dz*f,.11,.009,1.8,0xe3dcb7,Math.atan2(dx,dz))
        }
      }
    }
    // Original neutral frontage, not replicas of shop brands or a claim about actual floor counts.
    const panes:T.Matrix4[]=[]
    const dummy=new T.Object3D()
    for(const building of data.buildings){
      // These entrance-containing buildings have no mapped portal opening in their footprint.
      // Keep the OSM records, but do not extrude solid walls across the public approach.
      if(building.ring.length<3||[229549710,166180309].includes(building.osm))continue
      const shape=new T.Shape(building.ring.map(([x,z])=>new T.Vector2(x,-z)))
      const geo=new T.ExtrudeGeometry(shape,{depth:Math.min(75,Math.max(2.7,building.height??5.4)),bevelEnabled:false})
      geo.rotateX(-Math.PI/2);this.extra.push(geo)
      const m=new T.Mesh(geo,mat([0xd5c9b8,0xc0c4bb,0xaabac1,0xd9cec6][building.osm%4]));scene.add(m)
      const height=building.height??5.4
      for(let i=0;i<building.ring.length;i++){
        const a=building.ring[i],b=building.ring[(i+1)%building.ring.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)
        if(l<3)continue
        for(let u=1.7;u<l-1.2;u+=3.9)for(let y=1.6;y<Math.min(14,height-.9);y+=3.1){
          dummy.position.set(a[0]+dx*u/l,y,a[1]+dz*u/l);dummy.rotation.y=Math.atan2(dx,dz)
          dummy.scale.set(.12,1.18,1.35);dummy.updateMatrix();panes.push(dummy.matrix.clone())
        }
      }
    }
    if(panes.length){const windows=this.glass=new T.InstancedMesh(this.box,mat(0x66828a),panes.length);panes.forEach((m,i)=>windows.setMatrixAt(i,m));scene.add(windows)}
    data.edges.forEach((e,i)=>{
      const a=data.nodes[i].xy,b=data.nodes[i+1].xy
      const crossing=e.kind==='crossing'&&e.surface==='asphalt'
      strip(a,b,2.45,crossing?-.004:.018,crossing?0x646664:0xc4bbac)
      if(crossing){
        const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)
        for(let s=.65;s<d-.2;s+=1.25){const f=s/d;box(a[0]+f*dx,.019,a[1]+f*dz,2.22,.015,.43,0xeee8cf,Math.atan2(dx,dz))}
      }
    })
    for(const n of data.nodes)if(n.kerb==='lowered')box(n.xy[0],.045,n.xy[1],1.1,.024,.56,0xe4b44d)
    const mark=(p:Point,next:Point,tag:StreetEnd)=>{
      // Architectural marker, not a copied headhouse. Set back from the reachable endpoint:
      // the player's head must never occupy the sign or a wall. No onward travel is implied.
      const len=Math.hypot(p[0]-next[0],p[1]-next[1]),fx=(p[0]-next[0])/len,fz=(p[1]-next[1])/len
      const x=p[0]+fx*2.35,z=p[1]+fz*2.35,yaw=Math.atan2(fx,fz)
      for(const side of [-1,1]){
        box(x+fz*side*1.3,1.22,z-fx*side*1.3,.15,2.44,.27,0x5b6a69,yaw)
        box(x+fx*.76+fz*side*1.3,1.02,z+fz*.76-fx*side*1.3,.15,2.04,1.4,0xa5afaf,yaw)
      }
      box(x+fx*.55,2.57,z+fz*.55,2.88,.26,1.68,0x526566,yaw)
      box(x+fx*1.5,1.15,z+fz*1.5,2.48,2.3,.13,0x455252,yaw)
      const c=document.createElement('canvas');c.width=448;c.height=176;const ctx=c.getContext('2d')!
      ctx.fillStyle='#1d333c';ctx.fillRect(0,0,448,176);ctx.fillStyle=tag==='A4'?'#ed8295':'#b95396';ctx.fillRect(0,0,15,176)
      ctx.fillStyle='#fff';ctx.font='bold 72px sans-serif';ctx.fillText(tag+'  蔵前',32,85)
      ctx.font='29px sans-serif';ctx.fillText(tag==='A4'?'Asakusa Line · A17':'Oedo Line · E11',32,140)
      const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;this.textures.push(texture)
      const material=new T.SpriteMaterial({map:texture});this.labels.push(material);const sign=new T.Sprite(material)
      sign.position.set(x-fx*.22,2.12,z-fz*.22);sign.scale.set(2.42,.94,1);scene.add(sign)
    }
    mark(data.nodes[0].xy,data.nodes[1].xy,'A4');mark(data.nodes.at(-1)!.xy,data.nodes.at(-2)!.xy,'A6')
  }
  render(renderer:T.WebGLRenderer,aspect:number){
    const p=this.walk.sample(),camera=this.camera
    camera.aspect=aspect;camera.updateProjectionMatrix();camera.position.set(p.x,1.64,p.z)
    // Blend the path tangent across sharp mapped corners, without cutting any position corner.
    const a=this.walk.sample(this.walk.distance-1.2),b=this.walk.sample(this.walk.distance+1.2)
    camera.rotation.set(this.pitch,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    renderer.setRenderTarget(null);renderer.render(this.scene,camera)
  }
  dispose(){this.glass?.dispose();this.box.dispose();this.extra.forEach(g=>g.dispose());this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.labels.forEach(m=>m.dispose());this.scene.clear()}
}
