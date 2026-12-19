import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Street furniture along surveyed roads near the line (docs/scenery/trackside.md):
 * utility poles with overhead wires on narrow and middle streets, street trees on wide
 * roads. Original simple shapes; positions follow a spacing rule along each mapped road,
 * not a survey of real poles or trees. Placement is a pure function of the tile data.
 */
export type Road=[width:number,line:number[]]
export type Footprint=number[]
type Sample=(x:number,z:number)=>number|null
export type FurniturePlan={
  poles:{x:number;y:number;z:number;yaw:number;transformer:boolean}[]
  wires:number[]
  trees:{x:number;y:number;z:number;scale:number;yaw:number;tint:number}[]
}
/** Roads with overhead distribution lines: carriageways 3.5–12 m wide. */
export const POLE_WIDTH:[number,number]=[3.5,12]
/** Roads wide enough for an avenue of trees (both sides). */
export const TREE_WIDTH=12
export const POLE_SPACING=30
export const treeSpacing=(level:number)=>level>=2?7:9
export const POLE_HEIGHT=10.5
/** Nothing stands within this many metres (horizontal) of the course centreline. */
export const TRACK_KEEP=12

function hash(x:number,z:number){
  let h=Math.imul(Math.round(x*10)|0,73856093)^Math.imul(Math.round(z*10)|0,19349663)
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}
/** Even-odd test against the outer ring of each footprint (local tile metres). */
function inside(rings:Footprint[],x:number,z:number){
  for(const r of rings){
    let hit=false
    for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){
      const xi=r[i],zi=r[i+1],xj=r[j],zj=r[j+1]
      if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)hit=!hit
    }
    if(hit)return true
  }
  return false
}
/** Points every `step` metres along a polyline (local metres), from `start`, with the heading. */
function along(line:number[],step:number,start:number){
  const out:{x:number;z:number;dx:number;dz:number}[]=[]
  let next=start,run=0
  for(let i=2;i<line.length;i+=2){
    const ax=line[i-2],az=line[i-1],bx=line[i],bz=line[i+1],l=Math.hypot(bx-ax,bz-az)
    if(l<1e-6)continue
    while(next<=run+l){
      const f=(next-run)/l
      out.push({x:ax+(bx-ax)*f,z:az+(bz-az)*f,dx:(bx-ax)/l,dz:(bz-az)/l})
      next+=step
    }
    run+=l
  }
  return out
}
/** Plan the furniture of one 256 m street tile. `blocked` rejects a world spot (e.g. near the
 * railway); footprints are the tile's building outer rings in local metres. */
export function furniturePlan(roads:Road[],footprints:Footprint[],x0:number,z0:number,sample:Sample,blocked:(x:number,z:number)=>boolean,level:number):FurniturePlan{
  const plan:FurniturePlan={poles:[],wires:[],trees:[]}
  if(level<=0)return plan
  // Coarse 32 m bins of footprints so each test only scans nearby buildings.
  const bins=new Map<string,Footprint[]>()
  for(const r of footprints){
    let x1=Infinity,x2=-Infinity,z1=Infinity,z2=-Infinity
    for(let i=0;i<r.length;i+=2){x1=Math.min(x1,r[i]);x2=Math.max(x2,r[i]);z1=Math.min(z1,r[i+1]);z2=Math.max(z2,r[i+1])}
    for(let a=Math.floor(x1/32);a<=Math.floor(x2/32);a++)for(let b=Math.floor(z1/32);b<=Math.floor(z2/32);b++){
      const k=a+','+b;let list=bins.get(k);if(!list)bins.set(k,list=[]);list.push(r)
    }
  }
  const free=(x:number,z:number,r:number)=>{
    for(const [ox,oz] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]]){
      if(inside(bins.get(Math.floor((x+ox)/32)+','+Math.floor((z+oz)/32))??[],x+ox,z+oz))return false
    }
    return !blocked(x+x0,z+z0)
  }
  for(const [width,line] of roads){
    if(width>=POLE_WIDTH[0]&&width<=POLE_WIDTH[1]){
      // One side of the road (left of the drawn direction), just inside the carriageway edge.
      const off=width/2-.35
      let prev:{x:number;y:number;z:number;nx:number;nz:number}|null=null
      for(const [n,p] of along(line,POLE_SPACING,8+hash(line[0],line[1])*6).entries()){
        const nx=-p.dz,nz=p.dx,x=p.x+nx*off,z=p.z+nz*off,y=sample(x+x0,z+z0)
        if(y===null||!free(x,z,.3)){prev=null;continue}
        plan.poles.push({x:x+x0,y,z:z+z0,yaw:Math.atan2(p.dx,p.dz),transformer:hash(x+x0,z+z0)<.18})
        if(prev&&Math.hypot(prev.x-x,prev.z-z)<POLE_SPACING*1.5){
          // Three power conductors on the crossarm and one lower telecom cable, with a small sag.
          for(const [u,h] of [[-.7,POLE_HEIGHT-.75],[0,POLE_HEIGHT-.75],[.7,POLE_HEIGHT-.75],[0,POLE_HEIGHT-3.1]]){
            const a=[prev.x+prev.nx*u+x0,prev.y+h,prev.z+prev.nz*u+z0],b=[x+nx*u+x0,y+h,z+nz*u+z0]
            const m=[(a[0]+b[0])/2,(a[1]+b[1])/2-.35,(a[2]+b[2])/2]
            plan.wires.push(...a,...m,...m,...b)
          }
        }
        prev={x,y,z,nx,nz};void n
      }
    }
    if(width>=TREE_WIDTH){
      for(const side of [-1,1]){
        const off=side*(width/2-1.3)
        for(const p of along(line,treeSpacing(level),4.5+hash(line[0]+side,line[1])*3)){
          const x=p.x-p.dz*off,z=p.z+p.dx*off,y=sample(x+x0,z+z0)
          if(y===null||!free(x,z,1.6))continue
          const r=hash(x+x0,z+z0)
          plan.trees.push({x:x+x0,y,z:z+z0,scale:.8+r*.45,yaw:r*6.28,tint:r})
        }
      }
    }
  }
  return plan
}

