/** Wrap horizontal head turns, not the camera: +/-π are the same heading. */
export function lookAngles(previous:{x:number,y:number},dx:number,dy:number,freeYaw=true){
  const turn=previous.x+dx*.00435
  return {x:freeYaw?Math.atan2(Math.sin(turn),Math.cos(turn)):turn,
    y:Math.max(-1.18,Math.min(1.18,previous.y+dy*.0038))}
}
