import type {Painter} from '../scene/venue.ts'
import {buildingMaterials,buildingSeed,skinBuilding} from '../scene/building-skin.ts'
import * as T from 'three'
import type {StreetTile} from '../streets/geometry.ts'
import {unpackCells,footwayGraph,footwayPath,type XY,type Way,type Footprint} from './footways.ts'
import {shibuyaNet,type ShibuyaExit} from './plan.ts'
import type {Headhouse} from '../station-access/exit-street.ts'
import {exitStyle,widestNear,type HouseStyle} from '../station-access/headhouse-style.ts'
import {addHouse,HouseMaterials,outdoorLight,type Light} from '../station-access/exit-scene.ts'

/** Street cells (256 m, "i,j") around the Hachiko square / Dogenzaka exits. */
export const shibuyaCells=['-19,8','-19,9','-18,8','-18,9','-17,8','-17,9']
export const exitXY=(e:ShibuyaExit):XY=>{const [x,z]=shibuyaNet.nodes[shibuyaNet.exits[e]];return [x,z]}
export type Sampler=(x:number,z:number)=>number|null
export type StreetModel={path:XY[];length:number;ways:Way[];buildings:Footprint[];gaps:[number,number]}
/** Public footway between two exits, derived from the map's own line work (no added links). */
export function shibuyaStreet(cells:Record<string,StreetTile>,from:ShibuyaExit,to:ShibuyaExit):StreetModel{
  const {ways,buildings}=unpackCells(cells,shibuyaCells)
  const route=footwayPath(footwayGraph(ways),exitXY(from),exitXY(to))
  if(!route)throw Error('No mapped footway between the exits')
  return {path:[exitXY(from),...route.path,exitXY(to)],length:route.length,ways,buildings,gaps:route.gaps as [number,number]}
}
const edgeDistance=(p:XY,a:XY,b:XY)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)}
const area=(r:XY[])=>Math.abs(r.reduce((s,p,i)=>{const q=r[(i+1)%r.length];return s+p[0]*q[1]-q[0]*p[1]},0))/2
/** The small mapped structure whose outline the entrance node sits on: the exit's headhouse. */
export function exitShelter(buildings:Footprint[],e:ShibuyaExit){
  const p=exitXY(e)
  return buildings.find(b=>b.ring.length>=3&&area(b.ring)<400&&b.ring.some((a,i)=>edgeDistance(p,a,b.ring[(i+1)%b.ring.length])<.6))
}
/** The stair/escalator well inside the headhouse: from the entrance toward the far side of the
 * mapped outline, as long and as wide as the outline allows (escalator pair at A8, stair at A6b). */
export function exitWell(e:ShibuyaExit,buildings:Footprint[]){
  const [x,z]=exitXY(e),shelter=exitShelter(buildings,e)
  if(!shelter)throw Error('No mapped structure at exit '+e)
  // Descend straight in through the outline edge the entrance node lies on (its inward normal).
  const r=shelter.ring,cx=r.reduce((s,p)=>s+p[0],0)/r.length,cz=r.reduce((s,p)=>s+p[1],0)/r.length
  const k=r.map((a,i)=>edgeDistance([x,z],a,r[(i+1)%r.length])).reduce((b,d,i,all)=>d<all[b]?i:b,0)
  const a=r[k],b=r[(k+1)%r.length],el=Math.hypot(b[0]-a[0],b[1]-a[1]),flip=((cx-x)*-(b[1]-a[1])+(cz-z)*(b[0]-a[0]))<0?-1:1
  const ux=-(b[1]-a[1])/el*flip,uz=(b[0]-a[0])/el*flip
  // Clearance from the entrance to the outline along u, and across it on both sides at mid-depth.
  const reach=(dx:number,dz:number,ox:number,oz:number,far=false)=>{let best=far?-Infinity:Infinity;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],ex=b[0]-a[0],ez=b[1]-a[1],den=dx*ez-dz*ex;if(Math.abs(den)<1e-9)continue;const t=((a[0]-ox)*ez-(a[1]-oz)*ex)/den,s=((a[0]-ox)*dz-(a[1]-oz)*dx)/den;if(t>.05&&s>=0&&s<=1)best=far?Math.max(best,t):Math.min(best,t)}return best}
  let length=Math.min(12,reach(ux,uz,x,z,true)-.6)
  const side=(u:number)=>{const mx=x+ux*u,mz=z+uz*u;return Math.min(reach(-uz,ux,mx,mz),reach(uz,-ux,mx,mz))}
  const width=Math.min(e==='A8'?3.6:2.6,2*Math.min(side(1),side(length/2),side(length-1))-.7)
  // Shorten until the far corners (with a 0.25 m wall allowance) stay inside the outline.
  const within=(u:number,v:number)=>{const px=x+ux*u-uz*v,pz=z+uz*u+ux*v;let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,zi]=r[i],[xj,zj]=r[j];if((zi>pz)!==(zj>pz)&&px<(xj-xi)*(pz-zi)/(zj-zi)+xi)c=!c}return c}
  while(length>2&&!(within(length+.25,width/2+.25)&&within(length+.25,-width/2-.25)))length-=.25
  return {x,z,ux,uz,length,width,shelter,contains:(px:number,pz:number,margin=0)=>{
    const u=(px-x)*ux+(pz-z)*uz,v=(px-x)*-uz+(pz-z)*ux
    return u>-margin&&u<length+margin&&Math.abs(v)<width/2+margin
  }}
}
/** The exit's headhouse in the shared form (exit-scene.ts): the mapped outline, its well, and a
 * Tokyo Metro style (both exits are Metro's), so the view up the stair draws the same structure. */
