import type {Course,Platform} from '../course.ts'
import {GuidedWalk,walkGraph,type WalkNet} from '../station-access/guided-walk.ts'

/** Shibuya interchange, first milestone (docs/stations/shibuya-real.md).
 *
 * Plan positions (x east, z south, metres, origin 139.75E 35.68N) of the platform faces and the
 * exits A8/A6b come from OpenStreetMap (© OpenStreetMap contributors, ODbL): platform ways
 * 664527469/664527472 (B3), 664521490/664521491 and 664411290/664411289 (B5), entrances
 * 1681068414 (A8) and 1681663861 (A6b). The connections follow Tokyo Metro's published
 * accessibility routes (B3 platform ↔ B4 connecting passage ↔ Fukutoshin platform; central
 * platform → Hachiko gate; Hachiko gate ↔ underground mall ↔ exit 8 = A8; Chuo-rinkan-side
 * platform → Dogenzaka gate; Dogenzaka gate area ↔ exit 6). Intermediate node positions, stair
 * positions and the floor of each gate are schematic and marked so in the doc. */
export type ShibuyaFace='B3E'|'B3W'|'B5S'|'B5N'
export type ShibuyaExit='A8'|'A6b'
type Service=[code:string,dir:1|-1]
export const shibuyaFaces:{id:ShibuyaFace;level:'B3'|'B5';towards:string;departs:Service[];arrives:Service[]}[]=[
  // B3 island, north edge (OSM ref 1 half): toward Oshiage. DT trains from Chuo-rinkan terminate here.
  {id:'B3E',level:'B3',towards:'押上',departs:[['Z',1],['ZD',1]],arrives:[['DT',-1]]},
  // B3 island, south edge (OSM ref 2 half): toward Chuo-rinkan. Z trains from Oshiage terminate here.
  {id:'B3W',level:'B3',towards:'中央林間',departs:[['DT',1],['ZD',-1]],arrives:[['Z',-1]]},
  // B5 east island (OSM refs 3/4): toward Yokohama. F trains from Ikebukuro terminate here.
  {id:'B5S',level:'B5',towards:'横浜',departs:[['TQ',1],['FT',1]],arrives:[['F',1]]},
  // B5 west island (OSM refs 5/6): toward Wakoshi. TQ trains from Yokohama terminate here.
  {id:'B5N',level:'B5',towards:'和光市',departs:[['F',-1],['FT',-1]],arrives:[['TQ',-1]]},
]
export const shibuyaExits:{id:ShibuyaExit;osm:number;gate:string;gateEn:string;place:string;placeEn:string;sourced:boolean}[]=[
  {id:'A8',osm:1681068414,gate:'ハチ公改札',gateEn:'Hachiko gate',place:'ハチ公広場',placeEn:'Hachiko Square',sourced:true},
  // Old exit 6 → A6 follows the 8 → A8 pattern but is not stated by a source; A6b is the
  // step-free (OSM wheelchair=yes) A6 entrance nearest the scramble crossing.
  {id:'A6b',osm:1681663861,gate:'道玄坂改札',gateEn:'Dogenzaka gate',place:'スクランブル交差点',placeEn:'Scramble Crossing',sourced:false},
]
const N=(x:number,z:number,floor:number):[number,number,number]=>[x,z,floor]
/** Source ids on edges: 1 = walk/stairs, 2 = escalator, 3 = connecting passage. */
export const shibuyaNet:WalkNet&{exits:Record<ShibuyaExit,string>;gateFor:Record<ShibuyaExit,string>}={
  nodes:{
    B3E:N(-4345,2280.2,-3),B3W:N(-4345,2284.2,-3),B5S:N(-4289.6,2311.5,-5),B5N:N(-4306.0,2311.5,-5),
    b3c:N(-4334,2282.3,-3),b3st:N(-4319,2280.2,-3),b4w:N(-4314,2291.5,-4),b4:N(-4302,2294.5,-4),
    b4s:N(-4295.5,2297.5,-4),b4n:N(-4307.5,2298.0,-4),
    b3mid:N(-4400,2285.8,-3),b3mid2:N(-4404,2286.6,-3),hkIn:N(-4412,2298.5,-2),hkIn2:N(-4416,2297.5,-2),
    hkGate:N(-4419,2304,-2),hkOut:N(-4423,2309,-2),mall:N(-4439.3,2322.7,-1),A8:N(-4437.2,2334.5,0),
    b3dw:N(-4462,2286.6,-3),b3dw2:N(-4466,2286.6,-3),dgIn:N(-4476,2275.5,-2),dgIn2:N(-4472,2275.0,-2),
    dgGate:N(-4479,2270.5,-2),dgOut:N(-4480,2266.5,-2),a6foot:N(-4481.3,2260.9,-1),A6b:N(-4475.4,2260.0,0),
  },
  edges:[
    ['B3E','b3c',1,0],['B3W','b3c',1,0],['b3c','b3st',1,0],['b3st','b4w',1,0],['b4w','b4',3,0],
    ['b4','b4s',3,0],['b4','b4n',3,0],['b4s','B5S',1,0],['b4n','B5N',1,0],
    ['B3E','b3mid',1,0],['B3W','b3mid',1,0],['b3c','b3mid',1,0],['b3mid','b3mid2',1,0],
    // Escalator up from the platform centre (sourced); the down way is an assumed stair.
    ['b3mid','hkIn',2,1],['hkIn2','b3mid2',1,0],['hkIn','hkIn2',1,0],['hkIn','hkGate',1,0],
    ['hkGate','hkOut',1,0],['hkOut','mall',2,0],['mall','A8',2,0],
    ['B3W','b3dw',1,0],['b3mid','b3dw',1,0],['b3dw','b3dw2',1,0],
    // Escalator up from the Chuo-rinkan side platform (sourced); the down way is an assumed stair.
    ['b3dw','dgIn',2,1],['dgIn2','b3dw2',1,0],['dgIn','dgIn2',1,0],['dgIn','dgGate',1,0],
    ['dgGate','dgOut',1,0],['dgOut','a6foot',1,0],['a6foot','A6b',1,0],
  ],
  gates:['hkGate','dgGate'],lifts:[],escalators:[2],
  exits:{A8:'A8',A6b:'A6b'},gateFor:{A8:'hkGate',A6b:'dgGate'},
}
const graph=walkGraph(shibuyaNet)
const faceIds=new Set(shibuyaFaces.map(f=>f.id as string))
/** Shortest mapped route; never passes through another platform face or exit. */
export function shibuyaRoute(from:string,to:string){
  if(from===to)throw Error('Already here')
  const ends=new Set([...faceIds,...Object.values(shibuyaNet.exits)])
  const queue:[number,string,string[]][]=[[0,from,[from]]],seen=new Set<string>()
  while(queue.length){
    queue.sort((a,b)=>b[0]-a[0]);const [d,a,path]=queue.pop()!
    if(a===to)return path
    if(seen.has(a))continue;seen.add(a)
    for(const e of graph.get(a)??[])if(!seen.has(e.to)&&(!ends.has(e.to)||e.to===to))queue.push([d+e.distance,e.to,[...path,e.to]])
  }
  throw Error('No mapped route')
}
export function shibuyaFaceAt(station:string,code:string,dir:number):ShibuyaFace|undefined{
  if(station!=='渋谷')return
  return shibuyaFaces.find(f=>[...f.departs,...f.arrives].some(([c,d])=>c===code&&d===dir))?.id
}
export type ShibuyaTarget={kind:'face';face:ShibuyaFace;code:string;dir:1|-1}|{kind:'exit';exit:ShibuyaExit}
/** Destinations offered from a face: departing services on the other level, and the two exits. */
export function shibuyaTargets(from:ShibuyaFace):ShibuyaTarget[]{
  const level=shibuyaFaces.find(f=>f.id===from)!.level
  return [
    ...shibuyaFaces.filter(f=>f.level!==level).flatMap(f=>f.departs.map(([code,dir]):ShibuyaTarget=>({kind:'face',face:f.id,code,dir}))),
    ...shibuyaExits.map(e=>({kind:'exit',exit:e.id}) as ShibuyaTarget),
  ]
}
/** Walk inside the station. Starting on a platform it begins paid; starting at an exit it begins
 * unpaid. The number of readers on the route must match the fare zones it joins. */
export class ShibuyaWalk extends GuidedWalk{
  readonly from:string;readonly to:string
  constructor(from:string,to:string){
    const outside=!faceIds.has(from)
    super(shibuyaNet,graph,shibuyaRoute(from,to),!outside)
    this.from=from;this.to=to
    const want=Number(faceIds.has(from)!==faceIds.has(to))
    if(this.readers.length!==want)throw Error('Unverified gate sequence')
  }
}
/** Platform position nearest the face's mapped landing, inside the collision-safe platform. */
export function shibuyaLanding(course:Course,st:Platform,face:ShibuyaFace){
  const [x,z]=shibuyaNet.nodes[face]
  let best=Infinity,at=st.d
  for(let d=st.d-st.half+1.3;d<st.d+st.half-1.2;d+=.4){const p=course.frame(d),dist=(p.x-x)**2+(p.z-z)**2;if(dist<best){at=d;best=dist}}
  return at
}
