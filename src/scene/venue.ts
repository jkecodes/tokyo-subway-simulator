import * as T from 'three'
import type {Film} from './post.ts'
import type {LightMode,Surfaces} from './materials.ts'
import {applyFinish,type Finish} from './finish-shader.ts'
import {finishColour,finishMetres,type PassageFinish} from './passage-finishes.ts'

/** What a walked scene's view needs of a renderer. */
export type Painter=Pick<T.WebGLRenderer,'setRenderTarget'|'render'>
/** Set on `scene.userData.venue` by scenes under the open sky. */
export const OUTDOOR='street'
/** Colours the scenes lay their light fittings in: these glow. */
const fittings=new Set([0xfffae2,0xfff1d8,0xffedd1,0xfff2ce,0xfff1d1,0xfff6d6])
const POOL=6
interface Dressed{/** The light the scene was built in: like its own street data, it does not change while the scene is open. */mode:LightMode;origin:T.Vector3;objects:number;lamps:T.Vector3[];pool:T.PointLight[];sun?:T.DirectionalLight;outdoor:boolean}

/** Walked scenes (passages, station areas, streets) drawn like the main scene: the same HDR film
 * pass, reflections, contact shading and surface photographs, instead of flat colours straight to the
 * screen. It only changes how a scene is lit and coloured; no geometry, route or collision. */
