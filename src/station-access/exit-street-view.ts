import * as T from 'three'
import {PathWalk} from '../shibuya/street.ts'
import {terrainGrid,wellContains,type ExitStreet,type Ground,type Headhouse,type TerrainGrid} from './exit-street.ts'
import type {RealExit} from './exits.ts'

/** Separate metre-scale street scene at a real exit, for any station. Terrain is the GSI DEM;
 * streets and (where packaged) building footprints are OSM (ODbL). Headhouse walls, roofs, stair
 * layout and colours are schematic; the structure stands on the mapped outline where there is one. */
export class ExitStreetView{
  readonly scene=new T.Scene();readonly camera=new T.PerspectiveCamera(65,1,.05,700)
  readonly walk:PathWalk;readonly model:ExitStreet;readonly grid:TerrainGrid
  look=0;pitch=0
  private disposables:{dispose():void}[]=[]
  private mats=new Map<number,T.MeshLambertMaterial>();private geom=new T.BoxGeometry()
  readonly ground:Ground
  constructor(model:ExitStreet,ground:Ground,label:(e:RealExit)=>{title:string;sub:string},accent='#d8a23a'){
    this.model=model;this.ground=ground;this.walk=new PathWalk(model.path)
    const scene=this.scene
    scene.background=new T.Color(0xb9d3db);scene.fog=new T.Fog(0xc1d2d4,80,260)
    scene.add(new T.HemisphereLight(0xfffaf0,0xc7bfad,1.85))
    const sun=new T.DirectionalLight(0xfff1d2,1.25);sun.position.set(-80,130,-32);scene.add(sun)
    const mat=(c:number)=>{let m=this.mats.get(c);if(!m){m=new T.MeshLambertMaterial({color:c});this.mats.set(c,m)}return m}
    const buckets=new Map<number,T.Matrix4[]>(),tmp=new T.Object3D()
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,yaw=0)=>{
      tmp.position.set(x,y,z);tmp.rotation.set(0,yaw,0);tmp.scale.set(w,h,d);tmp.updateMatrix()
      const q=buckets.get(c)??[];q.push(tmp.matrix.clone());buckets.set(c,q)
    }
    const houses:{exit:RealExit;house:Headhouse}[]=[{exit:model.exit,house:model.house},...(model.target?[model.target]:[])]
    const open=(x:number,z:number,m:number)=>houses.some(h=>wellContains(h.house,h.exit.x,h.exit.z,x,z,m))
    const grid=this.grid=terrainGrid(model.path,ground,(x,z)=>open(x,z,.75))
    {
      const {x0,z0,nx,nz,step,heights}=grid,pos:number[]=[],index:number[]=[]
      for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)pos.push(x0+i*step,heights[j*(nx+1)+i],z0+j*step)
      for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){if(grid.open[j*nx+i])continue;const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;index.push(a,c,b,b,c,d)}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
      this.disposables.push(g);scene.add(new T.Mesh(g,mat(0xb3b0a4)))
    }
    for(const w of model.ways)for(let i=1;i<w.path.length;i++){
      const a=w.path[i-1],b=w.path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(l/4)),yaw=Math.atan2(b[0]-a[0],b[1]-a[1])
      for(let k=0;k<n;k++){
        const f=(k+.5)/n,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f
        if(open(x,z,.4))continue
        box(x,ground(x,z)+.03,z,Math.max(1.2,w.width),.05,l/n+.05,w.width>3.5?0x51585b:0xc4bbac,yaw)
      }
    }
    const shelters=new Set(houses.filter(h=>h.house.kind==='osm').map(h=>h.house.osm))
    const cx=(grid.x0+grid.nx*grid.step/2),cz=(grid.z0+grid.nz*grid.step/2)
    model.buildings.forEach((b,n)=>{
      const osm=(b as {osm?:number}).osm
      if(b.ring.length<3||(osm!==undefined&&shelters.has(osm))||houses.some(h=>h.house.kind==='osm'&&h.house.ring===b.ring))return
      const bx=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,bz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length
      if(Math.abs(bx-cx)>grid.nx*grid.step/2+40||Math.abs(bz-cz)>grid.nz*grid.step/2+40)return
      const hs=b.ring.map(([x,z])=>ground(x,z)),low=Math.min(...hs)-.5,high=Math.max(...hs)+Math.max(3,b.height)
      const g=new T.ExtrudeGeometry(new T.Shape(b.ring.map(([x,z])=>new T.Vector2(x,-z))),{depth:high-low,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,low,0)
      this.disposables.push(g);scene.add(new T.Mesh(g,mat([0xd5c9b8,0xc0c4bb,0xaabac1,0xd9cec6][n%4])))
    })
    for(const {exit,house:h} of houses){
      if(h.kind==='none')continue
      const top=ground(exit.x,exit.z),yaw=Math.atan2(h.ux,h.uz),hs=h.ring.map(([x,z])=>ground(x,z)),floor=Math.max(...hs)+.02,base=Math.min(...hs)-.3
      const at=(u:number,v:number):[number,number]=>[exit.x+h.ux*u-h.uz*v,exit.z+h.uz*u+h.ux*v]
      const r=h.ring,doorW=(h.width||2.6)+1
      for(let i=0;i<r.length;i++){
        const a=r[i],b=r[(i+1)%r.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.2)continue
        const ex=(b[0]-a[0])/l,ez=(b[1]-a[1])/l,s0=(exit.x-a[0])*ex+(exit.z-a[1])*ez
        // The wall the exit faces out through is open for the doorway.
        const nx=-ez,nz=ex,facing=Math.abs((exit.x-a[0])*nx+(exit.z-a[1])*nz)<.7&&s0>-.5&&s0<l+.5
        const gaps:[number,number][]=facing?[[0,s0-doorW/2],[s0+doorW/2,l]]:[[0,l]]
        // Walls run from below the lowest ground under the outline (never floating on a slope) to the roof.
        for(const [s1,s2] of gaps)if(s2-s1>.1){const m=(s1+s2)/2,hh=floor+h.height-base;box(a[0]+ex*m,base+hh/2,a[1]+ez*m,.22,hh,s2-s1,0x6d7676,Math.atan2(ex,ez))}
        if(facing)box(a[0]+ex*s0,floor+h.height-.3,a[1]+ez*s0,.24,.6,doorW,0x6d7676,Math.atan2(ex,ez))
      }
      const roof=new T.ExtrudeGeometry(new T.Shape(r.map(([x,z])=>new T.Vector2(x,-z))),{depth:.25,bevelEnabled:false})
      roof.rotateX(-Math.PI/2);roof.translate(0,floor+h.height,0);this.disposables.push(roof);scene.add(new T.Mesh(roof,mat(0x5f6a6a)))
      if(h.length){
        // Paving over the cells cut around the well, the well walls, and the stair going down.
        // Draped in 1 m pieces so no slab floats above sloping ground.
        for(let u=-1.64;u<h.length+1.64;u+=1)for(let v=-(h.width/2+1.64);v<h.width/2+1.64;v+=1){
          const uc=u+.5,vc=v+.5;if(uc>0&&uc<h.length&&Math.abs(vc)<h.width/2)continue
          const [x,z]=at(uc,vc);box(x,ground(x,z)+.02,z,1.02,.08,1.02,0xbdb5a6,yaw)
        }
        for(const side of [-1,1]){const [x,z]=at(h.length/2,side*(h.width/2+.1));box(x,top-2.3+.5,z,.2,5.6,h.length,0x8d9493,yaw)}
        {const [x,z]=at(h.length+.1,0);box(x,top-2.3+.5,z,h.width+.4,5.6,.2,0x8d9493,yaw)}
        const depth=4.6,n=Math.round(depth/.17)
        for(let i=0;i<n;i++){const u=(i+.5)*h.length/n,[x,z]=at(u,0);box(x,top-(i+.5)*depth/n,z,h.width,.17,h.length/n+.02,0xb9b6ad,yaw)}
        {const [x,z]=at(h.length-.15,0);box(x,top-depth+1.2,z,h.width-.2,2.4,.05,0xf2efe2,yaw)}
        for(const side of [-1,1]){const [x,z]=at(h.length/2,side*(h.width/2+.12));box(x,top+.55,z,.08,1.1,h.length,0x9aa3a6,yaw)}
      }
      const t=label(exit),c=document.createElement('canvas');c.width=448;c.height=176;const ctx=c.getContext('2d')!
      ctx.fillStyle='#22272b';ctx.fillRect(0,0,448,176);ctx.fillStyle=accent;ctx.fillRect(0,0,15,176)
      ctx.fillStyle='#fff';ctx.font='bold 64px sans-serif';ctx.fillText(t.title,32,80,400);ctx.font='30px sans-serif';ctx.fillText(t.sub,32,140,400)
      const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const sm=new T.SpriteMaterial({map:tex});this.disposables.push(tex,sm)
      const sign=new T.Sprite(sm);const [sx,sz]=at(-.5,0);sign.position.set(sx,floor+h.height+.75,sz);sign.scale.set(2.4,.94,1);scene.add(sign)
    }
    for(const [c,arr] of buckets){const mesh=new T.InstancedMesh(this.geom,mat(c),arr.length);arr.forEach((m,i)=>mesh.setMatrixAt(i,m));this.disposables.push(mesh);scene.add(mesh)}
  }
  /** Eye position (exposed for tests): on the drawn ground, 1.64 m up. */
  eye(distance=this.walk.distance){const p=this.walk.sample(distance);return {x:p.x,y:this.ground(p.x,p.z)+1.64,z:p.z}}
  render(renderer:T.WebGLRenderer,aspect:number){
    const p=this.eye(),camera=this.camera
    camera.aspect=aspect;camera.updateProjectionMatrix();camera.position.set(p.x,p.y,p.z)
    const a=this.walk.sample(this.walk.distance-1.2),b=this.walk.sample(this.walk.distance+1.2)
    camera.rotation.set(this.pitch,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    renderer.setRenderTarget(null);renderer.render(this.scene,camera)
  }
  dispose(){this.disposables.forEach(d=>d.dispose());this.mats.forEach(m=>m.dispose());this.geom.dispose();this.scene.clear()}
}
