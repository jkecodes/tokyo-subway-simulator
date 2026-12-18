// A portal is dark between its interior and sky-lit ends. Hand off the PMREM
// there, with zero indirect specular from either panorama at the switch.
// Direct illumination and real cab lamps never switch off.
export function reflectedLight(outdoor:number,station:number,day:'day'|'dusk'|'night'){
  const x=Math.max(0,Math.min(1,outdoor)), ramp=(t:number)=>t*t*(3-2*t)
  const sky=x>=.35
  const fade=sky?ramp((x-.35)/.65):ramp(1-x/.35)
  const skyPower=day==='day'?.46:day==='dusk'?.21:.026
  return {sky,power:fade*(sky?skyPower:.065+.285*station),
    // The painted glints depict platform fittings; only show them at a stop.
    fittings:station, cabinReturn:1-x*(day==='day'?.81:day==='dusk'?.42:.05)}
}
