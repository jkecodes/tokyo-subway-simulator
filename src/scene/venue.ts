import * as T from 'three'
import type {Film} from './post.ts'
import type {LightMode,Surfaces} from './materials.ts'
import {applyFinish,type Finish} from './finish-shader.ts'
import {finishColour,finishMetres,type PassageFinish} from './passage-finishes.ts'
import {gradeDusk} from './dusk-sky.ts'

/** What a walked scene's view needs of a renderer. */
export type Painter=Pick<T.WebGLRenderer,'setRenderTarget'|'render'>
/** Set on `scene.userData.venue` by scenes under the open sky. */
export const OUTDOOR='street'
/** Set on `scene.userData.venue` by scenes that join a roofed passage to an open deck (the Shinagawa 2F
 * passage and its 港南口 deck): sky, fog and sun follow the time of day as on a street; finishes and
 * fittings stay a passage's. */
export const DECK='deck'
/** Colours the scenes lay their light fittings in: these glow. */
const fittings=new Set([0xfffae2,0xfff1d8,0xffedd1,0xfff2ce,0xfff1d1,0xfff6d6])
const POOL=6
interface Dressed{
  /** The light the scene is shown in now: it follows the game's light setting while the scene is open. */
  mode:LightMode;origin:T.Vector3;objects:number;lamps:T.Vector3[];pool:T.PointLight[];sun?:T.DirectionalLight
  /** Where the scene's own sun came from (unit vector, and its distance), kept so dusk can lower it and day restore it. */
  sunFrom?:T.Vector3;sunReach?:number
  outdoor:boolean;/** Some of the scene is under the open sky (a street, or a deck beside a roofed passage). */sky:boolean
}
/** What a venue has made of an open scene's light: for tests and QA (no renderer needed). */
export interface VenueLight{mode:LightMode;exposure:number;background?:number;fog?:number;sun?:number;hemisphere?:number;windows:number;lamps:number;shadows:boolean
  /** Sun colour (hex) and height above the horizon (radians); hemisphere sky and ground colours (hex). */
  sunColour?:number;sunElevation?:number;hemisphereSky?:number;hemisphereGround?:number
  /** Image-based light and backdrop strengths, the panorama both come from, and how bright the sky over an exit stair is drawn. */
  environment:number;backdrop:number;panorama:T.Texture;skyOverStair:number;beyond:number}
/** Height of the sun at dusk (radians): low and orange, so walls facing it glow and shadows run long. */
export const DUSK_SUN=.35
const by=<V>(mode:LightMode,night:V,dusk:V,day:V)=>mode==='night'?night:mode==='dusk'?dusk:day

/** Walked scenes (passages, station areas, streets) drawn like the main scene: the same HDR film
 * pass, reflections, contact shading and surface photographs, instead of flat colours straight to the
 * screen. It only changes how a scene is lit and coloured; no geometry, route or collision. */
