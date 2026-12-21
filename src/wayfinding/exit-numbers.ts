import {exitRows,type ExitRow} from '../station-access/exits.generated.ts'
import {project} from '../station-access/exits.ts'

const parse=(id:string)=>{const m=/^([A-Za-z]*)(\d+)([a-z]?)$/.exec(id);return m?{prefix:m[1],n:+m[2],suffix:m[3]}:undefined}
/** "A7〜A10・C1〜C4": exit ids grouped by letter, a run of three or more consecutive numbers (distinct) as a range
 * (the way Tokyo platform exit boards list them). Ids that aren't letter+number (中央改札) are left out. */
export function exitRange(ids:readonly string[]){
  const groups=new Map<string,{n:number;id:string}[]>()
  for(const id of new Set(ids)){const p=parse(id);if(!p)continue;const g=groups.get(p.prefix)??[];g.push({n:p.n,id});groups.set(p.prefix,g)}
  const out:string[]=[]
  for(const [,g] of [...groups].sort((a,b)=>a[0].localeCompare(b[0]))){
    g.sort((a,b)=>a.n-b.n||a.id.localeCompare(b.id))
    let i=0
    while(i<g.length){
      let j=i;while(j+1<g.length&&g[j+1].n<=g[j].n+1)j++
      const numbers=new Set(g.slice(i,j+1).map(e=>e.n)).size
      out.push(numbers>=3?g[i].id+'〜'+g[j].id:g.slice(i,j+1).map(e=>e.id).join('・'));i=j+1
    }
  }
  return out.join('・')
}
/** The numbered exits a platform board at (x, z) points to: the `count` nearest numbered exits of the
 * station, as exitRange text, or '' when the survey has no numbered exit for it. */
export function platformExitNumbers(station:string,x:number,z:number,count=6,rows:readonly ExitRow[]=exitRows){
  const near=rows.filter(r=>r.station===station&&parse(r.id)).map(r=>{const [ex,ez]=project(r.lat,r.lon);return {id:r.id,d:Math.hypot(ex-x,ez-z)}})
    .filter(e=>e.d<=750).sort((a,b)=>a.d-b.d)
  const ids:string[]=[];for(const e of near){if(!ids.includes(e.id))ids.push(e.id);if(ids.length>=count)break}
  return exitRange(ids)
}
