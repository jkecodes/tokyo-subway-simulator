// Development-only offline photographic set. Uses the same train geometry, nose,
// coatings, operator decals and run destination as the ride, not an illustration.
import * as T from 'three'
import {stockRoute} from '../../src/private-rail/catalog'
import {makeTrain,getTrainSpec} from '../../src/train/index'
import {loadNetwork} from '../../src/lines'
import '@fontsource-variable/noto-sans-jp'
export async function renderCard(code:string){
  const model=getTrainSpec(code),line=(await loadNetwork())[stockRoute[code]??code]
  if(!line)throw new Error('Unknown route '+code)
  const dest=(code==='JY'?line.stops.find(stop=>stop.name==='高麗川'):code==='JD'?line.stops.find(stop=>stop.name==='川越'):undefined)??line.stops.at(-1)!
  await document.fonts.load('600 26px "Noto Sans JP Variable"',dest.name+line.stops[0].name)
  const scene=new T.Scene(); scene.background=new T.Color('#9baec2');scene.fog=new T.FogExp2('#adc0cf',.009)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false})
  renderer.setSize(900,500);renderer.setPixelRatio(1);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.98
  document.body.replaceChildren(renderer.domElement)
  scene.add(new T.HemisphereLight(0xeaf2ff,0x897968,1.75))
  const key=new T.DirectionalLight(0xffe5bd,2.05);key.position.set(9,11,-14);scene.add(key)
  const fill=new T.DirectionalLight(0xcddffd,.9);fill.position.set(-8,5,-10);scene.add(fill)
  const geos=new T.BoxGeometry(1,1,1), mats=new Map<number,T.MeshStandardMaterial>()
  function box(x:number,y:number,z:number,w:number,h:number,l:number,color:number){
    if(!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.81}))
    const o=new T.Mesh(geos,mats.get(color));o.position.set(x,y,z);o.scale.set(w,h,l);scene.add(o);return o
  }
  box(0,-.5,17,260,.6,270,0x4e545c)
  box(-3.65,.45,45,4.2,.93,175,0xc3c7c6);box(-1.59,.94,45,.1,.06,175,0xe3ba59)
  box(4.85,.42,40,3.65,.92,160,0xc0c3c4);box(3.03,.90,40,.12,.05,160,0xe7c259)
  for(const off of [-model.gauge/2,model.gauge/2])box(off,-.034,25,.09,.115,210,0xb2ada9)
  for(let z=-24;z<90;z+=.65)box(0,-.125,z,2.46,.10,.20,0x60584e)
  for(const side of [-1,1]){let x=side<0?-4.55:6.34;box(x,5.1,46,5.05,.19,151,0x606d76)
    box(x,4.97,46,.43,.32,151,0x40525b)
    for(let z=-11;z<112;z+=8){
      box(x,3.12,z,.17,4.17,.2,0x55646a);box(x,4.84,z,4.8,.11,.2,0x505d62)
      box(x-side*.88,4.93,z,.12,.07,3.6,0xffeed8)
    }}
  for(let z=-10;z<120;z+=11)for(const side of [-1,1]){
    const h=3.2+(Math.cos(z*1.5+side)+1)*4
    box(side*(12+Math.abs(Math.sin(z))*6),h/2,z,5,h,7,side===1?0x94a3aa:0x858f95)
  }
  const train=makeTrain(code,dest.name,'01',line.stops)
  train.cars.slice(0,4).forEach((c,i)=>{c.position.z=i*train.length; scene.add(c)})
  train.update(0,0,0,0,1,dest.name,true)
  const camera=new T.PerspectiveCamera(40,900/500,.1,250)
  camera.position.set(5.45,2.62,-train.length/2-7.15)
  camera.lookAt(-.35,1.86,-train.length/2+2.75)
  renderer.render(scene,camera)
  const image=renderer.domElement.toDataURL('image/webp',.89)
  const result={image,series:model.series,count:model.count,code}
  train.dispose();geos.dispose();for(const m of mats.values())m.dispose();renderer.dispose();renderer.forceContextLoss()
  return result
}