export class Venue{
  private scenes=new WeakMap<T.Scene,Dressed>()
  private shadowed=new Map<T.Scene,T.DirectionalLight>()
  private seen=new WeakSet<T.Material>()
  private film:Film;private kit:Surfaces
  private env:(outdoor:boolean)=>T.Texture|undefined
  private mode:()=>LightMode;private high:()=>boolean
  constructor(film:Film,kit:Surfaces,env:(outdoor:boolean)=>T.Texture|undefined,mode:()=>LightMode,high:()=>boolean){
    this.film=film;this.kit=kit;this.env=env;this.mode=mode;this.high=high
  }
  readonly painter:Painter={setRenderTarget:()=>{},render:(scene,camera)=>this.render(scene as T.Scene,camera as T.PerspectiveCamera)}
  dispose(){for(const s of this.shadowed.values())s.shadow.dispose();this.shadowed.clear()}
  private render(scene:T.Scene,camera:T.PerspectiveCamera){
    let d=this.scenes.get(scene)
    if(!d)this.scenes.set(scene,d=this.open(scene,camera))
    // Ids, not just a count: one street may replace another of the same size within a frame.
    let count=0;for(const o of scene.children){count+=o.id;for(const c of o.children)count+=c.id}
    if(count!==d.objects){d.objects=count;this.dress(scene,d)}
    this.light(d,camera.position)
    const mode=d.mode
    this.film.exposure=d.outdoor?(mode==='night'?1.05:mode==='dusk'?.86:.66):.70
    this.film.render(scene,camera)
  }
  private open(scene:T.Scene,camera:T.Camera):Dressed{
    // A closed scene is emptied by its own view; the shadow map added here goes with it.
    for(const [s,sun] of this.shadowed)if(!s.children.length){sun.shadow.dispose();this.shadowed.delete(s)}
    const outdoor=scene.userData.venue===OUTDOOR,mode=this.mode(),p=camera.position
    const d:Dressed={mode,origin:new T.Vector3(Math.round(p.x/24)*24,Math.round(p.y/24)*24,Math.round(p.z/24)*24),objects:-1,lamps:[],pool:[],outdoor}
    const env=this.env(outdoor);if(env)scene.environment=env
    scene.environmentIntensity=outdoor?(mode==='night'?.05:mode==='dusk'?.5:.55):.42
    if(outdoor){
      scene.background=mode==='day'?this.kit.sky:this.kit.darkSky
      scene.backgroundIntensity=mode==='night'?.03:mode==='dusk'?.72:.95
      const fog=scene.fog as T.Fog|T.FogExp2|null
      fog?.color.set(mode==='night'?0x101a28:mode==='dusk'?0x9a8583:0x9fb0ba)
      if(fog instanceof T.FogExp2)fog.density=Math.min(fog.density,.0019)
    }
    for(const o of scene.children){
      if(o instanceof T.HemisphereLight){
        if(outdoor){
          o.intensity=mode==='night'?.62:mode==='dusk'?.62:.78
          o.color.set(mode==='night'?0x8093b4:mode==='dusk'?0xffe2c8:0xfffaf0);o.groundColor.set(mode==='night'?0x4a4238:mode==='dusk'?0x8d7f70:0xc7bfad)
        }else{
          o.intensity*=.36
          // Light returned by a pale floor: ceilings are never black in a tiled passage.
          o.groundColor.lerp(new T.Color(0xd8d2c6),.6)
        }
      }else if(o instanceof T.DirectionalLight){
        if(!outdoor){o.intensity*=.45;continue}
        o.intensity=mode==='night'?.16:mode==='dusk'?1.3:2.6
        o.color.set(mode==='night'?0x9db4e0:mode==='dusk'?0xffc796:0xfff1d2);d.sun=o
      }
    }
    if(d.sun&&this.high()&&mode!=='night'){
      const s=d.sun,c=s.shadow.camera
      s.castShadow=true;s.shadow.mapSize.set(2048,2048);Object.assign(c,{left:-70,right:70,top:70,bottom:-70,near:1,far:420});c.updateProjectionMatrix()
      s.shadow.bias=-.0004;s.shadow.normalBias=.05;s.shadow.radius=2.5
      s.userData.offset=s.position.clone().normalize().multiplyScalar(200);scene.add(s.target);this.shadowed.set(scene,s)
    }
    if(!outdoor||mode!=='day')for(let i=0;i<POOL;i++){const l=outdoor?new T.PointLight(0xffe2b4,0,26,1.6):new T.PointLight(0xfff4e6,0,11,1.7);d.pool.push(l);scene.add(l)}
    return d
  }
  private dress(scene:T.Scene,d:Dressed){
    d.lamps=[]
    const at=new T.Vector3(),m=new T.Matrix4()
    const lamp=(x:number,y:number,z:number)=>{if(!d.lamps.some(p=>Math.abs(p.x-x)<1&&Math.abs(p.z-z)<1&&Math.abs(p.y-y)<1))d.lamps.push(new T.Vector3(x,y,z))}
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const mats:T.Material[]=Array.isArray(o.material)?o.material:[o.material]
      for(const mat of mats)this.finish(mat,o,d)
      const first=mats[0]
      if(d.sun?.castShadow&&first instanceof T.MeshStandardMaterial){o.castShadow=!first.transparent;o.receiveShadow=true}
      if(!first.userData.lamp)return
      if(o instanceof T.InstancedMesh)for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);at.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);lamp(at.x,at.y,at.z)}
      else{
        const P=o.geometry.getAttribute('position')
        for(let i=0;i+23<P.count;i+=24){at.set(0,0,0);for(let k=0;k<24;k++){at.x+=P.getX(i+k)/24;at.y+=P.getY(i+k)/24;at.z+=P.getZ(i+k)/24}at.applyMatrix4(o.matrixWorld);lamp(at.x,at.y,at.z)}
      }
    })
  }
  private finish(mat:T.Material,o:T.Mesh,d:Dressed){
    if(this.seen.has(mat))return
    this.seen.add(mat)
    if(mat.userData.sky)return this.sky(mat as T.MeshBasicMaterial,d.mode)
    if(!(mat instanceof T.MeshStandardMaterial))return
    if(mat.transparent){
      // Clear glazing: seen by its reflection, not by a pale film over what is behind it.
      if(!mat.map||mat.name==='glazing'){mat.color.multiplyScalar(.45);mat.opacity*=.62;mat.roughness=.07;mat.metalness=.2}
      return
    }
    if(fittings.has(mat.color.getHex())&&!mat.map){
      mat.userData.lamp=true;mat.emissive.set(0xfff3df);mat.emissiveIntensity=2.1;mat.needsUpdate=true;return
    }
    // Self-light that stood in for bounced light before the sky lit these surfaces.
    if(mat.userData.bounce)mat.emissiveIntensity*=.12
    const named=mat.map?.userData.finish as PassageFinish|undefined
    if(mat.map&&!named)return
    const facade=named==='facade'&&!!o.geometry.getAttribute('skin')
    const finish:Finish=named==='facade'&&!facade?'stair':named??(mat.userData.finish as Finish|undefined)??(mat.vertexColors?'plain':'auto')
    const metres=(mat.map?.userData.metres as number|undefined)??(named&&finishMetres[named])
    if(named){if(!mat.map?.userData.metres)mat.color.multiply(new T.Color(finishColour[named]));mat.map=null}
    const std=(k:string)=>this.kit.material(k) as T.MeshStandardMaterial
    // The street beyond an exit stair is drawn inside the station's scene, under the station's lights.
    const mode=d.mode,beyond=!d.outdoor&&!!mat.userData.bounce
    applyFinish(mat,{grain:std('bed').map!,grainNormal:std('bed').normalMap!,wall:std('cement').map!,wallNormal:std('cement').normalMap!,stone:std('stone').map!,facades:this.kit.facades},
      {finish,uvMetres:facade?0:metres,outdoor:d.outdoor,origin:d.origin,dark:mode==='night'?1:mode==='dusk'?.62:0,relief:this.high(),dim:beyond?mode==='night'?.10:mode==='dusk'?.5:1:1})
  }
  /** The sky over an exit stair: the panorama the street outside has, not a flat colour. */
  private sky(m:T.MeshBasicMaterial,mode:LightMode){
    const map=mode==='day'?this.kit.sky:this.kit.darkSky
    m.color.setScalar(mode==='night'?.03:mode==='dusk'?.6:.5)
    m.onBeforeCompile=s=>{
      s.uniforms.finSky={value:map}
      s.vertexShader='varying vec3 vSkyRay;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSkyRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;')
      s.fragmentShader='varying vec3 vSkyRay;uniform sampler2D finSky;\n'+s.fragmentShader.replace('#include <map_fragment>',`
        vec3 ray=normalize(vSkyRay);
        diffuseColor.rgb*=textureLod(finSky,vec2(atan(ray.z,ray.x)*.15915494+.5,asin(clamp(ray.y,-1.,1.))*.31830989+.5),0.).rgb;`)
    }
    m.customProgramCacheKey=()=>'venue-sky';m.needsUpdate=true
  }
  private light(d:Dressed,eye:T.Vector3){
    if(d.sun?.castShadow){
      const s=d.sun
      // Move in steps so shadow edges do not crawl as the player walks.
      s.target.position.set(Math.round(eye.x/8)*8,Math.round(eye.y/8)*8,Math.round(eye.z/8)*8)
      s.position.copy(s.target.position).add(s.userData.offset as T.Vector3)
    }
    if(!d.pool.length)return
    // The nearest fittings really light the passage. Each fades to nothing before it leaves the pool.
    const mode=d.mode,near=d.lamps.map(p=>({p,q:(p.x-eye.x)**2+(p.z-eye.z)**2+4*(p.y-eye.y-1)**2})).sort((a,b)=>a.q-b.q).slice(0,POOL+1)
    const edge=near.length>POOL?Math.sqrt(near[POOL].q):60
    d.pool.forEach((l,i)=>{
      const n=near[i];if(!n){l.intensity=0;return}
      l.position.set(n.p.x,n.p.y-.45,n.p.z);l.intensity=(d.outdoor?mode==='night'?52:26:8.5)*(1-T.MathUtils.smoothstep(Math.sqrt(n.q),edge*.6,edge))
    })
  }
}
