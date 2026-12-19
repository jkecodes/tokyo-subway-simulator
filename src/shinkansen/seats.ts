import {type StockId,type ShinkansenSample,availableSeatIds,seatPolicy} from './catalog.ts'
export const carCount=(stock:StockId)=>stock==='BX'?16:stock==='NX'?10:12
// Tokaido no.1 is the Hakata end. JR East no.1 is the Tokyo end.
export function carNumber(stock:StockId,i:number,dir:number){return (stock==='BX')===(dir===1)?i+1:carCount(stock)-i}
export const carTier=(stock:StockId,n:number)=>stock==='BX'&&n>=8&&n<=10||stock==='NX'&&n===9||stock==='NXV'&&n===11?'green':stock!=='BX'&&n===carCount(stock)?'gran':'ordinary'
export interface SeatPosition {id:string;car:number;row:number;letter:string;x:number;z:number;side:number}
/** Reserve only seats actually rendered in verified sample rows of ordinary cars.
 * Ordering is canonical and merely rotated when direction reverses. */
export function sellableSeats(s:ShinkansenSample,car:number):SeatPosition[]{
 return availableSeatIds(s,car).map(id=>{
  const [,digits,letter]=/:(\d+)([A-E])$/.exec(id)!
  const row=Number(digits),a=Array.from('ABCDE').indexOf(letter)
  const facing=s.dir===1?1:-1
  return {id,car,row,letter,x:[-1.31,-.85,-.39,.76,1.22][a]*facing,z:(row-10)*1.02*facing,side:a<=2?-facing:facing}
 })
}
export function ticketSeat(s:ShinkansenSample,car:number,id:string){
 const point=sellableSeats(s,car).find(p=>p.id===id)
 return point&&{...point,carClass:seatPolicy(s,car)!}
}

