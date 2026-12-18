import {relief,footings,groundedPlot,inGroundWindow,type Plot,type Surface} from './building-ground.ts'
import {terrain} from '../infrastructure/ground.ts'
import * as T from 'three'
import {unzip} from '../city.ts'
import {isLandmarkBlock,nearbyLandmarks} from './landmarks/catalog.ts'
import {drawLandmark} from './landmarks/models.ts'
import {Clearance} from './clearance.ts'
import {arakawa,riverData} from './riverside.ts'
import {Batch,random,PI,tint} from './geometry.ts'
import {canvasMap,type LightMode, type Surfaces} from './materials.ts'
import type {Course} from '../course.ts'

type Block=[x:number,z:number,w:number,l:number,angle:number,height:number]
const tile=176
const key=(i:number,j:number)=>i+','+j
let cached:Promise<Map<string,Block[]>>|undefined
async function parse(){
  const arr:Block[]=JSON.parse(new TextDecoder().decode(await unzip('/data/buildings.bin')))
  const all=new Map<string,Block[]>()
  for(const b of arr){
    const k=key(Math.floor(b[0]/tile),Math.floor(b[1]/tile))
    if(!all.has(k))all.set(k,[])
    all.get(k)!.push(b)
  }
  return all
}
// Pane limits in pixels within each 627 px source module. The window
// openings, balcony parapets and office spandrels are different on every
// sheet. Keep four-by-four alternatives for occupancy and curtain colour.
const panes=[
  {x:[[58,112],[118,170],[316,369],[374,438],[445,500]],y:[[90,131],[269,313],[450,497]]},
  {x:[[67,124],[130,183],[358,385],[393,425],[431,481],[488,524]],y:[[81,129],[266,311],[450,497]]},
  {x:[[46,107],[113,171],[188,242],[249,305],[324,377],[383,440],[458,512],[520,579]],y:[[42,128],[219,305],[399,485],[581,623]]},
  {x:[[7,59],[66,118],[125,177],[185,242],[249,311],[318,372],[379,431],[439,496],[505,557],[565,620]],y:[[23,116],[152,244],[278,369],[403,498],[533,621]]}
]
function windowLight(n:number){
  const rng=random(n+8191),layout=panes[n]
  const map=canvasMap(1024,1024,p=>{
    p.fillStyle='#000';p.fillRect(0,0,1024,1024)
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      p.save();p.translate(x*256,y*256);p.scale(256/(.494*1254),256/(.494*1254));p.translate(-3.762,-3.762)
      for(const [a,b] of layout.y){
        let occupied=false,tone=''
        for(const [i,[l,r]] of layout.x.entries()){
          if(i===0||i%2===0||rng()<.31){
            occupied=rng()<(n>1?.39:.57)
            tone=n>1?(rng()<.31?'#ffda94':'#c5dfef'):(rng()<.28?'#e4eff8':'#ffd28a')
          }
          if(!occupied)continue
          const height=b-a
          const shade=rng()>.78?rng()*.57*height:0
          const glow=p.createLinearGradient(0,a,0,b)
          glow.addColorStop(0,tone);glow.addColorStop(.5,tone+'df');glow.addColorStop(1,tone+'79')
          p.globalAlpha=.47+rng()*.5
          p.fillStyle=glow;p.fillRect(l,a+shade,r-l,height-shade)
          p.fillStyle=tone+'63';p.fillRect(l,a,r-l,shade)
          if(n<2&&rng()>.32){
            for(let j=0;j<6;j++){p.fillStyle='#44271044';p.fillRect(l+j*(r-l)/6,a,3,height)}
          }
          if(n>=2&&shade<4){p.fillStyle='#fcfffc';p.fillRect(l+7,a+14,r-l-14,3)}
          if(i%3===1&&rng()>.58){p.fillStyle='#151921b3';p.fillRect(l+3,b-height*.27,(r-l)*.53,height*.27)}
        }
      }
      p.restore()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return map
}
function facade(kit:Surfaces,n:number,mode:LightMode){
  const id='facade'+n+mode
  if(kit.has(id))return id
  const night=mode==='night',day=mode==='day'
  const tex=kit.facades
  const lit=day?undefined:kit.keep(windowLight(n))
  const mat=new T.MeshStandardMaterial({map:tex,roughness:n===3?.27:.78,metalness:n===3?.26:.03})
  if(lit){mat.emissiveMap=lit;mat.emissive.set(0xfff8ec);mat.emissiveIntensity=night?1.26:.47}
  // The four regions differ only by uniforms. Share the GL program.
  mat.customProgramCacheKey=()=> 'city-uv3'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.region={value:new T.Vector2((n%2)*.5,n<2?.5:0)}
    shader.uniforms.moduleSize={value:new T.Vector2(n===3?18:11,n===3?18.5:10)}
    shader.vertexShader='uniform vec2 moduleSize;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec2 scale=vec2(abs(normal.x)>.4 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        vMapUv=uv*max(vec2(1.),floor(scale/moduleSize+.45));
        vec2 buildingSeed=fract(instanceMatrix[3].xz*vec2(.17317,.0912));
        if(buildingSeed.y>.5)vMapUv.x=-vMapUv.x;
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv=(vMapUv+floor(buildingSeed*4.))*.25;
        #endif
      #endif
    `)
    shader.fragmentShader='uniform vec2 region;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uvRect=region+.003+fract(vMapUv)*.494;
      vec4 building=textureGrad(map,uvRect,dFdx(vMapUv)*.494,dFdy(vMapUv)*.494);
      diffuseColor*=building;
    `)
  }
  return kit.set(id,mat)
}
export class Skyline{
  private all=new Map<string,Block[]>()
  private distant:[...Block,number][]=[]
  private renderedSurface:Surface
  private fallback:number|null=null
  private special=false
  private footingKey=''
  private horizon?:Batch
  private farKey=''
  private built=new Map<string,Batch>()
  private last=''
  private scene:T.Scene
  private kit:Surfaces
  private c:Course
  private floor?:T.Mesh
  private envelope!:Clearance
  private trackRoof=(x:number,z:number,w:number,l:number,angle:number)=>this.envelope.floor(x,z,w,l,angle)
  constructor(scene:T.Scene,kit:Surfaces,c:Course,surface:Surface){this.scene=scene;this.kit=kit;this.c=c;this.renderedSurface=surface}
  async load(){
    if(!this.c.track.zones.some(z=>!z[1])&&!this.c.stations.some(p=>p.stop.name==='銀座'||p.stop.name==='神田'))return
    this.envelope=new Clearance(this.c)
    const [all,sky]=await Promise.all([cached??=parse(),unzip('/data/sky.bin')])
    this.all=all;this.distant=JSON.parse(new TextDecoder().decode(sky))
    if(this.c.line.code==='T'){
      const {buildings}=await riverData()
      const rng=random(3103)
      for(const [x,z,w,l,rotation,known] of buildings){
        const h=known||Math.min(42,Math.round(5+rng()*Math.sqrt(w*l)*.68))
        this.distant.push([x,z,w,l,rotation,h,1])
      }
    }
  }
  private footprints=new Map<string,Block[]>()
  /** Do not overlap legacy rectangular scenery, custom landmarks or the
   * movement clearance with a second extrusion from a different source. */
  clashes(x:number,z:number,w:number,l:number,base:number){
    if(isLandmarkBlock(x,z,w,l)||this.envelope?.floor(x,z,w,l,0)>=base-.1)return true
    if(!this.footprints.size&&this.all.size){
      for(const src of [...this.all.values(),this.distant])for(const item of src){
        const row:Block=[item[0],item[1],item[2],item[3],item[4],item[5]]
        const [u,v,a,b]=row,r=Math.hypot(a,b)*.5
        for(let i=Math.floor((u-r)/tile);i<=Math.floor((u+r)/tile);i++)for(let j=Math.floor((v-r)/tile);j<=Math.floor((v+r)/tile);j++){
          const k=key(i,j),f=this.footprints.get(k);if(f)f.push(row);else this.footprints.set(k,[row])
        }
      }
    }
    return (this.footprints.get(key(Math.floor(x/tile),Math.floor(z/tile)))??[]).some(([u,v,a,b,yaw])=>{
      const cs=Math.cos(yaw*.001),sn=Math.sin(yaw*.001),dx=x-u,dz=z-v
      return Math.abs(dx*cs+dz*sn)<a*.5+1&&Math.abs(dz*cs-dx*sn)<b*.5+1
    })
  }
  wallMaterial(mode:LightMode){return this.kit.material(facade(this.kit,0,mode))}
  prepare(mode:LightMode){
    if(!this.all.size)return
    if(!this.floor){
      this.floor=new T.Mesh(new T.PlaneGeometry(3800,3800),new T.MeshStandardMaterial({color:0x434a47,roughness:.9}))
      this.floor.rotation.x=-PI/2;this.floor.visible=false;this.scene.add(this.floor)
    }
    const sample=new Batch(this.c,this.kit,'Facade materials')
    for(let n=0;n<4;n++)sample.block(facade(this.kit,n,mode),0,0,0,1,1,1)
    sample.group.visible=false
    this.scene.add(sample.finish().group)
    return sample
  }
  private sample:Surface=(x,z)=>{
    if(this.special){
      // Bespoke Arakawa mesh has a 1140 x 3880 m lowland base, top y=.75.
      if(Math.abs(x-8820)<=570&&Math.abs(z-1600)<=1940)return .75
    }else{
      const h=this.renderedSurface(x,z);if(h!==null)return h
    }
    const f=this.floor
    return f&&this.fallback!==null&&Math.abs(x-f.position.x)<=1900&&Math.abs(z-f.position.z)<=1900?this.fallback:null
  }
  private distanceBlocks(cx:number,cz:number,mode:LightMode){
    const k=key(Math.floor(cx/580),Math.floor(cz/580))+mode+this.footingKey+key(Math.floor(cx/1024),Math.floor(cz/1024))
    if(k===this.farKey)return
    this.farKey=k
    this.horizon?.dispose()
    const b=this.horizon=new Batch(this.c,this.kit,'Tokyo skyline')
    for(const [x,y,w,l,azimuth,h] of this.distant){
      if((x-cx)**2+(y-cz)**2>2480**2||isLandmarkBlock(x,y,w,l))continue
      const id=facade(this.kit,h>34?3:h>17?2:h>10?1:0,mode)
      const ink=(Math.imul(x,43271)^Math.imul(y,41293))>>>0
      const colors=[0xedeef1,0xcac1b5,0xe2d6c9,0xbcb8aa,0xbac2c5]
      const yaw=-azimuth*.001,pad={x,z:y,w,l,yaw}
      if(!this.special&&this.fallback===null&&!inGroundWindow(pad,cx,cz))continue
      const position=groundedPlot(pad,this.sample,this.trackRoof)
      if(!position)continue
      const {bottom,datum}=position,high=datum+h
      b.block(id,x,(high+bottom)*.5,y,w,high-bottom,l,tint(colors[ink%colors.length],.68+(ink%300)*.001),yaw)
    }
    for(const l of nearbyLandmarks(cx,cz)){
      const pad={x:l.x,z:l.z,w:l.width,l:l.depth,yaw:l.yaw}
      const r=relief(pad,this.sample)
      if(!r)continue
      if(!this.special&&this.fallback===null&&!inGroundWindow(pad,cx,cz))continue
      const roof=this.trackRoof
      const underside=roof(l.x,l.z,l.width,l.depth,-l.yaw)
      let count=0
      const support=(p:Plot,base:number)=>footings(p,base,this.sample,roof,(f,lo,hi)=>{
        count++;b.block('base',f.x,(hi+lo)/2,f.z,f.w,hi-lo,f.l,0x686865,f.yaw)
      })
      if(underside>r.high){
        // Keep genuine over-track silhouettes only if a bearing part can
        // reach ground clear of the operating railway; never invent a deck.
        drawLandmark({add(){}},l,r.high,underside,support)
        if(count)drawLandmark(b,l,r.high,underside)
      }else drawLandmark(b,l,r.high,underside,support)
    }
    this.scene.add(b.finish().group)
    this.horizon.group.traverse(o=>{o.castShadow=false;o.receiveShadow=false})
  }
  update(d:number,mode:LightMode,streetEye?:{x:number;z:number}){
    if(!this.all.size)return
    const f=this.c.frame(d),p=streetEye?{...f,x:streetEye.x,z:streetEye.z}:f
    const i=Math.floor(p.x/tile),j=Math.floor(p.z/tile)
    const active=!!streetEye||!this.c.tunnel(d)||!this.c.tunnel(d+300)||!this.c.tunnel(d-300)
    const aboveWater=this.c.track.water?.some(([a,b])=>a-225<d&&d<b+220)
    const special=arakawa(this.c,d),missing=terrain?.at(p.x,p.z)==null
    const state=special?'river':missing?'fallback':'dem'
    if(state!==this.footingKey){
      this.footingKey=state;this.special=special
      // Don't move uncovered regions' ground up and down with the train.
      this.fallback=(special||missing)?(aboveWater?Math.min(-5,p.y-10):p.y-8.4):null
      for(const b of this.built.values())b.dispose()
      this.built.clear();this.last=''
    }
    if(this.floor)this.floor.position.set((Math.floor(p.x/580)+.5)*580,this.fallback??-550,(Math.floor(p.z/580)+.5)*580)
    if(active)this.distanceBlocks(p.x,p.z,mode)
    if(this.horizon)this.horizon.group.visible=active
    const k=key(i,j)+mode+active
    if(k===this.last)return
    if(!this.last.includes(mode)){
      for(const b of this.built.values())b.dispose()
      this.built.clear()
    }
    this.last=k
    const need=new Set<string>()
    if(active){
      for(let a=i-3;a<=i+3;a++)for(let z=j-3;z<=j+3;z++){
        const id=key(a,z)
        need.add(id)
        if(this.built.has(id))continue
        const buildings=this.all.get(id)
        const b=new Batch(this.c,this.kit,'City '+id)
        const rng=random(a*27217+z*19183)
        if(buildings)for(const [x,y,w,l,yaw,height] of buildings){
          if(isLandmarkBlock(x,y,w,l))continue
          const area=w*l
          const h=height||Math.min(72,Math.round((area>160?2+rng()*Math.sqrt(area)/4:1+rng()*2)*3.1))
          const type=h<=8?0:h<16?1:h<34?2:3
          const position=groundedPlot({x,z:y,w,l,yaw:-yaw*.001},this.sample,this.trackRoof,.2,.23)
          const paint=tint([0xd2d6d3,0xffeddf,0xcec8b9,0xe9ded4][rng()*4|0],.57+rng()*.47)
          if(!position)continue
          const {datum,bottom}=position,top=datum+h
          b.block('base',x,(datum+bottom)*.5,y,w,datum-bottom,l,0x696665,-yaw*.001)
          b.block(facade(this.kit,type,mode),x,(top+datum)*.5,y,w,h,l,paint,-yaw*.001)
          b.block('base',x,h+datum,y,w+.2,.27,l+.23,0x808381,-yaw*.001)
          if(w>4&&l>5)b.block('base',x,h+datum+.8,y,Math.min(4,w*.33),1.6,Math.min(4,l*.52),0x9b9e9e,-yaw*.001)
        }
        this.built.set(id,b.finish());this.scene.add(b.group)
      }
    }
    if(this.floor)this.floor.visible=active&&this.fallback!==null
    for(const [key,b] of this.built)if(!need.has(key)){b.dispose();this.built.delete(key)}
  }
  dispose(){
    this.horizon?.dispose()
    for(const b of this.built.values())b.dispose()
    if(this.floor){this.floor.removeFromParent();this.floor.geometry.dispose();(this.floor.material as T.Material).dispose()}
  }
}
