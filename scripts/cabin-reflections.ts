// Focused WebGL comparison: production train mesh/coatings, RailWorld.lights,
// course/portal and Film; omit urban geometry/traffic to isolate radiance changes.
import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {RailWorld} from '../src/scene/world'
import {Course,loadTracks} from '../src/course'
import {loadNetwork} from '../src/lines'
import {Simulation} from '../src/simulation'
import {prefs} from '../src/ui'
prefs.quality='low'
const net=await loadNetwork(),line=net.JE,course=new Course(line,1,await loadTracks())
const sim=new Simulation(course,{line,start:0,dir:1},'ride')
const w:any=new RailWorld(document.querySelector('canvas')!,sim,net,'window')
const loader=new HDRLoader()
for(const [key,name] of [['sky','kloofendal_38d_partly_cloudy_puresky'],['darkSky','qwantani_dusk_1_puresky'],['stationEnv','dresden_station_night']]){
 const m=await loader.loadAsync('/materials/'+name+'.hdr')
 m.mapping=T.EquirectangularReflectionMapping;w.kit[key]=m
}
w.pmrem=new T.PMREMGenerator(w.renderer);w.env=w.pmrem.fromEquirectangular(w.kit.stationEnv)
w.buildTrain();w.resize(480,300);w.train.cars.forEach((c:T.Group,i:number)=>c.visible=i===0)
const car=w.train.cars[0],camera=w.camera
Object.assign(window,{sampleCabin:(distance:number,day:string)=>{
 w.day=day;sim.position=distance
 const pt=course.frame(distance)
 car.position.set(pt.x,pt.y,pt.z);car.rotation.set(0,pt.yaw,0)
 car.updateMatrixWorld(true)
 // Same point and angle relative to the same coach at every distance.
 camera.position.copy(car.localToWorld(new T.Vector3(-.30,w.train.floor+1.45,2.6)))
 camera.lookAt(car.localToWorld(new T.Vector3(1.46,w.train.floor+1.33,.45)))
 w.eyeDistance=distance
 w.lights(false);w.film.render(w.scene,camera)
 return {distance,under:course.tunnel(distance),kind:course.structure?.(distance),nightStationMap:w.scene.environment===w.env.texture,power:w.scene.environmentIntensity,base:w.scene.environment.uuid,draws:w.renderer.info.render.calls}
}})
