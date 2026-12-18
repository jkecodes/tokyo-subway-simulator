import type {StreetTile} from './geometry.ts'
export type UrbanIndex={version:number;cellSize:number;packSize:number;unitMeters:number;packs:Record<string,string[]>}
type Page=Record<string,StreetTile>
const empty=():StreetTile=>({r:[],b:[]})
/** One offline gzip pack covers at most 8×8 cells. Only the cells requested by
 * the normal scene streamer are unpacked into metre coordinates or uploaded. */
export class UrbanPacks{
 readonly cells=new Map<string,string>()
 private lru=new Map<string,Page>()
 private active=new Map<string,{controller:AbortController;load:Promise<Page>;readers:number}>()
 private dead=false
 constructor(idx?:UrbanIndex){
  if(idx?.version!==1||idx.cellSize!==256||idx.packSize!==8||idx.unitMeters!==.1)return
  for(const [pack,keys] of Object.entries(idx.packs))for(const k of keys)this.cells.set(k,pack)
 }
 private async page(id:string,s:AbortSignal){
  const resp=await fetch('/data/urban/'+id+'.bin',{signal:s})
  if(!resp.ok||!resp.body)throw Error('Urban scenery '+resp.status)
  return await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).json() as Page
 }
 async read(k:string,signal:AbortSignal):Promise<StreetTile>{
  const id=this.cells.get(k)
  if(!id||this.dead||signal.aborted)return empty()
  let p=this.lru.get(id)
  if(p){this.lru.delete(id);this.lru.set(id,p)}
  else{
   let e=this.active.get(id)
   if(!e||e.controller.signal.aborted){
    const controller=new AbortController()
    const task={controller,readers:0,load:Promise.resolve({} as Page)}
    task.load=this.page(id,controller.signal).then(page=>{
     if(!this.dead&&!controller.signal.aborted){
      this.lru.set(id,page)
      if(this.lru.size>4)this.lru.delete(this.lru.keys().next().value!)
     }
     return page
    }).finally(()=>{if(this.active.get(id)===task)this.active.delete(id)})
    this.active.set(id,task);e=task
   }
   e.readers++
   let released=false
   const release=()=>{if(!released){released=true;if(--e.readers===0)e.controller.abort()}}
   signal.addEventListener('abort',release,{once:true})
   try{p=await e.load}finally{signal.removeEventListener('abort',release);release()}
  }
  if(signal.aborted||!p[k])return empty()
  const metres=(s:number[])=>s.map(n=>n*.1),row=p[k]
  return {r:row.r.map(([w,s])=>[w,metres(s)]),b:row.b.map(([h,r,...holes])=>[h,metres(r),...holes.map(metres)])}
 }
 dispose(){this.dead=true;for(const entry of this.active.values())entry.controller.abort();this.active.clear();this.lru.clear()}
}
