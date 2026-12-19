/**
 * One name label per station group on the home route map. Hubs such as 渋谷 or 新宿 have a
 * marker per railway (they are hundreds of metres apart), and each marker used to draw the
 * same caption. A caption is skipped when the same station name was already drawn for a marker
 * within LABEL_GROUP_RADIUS metres; markers stay individually clickable. Same radius as the
 * walking complex (station-access/complex-plan.ts COMPLEX_RADIUS), so two far-apart places
 * that share a name (e.g. two 日本橋-type namesakes) still get their own label.
 */
export const LABEL_GROUP_RADIUS=600
export class LabelGroups{
  private drawn=new Map<string,{x:number;y:number}[]>()
  /** True when `name` already has a label for a marker within the group radius of (x,y). */
  taken(name:string,x:number,y:number){
    return (this.drawn.get(name)??[]).some(p=>Math.hypot(p.x-x,p.y-y)<=LABEL_GROUP_RADIUS)
  }
  add(name:string,x:number,y:number){
    const list=this.drawn.get(name);if(list)list.push({x,y});else this.drawn.set(name,[{x,y}])
  }
}
