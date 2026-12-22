import type {Complex} from '../station-access/complex.ts'
import type {ComplexPlan} from '../station-access/complex.ts'
import type {RealExit} from '../station-access/exits.ts'
import {shibuyaExits,shibuyaFaces,shibuyaNet} from '../shibuya/plan.ts'

/** A normalised, renderer-independent picture of one station complex. Every number here comes from
 * the game's own station data (the complex plan, the exit survey, the hand-built Shibuya net); the
 * map draws it and adds nothing. Positions are the game's ground metres (+X east, +Z south); a floor
 * is the schematic floor index of the plan (y = floor × 4 m, 0 = street, negative = basement). */
export interface MapPlatform{
  id:string;/** Route codes serving this face (a through service keeps its own code). */lines:string[]
  /** Game route code of the first line (colour / mark). */code:string;color:string
  towards:string;x:number;z:number;floor:number;ax:number;az:number
  /** Half length along the track, metres. `measured` = the course's platform; otherwise a stand-in. */
  half:number;measured:boolean;/** Hand-built (Shibuya) platforms only. */handBuilt?:boolean
}
export type NodeKind='stair'|'concourse'|'gate'|'unpaid'|'junction'|'exitFoot'
export interface MapNode{id:string;kind:NodeKind;x:number;z:number;floor:number;label?:string}
export type EdgeKind='walk'|'stairs'|'escalator'|'passage'
export interface MapEdge{a:string;b:string;kind:EdgeKind}
export interface MapExit{
  key:string;id:string;label:string;x:number;z:number;floor:number;connects:RealExit['connects']
  detail?:string;stepFree?:boolean;confidence:'high'|'medium'|'low'
  /** An exit with no number in the data: its plain label per language (station-access/exits.ts). */
  names?:RealExit['names']
  /** True when the plan has a walk to this exit; a surveyed exit without one is drawn but not linked. */
  linked:boolean
}
export interface MapTransfer{
  a:string;b:string;paid:boolean;kind:'cross'|'stairs'|'concourse'
  summary?:string;confidence:'high'|'medium'|'low';schematic:boolean;unverified:boolean
}
export interface StationMapModel{
  station:string;centre:{x:number;z:number}
  platforms:MapPlatform[];nodes:MapNode[];edges:MapEdge[];exits:MapExit[];transfers:MapTransfer[]
  /** Floors that hold anything, ascending (deepest first). */
  floors:number[];lines:string[]
  /** Shibuya only: the part of the plan that is hand-built from OSM and published routes. */
  handBuilt:boolean
}

/** B3 / 1F / 2F: floor 0 is the street (1F), negatives are basements, positives are raised levels. */
export const floorLabel=(f:number)=>f<0?'B'+(-f):(f+1)+'F'
const prefix:Record<string,{kind:NodeKind;label?:string}>={S:{kind:'stair'},X:{kind:'stair'},Y:{kind:'stair'},K:{kind:'concourse'},G:{kind:'gate'},U:{kind:'unpaid'},A:{kind:'junction'},F:{kind:'exitFoot'}}

