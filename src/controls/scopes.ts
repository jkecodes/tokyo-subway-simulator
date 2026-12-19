/** Bindings in overlays replace the underlying driving/walking map. No global game dispatch under dialogs. */
export const helpKeys=['F1','?'] as const
export const paletteKey='F2'
export const ticketButtonKeys='1234567890QWERTYUIOPASDFGHJKLZXCVBNM'
export const fieldKeys=['Tab','Shift+Tab','Enter','Space'] as const
export const ticketNavKeys=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'] as const
export const numberForIndex=(zero:number)=>String(zero+1)