export class Venue{
  private scenes=new WeakMap<T.Scene,Dressed>()
  private shadowed=new Map<T.Scene,T.DirectionalLight>()
  private seen=new WeakSet<T.Material>()
  private film:Film;private kit:Surfaces
  /** The image-based light of a scene: under the sky it is baked from the panorama given. */
  private env:(outdoor:boolean,panorama:T.Texture)=>T.Texture|undefined
  private dusk?:T.Texture
  private mode:()=>LightMode;private high:()=>boolean
  // Shared by every finished material and sky, so a change of light reaches them without recompiling.
  private windows={value:0};private beyond={value:1};private skyMap:{value:T.Texture|null}={value:null}
  constructor(film:Film,kit:Surfaces,env:(outdoor:boolean,panorama:T.Texture)=>T.Texture|undefined,mode:()=>LightMode,high:()=>boolean){
    this.film=film;this.kit=kit;this.env=env;this.mode=mode;this.high=high
  }
  readonly painter:Painter={setRenderTarget:()=>{},render:(scene,camera)=>this.render(scene as T.Scene,camera as T.PerspectiveCamera)}
  dispose(){for(const s of this.shadowed.values())s.shadow.dispose();this.shadowed.clear()}
  /** The light an open scene is shown in (undefined before its first frame). */
  lightOf(scene:T.Scene):VenueLight|undefined{
    const d=this.scenes.get(scene);if(!d)return
    const fog=scene.fog as T.Fog|T.FogExp2|null,hemi=scene.children.find(o=>o instanceof T.HemisphereLight) as T.HemisphereLight|undefined
    return {mode:d.mode,exposure:this.exposure(d),background:scene.background instanceof T.Color?scene.background.getHex():undefined,fog:fog?.color.getHex(),
      sun:d.sun?.intensity,hemisphere:hemi?.intensity,windows:this.windows.value,lamps:d.pool.reduce((a,l)=>a+l.intensity,0),shadows:!!d.sun?.castShadow,
      sunColour:d.sun?.color.getHex(),sunElevation:d.sun?Math.asin(T.MathUtils.clamp(d.sun.position.clone().sub(d.sun.target.position).normalize().y,-1,1)):undefined,
      hemisphereSky:hemi?.color.getHex(),hemisphereGround:hemi?.groundColor.getHex(),
      environment:scene.environmentIntensity,backdrop:scene.backgroundIntensity,panorama:this.panorama(d.mode),skyOverStair:by(d.mode,.03,.45,.5),beyond:this.beyond.value}
  }
  /** The sky a mode is drawn with. The dusk file is a bright blue-hour sky (brighter than the day one), so dusk
   * gets a graded copy of it (dusk-sky.ts): orange low, deep blue high. Night keeps the file as it is, dimmed. */
  private panorama(mode:LightMode){
    if(mode==='day')return this.kit.sky
    if(mode==='night')return this.kit.darkSky
    if(!this.dusk||this.dusk.userData.from!==this.kit.darkSky){this.dusk=gradeDusk(this.kit.darkSky);this.dusk.userData.from=this.kit.darkSky}
    return this.dusk
  }
  // Dusk sits between day and night: the film is opened a little against the dimmer sky, far less than at
  // night, so the scene reads darker than noon (venue-light.test.mjs checks the order with a luminance proxy).
  private exposure(d:Dressed){return d.outdoor?by(d.mode,1.05,.92,.66):d.sky?by(d.mode,.86,.80,.68):.70}
  private render(scene:T.Scene,camera:T.PerspectiveCamera){
    let d=this.scenes.get(scene)
    if(!d)this.scenes.set(scene,d=this.open(scene,camera))
    // A new light setting (or Tokyo time passing into dusk or night) reaches the open scene at once.
    const mode=this.mode();if(mode!==d.mode)this.tone(scene,d,mode)
    // Ids, not just a count: one street may replace another of the same size within a frame.
    let count=0;for(const o of scene.children){count+=o.id;for(const c of o.children)count+=c.id}
    if(count!==d.objects){d.objects=count;this.dress(scene,d)}
    this.light(d,camera.position)
    this.film.exposure=this.exposure(d)
    this.film.render(scene,camera)
  }
  private open(scene:T.Scene,camera:T.Camera):Dressed{
    // A closed scene is emptied by its own view; the shadow map added here goes with it.
    for(const [s,sun] of this.shadowed)if(!s.children.length){sun.shadow.dispose();this.shadowed.delete(s)}
    const outdoor=scene.userData.venue===OUTDOOR,sky=outdoor||scene.userData.venue===DECK,mode=this.mode(),p=camera.position
    const d:Dressed={mode,origin:new T.Vector3(Math.round(p.x/24)*24,Math.round(p.y/24)*24,Math.round(p.z/24)*24),objects:-1,lamps:[],pool:[],outdoor,sky}
    // Under a roof the scene's own lights are kept, only scaled to the film: once, as the scene opens.
    if(!sky)for(const o of scene.children){
      if(o instanceof T.HemisphereLight){
        o.intensity*=.36
        // Light returned by a pale floor: ceilings are never black in a tiled passage.
        o.groundColor.lerp(new T.Color(0xd8d2c6),.6)
      }else if(o instanceof T.DirectionalLight)o.intensity*=.45
    }else d.sun=scene.children.find(o=>o instanceof T.DirectionalLight) as T.DirectionalLight|undefined
    this.tone(scene,d,mode)
    return d
  }
  /** Everything in a scene that depends on the time of day. Each value is set outright, never scaled,
   * so it can run again whenever the light setting changes while the scene is open. */
  private tone(scene:T.Scene,d:Dressed,mode:LightMode){
    d.mode=mode
    const {sky,outdoor}=d
    this.windows.value=by(mode,1,.62,0);this.beyond.value=by(mode,.10,.5,1)
    const pano=this.panorama(mode)
    this.skyMap.value=pano
    scene.traverse(o=>{if(!(o instanceof T.Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m.userData.sky&&this.seen.has(m))(m as T.MeshBasicMaterial).color.setScalar(by(mode,.03,.45,.5))})
    const env=this.env(sky,pano);if(env)scene.environment=env
    scene.environmentIntensity=sky?by(mode,.05,.5,.55):.42
    if(sky){
      scene.background=pano
      scene.backgroundIntensity=by(mode,.03,.85,.95)
      const fog=scene.fog as T.Fog|T.FogExp2|null
      // Dusk haze is warm and darker than the horizon glow, so far buildings settle into it.
      fog?.color.set(by(mode,0x101a28,0x806456,0x9fb0ba))
      if(fog instanceof T.FogExp2)fog.density=Math.min(fog.density,.0019)
      for(const o of scene.children)if(o instanceof T.HemisphereLight){
        o.intensity=by(mode,.62,.8,.78)
        o.color.set(by(mode,0x8093b4,0xffd0a8,0xfffaf0));o.groundColor.set(by(mode,0x4a4238,0x806856,0xc7bfad))
      }
      if(d.sun){
        const s=d.sun
        if(!d.sunFrom){const v=s.position.clone().sub(s.target.position);d.sunReach=v.length()||1;d.sunFrom=v.normalize()}
        // Dusk: the same bearing, low over the horizon (the scene's own sun by day and night).
        const from=d.sunFrom.clone()
        if(mode==='dusk'){const flat=new T.Vector3(from.x,0,from.z);if(flat.lengthSq()<1e-6)flat.set(1,0,0);flat.normalize().multiplyScalar(Math.cos(DUSK_SUN));from.copy(flat).setY(Math.sin(DUSK_SUN))}
        if(this.shadowed.has(scene))s.userData.offset=from.clone().multiplyScalar(200)
        else s.position.copy(s.target.position).addScaledVector(from,d.sunReach!)
        s.intensity=by(mode,.16,2.6,2.6);s.color.set(by(mode,0x9db4e0,0xffb070,0xfff1d2))
      }
    }
    const s=d.sun
    if(s&&this.high()&&mode!=='night'){
      if(!this.shadowed.has(scene)){
        const c=s.shadow.camera
        s.shadow.mapSize.set(2048,2048);Object.assign(c,{left:-70,right:70,top:70,bottom:-70,near:1,far:420});c.updateProjectionMatrix()
        s.shadow.bias=-.0004;s.shadow.normalBias=.05;s.shadow.radius=2.5
        s.userData.offset=s.position.clone().sub(s.target.position).normalize().multiplyScalar(200);scene.add(s.target);this.shadowed.set(scene,s)
      }
      // Meshes are set to cast and take shadows when the scene is next dressed.
      if(!s.castShadow){s.castShadow=true;d.objects=-1}
    }else if(s)s.castShadow=false
    if((!outdoor||mode!=='day')&&!d.pool.length)for(let i=0;i<POOL;i++){const l=outdoor?new T.PointLight(0xffe2b4,0,26,1.6):new T.PointLight(0xfff4e6,0,11,1.7);d.pool.push(l);scene.add(l)}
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
    const beyond=!d.outdoor&&!!mat.userData.bounce
    applyFinish(mat,{grain:std('bed').map!,grainNormal:std('bed').normalMap!,wall:std('cement').map!,wallNormal:std('cement').normalMap!,stone:std('stone').map!,facades:this.kit.facades},
      {finish,uvMetres:facade?0:metres,outdoor:d.outdoor,origin:d.origin,dark:this.windows,relief:this.high(),dim:beyond?this.beyond:1})
  }
  /** The sky over an exit stair: the panorama the street outside has, not a flat colour. */
  private sky(m:T.MeshBasicMaterial,mode:LightMode){
    m.color.setScalar(by(mode,.03,.45,.5))
    m.onBeforeCompile=s=>{
      s.uniforms.finSky=this.skyMap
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
    // A street by day is lit by the sun alone (the pool stays from a dusk or night it was shown in).
    if(d.outdoor&&d.mode==='day'){for(const l of d.pool)l.intensity=0;return}
    // The nearest fittings really light the passage. Each fades to nothing before it leaves the pool.
    const mode=d.mode,near=d.lamps.map(p=>({p,q:(p.x-eye.x)**2+(p.z-eye.z)**2+4*(p.y-eye.y-1)**2})).sort((a,b)=>a.q-b.q).slice(0,POOL+1)
    const edge=near.length>POOL?Math.sqrt(near[POOL].q):60
    d.pool.forEach((l,i)=>{
      const n=near[i];if(!n){l.intensity=0;return}
      l.position.set(n.p.x,n.p.y-.45,n.p.z);l.intensity=(d.outdoor?mode==='night'?52:20:8.5)*(1-T.MathUtils.smoothstep(Math.sqrt(n.q),edge*.6,edge))
    })
  }
}