export function shibuyaHouse(e:ShibuyaExit,buildings:Footprint[],ways:Way[],ground:(x:number,z:number)=>number):{exit:{x:number;z:number};house:Headhouse;style:HouseStyle}{
  const w=exitWell(e,buildings),r=w.shelter.ring,hs=r.map(([x,z])=>ground(x,z)),height=Math.max(3,w.shelter.height)
  const house:Headhouse={kind:'osm',ux:w.ux,uz:w.uz,ring:r,length:w.length,width:w.width,height,bottom:Math.min(...hs)-5.2,top:Math.max(...hs)+height+.3,osm:(w.shelter as Footprint&{osm?:number}).osm}
  const style=exitStyle({exit:{key:'shibuya:'+e,id:e,connects:'street'},code:'F16',rises:true,house,street:widestNear(ways,w.x,w.z)})
  return {exit:{x:w.x,z:w.z},house:{...house,height:style.height},style}
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export class PathWalk{
  readonly stations:number[]=[0];readonly length:number;distance=0
  readonly pts:XY[]
  constructor(pts:XY[]){
    this.pts=pts.filter((p,i)=>i===0||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>.01)
    this.pts.slice(1).forEach((p,i)=>this.stations.push(this.stations[i]+Math.hypot(p[0]-this.pts[i][0],p[1]-this.pts[i][1])))
    this.length=this.stations.at(-1)!
  }
  get atStart(){return this.distance<.35}
  get atEnd(){return this.length-this.distance<.35}
  move(m:number){if(Number.isFinite(m))this.distance=clamp(this.distance+m,0,this.length)}
  sample(distance=this.distance){
    const d=clamp(distance,0,this.length),end=this.stations.findIndex(v=>v>d),i=end<0?this.pts.length-2:Math.max(0,end-1)
    const a=this.pts[i],b=this.pts[i+1],t=(d-this.stations[i])/(this.stations[i+1]-this.stations[i])
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t}
  }
}
/** Ground height that never returns null inside the scene: GSI DEM, else the nearest sampled value. */
export function groundOf(sample:Sampler,fallback:number){
  let last=fallback
  return (x:number,z:number)=>{const y=sample(x,z);if(y!==null)last=y;return y??last}
}

/** Separate, metre-scale street scene. Terrain is the GSI DEM; footways, roads and building
 * footprints are OSM (ODbL) via the packaged street cells; building heights come from the
 * same cells. Exit headhouses use the mapped outline adjoining each entrance node; their walls, openings,
 * stair/escalator layout and colours are schematic (docs/stations/shibuya-real.md). */
