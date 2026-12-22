/** Walking input of one frame, from the held keys. W/S walk, A/D step (or turn) sideways, Shift runs.
 * Running only lengthens the step: every walker still checks its own walls, gates and doors along it. */
export const runKeys=['ShiftLeft','ShiftRight'] as const
export const footSpeed={platform:2.35,aboard:1.57,aboardSide:1,run:2,runAboard:1.6} as const
export function footStep(keys:ReadonlySet<string>,dt:number,platform:boolean){
  const n=(k:string)=>Number(keys.has(k))
  if(!n('KeyW')&&!n('KeyS')&&!n('KeyA')&&!n('KeyD'))return
  const v=footSpeed,running=runKeys.some(k=>keys.has(k))
  return {forward:(n('KeyW')-n('KeyS'))*dt*(platform?v.platform:v.aboard),across:(n('KeyD')-n('KeyA'))*dt*(platform?v.platform:v.aboardSide),
    run:running?platform?v.run:v.runAboard:1}
}
