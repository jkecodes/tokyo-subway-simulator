import {bindApron,floorIndex,type Apron} from './station-lighting.ts'
import {stationMesh,type Fixture} from './station-models.ts'
import * as T from 'three'
import type {Course,Frame} from '../course.ts'
import type {Surfaces} from './materials.ts'
export const PI=Math.PI, HALF=PI/2
export type Shade=string|number|T.Color
export type ProfilePoint=[x:number,y:number,brightness?:number]
type Buffer={bake?:number[];p:number[],uv:number[],c:number[],i:number[]}
type Collection={shape:T.BufferGeometry;material:T.Material;matrices:number[];colors:number[]}
const white=new T.Color(0xffffff)
const instanceColor=new T.Color(),rodMatrix=new T.Matrix4()
const yAxis=new T.Vector3(0,1,0)
const unitBox=new T.BoxGeometry()
const unitTube=new T.CylinderGeometry(.5,.5,1,10,1)
const unitPillar=new T.CylinderGeometry(.5,.5,1,28,1)
const unitPlane=new T.PlaneGeometry()
const tmp=new T.Object3D(),quat=new T.Quaternion(),axis=new T.Vector3(),tmpVec=new T.Vector3(),tmpScale=new T.Vector3()
export function random(seed:number){
  let n=seed|0
  return ()=>((n=(Math.imul(n,1664525)+1013904223)|0)>>>0)/4294967296
}
export const tint=(s:Shade,b:number)=>new T.Color(s).multiplyScalar(b)
export function coord(p:Frame,x:number,y:number){
  return new T.Vector3(p.x-p.dz*x,p.y+y,p.z+p.dx*x)
}
export class Batch{
  course:Course
  kit:Surfaces
  group=new T.Group()
  private frames=new Map<number,Frame>()
  private collections=new Map<string,Collection>()
  private meshes=new Map<string,Buffer>()
  private ownGeometry:T.BufferGeometry[]=[]
  private instances:T.InstancedMesh[]=[]
  private slideAxes?:Float32Array[]
  private translation=0
  private signs?:Set<string>
  ownSign(key:string){
    this.signs??=new Set()
    if(!this.signs.has(key)){this.signs.add(key);this.kit.ownSign(key)}
  }
  constructor(course:Course,kit:Surfaces,name=''){
    this.course=course;this.kit=kit;this.group.name=name
  }
  frame(d:number){
    let p=this.frames.get(d)
    if(!p){p=this.course.frame(d);this.frames.set(d,p)}
    return p
  }
  coord(d:number,x:number,y:number){return coord(this.frame(d),x,y)}
  /** d = distance along track, x = right, y = railhead height. */
  place(shape:T.BufferGeometry,material:string,d:number,x:number,y:number,w:number,h:number,length:number,color:Shade=white,ry=0,rx=0,rz=0){
    const p=this.frame(d)
    tmp.position.set(p.x-p.dz*x,p.y+y,p.z+p.dx*x)
    tmp.scale.set(w,h,length)
    tmp.rotation.set(rx,p.yaw+ry,rz,'YXZ')
    tmp.updateMatrix()
    this.add(shape,material,tmp.matrix,color)
  }
  add(shape:T.BufferGeometry,key:string,matrix:T.Matrix4,color:Shade){
    const hash=shape.id+'-'+key
    let col=this.collections.get(hash)
    if(!col){
      col={shape,material:this.kit.material(key,!!shape.getAttribute('color')),matrices:[],colors:[]}
      this.collections.set(hash,col)
    }
    // Pack values immediately. Track fittings otherwise keep thousands of
    // short-lived Matrix4 / Color objects alive until the batch is finished.
    matrix.toArray(col.matrices,col.matrices.length)
    instanceColor.set(color).toArray(col.colors,col.colors.length)
  }
  model(name:Fixture,d:number,x:number,y:number,w:number,h:number,l:number,yaw=0){
    const shape=stationMesh(name)
    if(!shape)return false
    this.place(shape,'paint',d,x,y,w,h,l,white,yaw)
    return true
  }
  box(key:string,d:number,x:number,y:number,w:number,h:number,l:number,c:Shade=white,ry=0,rx=0,rz=0){
    this.place(unitBox,key,d,x,y,w,h,l,c,ry,rx,rz)
  }
  block(key:string,x:number,y:number,z:number,w:number,h:number,l:number,c:Shade=white,yaw=0){
    tmp.position.set(x,y,z);tmp.scale.set(w,h,l);tmp.rotation.set(0,yaw,0)
    tmp.updateMatrix();this.add(unitBox,key,tmp.matrix,c)
  }
  pole(key:string,d:number,x:number,y:number,r:number,h:number,c:Shade=white){
    this.place(r>.16?unitPillar:unitTube,key,d,x,y,r*2,h,r*2,c)
  }
  face(key:string,d:number,x:number,y:number,w:number,h:number,yaw:number,c:Shade=white,rx=0){
    this.place(unitPlane,key,d,x,y,w,h,1,c,yaw,rx)
  }
  rod(key:string,a:T.Vector3,b:T.Vector3,r:number,color:Shade=white,width=0){
    axis.subVectors(b,a);const len=axis.length()
    if(len<.00001)return
    quat.setFromUnitVectors(yAxis,axis.normalize())
    tmpVec.addVectors(a,b).multiplyScalar(.5)
    tmpScale.set(width||2*r,len,2*r)
    this.add(width?unitBox:unitTube,key,rodMatrix.compose(tmpVec,quat,tmpScale),color)
  }
  pipe(key:string,start:number,end:number,x:number,y:number,r:number,color:Shade=white){
    this.rod(key,this.coord(start,x,y),this.coord(end,x,y),r,color)
  }
  /** Sweep a profile through a curve. UVs in metres keep texture detail constant. */
  sweep(key:string,a:number,b:number,points:ProfilePoint[],color:Shade=white,tile=1,step=3.2,shift?:((d:number)=>number),lum?:((d:number,x:number,y:number)=>number),apron?:Apron){
    if(b<=a+.0001)return
    let buf=this.meshes.get(key)
    if(!buf){buf={p:[],uv:[],c:[],i:[]};this.meshes.set(key,buf)}
    const rgb=new T.Color(color),parts=Math.ceil((b-a)/step),span=points.length
    // V is metres along the line, so it reaches tens of thousands of tiles kilometres
    // from a course's start (目黒 on the 南北/三田 through routes: d≈26 km, a 0.304 m tactile
    // tile → v≈87 000, past the half-float limit of 65 504; the 2.12 m granite floor → v≈12 500,
    // where a half float steps by 8 whole tiles). Reduced-precision texture coordinates then
    // sample one texel for the whole floor. Drop whole tiles only: the fraction of d/tile, and
    // so every seam with the neighbouring batch, is unchanged.
    const origin=Math.floor(a/tile)
    const diffs=[0]
    for(let j=1;j<span;j++)diffs[j]=diffs[j-1]+Math.hypot(points[j][0]-points[j-1][0],points[j][1]-points[j-1][1])
    for(let i=0;i<=parts;i++){
      const d=a+(b-a)*i/parts,p=this.frame(d),offset=shift?shift(d):0
      for(let j=0;j<span;j++){
        const [xx,y,k]=points[j]
        const x=xx+offset
        const index=buf.p.length/3
        const brightness=(k??1)*(lum?lum(d,x,y):1)
        buf.p.push(p.x-p.dz*x,p.y+y,p.z+p.dx*x)
        buf.c.push(rgb.r*brightness,rgb.g*brightness,rgb.b*brightness)
        buf.uv.push(diffs[j]/tile,d/tile-origin)
        if(apron)(buf.bake??=[]).push(floorIndex(apron,d,x))
        // Vertical winding also works for the inside of arches with DoubleSide.
        if(i&&j)buf.i.push(index-span-1,index-span,index,index-span-1,index,index-1)
      }
    }
  }
  /** A flat slab of `thick` metres across the track at d, outlined in track-local
   * (x right, y above the rail head) metres, with holes. Faces, rim and UVs in metres. */
  panel(key:string,d:number,thick:number,outer:[number,number][],holes:[number,number][][],color:Shade=white,tile=2){
    let buf=this.meshes.get(key)
    if(!buf){buf={p:[],uv:[],c:[],i:[]};this.meshes.set(key,buf)}
    const rgb=new T.Color(color),rings=[outer,...holes]
    const tris=T.ShapeUtils.triangulateShape(outer.map(([x,y])=>new T.Vector2(x,y)),holes.map(h=>h.map(([x,y])=>new T.Vector2(x,y))))
    const flat=rings.flat()
    const near=this.frame(d-thick/2),far=this.frame(d+thick/2)
    const vertex=(p:Frame,x:number,y:number,u:number,v:number)=>{
      buf!.p.push(p.x-p.dz*x,p.y+y,p.z+p.dx*x);buf!.uv.push(u/tile,v/tile);buf!.c.push(rgb.r,rgb.g,rgb.b)
      return buf!.p.length/3-1
    }
    for(const [side,p] of [[1,near],[-1,far]] as const){
      const base=buf.p.length/3
      for(const [x,y] of flat)vertex(p,x,y,x,y)
      for(const [i,j,k] of tris){
        // Counter-clockwise in (x, y) faces towards smaller d.
        const [a,b2,c2]=[flat[i],flat[j],flat[k]],ccw=(b2[0]-a[0])*(c2[1]-a[1])-(b2[1]-a[1])*(c2[0]-a[0])>0
        if(ccw===(side>0))buf.i.push(base+i,base+j,base+k)
        else buf.i.push(base+i,base+k,base+j)
      }
    }
    for(const ring of rings)for(let n=0;n<ring.length;n++){
      const [x0,y0]=ring[n],[x1,y1]=ring[(n+1)%ring.length],len=Math.hypot(x1-x0,y1-y0)
      if(len<1e-6)continue
      const a=vertex(near,x0,y0,0,0),b2=vertex(near,x1,y1,len,0),c2=vertex(far,x1,y1,len,thick),e=vertex(far,x0,y0,0,thick)
      buf.i.push(a,b2,c2,a,c2,e)
    }
  }
  finish(){
    for(const {shape,material,matrices,colors} of this.collections.values()){
      const mesh=new T.InstancedMesh(shape,material,matrices.length/16)
      mesh.receiveShadow=material instanceof T.MeshStandardMaterial
      mesh.castShadow=mesh.receiveShadow&&!material.transparent
      mesh.instanceMatrix.array.set(matrices)
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3)
      mesh.computeBoundingSphere()
      this.instances.push(mesh)
      this.group.add(mesh)
    }
    this.collections.clear()
    for(const [key,b] of this.meshes){
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.Float32BufferAttribute(b.p,3))
      geom.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
      geom.setAttribute('color',new T.Float32BufferAttribute(b.c,3))
      if(b.bake?.length===b.p.length/3)bindApron(geom,b.bake)
      geom.setIndex(b.i)
      geom.computeVertexNormals();geom.computeBoundingSphere()
      const mesh=new T.Mesh(geom,this.kit.material(key,true))
      mesh.receiveShadow=true
      this.ownGeometry.push(geom)
      this.group.add(mesh)
    }
    this.meshes.clear();this.frames.clear()
    return this
  }
  /** Translate all of a gate's leaves along their local Z axes. */
  slide(distance:number){
    if(distance===this.translation)return
    // Repeatedly adding small deltas to a Float32 world position can
    // move a leaf by centimetres after a reversal. Store the closed
    // position and the unit direction once, only for moving parts.
    this.slideAxes??=this.instances.map(mesh=>{
      const a=mesh.instanceMatrix.array,axes=new Float32Array(mesh.count*4)
      for(let j=0,k=0;j<a.length;j+=16,k+=4){
        const length=Math.hypot(a[j+8],a[j+10])||1
        axes[k]=a[j+12];axes[k+1]=a[j+14]
        axes[k+2]=a[j+8]/length;axes[k+3]=a[j+10]/length
      }
      return axes
    })
    this.translation=distance
    for(let i=0;i<this.instances.length;i++){
      const mesh=this.instances[i],a=mesh.instanceMatrix.array,axes=this.slideAxes[i]
      for(let j=0,k=0;j<a.length;j+=16,k+=4){
        a[j+12]=axes[k]-distance*axes[k+2]
        a[j+14]=axes[k+1]-distance*axes[k+3]
      }
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  dispose(){
    this.slideAxes=undefined
    this.group.removeFromParent()
    this.signs?.forEach(key=>this.kit.dropSign(key));this.signs?.clear()
    this.instances.forEach(m=>m.dispose())
    this.ownGeometry.forEach(g=>g.dispose())
    this.group.clear()
  }
}