function exitFrom(e:RealExit,floor:number,linked:boolean):MapExit{
  return {key:e.key,id:e.id,label:e.label,names:e.names,x:e.x,z:e.z,floor,connects:e.connects,detail:e.detail,stepFree:e.stepFree,confidence:e.confidence,linked}
}
const finish=(m:Omit<StationMapModel,'floors'|'lines'>):StationMapModel=>{
  const floors=new Set<number>()
  for(const p of m.platforms)floors.add(p.floor)
  for(const n of m.nodes)floors.add(n.floor)
  for(const e of m.exits)floors.add(e.floor)
  const lines=[...new Set(m.platforms.flatMap(p=>p.lines))]
  return {...m,floors:[...floors].sort((a,b)=>a-b),lines}
}
/** Platform length used when the course's own platform is not at hand (the stop's `half` is not kept in the plan). */
export const STAND_IN_HALF=70
export interface FromComplexOptions{
  /** Face id → half length of the course's platform, metres. */
  half?:ReadonlyMap<string,number>
  /** Route code → line colour. */
  colour?:(code:string)=>string
}
/** The plan of a generic complex: faces, the walk network (stairs, gates, concourses, passages), real exits and transfers. */
export function fromComplex(complex:Complex,opts:FromComplexOptions={}):StationMapModel{
  const plan=complex.plan,net=complex.net
  const platforms:MapPlatform[]=plan.faces.map(f=>({
    id:f.id,lines:[f.code],code:f.code,color:opts.colour?.(f.code)??'#8aa0b8',towards:f.towards,x:f.x,z:f.z,floor:f.floor,ax:f.ax,az:f.az,
    half:opts.half?.get(f.id)??STAND_IN_HALF,measured:opts.half?.has(f.id)??false,
  }))
  const nodes:MapNode[]=[]
  for(const [id,[x,z,floor]] of Object.entries(net.nodes)){
    const p=prefix[id[0]];if(!p||id[1]!==':')continue
    nodes.push({id,kind:p.kind,x,z,floor,label:p.kind==='gate'?id.slice(2):undefined})
  }
  const known=new Set([...nodes.map(n=>n.id),...plan.faces.map(f=>'P:'+f.id),...plan.exits.map(e=>'E:'+e.key)])
  const edges:MapEdge[]=[]
  for(const [a,b,source] of net.edges){
    const p=net.nodes[String(a)],q=net.nodes[String(b)]
    if(!p||!q||!known.has(String(a))||!known.has(String(b)))continue
    edges.push({a:String(a),b:String(b),kind:source===2?'escalator':p[2]!==q[2]?'stairs':source===3?'passage':'walk'})
  }
  const exits=plan.exits.map(e=>exitFrom(e,net.nodes['E:'+e.key]?.[2]??0,net.edges.some(([a,b])=>a==='E:'+e.key||b==='E:'+e.key)))
  const transfers:MapTransfer[]=plan.links.map(l=>({a:l.a,b:l.b,paid:l.paid,kind:l.kind,summary:l.summary,confidence:l.confidence,schematic:l.schematic,unverified:l.confidence==='low'||/\bverify\b/i.test(l.summary??'')}))
  return finish({station:plan.station,centre:centreOf(plan),platforms,nodes,edges,exits,transfers,handBuilt:false})
}
function centreOf(plan:ComplexPlan){
  const pts=[...plan.faces.map(f=>[f.x,f.z]),...plan.exits.map(e=>[e.x,e.z])]
  const n=Math.max(1,pts.length)
  return {x:pts.reduce((s,p)=>s+p[0],0)/n,z:pts.reduce((s,p)=>s+p[1],0)/n}
}

/** Shibuya keeps its hand-built plan (B3 / B5 platforms, the B4 connecting passage, the Hachiko and Dogenzaka gates,
 * the underground mall and exits A8 / A6b). Lines the hand-built plan does not model (Ginza, JR, Inokashira …)
 * and the rest of the surveyed exits come from the generic plan and are drawn unlinked. */
