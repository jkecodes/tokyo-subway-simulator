import {baseCode} from '../through.ts'
/** Baked from the simulator's 3D player train. Do not show a different formation's
 * image if a new series is added on the same route. Tests require a fresh bake
 * whenever the representative series or formation changes. */
export const commuterRenders:Readonly<Record<string,readonly [series:string,cars:number]>>={
  J:['E235',11],
  JK:['E233-1000',10],
  JC:['E233-0',12],
  JB:['E231-500',10],
  JA:['E233-7000',10],
  JL:['E233-2000',10],
  JJ:['E531',10],
  JE:['E233-5000',10],
  JM:['E231-0',8],
  JN:['E233-8000',6],
  JH:['E233-6000',8],
  JO:['E235-1000',11],
  JS:['E233-3000',10],
  JT:['E233-3000',10],
  JU:['E233-3000',10],
  JI:['E233-1000',10],
  JW:['209-2100',4],
  JV:['E233-0',6],
  JQ:['E131-1000',3],
  JG:['E131-500',4],
  JY:['E231-3000',4],
  JD:['E233-7000',10],
  JP:['E233-3000',10],
  JX:['209-2100',4],
  JZ:['209-2100',4],
  JF:['E235-1000',11],
  JR:['E233-0',4],
  TQ:['5050-4000',10],
  DT:['2020',10],
  OM:['6020',7],
  IK:['1000',3],
  TM:['1000',3],
  SG:['300',2],
  KD:['Y000',2],
  MG:['3020',8],
  SH:['3020',8],
}
/** Accept the selected physical stock code, not the line hosting a through service. */
export function commuterCard(stockCode:string,series:string,cars?:number):string{
  const id=baseCode(stockCode), render=commuterRenders[id]
  if(!render||render[0]!==series||(cars!==undefined&&render[1]!==cars))return ''
  return '/art/train-cards/'+id+'.webp'
}
