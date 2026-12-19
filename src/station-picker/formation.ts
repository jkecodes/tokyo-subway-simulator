import {samples,isHighSpeed} from '../shinkansen/catalog.ts'
import type {Journey,Network,Line} from '../lines.ts'
import {getTrainSpec} from '../train/fleet.ts'
import {baseCode} from '../through.ts'
/** Choices are stock IDs, not additional playable routes. Every entry is specific to the
 * selected service/territory; the two branches via Meguro do not share Metro/Toei stock.
 * The first entry is the representative, not a real-time allocation. */
const fleets:Record<string,readonly string[]>={
 Z:['Z','DT'],DT:['DT','Z'],ZD:['DT','Z'],
 C:['C','JL'],JL:['JL','C'],CJ:['C','JL'],
 N:['N','MG'],I:['I','MG'],MG:['MG','N','I'],NM:['MG','N'],IM:['MG','I'],
 TB:['T'] // Do not run the wide-body E231-500 (JB) into the Tozai subway.
}
export const needsProxy=(j:Journey)=>!j.train&&['reserved','limited'].includes(j.service?.id??'')
export function formationOptions(code:string,service?:Journey['service']):readonly string[]{
 if(isHighSpeed(code))return [samples.find(s=>s.line===code&&s.number===service?.id)?.stock??code]
 if(service&&['reserved','limited'].includes(service.id))return [baseCode(code)]
 if(code==='AP'){
   // The independent private-rail expansion provides this actual 6-car Keikyu 1500
   // mesh and card. Do not advertise it if checking out this branch on its own.
   try{const v=getTrainSpec('APV');if(v.code==='APV'&&v.count===6)return ['AP','APV']}catch{/* expansion not installed */}
 }
 return fleets[code]??[baseCode(code)]
}
/** Non-route stock IDs can resolve from the fleet registry without creating a phantom
 * playable line. Their display/operator context is the service's existing parent line. */
export function stockById(net:Network,line:Line,id:string):Line{
 if(net[id])return net[id]
 const train=getTrainSpec(id)
 return {...line,train,model:train.series+(id==='APV'?'形':'系')}
}
export function formationLine(net:Network,j:Journey):Line{
 const options=formationOptions(j.line.code,j.service)
 const id=!j.train&&j.stockCode&&options.includes(j.stockCode)?j.stockCode:options[0]
 return j.line.train.code===id?j.line:stockById(net,j.line,id)
}
export function trainForRun(net:Network,j:Journey):Line{
 const stock=formationLine(net,j)
 if(isHighSpeed(j.line.code))return {...j.line,sampleNumber:j.service?.id,train:stock.train,model:stock.model}
 return stock===j.line?j.line:{...j.line,train:stock.train,model:stock.model}
}