export function mergeShibuya(generic:StationMapModel):StationMapModel{
  const covered=new Set<string>()
  for(const f of shibuyaFaces)for(const [c] of [...f.departs,...f.arrives])covered.add(c)
  const colourOf=new Map(generic.platforms.map(p=>[p.code,p.color]))
  const level=(l:'B3'|'B5')=>l==='B3'?-3:-5
  // The hand-built net is drawn from OSM and sits up to ~110 m from where the game's courses really stop (the Tokyu / Fukutoshin
  // platforms most). Each hand-built platform takes the position, direction and length of the course platform of its first line;
  // the net nodes on the same floor follow the platform nearest to them, so the stairs and passages stay attached to it.
  const game=(codes:string[],x:number,z:number)=>generic.platforms.filter(p=>p.lines.includes(codes[0])||p.code===codes[0])
    .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
  const shift:{x:number;z:number;floor:number;dx:number;dz:number}[]=[]
  const hand:MapPlatform[]=shibuyaFaces.map(f=>{
    const [x,z,floor]=shibuyaNet.nodes[f.id]
    const codes=[...new Set(f.departs.map(([c])=>c))]
    const g=game(codes,x,z),fl=floor??level(f.level)
    if(g)shift.push({x,z,floor:fl,dx:g.x-x,dz:g.z-z})
    return {id:'H:'+f.id,lines:codes,code:codes[0],color:colourOf.get(codes[0])??colourOf.get('DT')??'#8aa0b8',towards:f.towards,x:g?.x??x,z:g?.z??z,
      floor:fl,ax:g?.ax??1,az:g?.az??0,half:g?.half??STAND_IN_HALF,measured:g?.measured??false,handBuilt:true}
  })
  // Underground nodes follow the platform nearest to them (a floor counts as 6 m), so a passage between B3 and B5 is carried along by both.
  const follow=(x:number,z:number,floor:number)=>{
    if(floor>=0)return {x,z}
    const cost=(s:typeof shift[number])=>Math.hypot(s.x-x,s.z-z)+6*Math.abs(s.floor-floor)
    const near=[...shift].sort((a,b)=>cost(a)-cost(b))[0]
    return near?{x:x+near.dx,z:z+near.dz}:{x,z}
  }
  const others=generic.platforms.filter(p=>![...new Set(p.lines)].some(c=>covered.has(c)))
  const keep=new Set(others.map(p=>p.id))
  const platformNodes=new Set(shibuyaFaces.map(f=>f.id as string))
  const nodes:MapNode[]=[],edges:MapEdge[]=[]
  const gateLabel:Record<string,string>={hkGate:'Hachiko',dgGate:'Dogenzaka'}
  // Hand-built node ids that sit at the foot or head of a stair / escalator.
  const stairNode=/^(b3st|hk(In|Out)2?|dg(In|Out)2?|a6foot)$/
  for(const [id,[x,z,floor]] of Object.entries(shibuyaNet.nodes)){
    if(platformNodes.has(id))continue
    const isExit=id in shibuyaNet.exits
    if(isExit)continue
    nodes.push({id:'H:'+id,kind:shibuyaNet.gates.includes(id)?'gate':stairNode.test(id)?'stair':'junction',...follow(x,z,floor),floor,label:gateLabel[id]})
  }
  const ref=(id:string)=>platformNodes.has(id)?'H:'+id:id in shibuyaNet.exits?'HE:'+id:'H:'+id
  for(const [a0,b0,source] of shibuyaNet.edges){
    const a=String(a0),b=String(b0),p=shibuyaNet.nodes[a],q=shibuyaNet.nodes[b]
    edges.push({a:ref(a),b:ref(b),kind:source===2?'escalator':p[2]!==q[2]?'stairs':source===3?'passage':'walk'})
  }
  const exits:MapExit[]=[]
  for(const e of shibuyaExits){
    const [x,z,floor]=shibuyaNet.nodes[e.id]
    exits.push({key:'HE:'+e.id,id:e.id,label:e.id,x,z,floor,connects:'street',detail:e.place,confidence:e.sourced?'high':'medium',linked:true})
  }
  const taken=new Set(shibuyaExits.map(e=>e.osm))
  for(const e of generic.exits){
    // Same OSM entrance as a hand-built exit: keep the hand-built one.
    const osm=Number(/:(\d+)$/.exec(e.key)?.[1]??NaN)
    if(taken.has(osm))continue
    exits.push({...e,linked:false})
  }
  const transfers:MapTransfer[]=[
    {a:'H:B3E',b:'H:B5S',paid:true,kind:'stairs',summary:'B3 platform ↔ B4 connecting passage ↔ B5 platform (mapped route)',confidence:'medium',schematic:false,unverified:false},
    // A generic face the hand-built plan replaced stands for the hand-built face that serves its line.
    ...generic.transfers.flatMap(t=>{
      const re=(id:string)=>{
        if(keep.has(id))return id
        const code=generic.platforms.find(p=>p.id===id)?.code
        return hand.find(h=>h.lines.includes(code??''))?.id
      }
      const a=re(t.a),b=re(t.b)
      return a&&b&&a!==b&&(keep.has(a)||keep.has(b))?[{...t,a,b}]:[]
    }),
  ]
  // Hand-built platform nodes are referenced by `H:<face>`; keep the platform record's id equal to that.
  return finish({station:generic.station,centre:generic.centre,platforms:[...hand,...others],nodes,edges,exits,transfers,handBuilt:true})
}
/** Node or platform position by id (`P:<face>` for a platform of the generic plan, `H:<face>` for Shibuya's own). */
export function positionOf(m:StationMapModel,id:string):{x:number;z:number;floor:number}|undefined{
  const pid=id.replace(/^P:/,'')
  const p=m.platforms.find(p=>p.id===pid||p.id==='H:'+pid)
  if(p)return {x:p.x,z:p.z,floor:p.floor}
  const n=m.nodes.find(n=>n.id===id)
  if(n)return {x:n.x,z:n.z,floor:n.floor}
  const e=m.exits.find(e=>e.key===id||e.id===id)
  if(e)return {x:e.x,z:e.z,floor:e.floor}
}

