// Tokyo Metro, 2026-04-14, Shimbashi–Ginza adult single.
// https://www.tokyometro.jp/info/files/20260414_jp.pdf
export const paperFare=180, icFare=178, charge=1000
export function destination(code:string,dir:number){
  if(code==='G08'&&dir===1)return 'G09'
  if(code==='G09'&&dir===-1)return 'G08'
}
type Trip={from:string;to:string;paper:boolean}

/** Optional practice wallet for one game. No real payments or inferred network fares. */
export class FareWallet{
  cash=2000
  ic=0
  ticket?:Trip
  riding?:Trip
  receipt?:Trip
  /** p57: when the receipt was made (Date.now() at the tap-out), so the HUD can keep showing it for a while. */
  receiptAt?:number
  open=false
  /** Last successful machine action, so the HUD can confirm it briefly. */
  done?:{kind:'paper'|'charge';at:number}
  buy(from:string,dir:number){
    const to=destination(from,dir)
    if(!to||this.ticket||this.riding||this.cash<paperFare)return false
    this.ticket={from,to,paper:true}
    this.cash-=paperFare
    this.open=false
    this.done={kind:'paper',at:Date.now()}
    return true
  }
  topUp(){
    if(this.cash<charge||this.riding)return false
    this.cash-=charge
    this.ic+=charge
    this.done={kind:'charge',at:Date.now()}
    return true
  }
  // Commit only on crossing. Walking away from an unlocked gate spends nothing.
  cross(code:string,dir:number,entering:boolean){
    this.open=false
    this.receipt=undefined
    this.receiptAt=undefined
    if(entering){
      const to=destination(code,dir)
      if(!to)return
      if(this.ticket?.from===code){
        this.riding=this.ticket
        this.ticket=undefined
      }else if(this.ic>=icFare)this.riding={from:code,to,paper:false}
    }else{
      if(this.riding?.to===code){
        this.receipt=this.riding
        this.receiptAt=Date.now()
        if(!this.riding.paper)this.ic-=icFare
      }
      this.riding=undefined
    }
  }
}
