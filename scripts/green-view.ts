// Focused integration test: actual route, consist, Simulation, RailWorld's movement,
// camera placement & WebGL; exclude unrelated map/station/traffic generation.
import * as T from 'three'
import {makeTrain} from '../src/train/index'
import {loadNetwork} from '../src/lines'
import {Course,loadTracks} from '../src/course'
import {Simulation} from '../src/simulation'
import {RailWorld} from '../src/scene/world'
const net=await loadNetwork(),line=net.JT,course=new Course(line,1,await loadTracks())
const sim=new Simulation(course,{line,start:0,dir:1},'ride')
const t=makeTrain('JT',sim.destination,'03',line.stops,{dir:1})
const camera=new T.PerspectiveCamera(55,1.6,.04,160),gl=new T.WebGLRenderer({preserveDrawingBuffer:true})
gl.setSize(640,400);document.body.replaceChildren(gl.domElement)
const scene=new T.Scene();scene.background=new T.Color(0x93b6c1);scene.add(new T.HemisphereLight(0xffffff,0xc1b8a7,2.4))
const light=new T.DirectionalLight(0xf7edd8,1.3);light.position.set(3,9,4);scene.add(light)
const w=Object.assign(Object.create(RailWorld.prototype),{net,sim,course,train:t,car:0,mode:'passenger',camera,contacts:t.cars.map(()=>new T.Object3D()),point:new T.Vector3(),focus:new T.Vector3(),offset:0,deck:'upper',seat:0,rot:{x:0,y:0},fov:0,aimSide:1,sitting:false})
w.passengerChoice(3,false);if(!t.green(w.car)||t.carNumber(w.car)!==4)throw Error('not Green car 4')
scene.add(t.cars[w.car])
function sample(){w.locate();scene.updateMatrixWorld(true);gl.render(scene,camera);return t.cars[w.car].worldToLocal(camera.position.clone()).y}
const walk=(n:number,f:number,a:number)=>{for(let i=0;i<n;i++)w.walk(f,a)}
Object.assign(window,{greenSample:(phase:string)=>{
 if(phase==='upper'){walk(24,0,.03);walk(112,-.04,0)}
 if(phase==='vestibule'){if(!w.sit())throw Error('upper seat unreachable');w.stand();walk(120,.04,0)}
 if(phase==='lower'){walk(40,0,-.03);walk(112,-.04,0)}
 const y=sample();if(phase==='lower'){if(!w.sit())throw Error('lower seat unreachable');w.stand()}
 return {height:y,car:t.carNumber(w.car),doors:t.doorPositions(w.car),deck:w.deck,draws:gl.info.render.calls}
}})