export class ShibuyaStreetView{
  readonly scene=new T.Scene();readonly camera=new T.PerspectiveCamera(65,1,.05,700)
  readonly walk:PathWalk;readonly from:ShibuyaExit;readonly to:ShibuyaExit
  /** The footway model this street walk was built from (the "You are here" inset draws it). */
  readonly model:StreetModel
  look=0;pitch=0
  private disposables:{dispose():void}[]=[]
  private mats=new Map<number,T.MeshStandardMaterial>();private geom=new T.BoxGeometry()
  readonly ground:(x:number,z:number)=>number
  constructor(model:StreetModel,from:ShibuyaExit,to:ShibuyaExit,sample:Sampler,labels:Record<ShibuyaExit,{ja:string;en:string}>,light:Light='day'){
    this.from=from;this.to=to;this.model=model;this.walk=new PathWalk(model.path)
    const ground=this.ground=groundOf(sample,19.4),scene=this.scene,lit=outdoorLight(light)
    scene.userData.venue='street';scene.background=new T.Color(lit.sky);scene.fog=new T.Fog(lit.fog,80,260)
    scene.add(new T.HemisphereLight(lit.hemi.sky,lit.hemi.ground,lit.hemi.i))
    const sun=new T.DirectionalLight(0xfff1d2,lit.sun);sun.position.set(-80,130,-32);scene.add(sun)
    const houseMats=new HouseMaterials({light,fog:true});this.disposables.push(houseMats)
    const mat=(c:number)=>{let m=this.mats.get(c);if(!m){m=new T.MeshStandardMaterial({color:c});this.mats.set(c,m)}return m}
    const buckets=new Map<number,T.Matrix4[]>(),tmp=new T.Object3D()
    const box=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,yaw=0)=>{
      tmp.position.set(x,y,z);tmp.rotation.set(0,yaw,0);tmp.scale.set(w,h,d);tmp.updateMatrix()
      const q=buckets.get(c)??[];q.push(tmp.matrix.clone());buckets.set(c,q)
    }
    const wells=[exitWell(from,model.buildings),exitWell(to,model.buildings)],shelters=new Set(wells.map(w=>w.shelter))
    // Terrain: 1.5 m grid over the walk's surroundings; cells inside an exit well are left open.
    const xs=model.path.map(p=>p[0]),zs=model.path.map(p=>p[1]),R=170,step=1.5
    const x0=Math.min(...xs)-R,z0=Math.min(...zs)-R,nx=Math.ceil((Math.max(...xs)+R-x0)/step),nz=Math.ceil((Math.max(...zs)+R-z0)/step)
    const pos:number[]=[],index:number[]=[]
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*step,z=z0+j*step;pos.push(x,ground(x,z),z)}
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const cx=x0+(i+.5)*step,cz=z0+(j+.5)*step;if(wells.some(w=>w.contains(cx,cz,.75)))continue
      const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;index.push(a,c,b,b,c,d)
    }
    const terrain=new T.BufferGeometry();terrain.setAttribute('position',new T.Float32BufferAttribute(pos,3));terrain.setIndex(index);terrain.computeVertexNormals()
    this.disposables.push(terrain);scene.add(new T.Mesh(terrain,mat(0xb3b0a4)))
    // Mapped roads and footways draped on the terrain.
    for(const w of model.ways)for(let i=1;i<w.path.length;i++){
      const a=w.path[i-1],b=w.path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(l/4)),yaw=Math.atan2(b[0]-a[0],b[1]-a[1])
      for(let k=0;k<n;k++){
        const f=(k+.5)/n,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f
        if(wells.some(e=>e.contains(x,z,.4)))continue
        box(x,ground(x,z)+.03,z,Math.max(1.2,w.width),.05,l/n+.05,w.width>2?0x51585b:0xc4bbac,yaw)
      }
    }
    // Building footprints: founded below the lowest ground under them, mapped height above the highest.
    const facade=buildingMaterials(this.disposables)
    model.buildings.forEach((b,n)=>{
      if(b.ring.length<3||shelters.has(b))return
      const cx=b.ring.reduce((s,p)=>s+p[0],0)/b.ring.length,cz=b.ring.reduce((s,p)=>s+p[1],0)/b.ring.length
      if(Math.abs(cx-(x0+nx*step/2))>nx*step/2+40||Math.abs(cz-(z0+nz*step/2))>nz*step/2+40)return
      const hs=b.ring.map(([x,z])=>ground(x,z)),low=Math.min(...hs)-.5,high=Math.max(...hs)+Math.max(3,b.height)
      const shape=new T.Shape(b.ring.map(([x,z])=>new T.Vector2(x,-z)))
      const g=new T.ExtrudeGeometry(shape,{depth:high-low,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,low,0)
      this.disposables.push(g);scene.add(new T.Mesh(skinBuilding(g,low+.5,high,buildingSeed(b.ring)),facade[n%4]))
    })
    // Exit structures: the mapped headhouse outline as walls and a roof, open where the entrance
    // node meets it, with the stair or escalator well descending inside it.
    for(const [k,e] of ([from,to] as const).entries()){
      const w=wells[k],top=ground(w.x,w.z),yaw=Math.atan2(w.ux,w.uz),depth=4.6
      const at=(u:number,v:number):[number,number]=>[w.x+w.ux*u-w.uz*v,w.z+w.uz*u+w.ux*v]
      // Walls, glazing, roof and the lit exit sign: the shared headhouse (same as the stair view).
      addHouse(scene,{...shibuyaHouse(e,model.buildings,model.ways,ground),label:{title:e,sub:labels[e].ja}},ground,houseMats,{where:'outside'},this.disposables)
      // Paving over the terrain cells left open around the well (cells are cut within 0.75 m of it).
      for(const [u,v,l,wd] of [[w.length/2,-(w.width/2+.82),w.length+3.3,1.64],[w.length/2,w.width/2+.82,w.length+3.3,1.64],[w.length+.82,0,1.64,w.width+3.3],[-.82,0,1.64,w.width+3.3]] as const){
        const [x,z]=at(u,v);box(x,top+.02,z,wd,.08,l,0xbdb5a6,yaw)
      }
      for(const side of [-1,1]){
        // Well walls end just under the ground beside them: nothing of the stair box shows above it.
        const [x,z]=at(w.length/2,side*(w.width/2+.1)),cap=Math.min(...[0,w.length/2,w.length].map(u=>{const [px,pz]=at(u,side*(w.width/2+.1));return ground(px,pz)}))-.02
        box(x,(cap+top-depth-.5)/2,z,.2,cap-top+depth+.5,w.length,0x8d9493,yaw)
      }
      {const [x,z]=at(w.length+.1,0),cap=Math.min(...[-1,1].map(v=>{const [px,pz]=at(w.length+.1,v*w.width/2);return ground(px,pz)}))-.02;box(x,(cap+top-depth-.5)/2,z,w.width+.4,cap-top+depth+.5,.2,0x8d9493,yaw)}
      // Steps (A6b) or the pair of escalators (A8) descending away from the entrance.
      const n=Math.round(depth/.17)
      for(let i=0;i<n;i++){
        const u=(i+.5)*w.length/n,y=top-(i+.5)*depth/n
        if(e==='A8')for(const v of [-.85,.85]){const [x,z]=at(u,v);box(x,y,z,1.15,.12,w.length/n+.02,0x3c4246,yaw)}
        else{const [x,z]=at(u,0);box(x,y,z,w.width,.17,w.length/n+.02,0xb9b6ad,yaw)}
      }
      {const [x,z]=at(w.length-.15,0);box(x,top-depth+1.2,z,w.width-.2,2.4,.05,0xf2efe2,yaw)}
      for(const side of [-1,1]){const [x,z]=at(w.length/2,side*(w.width/2+.12));box(x,top+.55,z,.08,1.1,w.length,0x9aa3a6,yaw)}
    }
    for(const [c,arr] of buckets){const mesh=new T.InstancedMesh(this.geom,mat(c),arr.length);arr.forEach((m,i)=>mesh.setMatrixAt(i,m));this.disposables.push(mesh);scene.add(mesh)}
  }
  render(renderer:Painter,aspect:number){
    const p=this.walk.sample(),camera=this.camera
    camera.aspect=aspect;camera.updateProjectionMatrix();camera.position.set(p.x,this.ground(p.x,p.z)+1.64,p.z)
    const a=this.walk.sample(this.walk.distance-1.2),b=this.walk.sample(this.walk.distance+1.2)
    camera.rotation.set(this.pitch,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    renderer.setRenderTarget(null);renderer.render(this.scene,camera)
  }
  dispose(){this.disposables.forEach(d=>d.dispose());this.mats.forEach(m=>m.dispose());this.geom.dispose();this.scene.clear()}
}
