// These are drawing motifs, not OSM building-use classifications. The shipped
// footprint format contains no use, roof-shape, facade or material tags.
export const skinNames=['clapboard','stucco','balconies','shop-bays','curtain-wall','workshop'] as const
export type PlanPoint={x:number;y:number}
export type Skin={style:number;variant:number}
export function polygonArea(points:readonly PlanPoint[]){
 if(points.length<3)return 0
 let twice=0
 const p=points[0]
 for(let i=1;i<points.length-1;i++){
  const a=points[i],b=points[i+1]
  twice+=(a.x-p.x)*(b.y-p.y)-(b.x-p.x)*(a.y-p.y)
 }
 return Math.abs(twice)*.5
}
export function chooseSkin(x:number,z:number,height:number,area:number,zone=0):Skin{
 // World metre key: no tile index, render order, route, clock or Math.random().
 let s=Math.imul(Math.round(x*2),73856093)^Math.imul(Math.round(z*2),19349663)
 s=Math.imul(s^(s>>>16),0x45d9f3b);s=(s^(s>>>16))>>>0
 const roll=(s%100)/100,h=height>0?height:6.2
 // 1 residential, 2 commercial, 3 retail, 4 industrial mean a mapped
 // land-use polygon contains the full footprint. Still not a parcel-use survey.
 const style=zone===1?(h>=10||area>360?2:roll<.5?0:1)
  :zone===2?(h>=13?4:3):zone===3?(h>=29?4:3)
  :zone===4?(h>=22?4:5)
  :h>=35?(roll<.70?4:2)
  :h>=13?(area>430&&roll<.55?4:2)
  :area>900?(h<11&&roll<.78?5:roll<.9?3:2)
  :area>250?(h>=8&&roll<.55?2:roll<.72?3:5)
  :h>=9?(roll<.52?2:roll<.74?3:1)
  :roll<.42?0:roll<.86?1:3
 return {style,variant:(s>>>10)%4}
}
// For a compact, near-rectangular footprint only: pair of shorter opposing ends.
// Concave, irregular and courtyard footprints keep their measured roof outline.
export function gable(points:readonly PlanPoint[],hasHole:boolean,h:number,style:number){
 if(hasHole||points.length!==4||h<3.5||h>11||(style!==0&&style!==1))return null
 const l:number[]=[]
 for(let i=0;i<4;i++){
  const p=points[i],a=points[(i+3)%4],b=points[(i+1)%4],u=a.x-p.x,v=a.y-p.y,w=b.x-p.x,t=b.y-p.y
  const la=Math.hypot(u,v),lb=Math.hypot(w,t)
  if(Math.min(la,lb)<3||Math.max(la,lb)>23||Math.abs(u*w+v*t)>.12*la*lb)return null
  l.push(lb)
 }
 const first=l[0]+l[2]<=l[1]+l[3]?0:1
 if(Math.abs(l[first]-l[first+2])>.15*l[first])return null
 return {first,rise:Math.min(h*.18,l[first]*.17,1.5)}
}