function pole(){
  const shaft=new T.CylinderGeometry(.13,.17,POLE_HEIGHT,7,1);shaft.translate(0,POLE_HEIGHT/2,0)
  const arm=new T.BoxGeometry(1.7,.1,.1);arm.translate(0,POLE_HEIGHT-.65,0)
  const low=new T.BoxGeometry(.5,.08,.08);low.translate(0,POLE_HEIGHT-3,0)
  const g=mergeGeometries([shaft,arm,low]);for(const p of [shaft,arm,low])p.dispose()
  return g
}
function transformer(){
  const can=new T.CylinderGeometry(.28,.28,.85,8,1);can.translate(.36,POLE_HEIGHT-2.1,0)
  return can
}
function tree(){
  const trunk=new T.CylinderGeometry(.12,.17,2.6,6,1);trunk.translate(0,1.3,0)
  const crown=new T.IcosahedronGeometry(1.7,0);crown.scale(1,1.2,1);crown.translate(0,3.9,0)
  const paint=(g:T.BufferGeometry,c:number)=>{
    const col=new T.Color(c),n=g.attributes.position.count,a=new Float32Array(n*3)
    for(let i=0;i<n;i++)col.toArray(a,i*3)
    g.setAttribute('color',new T.BufferAttribute(a,3));return g.index?g.toNonIndexed():g
  }
  const t=paint(trunk,0x6b5443),c=paint(crown,0xffffff)
  t.deleteAttribute('uv');c.deleteAttribute('uv')
  const g=mergeGeometries([t,c]);for(const p of [trunk,crown,t,c])p.dispose()
  g.computeVertexNormals();return g
}

/** Shared geometry and materials; one instance per street corridor. */
export class StreetFurniture{
  private poleShape=pole()
  private canShape=transformer()
  private treeShape=tree()
  private concrete=new T.MeshStandardMaterial({color:0xa9a69e,roughness:.86})
  private grey=new T.MeshStandardMaterial({color:0x7d8285,roughness:.5,metalness:.4})
  private leaves=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true})
  private line=new T.LineBasicMaterial({color:0x2a2c2e})
  /** At most four draw calls per tile: poles, transformers, wires, trees. */
  build(plan:FurniturePlan){
    const group=new T.Group();group.name='Street furniture'
    const m=new T.Matrix4(),q=new T.Quaternion(),s=new T.Vector3(),p=new T.Vector3(),up=new T.Vector3(0,1,0)
    const instanced=(shape:T.BufferGeometry,mat:T.Material,list:{x:number;y:number;z:number;yaw:number}[],scale:(i:number)=>number,colour?:(i:number)=>T.Color)=>{
      if(!list.length)return
      const mesh=new T.InstancedMesh(shape,mat,list.length)
      list.forEach((o,i)=>{const k=scale(i);mesh.setMatrixAt(i,m.compose(p.set(o.x,o.y-.05,o.z),q.setFromAxisAngle(up,o.yaw),s.set(k,k,k)));if(colour)mesh.setColorAt(i,colour(i))})
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();mesh.userData.shared=true
      group.add(mesh)
    }
    instanced(this.poleShape,this.concrete,plan.poles,()=>1)
    instanced(this.canShape,this.grey,plan.poles.filter(p=>p.transformer),()=>1)
    const c=new T.Color()
    instanced(this.treeShape,this.leaves,plan.trees,i=>plan.trees[i].scale,i=>c.setHSL(.26+plan.trees[i].tint*.08,.42,.3+plan.trees[i].tint*.08))
    if(plan.wires.length){
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(plan.wires,3));g.computeBoundingSphere()
      const lines=new T.LineSegments(g,this.line);lines.name='Overhead street wires';group.add(lines)
    }
    return group
  }
  /** Release a tile's own buffers (instanced meshes share their shape geometry). */
  release(group:T.Group){
    group.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose()
      else if(o instanceof T.LineSegments)o.geometry.dispose()
    })
  }
  dispose(){
    for(const g of [this.poleShape,this.canShape,this.treeShape])g.dispose()
    for(const m of [this.concrete,this.grey,this.leaves,this.line])m.dispose()
  }
}
