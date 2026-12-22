import {CorridorLandscape} from '../infrastructure/landscape.ts'
import * as T from 'three'
import {type Course} from '../course.ts'
import {Batch,PI,random} from './geometry.ts'
import {gapAt} from './way.ts'
import {Riverside,arakawa,riverData} from './riverside.ts'
import type {LightMode,Surfaces} from './materials.ts'

import {spans} from './bridges.ts'

/** Bridge landmarks at surveyed river crossings. Members use a repeating
 * Warren truss module, sized to the real rail corridor in metres. */
function structure(c:Course,kit:Surfaces,start:number,end:number,truss:boolean){
  const b=new Batch(c,kit,'River crossing')
  if(truss){
    const pitch=(end-start)/120
    const main=0xb8c9d1,trim=0x788a93
    const h=7.74,side=2.89
    for(let i=0;i<120;i++){
      const a=start+i*pitch,z=a+pitch,x=gapAt(c,a)
      const y0=i%2===0?.03:h,y1=i%2===0?h:.03
      for(const s of [-1,1]){
        const edge=s<0?-side:x+side
        const from=b.coord(a,edge,y0),to=b.coord(z,edge,y1)
        b.rod('paint',from,to,.181,main,.352)
        for(const k of [-1,1]){
          const col=edge+k*.205
          b.rod('paint',b.coord(a,col,y0),b.coord(z,col,y1),.203,trim,.069)
        }
        b.rod('paint',b.coord(a,edge,h),b.coord(z,edge,h),.247,main,.57)
        b.rod('paint',b.coord(a,edge,.37),b.coord(z,edge,.37),.376,main,.38)
        b.box('paint',a,edge,y0,.61,.87,1.24,trim)
        b.box('paint',a,edge-.01*s,y0,.617,.63,1.37,main)
        // Bolted joints, transverse cap plates and the inner chord lip
        // catch moving slivers of light along the otherwise flat members.
        b.box('steel',a,edge-.325*s,y0,.045,.57,1.2,0x8e9da4)
        for(const dy of [-.16,.16])for(let q=-2;q<=2;q++)
          b.box('paint',a+.218*q,edge-.361*s,y0+dy,.042,.063,.069,0xc7d1d9)
        b.rod('steel',b.coord(a,edge-.254*s,h-.205),b.coord(z,edge-.254*s,h-.205),.039,0x667483,.096)
        if(i%8===0){
          b.box('paint',a,edge,h*.5,.42,h,.46,main)
          b.box('base',a,edge,.65,.54,.43,.64,trim)
        }
        if(i%2===1)b.rod('steel',b.coord(a,edge,h),b.coord(z,s<0?x+side:-side,h),.089,0x70868a,.14)
      }
      b.rod('paint',b.coord(a,-side,h),b.coord(a,x+side,h),.18,main,.27)
      b.rod('steel',b.coord(a,-side,h-.2),b.coord(a,x+side,h-.2),.064,trim,.32)
      if(i%10===0){
        // Short transverse joints where an individual truss is supported.
        b.box('base',a,x*.5,-1.08,x+6.73,1.52,1.07,0x606468)
        const above=Math.max(1.5,c.frame(a).y-1.85)
        b.box('base',a,x*.5,-1.71-above*.5,x+3.7,above,2.1,0xaca59b)
      }
      if(i%3===0){
        b.rod('steel',b.coord(a,0,4.71),b.coord(a,0,h),.046,0x555a58)
        b.rod('steel',b.coord(a,x,4.71),b.coord(a,x,h),.046,0x555a58)
      }
    }
  }else{
    for(let d=start;d<end;d+=9){
      const x=gapAt(c,d)
      for(const left of [-2.72,x+2.72]){
        b.box('paint',d,left,.29,.36,1.06,9.09,0x5d7979)
        b.box('steel',d,left,.86,.45,.065,9.09,0x8b9c9f)
        for(const t of [-3,0,3])b.box('paint',d+t,left,.38,.41,1.1,.12,0x465554)
      }
    }
  }
  return b.finish()
}
const waterVertex=`
varying vec3 vPos;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  vPos=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`
const waterPixel=`
varying vec3 vPos;
uniform float phase;
uniform vec3 tint;
float randomWave(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float wavesAt(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(randomWave(i),randomWave(i+vec2(1,0)),f.x),
    mix(randomWave(i+vec2(0,1)),randomWave(i+vec2(1,1)),f.x),f.y);
}
void main(){
  vec3 eye=normalize(cameraPosition-vPos);
  float r=length(cameraPosition-vPos);
  vec2 xz=vPos.xz;
  vec2 p=mat2(.73,-.68,.68,.73)*xz;
  float a=wavesAt(p*vec2(.28,2.26)+vec2(phase*.37,-phase*.82));
  float b=wavesAt(p*vec2(1.2,6.2)+vec2(-phase*.31,phase*1.5));
  float footprint=length(fwidth(p));
  float swell=wavesAt(p*vec2(.058,.36)+vec2(-phase*.13,phase*.44));
  float noise=(a-.5)*.53*(1.-smoothstep(.3,2.,footprint))+(b-.5)*.28*(1.-smoothstep(.06,.47,footprint));
  noise+=(swell-.5)*.37*(1.-smoothstep(2.,13.,footprint));
  float dist=1.-smoothstep(60.,450.,r);
  float f=pow(1.-clamp(eye.y+noise*.41*dist,0.,1.),5.);
  vec3 base=vec3(.038,.078,.078)+vec3(noise*.073);
  vec3 sky=mix(vec3(.21,.28,.34),vec3(.48,.55,.59),.5+.5*eye.x);
  vec3 light=mix(base,sky,f)*(.86+noise*.41*dist);
  light+=pow(max(0.,noise+.599),18.)*vec3(.27,.31,.36)*dist;
  light*=.95+.40*noise;
  light=mix(light,vec3(.284,.39,.45),smoothstep(160.,1850.,r)*.64);
  gl_FragColor=vec4(light*tint,1.);
}`
export class Rivers{
  readonly landscape:CorridorLandscape
  private material:T.ShaderMaterial
  private mapped?:Riverside
  private disposed=false
  private sections:[number,number][]=[]
  private meshes:T.Mesh[]=[]
  private banks:Batch[]=[]
  private events:ReturnType<typeof spans>
  private current=new Map<number,Batch>()
  private c:Course
  private kit:Surfaces
  private scene:T.Scene
  constructor(c:Course,kit:Surfaces,scene:T.Scene){
    this.c=c;this.kit=kit;this.scene=scene;this.events=c.track.infra&&c.line.code!=='T'?[]:spans(c)
    this.material=new T.ShaderMaterial({vertexShader:waterVertex,fragmentShader:waterPixel,uniforms:{
      phase:{value:0},tint:{value:new T.Color(0xffffff)}
    }})
    this.landscape=new CorridorLandscape(c,scene,this.material,kit)
    for(const [a,z] of c.track.infra?[]:c.track.water??[]){
      if(arakawa(c,(a+z)/2))continue
      this.sections.push([a,z])
      const p=c.frame((a+z)/2)
      const low=Math.min(c.frame(a).y,c.frame(z).y)
      const height=Math.min(1.4,low-2.85)
      const water=new T.Mesh(new T.PlaneGeometry(2160,z-a),this.material)
      water.rotation.set(-PI/2,p.yaw,0,'YXZ')
      water.position.set(p.x,height,p.z)
      this.meshes.push(water);scene.add(water)
      const bank=new Batch(c,kit,'Embankments')
      const rng=random(a)
      for(const o of [-1,1]){
        const x=p.x+p.dx*o*(z-a)/2,y=p.z+p.dz*o*(z-a)/2
        bank.block('base',x,height-.07,y,2160,1.4,4,0x757471,p.yaw)
        bank.block('base',x+p.dx*o*16,height-.31,y+p.dz*o*16,2050,1.65,30,0x777964,p.yaw)
        for(let side of [-1,1]){
          for(let t=18;t<334;t+=12){
            const xx=x-p.dz*t*side,yy=y+p.dx*t*side
            const heightOfTree=.75+rng()*2.4
            bank.block('base',xx,height+.51,yy,13,heightOfTree,6,0x3c5c3e,p.yaw)
          }
        }
      }
      for(const s of [-1,1]){
        const x=p.x-p.dz*s*427,zPos=p.z+p.dx*s*427
        bank.block('base',x,height+3.4,zPos,12,1.45,z-a+180,0x707472,p.yaw)
        for(let i=0;i<=z-a;i+=61){
          const dd=i-(z-a)*.5
          bank.block('base',x+p.dx*dd,height+1.65,zPos+p.dz*dd,8,4.1,3.7,0x80827f,p.yaw)
        }
      }
      this.banks.push(bank.finish());scene.add(bank.group)
    }
  }
  async load(){
    await this.landscape.load()
    if(this.c.line.code!=='T'||this.disposed)return
    const [data,atlas]=await Promise.all([riverData(),new T.TextureLoader().loadAsync('/art/riverside-trees.png')])
    if(this.disposed){atlas.dispose();return}
    this.mapped=new Riverside(this.c,this.kit,this.material,data,atlas)
    this.scene.add(this.mapped.root)
  }
  update(d:number,time:number,mode:LightMode,streetEye?:{x:number;z:number}){
    this.landscape.update(d,streetEye)
    this.mapped?.update(this.c.frame(d).x,mode==='day'?.9:mode==='dusk'?.36:.029)
    this.material.uniforms.phase.value=time%2056
    this.material.uniforms.tint.value.set(mode==='day'?0xe0efff:mode==='dusk'?0xc5a18e:0x223043)
    for(let i=0;i<this.meshes.length;i++){
      const [a,b]=this.sections[i]
      const visible=a<d+360&&b>d-280
      this.meshes[i].visible=this.banks[i].group.visible=visible
    }
    this.events.forEach((q,i)=>{
      const shown=q.a<d+(q.truss?830:475)&&q.b>d-(q.truss?670:335)
      if(shown&&!this.current.has(i)){
        const bridge=structure(this.c,this.kit,q.a,q.b,q.truss)
        this.current.set(i,bridge);this.scene.add(bridge.group)
      }else if(!shown&&this.current.has(i)){
        this.current.get(i)!.dispose();this.current.delete(i)
      }
    })
  }
  dispose(){
    this.disposed=true
    this.landscape.dispose()
    this.mapped?.dispose()
    this.material.dispose()
    for(const water of this.meshes){water.removeFromParent();water.geometry.dispose()}
    for(const b of this.banks)b.dispose()
    for(const b of this.current.values())b.dispose()
    this.current.clear()
  }
}
