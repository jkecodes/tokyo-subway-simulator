import * as T from 'three'
import {loadNetwork} from '../../src/lines'
import {Course,loadTracks} from '../../src/course'
import {Station} from '../../src/scene/station'
import {Surfaces} from '../../src/scene/materials'
import {prepareStationModels} from '../../src/scene/station-models'
import {makeTrain} from '../../src/train/index'
import {exitStyle} from '../../src/station-access/headhouse-style'
import {provisionalHouse} from '../../src/station-access/exit-street'
import {addStreet,HouseMaterials} from '../../src/station-access/exit-scene'
import {trackSection} from '../../src/scene/way'
import {prefs} from '../../src/ui'
import {configureLighting,prepareLighting} from '../../src/scene/station-lighting'

export async function fixture(quality:'low'|'auto'|'high'){
  prefs.quality=quality
  const kit=new Surfaces()
  const [net,tracks]=await Promise.all([loadNetwork(),loadTracks(),kit.load(()=>{}),prepareStationModels(quality==='low')])
  await prepareLighting(quality)
  const renderer=new T.WebGLRenderer({preserveDrawingBuffer:true,antialias:false})
  renderer.setSize(1120,700)
  renderer.toneMapping=T.ACESFilmicToneMapping
  document.body.append(renderer.domElement)
  const camera=new T.PerspectiveCamera(59,1.6,.07,150)
  const shots=new Map<string,()=>void>()
  const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
  function setup(name:string,scene:T.Scene,from:T.Vector3,to:T.Vector3,inside=false){
    const direct=new T.DirectionalLight(0xfff5e9,inside?1.45:2.4)
    direct.position.copy(to).add(new T.Vector3(-12,22,-12))
    direct.target.position.copy(to)
    direct.castShadow=true
    Object.assign(direct.shadow.camera,{top:16,bottom:-16,left:-16,right:16,near:1,far:64})
    direct.shadow.camera.updateProjectionMatrix()
    direct.shadow.mapSize.set(2048,2048)
    Object.assign(direct.shadow,{bias:-.00027,normalBias:.014,radius:4.2})
    renderer.shadowMap.enabled=quality!=='low'
    renderer.shadowMap.type=T.PCFShadowMap
    scene.add(direct,direct.target,new T.HemisphereLight(0xfffaff,0xbfcdda,inside?1.35:1.2))
    scene.environment=inside?kit.stationEnv:kit.sky
    scene.environmentIntensity=inside?.63:.48
    scene.background=new T.Color(0xb5d4e6)
    scene.fog=new T.Fog(0xb5d4e6,55,138)
    configureLighting(quality,kit,renderer,direct)
    shots.set(name,()=>{
      camera.position.copy(from);camera.lookAt(to)
      renderer.render(scene,camera)
    })
  }
  for(const [code,id,name] of [['M','M19','underground'],['J','J10','surface']]){
    const course=new Course(net[code],1,tracks)
    const st=course.stations.find(s=>code==='M'?s.stop.name==='淡路町':s.stop.code===id)!
    const scene=new T.Scene(),station=new Station(course,kit,st,net,scene)
    const pos=(d:number,x:number,y:number)=>{
      const f=course.frame(d)
      return new T.Vector3(f.x-f.dz*x,f.y+y,f.z+f.dx*x)
    }
    for(let a=st.d-st.half;a<st.d+st.half;a+=45)scene.add(trackSection(course,kit,a,Math.min(a+45,st.d+st.half)).group)
    const f=course.line.train.floor,vm=station.placement.placed[0]
    const x=st.side*(st.edge+1.46),d=vm?.d??st.d-16
    setup(name,scene,pos(d-(st.outside?5.3:1.62),x,f+1.49),pos(d+(st.outside?1.3:.7),vm?.x??x,f+.97),!st.outside)
  }
  {
    const exit={x:0,z:0,key:'sample-A',connects:'street' as const,id:'A'}
    const style=exitStyle({exit,code:'A11',rises:true,street:12})
    const house=provisionalHouse(exit,[0,-1],true)
    const scene=new T.Scene()
    addStreet(scene,{houses:[{exit,style,house,label:{title:'A',sub:'EXIT'}}],ways:[],buildings:[],path:[[0,0],[0,5]]},
      ()=>0,new HouseMaterials({light:'day',fog:true}),{where:'outside',radius:30},[])
    setup('exit',scene,new T.Vector3(4.2,2.15,4.4),new T.Vector3(0,1.3,-1.3))
  }
  {
    const scene=new T.Scene(),line=net.M
    const train=makeTrain('M',line.stops.at(-1)!.name,'03',line.stops)
    train.update(0,0,0,0,1,line.stops[0].name)
    const car=train.cars[0];scene.add(car)
    car.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=!o.material.transparent;o.receiveShadow=true}})
    const ground=new T.Mesh(new T.PlaneGeometry(130,130),new T.MeshStandardMaterial({color:0x808185}))
    ground.rotation.x=-Math.PI/2;ground.position.y=-.25;ground.receiveShadow=true;scene.add(ground)
    setup('exterior',scene,new T.Vector3(5.3,2.6,-train.length/2-4.9),new T.Vector3(0,1.76,-train.length/2+2.15))
  }
  const pixel=new Uint8Array(4)
  const frame=(key:string)=>{
    shots.get(key)!()
    gl.readPixels(500,300,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  }
  return {gpu,keys:[...shots.keys()],measure(key:string,n:number){
    for(let i=0;i<6;i++)frame(key)
    const ms=[]
    for(let i=0;i<n;i++){
      const start=performance.now()
      frame(key)
      ms.push(performance.now()-start)
    }
    return {ms,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }}
}
