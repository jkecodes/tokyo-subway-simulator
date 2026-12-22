import type {Painter} from '../scene/venue.ts'
import * as T from 'three'
import {PathWalk} from '../shibuya/street.ts'
import type {ExitStreet,Ground,TerrainGrid} from './exit-street.ts'
import {addStreet,HouseMaterials,outdoorLight,type HouseInput,type Light} from './exit-scene.ts'
import type {HouseGeometry} from './headhouse-parts.ts'
import type {RealExit} from './exits.ts'

/** Separate metre-scale street scene at a real exit, for any station. Terrain is the GSI DEM;
 * streets and (where packaged) building footprints are OSM (ODbL). The headhouse stands on the
 * mapped outline where there is one; its archetype and materials (headhouse-style.ts) come from
 * the exit's data and operator; walls, roofs, stair layout and colours are schematic. The same
 * builder (exit-scene.ts) draws this street at the top of the exit stair. */
export class ExitStreetView{
  readonly scene=new T.Scene();readonly camera=new T.PerspectiveCamera(65,1,.05,700)
  readonly walk:PathWalk;readonly model:ExitStreet;readonly grid:TerrainGrid
  look=0;pitch=0
  private disposables:{dispose():void}[]=[]
  private mats:HouseMaterials
  readonly ground:Ground
  /** Headhouse geometry of each drawn exit (exposed for tests): the same parts the stair view draws. */
  readonly houses:HouseGeometry[]
  readonly light:Light
  constructor(model:ExitStreet,ground:Ground,label:(e:RealExit)=>{title:string;sub:string},light:Light='day'){
    this.model=model;this.ground=ground;this.light=light;this.walk=new PathWalk(model.path)
    const scene=this.scene,lit=outdoorLight(light)
    scene.userData.venue='street';scene.background=new T.Color(lit.sky);scene.fog=new T.Fog(lit.fog,80,260)
    scene.add(new T.HemisphereLight(lit.hemi.sky,lit.hemi.ground,lit.hemi.i))
    const sun=new T.DirectionalLight(0xfff1d2,lit.sun);sun.position.set(-80,130,-32);scene.add(sun)
    const mats=this.mats=new HouseMaterials({light,fog:true})
    const houses:HouseInput[]=[{exit:model.exit,house:model.house,style:model.style,label:label(model.exit)},...(model.target?[{exit:model.target.exit,house:model.target.house,style:model.target.style,label:label(model.target.exit)}]:[])]
    const built=addStreet(scene,{houses,ways:model.ways,buildings:model.buildings,path:model.path,shops:model.shops},ground,mats,{where:'outside'},this.disposables)
    this.grid=built.grid;this.houses=built.houses
    // An exit with no structure (inside a mapped building, or nothing fits): a sign at the doorway.
    for(const h of houses){
      if(h.house.kind!=='none'||!h.label)continue
      const c=document.createElement('canvas');c.width=448;c.height=176;const ctx=c.getContext('2d')!
      ctx.fillStyle='#22272b';ctx.fillRect(0,0,448,176);ctx.fillStyle=h.style.accent;ctx.fillRect(0,0,15,176)
      ctx.fillStyle='#fff';ctx.font='bold 64px sans-serif';ctx.fillText(h.label.title,32,80,400);ctx.font='30px sans-serif';ctx.fillText(h.label.sub,32,140,400)
      const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const sm=new T.SpriteMaterial({map:tex});this.disposables.push(tex,sm)
      const sign=new T.Sprite(sm);sign.position.set(h.exit.x-h.house.ux*.5,ground(h.exit.x,h.exit.z)+3.4,h.exit.z-h.house.uz*.5);sign.scale.set(2.4,.94,1);scene.add(sign)
    }
  }
  /** Eye position (exposed for tests): on the drawn ground, 1.64 m up. */
  eye(distance=this.walk.distance){const p=this.walk.sample(distance);return {x:p.x,y:this.ground(p.x,p.z)+1.64,z:p.z}}
  render(renderer:Painter,aspect:number){
    const p=this.eye(),camera=this.camera
    camera.aspect=aspect;camera.updateProjectionMatrix();camera.position.set(p.x,p.y,p.z)
    const a=this.walk.sample(this.walk.distance-1.2),b=this.walk.sample(this.walk.distance+1.2)
    camera.rotation.set(this.pitch,Math.atan2(a.x-b.x,a.z-b.z)+this.look,0,'YXZ')
    renderer.setRenderTarget(null);renderer.render(this.scene,camera)
  }
  dispose(){this.disposables.forEach(d=>d.dispose());this.mats.dispose();this.scene.clear()}
}
