// Original low-poly, double-deck intermediate coach. No image or trademark assets.
import {CoachMesh,alloy,paint,window,lining,vinyl,upholstery,rubber,light,rail,monitor,sideAt,sides} from './geometry'
import type {TrainSpec} from './fleet'
import {layout,deckFloor} from './green-layout'
import {screen} from './printing'
import {bogie} from './equipment'
export function greenCoach(m:CoachMesh,f:TrainSpec){
  const h=f.width/2,L=f.length/2-.20,flat=f.floor,{lower,upper,roof,inner,outer,door}=layout
  const box=(finish:Parameters<CoachMesh['box']>[0],c:number,x:number,y:number,z:number,w:number,t:number,d:number)=>m.box(finish,c,[x,y,z],[w,t,d])
  // Two open decks between the trucks; do not reuse the solid single-deck underframe.
  for(const y of [lower,upper])box(vinyl,0x536573,0,y-.055,0,f.width-.13,.11,inner*2)
  box(alloy,0xa7adb1,0,roof+.01,0,f.width-.10,.12,L*2)
  for(const e of sides){
    box(vinyl,0x858d92,0,flat-.07,e*(L+outer)/2,f.width-.13,.14,L-outer)
    bogie(m,f,e*(f.length/2-3.04))
    // Flat end seats and an actual aperture through to the next coach.
    for(const side of sides)box(lining,0xcbd0c9,side*(h+.44)/2,flat+.97,e*L,h-.44,1.94,.10)
    box(alloy,0xc1c7c8,0,flat+2.3,e*L,f.width,.7,.10)
    for(const deck of ['upper','lower'] as const){
      const lane=deck==='upper'?1:-1
      for(let i=0;i<8;i++){const t=(i+.5)/8,z=outer-(outer-inner)*t,y=deckFloor(z,deck,flat)
        box(vinyl,0x62717b,lane*h*.46,y-.065,e*z,h*.86,.13,(outer-inner)/8+.012)
      }
      m.rod(rail,0xc7bd9d,[lane*h*.85,flat+.72,e*outer],[lane*h*.85,layout[deck]+.72,e*inner],.027,7)
    }
    for(const side of sides){
      const x=side*h,skin=0xc0c7c9
      const wall=(a:number,b:number,bottom:number,top:number,c=skin)=>box(alloy,c,x,(bottom+top)/2,e*(a+b)/2,.06,top-bottom,b-a)
      const glass=(a:number,b:number,bottom:number,top:number)=>box(window,0x526c77,x,(bottom+top)/2,e*(a+b)/2,.015,top-bottom,b-a)
      wall(0,outer,.20,lower+.51); wall(0,outer,lower+1.42,upper+.46);wall(0,outer,upper+1.41,roof)
      for(const [bottom,top] of [[lower+.51,lower+1.42],[upper+.46,upper+1.41]]){
        glass(0,outer,bottom,top)
        for(let j=0;j<=4;j++)wall(j*(outer-.09)/4,j*(outer-.09)/4+.09,bottom,top,0x68737b)
      }
      const width=f.series==='E233-0'?1.30:.82
      wall(outer,door-width/2,.22,roof);wall(door+width/2,L,.22,flat+.54)
      glass(door+width/2,L,flat+.54,flat+1.51);wall(door+width/2,L,flat+1.51,roof)
      wall(door-width/2,door+width/2,.22,flat);wall(door-width/2,door+width/2,flat+1.91,roof)
      box(paint,f.band,x+side*.038,upper-.04,e*outer/2,.016,.17,outer)
      box(paint,f.accent,x+side*.038,upper-.16,e*outer/2,.016,.07,outer)
      const leaves=f.series==='E233-0'?2:1
      for(let j=0;j<leaves;j++){
        const widthLeaf=width/leaves,dc=e*door+(j-(leaves-1)/2)*widthLeaf,move=(leaves===1?e:j===0?-1:1)*(widthLeaf-.025)
        m.slide=side<0?[move,0]:[0,move]
        box(alloy,0xa9b2b7,x,flat+.96,dc,.070,1.92,widthLeaf-.015)
        box(window,0x49616a,x+side*.04,flat+1.28,dc,.012,.54,widthLeaf*.64)
        m.slide=[0,0]
      }
      if(!m.distant)m.sticker(monitor,screen.travel,sideAt(x-side*.08),e*door,flat+2.05,side*.9,.20)
    }
  }
  for(const deck of ['lower','upper'] as const){
    const fY=layout[deck],colour=deck==='upper'?0x475c79:0x86595c
    for(const z of layout.rows)for(const side of sides)for(const lane of [0,1]){
      const x=side*(.57+lane*.5)
      box(upholstery,colour,x,fY+.43,z,.46,.115,.49)
      box(upholstery,colour,x,fY+.77,z+.19,.46,.71,.13)
      if(m.detailed){box(upholstery,0xdedbd2,x,fY+1.01,z+.11,.32,.22,.04);box(rubber,0x565658,x+side*.20,fY+.64,z,.045,.052,.35)}
    }
    for(const s of sides)box(light,0xf6ebd4,s*.61,deck==='upper'?roof-.09:upper-.14,0,.06,.036,inner*2)
  }
  // Two small facing pairs in flat end bays. Keep the accessible doorway/gangway clear.
  for(const e of sides)for(const s of sides){const z=e*(L-.60)
    box(upholstery,0x75595b,s*.89,flat+.43,z,.72,.12,.45)
    box(upholstery,0x75595b,s*.89,flat+.74,z+e*.18,.72,.59,.10)
  }
}
