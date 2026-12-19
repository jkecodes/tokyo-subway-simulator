// Network-wide over-ground tunnel measure (docs/infrastructure/tunnel-cover.md, "Network pass").
/** Sampling step (m) and margin over the tunnel roof (m): a roof within 0.3 m of the DEM is not counted. */
export const OVER_STEP=2,OVER_MARGIN=.3

/** Runs of tunnel track (2 m samples) whose roof + 0.3 m stands above the DEM at the centreline:
 * {course ('G+'), from, to, length (m), max (m over), near (two nearest stations)}. */
export function overGround(courses,dem,roofOf){
  const out=[]
  if(!dem)return out
  for(const c of courses){
    const roof=roofOf(c),k=c.line.code+(c.dir>0?'+':'-')
    let run
    for(let d=0;d<=c.length;d+=OVER_STEP){
      let over=-Infinity
      if(c.tunnel(d)){const f=c.frame(d),g=dem.at(f.x,f.z);if(g!==null)over=f.y+roof+OVER_MARGIN-g}
      if(over>0){
        if(run&&d-run.to<=OVER_STEP){run.to=d;run.length+=OVER_STEP;run.max=Math.max(run.max,over)}
        else{run={course:k,from:d,to:d,length:OVER_STEP,max:over,near:'',c};out.push(run)}
      }
    }
  }
  for(const r of out){
    const m=(r.from+r.to)/2,st=[...r.c.stations].sort((p,q)=>Math.abs(p.d-m)-Math.abs(q.d-m))
    r.near=st.slice(0,2).map(s=>s.stop.code+' '+s.stop.name).join(' / ');delete r.c
  }
  return out
}

/** Runs still over the ground that are known and why (the test allows these and nothing longer). */
export const ALLOWED=[
  {course:'AP+',near:'AP13',length:100,why:'京急空港線 has a flat placeholder profile (rail 0 m everywhere: the private-rail import carries no heights); 大鳥居 is underground, but there is no profile to lower without inventing one'},
  {course:'AP-',near:'AP13',length:100,why:'as AP+'}
]
export const allowed=r=>ALLOWED.find(a=>a.course===r.course&&r.near.startsWith(a.near)&&r.length<=a.length)
