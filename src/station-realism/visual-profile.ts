// Positive list: a shared name alone cannot assign an operator's finish to the other platforms.
export type GateForm='radial'|'triangular'|'square'
type Profile={key:string,wall?:'showa-windows'|'awajicho-panels',gate?:GateForm,accent?:number,jrRoof?:true}
const profiles:Record<string,Profile>={
 '神田/G13':{key:'kanda-metro',wall:'showa-windows'},
 '神田/J02':{key:'kanda-jr',jrRoof:true},'神田/JK27':{key:'kanda-jr',jrRoof:true},'神田/JC02':{key:'kanda-jr',jrRoof:true},
 '淡路町/M19':{key:'awajicho',wall:'awajicho-panels'},
 '銀座/G09':{key:'ginza-g',gate:'radial',accent:0xffae48},'銀座/M16':{key:'ginza-m',gate:'triangular',accent:0xf34f55},
 '銀座/H09':{key:'ginza-h',gate:'square',accent:0xc3ccdc}
}
export const visualProfile=(s:{name:string;code:string}):Profile|undefined=>profiles[s.name+'/'+s.code]
/** About 1.5 original M cars at the physical Otemachi end per the reference photograph.
 * Exact tile boundary is not surveyed. Mirroring the itinerary must not move it. */
export function awajichoWallRuns(a:number,z:number,otemachiDistance:number|undefined,centre:number){
 if(otemachiDistance===undefined)return [{a,z,brick:false}]
 const len=Math.min(27,(z-a)*.28),lo=otemachiDistance<centre,split=lo?a+len:z-len
 return [{a,z:split,brick:lo},{a:split,z,brick:!lo}]
}
export const streetFeature=(station:string,id:number)=>station==='銀座'&&id===2430629070?'ginza-a3':station==='神田'&&id===6783449294?'kanda-north':undefined
/** Geographic inspection only. Does not imply the template stair actually leads to this node. */
export function streetViewpoint(name:string){
 return name==='銀座'?{node:2430629070,tag:'A3',yaw:2.435,back:6}:
   name==='神田'?{node:6783449294,tag:'JR 北口',yaw:-.41,back:11}:undefined
}