/** Where an edge endpoint is, and which side of the fare gates it is on. Resolves a node, a platform (`P:<face>` or `H:<face>`)
 * or an exit (`E:<key>` or the exit's own key); undefined when the id names nothing in the model. */
export function endpoint(m:StationMapModel,id:string):{x:number;z:number;floor:number;side:'paid'|'unpaid'}|undefined{
  const n=m.nodes.find(n=>n.id===id)
  if(n)return {x:n.x,z:n.z,floor:n.floor,side:n.kind==='unpaid'||n.kind==='exitFoot'||(n.kind==='junction'&&id.startsWith('A:'))?'unpaid':'paid'}
  const p=m.platforms.find(p=>p.id===id||'P:'+p.id===id)
  if(p)return {x:p.x,z:p.z,floor:p.floor,side:'paid'}
  const e=m.exits.find(e=>e.key===id||'E:'+e.key===id)
  if(e)return {x:e.x,z:e.z,floor:e.floor,side:'unpaid'}
}

/** The way from the nearest fare gate out to one exit, found on the map's own walk graph (no new geometry). */
export interface ExitRoute{
  /** Node / exit ids, gate first, exit last. */path:string[]
  /** The fare gate it starts at; undefined when the exit is reached from the unpaid side without passing a gate. */gate?:MapNode
  steps:{kind:EdgeKind;from:number;to:number;metres:number}[];metres:number
}
/** Breadth-first from the exit over the map's edges, never walking through a gate, to the nearest gate (by hops, ties by length).
 * Null when the exit has no mapped walk (a surveyed exit the plan does not link). */
export function routeToExit(m:StationMapModel,key:string):ExitRoute|null{
  const exit=m.exits.find(e=>e.key===key||e.id===key)
  if(!exit)return null
  const ids=[exit.key,'E:'+exit.key],start=ids.find(id=>m.edges.some(e=>e.a===id||e.b===id))
  if(!start)return null
  const adj=new Map<string,string[]>()
  for(const e of m.edges){(adj.get(e.a)??adj.set(e.a,[]).get(e.a)!).push(e.b);(adj.get(e.b)??adj.set(e.b,[]).get(e.b)!).push(e.a)}
  const gates=new Map(m.nodes.filter(n=>n.kind==='gate').map(n=>[n.id,n]))
  const prev=new Map<string,string>([[start,'']]),queue=[start]
  let found:string|undefined
  for(let i=0;i<queue.length&&!found;i++){
    const at=queue[i]
    for(const next of adj.get(at)??[]){
      if(prev.has(next))continue
      prev.set(next,at)
      if(gates.has(next)){found=next;break}
      queue.push(next)
    }
  }
  if(!found)return null
  const path:string[]=[]
  for(let at:string|undefined=found;at;at=prev.get(at)||undefined)path.push(at)
  const steps:ExitRoute['steps']=[]
  let metres=0
  for(let i=0;i+1<path.length;i++){
    const a=endpoint(m,path[i]),b=endpoint(m,path[i+1]),edge=m.edges.find(e=>(e.a===path[i]&&e.b===path[i+1])||(e.b===path[i]&&e.a===path[i+1]))
    if(!a||!b||!edge)continue
    const len=Math.hypot(a.x-b.x,a.z-b.z);metres+=len
    const last=steps.at(-1)
    if(last&&last.kind===edge.kind&&last.to===a.floor&&a.floor===b.floor){last.metres+=len}
    else steps.push({kind:edge.kind,from:a.floor,to:b.floor,metres:len})
  }
  return {path,gate:gates.get(found),steps,metres}
}

/** The floor of `floors` closest to a (fractional) floor index. */
export function nearestFloor(floors:readonly number[],f:number){
  return floors.reduce((best,x)=>Math.abs(x-f)<Math.abs(best-f)?x:best,floors[0]??0)
}
